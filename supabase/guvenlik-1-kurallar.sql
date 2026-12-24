-- =============================================
-- GÜVENLİK 1: ERİŞİM KURALLARI
-- =============================================
-- Supabase Dashboard > SQL Editor'de, sitenin yeni sürümü yayına alındıktan SONRA çalıştırın.
-- (Eski sürümde öğrenciler ödevleri doğrudan tablodan okuyordu.)
-- Hiçbir kaydı silmez ya da değiştirmez, yalnız kimin neye erişeceğini belirler.
-- Yeniden çalıştırılabilir. En altta hesap listesi döner: tanımadığınız biri var mı bakın.
--
-- Kapatılan açıklar:
--   * fix_rls.sql'in ilk hâlinde herkes kendi users satırını yazıp role = 'admin'
--     yapabiliyordu (canlıda bu iki kural 2026-12-24'te zaten yoktu).
--   * Öğrenci, ödevi çözmeden cevap anahtarını okuyabiliyordu.
--   * Öğrenci kendi puanını yazabiliyor, teslimini silip yeniden verebiliyordu.
--   * Öğrenci ödev oluşturup başkalarına atayabiliyordu; öğretmen başka öğretmenin
--     öğrencisine kayıt açabiliyordu.
-- users ve submissions tablolarına yalnız sunucu (service role) yazar.

BEGIN;

-- ---- Yardımcı fonksiyonlar (RLS döngüsünü kırmak için SECURITY DEFINER) ----
CREATE OR REPLACE FUNCTION public.get_my_role() RETURNS TEXT
LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = ''
AS $$ SELECT role FROM public.users WHERE id = auth.uid(); $$;

CREATE OR REPLACE FUNCTION public.is_my_assignment(a_id UUID) RETURNS BOOLEAN
LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM public.assignments WHERE id = a_id AND teacher_id = auth.uid()); $$;

CREATE OR REPLACE FUNCTION public.is_my_student(s_id UUID) RETURNS BOOLEAN
LANGUAGE SQL SECURITY DEFINER STABLE SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM public.users WHERE id = s_id AND role = 'student' AND created_by = auth.uid()); $$;

-- ---- Bu tablolardaki bütün eski kuralları kaldır, RLS'i aç, girişsiz erişimi kes ----
DO $$
DECLARE
  t TEXT;
  pol RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'assignments', 'assignment_students', 'submissions', 'classes', 'topics',
    'answer_key_templates', 'student_agendas', 'student_notes', 'private_lessons',
    'lesson_payments', 'scheduled_lessons'
  ] LOOP
    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', pol.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.is_assigned_to_me(UUID);

REVOKE EXECUTE ON FUNCTION public.get_my_role(), public.is_my_assignment(UUID), public.is_my_student(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_role(), public.is_my_assignment(UUID), public.is_my_student(UUID) TO authenticated, service_role;

-- ---- users: yalnız okuma ----
CREATE POLICY users_select_own ON public.users FOR SELECT TO authenticated
  USING (id = auth.uid());
CREATE POLICY users_teacher_select ON public.users FOR SELECT TO authenticated
  USING (role = 'student' AND created_by = auth.uid() AND public.get_my_role() = 'teacher');
CREATE POLICY users_admin_select ON public.users FOR SELECT TO authenticated
  USING (public.get_my_role() = 'admin');

-- ---- submissions: yalnız okuma ----
CREATE POLICY submissions_student_select ON public.submissions FOR SELECT TO authenticated
  USING (student_id = auth.uid());
CREATE POLICY submissions_teacher_select ON public.submissions FOR SELECT TO authenticated
  USING (public.is_my_assignment(assignment_id));
CREATE POLICY submissions_admin_select ON public.submissions FOR SELECT TO authenticated
  USING (public.get_my_role() = 'admin');

-- ---- assignments: cevap anahtarı içerdiği için öğrenciye kapalı ----
CREATE POLICY assignments_teacher ON public.assignments FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher');
CREATE POLICY assignments_admin ON public.assignments FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

-- ---- assignment_students ----
CREATE POLICY as_teacher ON public.assignment_students FOR ALL TO authenticated
  USING (public.is_my_assignment(assignment_id) AND public.get_my_role() = 'teacher')
  WITH CHECK (public.is_my_assignment(assignment_id) AND public.is_my_student(student_id) AND public.get_my_role() = 'teacher');
CREATE POLICY as_student_select ON public.assignment_students FOR SELECT TO authenticated
  USING (student_id = auth.uid());
CREATE POLICY as_admin ON public.assignment_students FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

-- ---- Öğretmenin kendi tanımları ----
CREATE POLICY classes_teacher ON public.classes FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher');
CREATE POLICY classes_admin ON public.classes FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY topics_teacher ON public.topics FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher');
CREATE POLICY topics_admin ON public.topics FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY templates_teacher ON public.answer_key_templates FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher');
CREATE POLICY templates_admin ON public.answer_key_templates FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

-- ---- Öğretmenin öğrencisi hakkında tuttuğu kayıtlar ----
CREATE POLICY notes_teacher ON public.student_notes FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher')
  WITH CHECK (teacher_id = auth.uid() AND public.is_my_student(student_id) AND public.get_my_role() = 'teacher');
CREATE POLICY notes_admin ON public.student_notes FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY lessons_teacher ON public.private_lessons FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher')
  WITH CHECK (teacher_id = auth.uid() AND public.is_my_student(student_id) AND public.get_my_role() = 'teacher');
CREATE POLICY lessons_admin ON public.private_lessons FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

CREATE POLICY payments_teacher ON public.lesson_payments FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher')
  WITH CHECK (teacher_id = auth.uid() AND public.is_my_student(student_id) AND public.get_my_role() = 'teacher');
CREATE POLICY payments_admin ON public.lesson_payments FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

-- Tatil kayıtlarında öğrenci yoktur
CREATE POLICY scheduled_teacher ON public.scheduled_lessons FOR ALL TO authenticated
  USING (teacher_id = auth.uid() AND public.get_my_role() = 'teacher')
  WITH CHECK (teacher_id = auth.uid() AND (student_id IS NULL OR public.is_my_student(student_id)) AND public.get_my_role() = 'teacher');
CREATE POLICY scheduled_admin ON public.scheduled_lessons FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

-- ---- student_agendas: öğrenci kendisininkini yönetir, öğretmeni okur ----
CREATE POLICY agendas_student ON public.student_agendas FOR ALL TO authenticated
  USING (student_id = auth.uid() AND public.get_my_role() = 'student');
CREATE POLICY agendas_teacher_select ON public.student_agendas FOR SELECT TO authenticated
  USING (public.is_my_student(student_id));
CREATE POLICY agendas_admin ON public.student_agendas FOR ALL TO authenticated
  USING (public.get_my_role() = 'admin');

COMMIT;

-- Kontrol: yönetici ve öğretmen hesapları. Tanımadığınız biri varsa hesabı silin.
SELECT role, name, email, created_at FROM public.users WHERE role IN ('admin', 'teacher') ORDER BY role, created_at;
