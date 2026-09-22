-- TEOSFER legacy runtime completeness: RLS policies historically created outside migrations.
-- Missing-only: existing production policies are not replaced.

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='blueprint_sections' AND policyname='Authenticated users can read blueprint sections') THEN
    EXECUTE $ddl$CREATE POLICY "Authenticated users can read blueprint sections" ON public.blueprint_sections FOR SELECT TO authenticated USING (true);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='catalog_test_unlocks' AND policyname='users_read_own_catalog_test_unlocks') THEN
    EXECUTE $ddl$CREATE POLICY users_read_own_catalog_test_unlocks ON public.catalog_test_unlocks FOR SELECT TO authenticated USING (user_id=auth.uid());$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='credit_packages' AND policyname='Adminler paket ekleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler paket ekleyebilir" ON public.credit_packages FOR INSERT TO public WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='credit_packages' AND policyname='Adminler paket güncelleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler paket güncelleyebilir" ON public.credit_packages FOR UPDATE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='credit_packages' AND policyname='Adminler paket silebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler paket silebilir" ON public.credit_packages FOR DELETE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='credit_packages' AND policyname='Herkes kredi paketlerini görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Herkes kredi paketlerini görebilir" ON public.credit_packages FOR SELECT TO public USING (true);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='credit_transactions' AND policyname='Kullanıcılar kendi kredi hareketlerini görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar kendi kredi hareketlerini görebilir" ON public.credit_transactions FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='credit_transactions' AND policyname='Users can view own transactions') THEN
    EXECUTE $ddl$CREATE POLICY "Users can view own transactions" ON public.credit_transactions FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='duel_answers' AND policyname='Players can read own duel answers') THEN
    EXECUTE $ddl$CREATE POLICY "Players can read own duel answers" ON public.duel_answers FOR SELECT TO authenticated USING (user_id=auth.uid());$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='duel_questions' AND policyname='Players can read duel questions') THEN
    EXECUTE $ddl$CREATE POLICY "Players can read duel questions" ON public.duel_questions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.duels d WHERE d.id=duel_questions.duel_id AND (d.player_one_id=auth.uid() OR d.player_two_id=auth.uid())));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='duels' AND policyname='Users can read their own duels') THEN
    EXECUTE $ddl$CREATE POLICY "Users can read their own duels" ON public.duels FOR SELECT TO authenticated USING (player_one_id=auth.uid() OR player_two_id=auth.uid());$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_attempts' AND policyname='Kullanıcılar kendi denemelerini görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar kendi denemelerini görebilir" ON public.exam_attempts FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_blueprints' AND policyname='Admins can read exam blueprints') THEN
    EXECUTE $ddl$CREATE POLICY "Admins can read exam blueprints" ON public.exam_blueprints FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_template_questions' AND policyname='Sadece admin deneme sorusu ekleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin deneme sorusu ekleyebilir" ON public.exam_template_questions FOR INSERT TO public WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_template_questions' AND policyname='Sadece admin deneme sorusu silebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin deneme sorusu silebilir" ON public.exam_template_questions FOR DELETE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_templates' AND policyname='Admin tüm denemeleri (aktif+taslak) görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Admin tüm denemeleri (aktif+taslak) görebilir" ON public.exam_templates FOR SELECT TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_templates' AND policyname='Aktif şablonları herkes okuyabilir') THEN
    EXECUTE $ddl$CREATE POLICY "Aktif şablonları herkes okuyabilir" ON public.exam_templates FOR SELECT TO public USING (is_active=true);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_templates' AND policyname='Sadece admin deneme güncelleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin deneme güncelleyebilir" ON public.exam_templates FOR UPDATE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin')) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_templates' AND policyname='Sadece admin deneme oluşturabilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin deneme oluşturabilir" ON public.exam_templates FOR INSERT TO public WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_templates' AND policyname='Sadece admin deneme silebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin deneme silebilir" ON public.exam_templates FOR DELETE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_test_questions' AND policyname='Admins can delete exam test questions') THEN
    EXECUTE $ddl$CREATE POLICY "Admins can delete exam test questions" ON public.exam_test_questions FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_test_questions' AND policyname='Authenticated users can read exam test questions') THEN
    EXECUTE $ddl$CREATE POLICY "Authenticated users can read exam test questions" ON public.exam_test_questions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.exam_tests et WHERE et.id=exam_test_questions.exam_test_id AND et.is_active=true));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_tests' AND policyname='Admins can delete exam tests') THEN
    EXECUTE $ddl$CREATE POLICY "Admins can delete exam tests" ON public.exam_tests FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='exam_tests' AND policyname='Authenticated users can read active exam tests') THEN
    EXECUTE $ddl$CREATE POLICY "Authenticated users can read active exam tests" ON public.exam_tests FOR SELECT TO authenticated USING (is_active=true);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='premium_plans' AND policyname='Herkes aktif premium planları görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Herkes aktif premium planları görebilir" ON public.premium_plans FOR SELECT TO public USING (is_active=true);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='premium_subscriptions' AND policyname='Kullanıcılar kendi premium üyeliklerini görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar kendi premium üyeliklerini görebilir" ON public.premium_subscriptions FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Kullanıcılar kendi profilini görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar kendi profilini görebilir" ON public.profiles FOR SELECT TO public USING (auth.uid()=id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Kullanıcılar sadece zararsız alanları güncelleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar sadece zararsız alanları güncelleyebilir" ON public.profiles FOR UPDATE TO public USING (auth.uid()=id) WITH CHECK (auth.uid()=id AND role=(SELECT p2.role FROM public.profiles p2 WHERE p2.id=auth.uid()) AND credits=(SELECT p2.credits FROM public.profiles p2 WHERE p2.id=auth.uid()));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Users can read own profile') THEN
    EXECUTE $ddl$CREATE POLICY "Users can read own profile" ON public.profiles FOR SELECT TO public USING (auth.uid()=id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Users can update own profile') THEN
    EXECUTE $ddl$CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO public USING (auth.uid()=id) WITH CHECK (auth.uid()=id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='purchases' AND policyname='Kullanıcılar kendi siparişlerini görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar kendi siparişlerini görebilir" ON public.purchases FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_attempts' AND policyname='Kullanıcılar kendi çözümlerini görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar kendi çözümlerini görebilir" ON public.question_attempts FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_exam_eligibility' AND policyname='Adminler soru sınav uygunluklarını görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler soru sınav uygunluklarını görebilir" ON public.question_exam_eligibility FOR SELECT TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_exam_eligibility' AND policyname='Adminler soru sınav uygunluğu ekleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler soru sınav uygunluğu ekleyebilir" ON public.question_exam_eligibility FOR INSERT TO public WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_exam_eligibility' AND policyname='Adminler soru sınav uygunluğunu güncelleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler soru sınav uygunluğunu güncelleyebilir" ON public.question_exam_eligibility FOR UPDATE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin')) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_exam_eligibility' AND policyname='Adminler soru sınav uygunluğunu silebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler soru sınav uygunluğunu silebilir" ON public.question_exam_eligibility FOR DELETE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_reports' AND policyname='Kullanıcılar soru hatası bildirebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar soru hatası bildirebilir" ON public.question_reports FOR INSERT TO public WITH CHECK (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_reports' AND policyname='Sadece admin rapor durumunu güncelleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin rapor durumunu güncelleyebilir" ON public.question_reports FOR UPDATE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin')) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='question_reports' AND policyname='Sadece admin raporları görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin raporları görebilir" ON public.question_reports FOR SELECT TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='questions' AND policyname='Adminler soru ekleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Adminler soru ekleyebilir" ON public.questions FOR INSERT TO public WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='questions' AND policyname='Admins can view questions') THEN
    EXECUTE $ddl$CREATE POLICY "Admins can view questions" ON public.questions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='questions' AND policyname='Sadece admin soru güncelleyebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin soru güncelleyebilir" ON public.questions FOR UPDATE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin')) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='questions' AND policyname='Sadece admin soru silebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Sadece admin soru silebilir" ON public.questions FOR DELETE TO public USING (EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rewarded_ad_sessions' AND policyname='rewarded_ad_sessions_select_own') THEN
    EXECUTE $ddl$CREATE POLICY rewarded_ad_sessions_select_own ON public.rewarded_ad_sessions FOR SELECT TO authenticated USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='subject_notes' AND policyname='Herkes konu notlarını okuyabilir.') THEN
    EXECUTE $ddl$CREATE POLICY "Herkes konu notlarını okuyabilir." ON public.subject_notes FOR SELECT TO public USING (true);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='subjects' AND policyname='Authenticated users can read subjects') THEN
    EXECUTE $ddl$CREATE POLICY "Authenticated users can read subjects" ON public.subjects FOR SELECT TO authenticated USING (true);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='test_categories' AND policyname='admin_manage_test_categories') THEN
    EXECUTE $ddl$CREATE POLICY admin_manage_test_categories ON public.test_categories FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin')) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='test_categories' AND policyname='authenticated_read_active_test_categories') THEN
    EXECUTE $ddl$CREATE POLICY authenticated_read_active_test_categories ON public.test_categories FOR SELECT TO authenticated USING (is_active=true OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='admin'));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='test_session_questions' AND policyname='Users can read their own session questions') THEN
    EXECUTE $ddl$CREATE POLICY "Users can read their own session questions" ON public.test_session_questions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.test_sessions ts WHERE ts.id=test_session_questions.session_id AND ts.user_id=auth.uid()));$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='test_sessions' AND policyname='Users can view own sessions') THEN
    EXECUTE $ddl$CREATE POLICY "Users can view own sessions" ON public.test_sessions FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='test_sessions' AND policyname='Users can view own test sessions') THEN
    EXECUTE $ddl$CREATE POLICY "Users can view own test sessions" ON public.test_sessions FOR SELECT TO authenticated USING (user_id=auth.uid());$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='unlocked_tests' AND policyname='Kullanıcılar kendi açtığı testleri görebilir') THEN
    EXECUTE $ddl$CREATE POLICY "Kullanıcılar kendi açtığı testleri görebilir" ON public.unlocked_tests FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

DO $policy$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='unlocked_tests' AND policyname='Users can view own unlocked tests') THEN
    EXECUTE $ddl$CREATE POLICY "Users can view own unlocked tests" ON public.unlocked_tests FOR SELECT TO public USING (auth.uid()=user_id);$ddl$;
  END IF;
END $policy$;

-- Object privileges for legacy relations. RLS remains the row authority.
GRANT SELECT ON public.catalog_test_unlocks TO anon, authenticated;
GRANT SELECT ON public.current_catalog_test_unlocks TO authenticated;
GRANT SELECT ON public.duels TO authenticated;
GRANT SELECT ON public.duel_questions TO authenticated;
GRANT SELECT ON public.duel_answers TO authenticated;
GRANT SELECT ON public.rewarded_ad_sessions TO authenticated;
GRANT SELECT ON public.subject_notes TO anon, authenticated;
GRANT SELECT ON public.unlocked_tests TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.question_reports TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.exam_template_questions TO authenticated;
