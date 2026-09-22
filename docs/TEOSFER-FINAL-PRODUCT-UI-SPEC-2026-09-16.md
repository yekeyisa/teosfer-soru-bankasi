# TEOSFER Final Product UI Spec — 2026-09-16

This project snapshot applies the requested mobile-first product system while preserving existing server-authoritative business logic.

## Applied
- Brand tokens: `#C1A15D`, `#0F1117`, `#F8FAFC`, `#FFFFFF`, `#10B981`, `#64748B`.
- Geist typography.
- Mobile bottom navigation: Bugün / Keşfet / Düello / Profil.
- Tablet portrait icon rail, tablet landscape full sidebar, desktop full sidebar.
- Landing page redesigned with a disciplined gold/charcoal palette, demo CTA, three exam simulation cards, 15 canonical platform branches, duel showcase and three-step methodology.
- `/panel` remains the canonical Bugün dashboard; compatibility alias `/dashboard` redirects there.
- `/panel/kesfet` remains canonical Keşfet; `/kesfet` redirects there.
- `/panel/profil` remains canonical profile; `/profil` redirects there.
- Duel lobby uses the shared application shell while active duel screens stay focused/full-screen.
- Profile settings compacted and destructive account deletion remains under Settings > Security.
- Question presentation keeps systematic premise parsing; selected options use instant visual feedback and mobile action bars stay above the bottom navigation.
- Reusable `components/QuestionView.tsx` and `components/questions/QuestionOptions.tsx` added.
- Global Daily 10 + AI Coach free-access quota migrations and server authority were not changed.

## Important product safeguards preserved
- Active exam remains DKAB / DHBT / MBSTS.
- Landing simulations use supported exams only; unsupported AGS flow was not introduced.
- Duel rules remain server-authoritative: 10 questions, 25 seconds, +20 per correct, entry via lives/credits according to existing rules.
- No client-side Premium, credit, entitlement or unlock authority was added.
