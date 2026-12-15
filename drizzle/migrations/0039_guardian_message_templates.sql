CREATE FUNCTION public.can_manage_message_templates() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id = r.user_id
    WHERE r.user_id = auth.uid() AND p.is_active AND r.role IN ('main_admin','principal','vice_principal'))
$$;
REVOKE EXECUTE ON FUNCTION public.can_manage_message_templates() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_message_templates() TO authenticated, service_role;

CREATE TABLE public.guardian_message_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL DEFAULT public.nafes_staff_school() REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  category text NOT NULL DEFAULT 'عام' CHECK (char_length(btrim(category)) BETWEEN 1 AND 40),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 650),
  sort_order integer NOT NULL DEFAULT 100,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX guardian_message_templates_school_idx ON public.guardian_message_templates (school_id, sort_order, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.guardian_message_templates TO authenticated;
GRANT ALL ON public.guardian_message_templates TO service_role;
ALTER TABLE public.guardian_message_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY message_templates_read ON public.guardian_message_templates FOR SELECT TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()));
CREATE POLICY message_templates_insert ON public.guardian_message_templates FOR INSERT TO authenticated
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND (SELECT public.can_manage_message_templates()));
CREATE POLICY message_templates_update ON public.guardian_message_templates FOR UPDATE TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()) AND (SELECT public.can_manage_message_templates()))
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND (SELECT public.can_manage_message_templates()));
CREATE POLICY message_templates_delete ON public.guardian_message_templates FOR DELETE TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()) AND (SELECT public.can_manage_message_templates()));
CREATE TRIGGER guardian_message_templates_updated BEFORE UPDATE ON public.guardian_message_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.guardian_message_templates (school_id, title, category, body, sort_order, created_by)
SELECT s.id, t.title, t.category, t.body, t.ord, NULL FROM public.schools s CROSS JOIN (VALUES
 (10, 'غياب', 'الحضور', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنفيدكم بغياب ابنكم عن المدرسة.\nنأمل تزويدنا بسبب الغياب والحرص على انتظامه حفاظًا على مستواه الدراسي.\nشاكرين تعاونكم.'),
 (20, 'تأخر', 'الحضور', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنفيدكم بتأخر ابنكم عن الحضور إلى المدرسة.\nنأمل الحرص على حضوره قبل بداية الطابور الصباحي.\nشاكرين تعاونكم.'),
 (30, 'مخالفة سلوكية', 'السلوك', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنفيدكم بأنه رُصدت على ابنكم مخالفة سلوكية.\nنأمل توجيهه والتعاون مع المدرسة في متابعته.\nشاكرين تعاونكم.'),
 (40, 'سلوك إيجابي', 'السلوك', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nيسرّنا إبلاغكم بتميّز ابنكم في سلوكه الإيجابي داخل المدرسة.\nنشكركم على حسن تربيتكم ومتابعتكم، ونتمنى له دوام التوفيق.'),
 (50, 'ضعف دراسي', 'التحصيل', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنفيدكم بأن مستوى ابنكم الدراسي يحتاج إلى متابعة ودعم.\nنأمل متابعته في المنزل والتواصل مع المدرسة لوضع خطة مناسبة لتحسين مستواه.\nشاكرين تعاونكم.'),
 (60, 'تميز دراسي', 'التحصيل', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nيسرّنا تهنئتكم بتميّز ابنكم الدراسي.\nنشكركم على متابعتكم واهتمامكم، ونتمنى له مزيدًا من التفوق.'),
 (70, 'عدم حل الواجبات', 'التحصيل', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنفيدكم بأن ابنكم لم يُنجز الواجبات المطلوبة منه.\nنأمل متابعته في أداء واجباته أولًا بأول.\nشاكرين تعاونكم.'),
 (80, 'تذكير باختبار', 'تذكير', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنذكّركم بأن لدى ابنكم اختبارًا قريبًا.\nنأمل متابعته في المذاكرة والاستعداد الجيد.\nمع تمنياتنا له بالتوفيق.'),
 (90, 'تذكير بواجب', 'تذكير', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنذكّركم بأن لدى ابنكم واجبًا مطلوبًا تسليمه.\nنأمل متابعته في إنجازه وتسليمه في موعده.\nشاكرين تعاونكم.'),
 (100, 'دعوة لزيارة المدرسة', 'دعوة', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنأمل منكم التكرم بزيارة المدرسة لمناقشة ما يخص ابنكم.\nحضوركم محل تقديرنا ويسهم في مصلحة الطالب.\nشاكرين تعاونكم.'),
 (110, 'تهنئة وتكريم', 'تكريم', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nيسرّنا تهنئتكم بتكريم ابنكم في المدرسة ومنحه شهادة تقدير.\nنبارك لكم وله هذا الإنجاز، ونتمنى له دوام التميز.'),
 (120, 'ملاحظة صحية', 'الصحة', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنفيدكم بأن ابنكم يشكو من عارض صحي اليوم في المدرسة.\nنأمل متابعة حالته، والتواصل مع المدرسة عند الحاجة.\nمع تمنياتنا له بالسلامة.'),
 (130, 'استئذان', 'الحضور', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنفيدكم بأن ابنكم طلب الاستئذان للخروج من المدرسة.\nنأمل حضوركم لاستلامه أو التواصل مع المدرسة لتأكيد الإذن.\nشاكرين تعاونكم.'),
 (140, 'شكر لولي الأمر', 'عام', E'السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {اسم_الطالب}\n{الصف} — {الفصل}\nنشكركم على تعاونكم مع المدرسة ومتابعتكم لابنكم.\nلكم منا خالص التقدير.')
) AS t(ord, title, category, body);