# TEOSFER Premium Value Strategy — Pass 3

Date: 2026-09-15
Baseline: `9e21e2a` + Commerce P0 Pass 1 + Pass 2

## Approved launch catalog

- Monthly Premium: `199.90 TRY`, 1 month
- Annual Premium: `1599.90 TRY`, 12 months
- Monthly Premium credit allowance: `150 credits / membership month`
- Credit-package Premium bonus: `15%`
- Annual plan is the featured value plan; its effective monthly cost is calculated from the live catalog instead of hard-coded UI copy.

## Revenue protection

Annual Premium does not front-load 1,800 credits. The server releases 150 credits when each membership month becomes due. The grant ledger is idempotent on `(subscription_id, period_index)`, so refreshes, retries, concurrent sync calls, and reconnects cannot pay the same month twice.

Existing web Premium subscriptions are backfilled with a period-0 marker without adding credits, because the legacy settlement path already paid their first monthly bonus.

Premium benefit values are snapshotted onto `premium_subscriptions` at settlement. Later catalog edits therefore do not silently rewrite the benefits already sold to an existing web subscriber.

## User experience

- Annual plan is highlighted as `En avantajlı`.
- Total annual charge remains explicit.
- UI also shows the annual monthly-equivalent cost and the calculated saving versus the active one-month plan.
- Both plans continue to show the real server-catalog credit allowance and package bonus.
- Premium continues to coexist with the credit economy; it does not make every catalog item free.

## Server flow

`POST /api/premium/sync` now:

1. authenticates the Supabase user;
2. calls service-role-only `grant_due_premium_credits(user_id)`;
3. refreshes the central Premium cache with `refresh_user_premium(user_id)`;
4. returns only server-derived grant/status information.

## Scope boundary

This pass implements the agreed Iyzico/web annual-plan economics and monthly credit accrual. RevenueCat product IDs are intentionally not invented. Mobile product-to-plan benefit mapping remains an explicit configuration step once the real Google Play / RevenueCat product IDs are available.
