# TEOSFER local braces hardening

This is an explicit local fork, not an official upstream release.

Upstream: `braces` 3.0.3, MIT, https://github.com/micromatch/braces/tree/3.0.3
Advisory: GHSA-vfj7-8cjw-p6xm / CVE-2026-93687.
`upstream.cjs` bundles the upstream index and six lib modules without semantic changes; `fill-range` remains a dependency. Original copyright and license are retained in LICENSE.

`index.cjs` guards all public entry points before recursive processing:

- Strings: at most 65,536 characters and 64 opening delimiters (`{`, `(`, `[`), counted conservatively even when quoted or escaped. Closing delimiters do not reduce this count, preventing escape/mismatch bypasses.
- Supplied ASTs: iterative child traversal, at most depth 64 and 131,072 nodes. Repeated or cyclic child nodes are rejected.
- Caller options cannot raise these limits. Rejected input throws a RangeError with code `TEOSFER_BRACES_LIMIT`.
- Only guarded entry points and package metadata are exported.

Normal project glob patterns retain upstream behavior. Extremely complex trusted patterns may now be rejected intentionally. Test with `npm run verify:braces-hardening`.

The root package uses a direct local `braces` dependency and `overrides.braces: "$braces"` so micromatch/chokidar and both Tailwind/Next ESLint chains use this fork. The vendor folder must be present before `npm ci` and included in source control/deployment.

An audit result of zero means npm does not report advisories for the installed dependency set. npm does not independently certify a local fork; regression and adversarial tests are essential evidence here. Keep this mitigation visible and replace it with an official fixed upstream version when one is available, after compatibility tests.

No Tailwind major upgrade, lint rule removal, or UI/business-logic change is part of this fix.
