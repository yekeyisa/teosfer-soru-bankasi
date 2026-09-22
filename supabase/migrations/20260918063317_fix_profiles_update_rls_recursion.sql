ALTER POLICY "Kullanıcılar sadece zararsız alanları güncelleyebilir"
ON public.profiles
USING ((SELECT auth.uid()) = id)
WITH CHECK ((SELECT auth.uid()) = id);
