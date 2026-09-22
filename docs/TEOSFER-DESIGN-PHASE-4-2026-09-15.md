# TEOSFER — Design Phase 4 — Profile / Premium / Credit / Settings

Date: 2026-09-15
Base checkpoint: `d8d5836`

## Scope

This phase completes the student-account experience without changing the core payment settlement, credit ledger, entitlement authority, or database schema.

### Profile

- Keeps exam preference, study targets, statistics, Premium, credit, settings, and logout in the Profile hub.
- Premium now opens the in-panel Premium center (`/panel/premium`).
- Credit continues to open the credit market (`/panel/market`).
- The generic account badge says `Hesap aktif` rather than implying e-mail verification that the UI has not checked.

### Premium

- Adds `/panel/premium` as the student-facing Premium status and plan summary screen.
- Shows the current profile Premium state for presentation only.
- Loads active Premium plan price/bonus information from `premium_plans`; values are not hardcoded into the UI.
- Keeps purchase initiation on the existing `/marketing/premium` commerce surface and existing `/api/premium/checkout` server route.
- Marketing Premium now supports more than one active plan and submits only the selected `planId` to the existing server endpoint.
- Removes UI promises that are not represented by the current plan data model.
- Explicitly states that Premium does not make the credit catalog free.

### Credit

- Reworks `/panel/market` into the account design system while preserving the existing package catalog and `/api/checkout` purchase flow.
- Shows server/profile balance separately from purchase controls.
- Keeps Premium package bonus presentation tied to the active subscription/plan data already used by the project.
- Uses `window.location.assign(...)` for payment-provider navigation.
- Mobile header credit shortcut now goes directly to `/panel/market`.

### Settings

- Reworks `/panel/ayarlar` into account information, appearance, security, quick account shortcuts, and logout sections.
- Keeps profile-name update and Supabase password-reset behavior unchanged.
- Adds shortcuts back to exam preference and Premium status.

## Security boundary

This is a UI/product phase. It does **not** make client-side Premium or credit state authoritative.

Not changed in this phase:

- Iyzico callback settlement logic
- credit ledger / transactional spend-add authority
- Premium/entitlement database write permissions
- RevenueCat / Google Play integration
- webhook signature verification or idempotency
- provider entitlement merge logic
- server-side feature gating

Those remain part of the separate commerce/Premium authorization P0 review.

## Files

- `app/panel/profil/page.tsx`
- `app/panel/premium/page.tsx` (new)
- `app/panel/market/page.tsx`
- `app/panel/ayarlar/page.tsx`
- `app/marketing/premium/page.tsx`
- `components/panel/MobileTopBar.tsx`
- `components/panel/PanelHeader.tsx`
- `docs/TEOSFER-DESIGN-PHASE-4-2026-09-15.md` (new)
