import { notifySuccess } from "@/lib/action-feedback";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, FileDown, ImagePlus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  clearLetterheadCache,
  defaultMinistryLogoUrl,
  getLetterhead,
  removeMinistryLogo,
  saveLetterhead,
  uploadMinistryLogo,
} from "@/lib/letterhead";
import { previewOfficialReport } from "@/lib/official-pdf";

const fields = [
  { key: "educationDirectorate", label: "الإدارة العامة للتعليم" },
  { key: "schoolName", label: "اسم المدرسة" },
  { key: "department", label: "القسم أو الجهة" },
  { key: "academicYear", label: "العام الدراسي" },
  { key: "principalName", label: "اسم مدير المدرسة" },
  { key: "vicePrincipalName", label: "اسم وكيل الشؤون التعليمية" },
] as const;

type FormState = Record<(typeof fields)[number]["key"], string>;
const emptyForm: FormState = {
  educationDirectorate: "",
  schoolName: "",
  department: "",
  academicYear: "",
  principalName: "",
  vicePrincipalName: "",
};

export function LetterheadSettings() {
  const query = useQuery({ queryKey: ["report-letterhead"], queryFn: getLetterhead });
  const [form, setForm] = useState<FormState>(emptyForm);
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const data = query.data;
    if (!data) return;
    setForm({
      educationDirectorate: data.educationDirectorate,
      schoolName: data.schoolName,
      department: data.department,
      academicYear: data.academicYear,
      principalName: data.principalName,
      vicePrincipalName: data.vicePrincipalName,
    });
    setLogoPath(data.ministryLogoPath);
    setLogoUrl(data.ministryLogoUrl);
  }, [query.data]);

  const schoolId = query.data?.schoolId ?? null;
  const set = (key: keyof FormState, value: string) =>
    setForm((state) => ({ ...state, [key]: value }));

  async function save() {
    if (!schoolId) return;
    setBusy(true);
    try {
      await saveLetterhead({ schoolId, ...form, ministryLogoPath: logoPath });
      clearLetterheadCache();
      notifySuccess("تم حفظ كليشة التقارير");
      await query.refetch();
    } catch {
      toast.error("تعذر حفظ الكليشة");
    } finally {
      setBusy(false);
    }
  }

  async function selectLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!schoolId || !file) return;
    setBusy(true);
    try {
      const path = await uploadMinistryLogo({ schoolId, file, previousPath: logoPath });
      setLogoPath(path);
      setLogoUrl(URL.createObjectURL(file));
      await saveLetterhead({ schoolId, ...form, ministryLogoPath: path });
      clearLetterheadCache();
      notifySuccess("تم حفظ شعار وزارة التعليم");
      await query.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر رفع الشعار");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  async function deleteLogo() {
    if (!schoolId || !logoPath) return;
    setBusy(true);
    try {
      await removeMinistryLogo(logoPath);
      setLogoPath(null);
      setLogoUrl(defaultMinistryLogoUrl);
      await saveLetterhead({ schoolId, ...form, ministryLogoPath: null });
      clearLetterheadCache();
      notifySuccess("تم حذف الشعار");
      await query.refetch();
    } catch {
      toast.error("تعذر حذف الشعار");
    } finally {
      setBusy(false);
    }
  }

  async function pdfPreview() {
    clearLetterheadCache();
    await previewOfficialReport({
      title: "معاينة كليشة التقارير الرسمية",
      headers: ["م", "البيان", "القيمة"],
      rows: [
        [1, "مساحة محتوى التقرير", "تظهر هنا بيانات التقرير"],
        [2, "نموذج صف", "—"],
      ],
      summary: ["هذه معاينة لشكل الكليشة الرسمية قبل الاعتماد."],
      orientation: "portrait",
    });
  }

  return (
    <div className="brand-letterhead-settings space-y-4 rounded-lg border p-5 lg:col-span-2">
      <div>
        <h3 className="font-bold">إعدادات كليشة التقارير</h3>
        <p className="text-xs text-muted-foreground">
          تُطبق هذه البيانات تلقائيًا على جميع التقارير الجديدة عند العرض أو الطباعة أو التصدير PDF.
        </p>
      </div>
      <div>
        <Label>شعار وزارة التعليم</Label>
        <div className="mt-2 flex items-center gap-4 rounded-md border border-dashed p-4">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
            {logoUrl ? (
              <img src={logoUrl} alt="شعار وزارة التعليم" className="size-full object-contain" />
            ) : (
              <ImagePlus className="size-8 text-muted-foreground" />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm" disabled={busy}>
              <label className="cursor-pointer">
                <ImagePlus />
                {logoPath ? "استبدال الشعار" : "رفع الشعار"}
                <input
                  type="file"
                  className="sr-only"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif,image/bmp"
                  onChange={selectLogo}
                />
              </label>
            </Button>
            {logoPath && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={deleteLogo}
              >
                <Trash2 />
                حذف
              </Button>
            )}
          </div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.key}>
            <Label>{field.label}</Label>
            <Input
              className="mt-2"
              value={form[field.key]}
              onChange={(e) => set(field.key, e.target.value)}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={busy || !schoolId}>
          <Save />
          حفظ الكليشة
        </Button>
        <Button variant="outline" onClick={() => setOpen(true)}>
          <Eye />
          معاينة الكليشة
        </Button>
        <Button variant="outline" onClick={pdfPreview}>
          <FileDown />
          معاينة PDF
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>معاينة الكليشة الرسمية</DialogTitle>
          </DialogHeader>
          <LetterheadPreview form={form} logoUrl={logoUrl} />
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => window.print()}>
              طباعة المعاينة
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function LetterheadPreview({ form, logoUrl }: { form: FormState; logoUrl: string | null }) {
  return (
    <div
      dir="rtl"
      className="brand-letterhead-preview space-y-4 rounded-md border bg-background p-6 print:border-0"
    >
      <div className="flex min-h-24 items-center justify-center gap-5 border-b border-border pb-4">
        {logoUrl && (
          <img
            src={logoUrl}
            alt="شعار وزارة التعليم"
            className="h-20 w-24 shrink-0 object-contain"
          />
        )}
        <div className="h-16 w-px shrink-0 bg-primary" aria-hidden="true" />
        <div className="space-y-1 text-right text-sm leading-6">
          <p className="font-semibold">المملكة العربية السعودية</p>
          <p className="font-semibold">وزارة التعليم</p>
          <p>{form.educationDirectorate || "الإدارة العامة للتعليم بالمنطقة الشرقية"}</p>
          <p className="font-bold">{form.schoolName || "اسم المدرسة"}</p>
        </div>
      </div>
      {(form.department || form.academicYear) && (
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          {form.department && <span>{form.department}</span>}
          {form.academicYear && <span>العام الدراسي: {form.academicYear}</span>}
        </div>
      )}
      <div className="grid h-32 place-items-center rounded-md bg-muted/40 text-xs text-muted-foreground">
        مساحة محتوى التقرير
      </div>
      {(form.vicePrincipalName || form.principalName) && (
        <table className="mt-10 w-full border-0 text-center text-sm">
          <tbody>
            <tr>
              <td className="w-1/2 border-0 p-2 align-top">
                {form.vicePrincipalName && (
                  <>
                    <p className="font-semibold">وكيل الشؤون التعليمية</p>
                    <p className="mt-1">{form.vicePrincipalName}</p>
                    <p className="mt-6 text-muted-foreground">
                      التوقيع: ..........................
                    </p>
                  </>
                )}
              </td>
              <td className="w-1/2 border-0 p-2 align-top">
                {form.principalName && (
                  <>
                    <p className="font-semibold">مدير المدرسة</p>
                    <p className="mt-1">{form.principalName}</p>
                    <p className="mt-6 text-muted-foreground">
                      التوقيع: ..........................
                    </p>
                  </>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}
