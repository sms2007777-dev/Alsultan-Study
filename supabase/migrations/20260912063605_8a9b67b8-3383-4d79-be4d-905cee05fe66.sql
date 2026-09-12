
CREATE TABLE public.badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id),
  title text NOT NULL,
  description text,
  icon text NOT NULL DEFAULT '🏅',
  color text NOT NULL DEFAULT 'primary',
  points integer NOT NULL DEFAULT 10,
  is_active boolean NOT NULL DEFAULT true,
  is_repeatable boolean NOT NULL DEFAULT true,
  allowed_roles app_role[] NOT NULL DEFAULT ARRAY['main_admin','principal','vice_principal','counselor','teacher']::app_role[],
  is_automatic boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.badges TO authenticated;
GRANT ALL ON public.badges TO service_role;
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "badges_read" ON public.badges FOR SELECT TO authenticated USING (true);
CREATE POLICY "badges_manage" ON public.badges FOR ALL TO authenticated USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER badges_updated_at BEFORE UPDATE ON public.badges FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.student_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  badge_id uuid REFERENCES public.badges(id) ON DELETE SET NULL,
  badge_title text NOT NULL,
  badge_icon text NOT NULL DEFAULT '🏅',
  awarded_by uuid REFERENCES public.profiles(id),
  reason text,
  points_granted integer NOT NULL DEFAULT 0,
  is_automatic boolean NOT NULL DEFAULT false,
  awarded_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'active',
  revoked_by uuid REFERENCES public.profiles(id),
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.student_badges TO authenticated;
GRANT ALL ON public.student_badges TO service_role;
ALTER TABLE public.student_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "student_badges_read" ON public.student_badges FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()) OR student_id IN (SELECT id FROM public.students WHERE profile_id = auth.uid()));
CREATE POLICY "student_badges_insert" ON public.student_badges FOR INSERT TO authenticated WITH CHECK (
  public.can_manage_records(auth.uid())
  OR (awarded_by = auth.uid() AND student_id IN (
    SELECT s.id FROM public.students s
    JOIN public.staff_class_assignments a ON a.class_id = s.class_id
    WHERE a.staff_id = auth.uid()))
);
CREATE POLICY "student_badges_update" ON public.student_badges FOR UPDATE TO authenticated USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE INDEX idx_student_badges_student ON public.student_badges(student_id, status);
CREATE INDEX idx_student_badges_awarded_at ON public.student_badges(awarded_at DESC);
CREATE TRIGGER student_badges_updated_at BEFORE UPDATE ON public.student_badges FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER audit_student_badges AFTER INSERT OR UPDATE OR DELETE ON public.student_badges FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TABLE public.badge_automatic_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id),
  threshold_points integer NOT NULL,
  badge_name text NOT NULL,
  badge_icon text NOT NULL DEFAULT '⭐',
  badge_description text,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.badge_automatic_rules TO authenticated;
GRANT ALL ON public.badge_automatic_rules TO service_role;
ALTER TABLE public.badge_automatic_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "badge_rules_read" ON public.badge_automatic_rules FOR SELECT TO authenticated USING (true);
CREATE POLICY "badge_rules_manage" ON public.badge_automatic_rules FOR ALL TO authenticated USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER badge_rules_updated_at BEFORE UPDATE ON public.badge_automatic_rules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.student_points_ledger (
  id bigserial PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  source text NOT NULL,
  reference_id text,
  points integer NOT NULL,
  balance_after integer NOT NULL,
  notes text,
  actor_id uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.student_points_ledger TO authenticated;
GRANT ALL ON public.student_points_ledger TO service_role;
ALTER TABLE public.student_points_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "points_ledger_read" ON public.student_points_ledger FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()) OR student_id IN (SELECT id FROM public.students WHERE profile_id = auth.uid()));
CREATE INDEX idx_points_ledger_student ON public.student_points_ledger(student_id, created_at DESC);

CREATE TABLE public.saved_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id),
  title text NOT NULL,
  report_type text NOT NULL,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary text,
  row_count integer NOT NULL DEFAULT 0,
  generated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_reports TO authenticated;
GRANT ALL ON public.saved_reports TO service_role;
ALTER TABLE public.saved_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "saved_reports_read" ON public.saved_reports FOR SELECT TO authenticated USING (public.is_management(auth.uid()) OR generated_by = auth.uid());
CREATE POLICY "saved_reports_insert" ON public.saved_reports FOR INSERT TO authenticated WITH CHECK (generated_by = auth.uid());
CREATE POLICY "saved_reports_delete" ON public.saved_reports FOR DELETE TO authenticated USING (public.can_manage_records(auth.uid()) OR generated_by = auth.uid());
CREATE TRIGGER saved_reports_updated_at BEFORE UPDATE ON public.saved_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.student_badge_points(_student_id uuid)
RETURNS integer LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE(SUM(points_granted),0)::int FROM public.student_badges WHERE student_id=_student_id AND status='active'
$$;

CREATE OR REPLACE FUNCTION public.apply_badge_points()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_delta integer; v_balance integer; v_rule record; v_exists boolean;
BEGIN
  IF TG_OP='INSERT' THEN
    v_delta := CASE WHEN NEW.status='active' THEN NEW.points_granted ELSE 0 END;
  ELSE
    v_delta := (CASE WHEN NEW.status='active' THEN NEW.points_granted ELSE 0 END)
             - (CASE WHEN OLD.status='active' THEN OLD.points_granted ELSE 0 END);
  END IF;
  IF v_delta = 0 THEN RETURN NEW; END IF;
  v_balance := public.student_badge_points(NEW.student_id);
  INSERT INTO public.student_points_ledger(student_id,source,reference_id,points,balance_after,notes,actor_id)
  VALUES(NEW.student_id, CASE WHEN v_delta<0 THEN 'badge_revoked' ELSE 'badge_awarded' END, NEW.id::text, v_delta, v_balance,
    COALESCE(NEW.revoke_reason, NEW.reason, NEW.badge_title), COALESCE(NEW.revoked_by, NEW.awarded_by, auth.uid()));

  IF v_delta > 0 THEN
    FOR v_rule IN SELECT * FROM public.badge_automatic_rules WHERE is_active AND threshold_points <= v_balance ORDER BY threshold_points LOOP
      SELECT EXISTS(SELECT 1 FROM public.student_badges WHERE student_id=NEW.student_id AND is_automatic AND badge_title=v_rule.badge_name AND status='active') INTO v_exists;
      IF NOT v_exists THEN
        INSERT INTO public.student_badges(student_id,badge_title,badge_icon,reason,points_granted,is_automatic,awarded_by)
        VALUES(NEW.student_id, v_rule.badge_name, v_rule.badge_icon, COALESCE(v_rule.badge_description,'منحت تلقائيًا عند بلوغ '||v_rule.threshold_points||' نقطة'), 0, true, NEW.awarded_by);
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER apply_badge_points AFTER INSERT OR UPDATE OF status ON public.student_badges FOR EACH ROW EXECUTE FUNCTION public.apply_badge_points();

CREATE OR REPLACE FUNCTION public.prevent_duplicate_badge()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_repeatable boolean;
BEGIN
  IF NEW.badge_id IS NULL THEN RETURN NEW; END IF;
  SELECT is_repeatable INTO v_repeatable FROM public.badges WHERE id=NEW.badge_id;
  IF v_repeatable IS FALSE AND EXISTS(SELECT 1 FROM public.student_badges WHERE student_id=NEW.student_id AND badge_id=NEW.badge_id AND status='active') THEN
    RAISE EXCEPTION 'هذه الشارة ممنوحة للطالب مسبقًا ولا تقبل التكرار';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER prevent_duplicate_badge BEFORE INSERT ON public.student_badges FOR EACH ROW EXECUTE FUNCTION public.prevent_duplicate_badge();

CREATE OR REPLACE FUNCTION public.revoke_student_badge(_id uuid, _reason text)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT public.can_manage_records(auth.uid()) THEN RAISE EXCEPTION 'إلغاء الشارة متاح للإدارة فقط'; END IF;
  IF COALESCE(btrim(_reason),'')='' THEN RAISE EXCEPTION 'سبب الإلغاء مطلوب'; END IF;
  UPDATE public.student_badges SET status='revoked', revoked_by=auth.uid(), revoked_at=now(), revoke_reason=btrim(_reason) WHERE id=_id AND status='active';
END; $$;

INSERT INTO public.badges(school_id,title,description,icon,color,points,is_repeatable,display_order)
SELECT s.id, v.title, v.description, v.icon, 'primary', v.points, true, v.ord
FROM public.schools s,
(VALUES
 ('شارة الانضباط','الالتزام بالحضور والمواعيد المدرسية','🎯',15,1),
 ('شارة التميز','أداء متميز في المهام والأنشطة','🌟',20,2),
 ('شارة القارئ','التميز في القراءة والاطلاع','📚',15,3),
 ('شارة التسامح','التعامل الراقي مع الزملاء','🤝',10,4),
 ('شارة السلوك الإيجابي','مواقف سلوكية إيجابية مميزة','😊',10,5),
 ('شارة الإنجاز','إنجاز عمل أو مشروع متميز','🏆',25,6),
 ('شارة المبادرة','المبادرة في خدمة المدرسة والزملاء','🚀',20,7),
 ('شارة القيم','تجسيد القيم والأخلاق الحميدة','💎',15,8),
 ('شارة التفوق','التفوق الدراسي','🥇',30,9)
) AS v(title,description,icon,points,ord);

INSERT INTO public.badge_automatic_rules(school_id,threshold_points,badge_name,badge_icon,badge_description,display_order)
SELECT s.id, v.th, v.nm, v.ic, v.ds, v.ord FROM public.schools s,
(VALUES
 (100,'شارة النجم','⭐','منحت تلقائيًا عند بلوغ 100 نقطة',1),
 (200,'شارة التميز الذهبية','🌟','منحت تلقائيًا عند بلوغ 200 نقطة',2),
 (300,'شارة الإبداع','🎨','منحت تلقائيًا عند بلوغ 300 نقطة',3),
 (500,'شارة سفير القيم','👑','منحت تلقائيًا عند بلوغ 500 نقطة',4)
) AS v(th,nm,ic,ds,ord);
