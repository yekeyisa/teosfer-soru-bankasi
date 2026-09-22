# TEOSFER — Global Daily Free Access Model

## Product rule

Daily free access is account-scoped, not exam-scoped.

For each Europe/Istanbul calendar day, one authenticated user receives:

- one **Günlük 10** set of 10 free questions,
- one **AI Koç** free set of 10 questions.

Changing the active exam between DKAB, DHBT and MBSTS during the same day must not create another free set, reset progress, or grant a second free allowance.

## Daily exam scope

The first free feature opened on a day establishes the account's daily exam scope. Both Günlük 10 and AI Koç use that same scope for the rest of the Istanbul day. The next Istanbul day can establish a new scope from the user's then-active exam preference.

This gives the student a predictable experience while preventing exam switching from multiplying the daily free allowance.

## Server authority

The rule is enforced server-side through persisted user+day records:

- `daily_free_access_scopes`
- `daily_10_sets`
- `daily_plan_day_bindings`

Client state, selected tabs, profile switching and query parameters are not authorization sources.

The legacy exam-scoped AI plan RPCs are no longer executable by `authenticated`; the client uses the global wrappers instead.

## Question UX

Question presentation should optimize reading rather than visually fragment every clause:

- one calm reading surface,
- compact Roman-numeral premises inside the same surface,
- the actual question stem separated with a subtle amber emphasis,
- answer options below as large tap targets,
- no accidental splitting of words beginning with Roman-numeral letters,
- malformed final numbered interrogatives are presented as the question stem when safely detectable.

## Saving UX

Test-session answer selection is optimistic: the selected option is visible immediately and the server save continues in the background. Final completion still waits for pending writes, so the database remains authoritative.

AI Koç immediate correctness feedback still requires a server response because correct answers are intentionally not exposed to the client before verification.
