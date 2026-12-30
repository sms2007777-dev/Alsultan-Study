import { supabase } from "@/integrations/supabase/client";
import ministryLogoAsset from "@/assets/ministry-of-education-logo-transparent.png.asset.json";
import { resolveSchoolLeadership } from "@/lib/school-leadership";

export const defaultMinistryLogoUrl = ministryLogoAsset.url;

/** الكليشة الرسمية المعتمدة: قيم افتراضية عند غياب إعدادات الترويسة، وقابلة للتعديل منها. */
export const DEFAULT_EDUCATION_DIRECTORATE = "الإدارة العامة للتعليم بالمنطقة الشرقية";
export const DEFAULT_SCHOOL_NAME = "ابتدائية طارق بن زياد";

export type Letterhead = {
  educationDirectorate: string;
  schoolName: string;
  department: string;
  academicYear: string;
  principalName: string;
  vicePrincipalName: string;
  counselorName?: string;
  rulesUrl?: string;
  ministryLogoPath: string | null;
  ministryLogoUrl: string | null;
};

export const emptyLetterhead: Letterhead = {
  educationDirectorate: DEFAULT_EDUCATION_DIRECTORATE,
  schoolName: DEFAULT_SCHOOL_NAME,
  department: "",
  academicYear: "",
  ...resolveSchoolLeadership({}),
  counselorName: "",
  rulesUrl: "",
  ministryLogoPath: null,
  ministryLogoUrl: defaultMinistryLogoUrl,
};

const logoMimeTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "image/avif",
  "image/bmp",
]);

async function signedLogo(path?: string | null) {
  if (!path) return null;
  const { data } = await supabase.storage.from("school-branding").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

export async function getLetterhead(): Promise<Letterhead & { schoolId: string | null }> {
  const { data: school } = await supabase
    .from("schools")
    .select("id,name,academic_year_label,principal_name")
    .limit(1)
    .maybeSingle();
  const { data } = await supabase
    .from("report_letterhead")
    .select(
      "education_directorate,school_name,department,academic_year,principal_name,vice_principal_name,counselor_name,rules_url,ministry_logo_path",
    )
    .limit(1)
    .maybeSingle();
  return {
    schoolId: school?.id ?? null,
    educationDirectorate: data?.education_directorate?.trim() || DEFAULT_EDUCATION_DIRECTORATE,
    schoolName: data?.school_name?.trim() || school?.name?.trim() || DEFAULT_SCHOOL_NAME,
    department: data?.department ?? "",
    academicYear: data?.academic_year ?? school?.academic_year_label ?? "",
    ...resolveSchoolLeadership({
      principalName: data?.principal_name || school?.principal_name || null,
      vicePrincipalName: data?.vice_principal_name ?? null,
    }),
    counselorName: data?.counselor_name ?? "",
    rulesUrl: data?.rules_url ?? "",
    ministryLogoPath: data?.ministry_logo_path ?? null,
    ministryLogoUrl: (await signedLogo(data?.ministry_logo_path)) ?? defaultMinistryLogoUrl,
  };
}

export async function saveLetterhead(input: {
  schoolId: string;
  educationDirectorate: string;
  schoolName: string;
  department: string;
  academicYear: string;
  principalName: string;
  vicePrincipalName: string;
  counselorName?: string;
  rulesUrl?: string;
  ministryLogoPath?: string | null;
}) {
  const payload = {
    school_id: input.schoolId,
    education_directorate: input.educationDirectorate.trim() || null,
    school_name: input.schoolName.trim() || null,
    department: input.department.trim() || null,
    academic_year: input.academicYear.trim() || null,
    principal_name: input.principalName.trim() || null,
    vice_principal_name: input.vicePrincipalName.trim() || null,
    ...(input.counselorName === undefined
      ? {}
      : { counselor_name: input.counselorName.trim() || null }),
    ...(input.rulesUrl === undefined ? {} : { rules_url: input.rulesUrl.trim() || null }),
    ...(input.ministryLogoPath === undefined ? {} : { ministry_logo_path: input.ministryLogoPath }),
  };
  const { error } = await supabase
    .from("report_letterhead")
    .upsert(payload, { onConflict: "school_id" });
  if (error) throw error;
  letterheadCache = null;
}

export async function uploadMinistryLogo(input: {
  schoolId: string;
  file: File;
  previousPath?: string | null;
}) {
  if (!logoMimeTypes.has(input.file.type)) throw new Error("صيغة الصورة غير مدعومة");
  if (input.file.size > 5 * 1024 * 1024) throw new Error("حجم الشعار يجب ألا يتجاوز 5 ميجابايت");
  const extension = input.file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${input.schoolId}/ministry-${Date.now()}.${extension}`;
  const { error } = await supabase.storage
    .from("school-branding")
    .upload(path, input.file, { contentType: input.file.type, upsert: false });
  if (error) throw error;
  if (input.previousPath)
    await supabase.storage.from("school-branding").remove([input.previousPath]);
  letterheadCache = null;
  return path;
}

export async function removeMinistryLogo(path: string) {
  await supabase.storage.from("school-branding").remove([path]);
  letterheadCache = null;
}

let letterheadCache:
  (Letterhead & { logoData?: { data: string; format: string; ratio: number } | null }) | null =
  null;

async function toImageData(url: string) {
  const response = await fetch(url);
  const blob = await response.blob();
  const format = blob.type.includes("png") ? "PNG" : blob.type.includes("webp") ? "WEBP" : "JPEG";
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("logo"));
    reader.readAsDataURL(blob);
  });
  const ratio = await new Promise<number>((resolve) => {
    const image = new Image();
    image.onload = () =>
      resolve(
        image.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1,
      );
    image.onerror = () => resolve(1);
    image.src = data;
  });
  return { data, format, ratio };
}

/** Central letterhead used automatically by every generated report. */
export async function loadLetterheadForReports() {
  if (letterheadCache) return letterheadCache;
  try {
    const head = await getLetterhead();
    let logoData: { data: string; format: string; ratio: number } | null = null;
    if (head.ministryLogoUrl) {
      try {
        logoData = await toImageData(head.ministryLogoUrl);
      } catch {
        logoData = null;
      }
    }
    letterheadCache = { ...head, logoData };
  } catch {
    letterheadCache = { ...emptyLetterhead, logoData: null };
  }
  return letterheadCache;
}

export function clearLetterheadCache() {
  letterheadCache = null;
}
