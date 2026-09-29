REVOKE ALL ON FUNCTION public.find_or_create_duel_match() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_duel_match(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_duel_current_round(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_duel_answer(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_duel_match(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_duel_summary(uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.find_or_create_duel_match() TO service_role;
GRANT EXECUTE ON FUNCTION public.start_duel_match(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_duel_current_round(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_duel_answer(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_duel_match(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_duel_summary(uuid) TO service_role;
