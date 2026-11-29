# PGNT ASIAN TOPUP — Project Handover Checkpoint

Last verified: 2026-11-29 (UTC)

## Current working point
- Repository: `musafirpiruz/pgnt-asian-backend`
- Active PR: #255 — https://github.com/musafirpiruz/pgnt-asian-backend/pull/255
- Head branch: `feature/local-currency-minimum-amount`
- Base branch: `feature/referral-links-no-manual-codes`
- Verified head commit at checkpoint: `7f253c7a065cdbb07ef4f24f084501475dce300f`
- PR state: OPEN, DRAFT, UNMERGED; mergeable at last check.
- Changed files at last check: 19.
- Do not merge, deploy, run database migrations, activate products/operators/countries, or perform live payments/top-ups/refunds without the user's explicit permission.

## User's non-negotiable workflow
1. Continue the existing PGNT ASIAN TOPUP project. Never rebuild from scratch.
2. Work on one task at a time; finish and verify it before moving to another.
3. Keep every code change committed to the active GitHub branch so it survives chat changes.
4. Before any new chat handoff, update this file with the latest branch, commit SHA, test state, completed work, pending work, and exact next step.
5. Never claim a test, migration, deployment, provider check, or production action succeeded without evidence.
6. No secrets should be requested or printed.
7. Preserve existing production safety: no activation, no real DT One transaction, no real Stripe charge, no refund, no production migration or deployment without explicit approval.
8. Report in Pashto. Use 🟢 complete, 🟡 partial, 🔴 failed.

## Confirmed scope
- Supported countries: Afghanistan (AF/AFG, AFN), Pakistan (PK/PAK, PKR), India (IN/IND, INR), Bangladesh (BD/BGD, BDT).
- Customer-facing services: Mobile Airtime and Internet/Data. Bundles are eligible only when DT One confirms a DATA benefit.
- Exclude eSIM, Television/DTH, utilities, PIN products, and voice/SMS-only bundles.
- Stripe remains the existing payment provider and EUR remains the customer payment currency. This PR must not duplicate or replace Stripe integration.
- Use the user's approved Excel RETAIL PRICE (EUR) as the catalog retail price source; do not silently recalculate or overwrite that price.
- The user approved removing the generic 75–3000 destination amount cap. Provider product denomination/range and Stripe's EUR minimum must still be validated separately.

## Work committed in PR #255
- 🟢 Removed the generic 75–3000 amount cap in `destination-amount-policy.js`; validates supported country currency and positive safe integer.
- 🟢 Existing checkout and pricing quote paths continue validating destination country/currency; fixed catalog amount is checked against the catalog product.
- 🟢 Added `dtone-mobile-product.js` to classify Mobile/Airtime, Mobile/Data, and bundles with a confirmed DATA benefit.
- 🟢 Catalog discovery/import excludes eSIM, TV/utilities, PIN/payment, voice-only bundles, and other unsupported service categories.
- 🟢 Added provider product name, description, service/subservice IDs and names, product type, customer category, tags, and benefit types to catalog schema/migration.
- 🟢 Product name and classification are checked during sample and automatic verification; metadata is persisted for inactive catalog records.
- 🟢 Existing inactive records can be metadata-enriched only after explicit admin import confirmation; conflicts are rejected.
- 🟢 Manual product import uses the same mobile product eligibility checks and saves provider metadata.
- 🟢 Batch preview includes product identity metadata in its unchanged-record checks.
- 🟢 Added a separate admin operator-sync endpoint with preview-first and explicit confirmation; it stores all complete DT One-discovered operators with provider IDs as INACTIVE, with country/key/provider-ID collision checks, transaction rollback on conflict, and idempotent repeat behavior.
- 🟢 Added a separate admin checkbox/button for saving discovered networks as INACTIVE; the existing read-only discovery button remains read-only.
- 🟢 Added migration `029_dtone_mobile_product_metadata.sql`; registered in `migrate.js`. It has NOT been run against production.
- 🟢 Admin auto-verification UI can continue in batches up to 25 until all pages are processed, checking that no activation or transaction occurs.
- 🟢 Latest CI at commit `7f253c7a065cdbb07ef4f24f084501475dce300f`: Backend Syntax Check SUCCESS; Backend Tests SUCCESS, 397 passed / 0 failed.
- 🟢 PR remains open, draft, unmerged. No deployment or database migration was performed.

## Important incomplete items / known limits
- 🟡 Provider live catalog/operator completeness has NOT been confirmed against DT One credentials/environment in this checkpoint.
- 🟡 `/api/admin/dtone/operators` currently performs read-only pagination (up to 20 pages × 100) and reports truncation. It does not persist every discovered DT One operator into `country_operators`; current canonical operator rows are generally created from imported product mappings.
- 🟡 The standard catalog import currently accepts FIXED_VALUE_RECHARGE only. RANGED_VALUE_RECHARGE is visible in discovery but excluded from the fixed-denomination catalog pending a safe range-aware catalog/import/checkout implementation. Do not imply ranged products are ready for customers.
- 🟡 The Excel workbook's 1,960 rows must be compared with provider catalog data by product ID, name, country, operator, service/subservice, destination currency/amount, and RETAIL PRICE (EUR). Do not assume all rows are eligible; exclude non-mobile products and voice/SMS-only bundles.
- 🟡 Confirm DT One service/subservice identifiers and benefit shapes against actual read-only provider responses before relying on fixed numeric IDs or marking provider coverage complete.
- 🟡 Stripe EUR minimum charge, product price floor, exact fixed denomination and any range limits must be checked in the real quote/checkout path; removing 75–3000 does not mean arbitrary amounts can be sent to DT One.
- 🟡 No end-to-end provider sandbox test, production test, migration execution, product activation, operator activation, or app release has been completed by this checkpoint.

## Exact next step
1. Re-fetch PR #255 and confirm the current head SHA before editing.
2. Operator sync route/UI and focused regression tests are now implemented; latest CI is green at 397 tests. Re-fetch current PR head before continuing.
3. Next, validate the operator-sync preview against DT One's configured read-only API (if accessible) for all four countries; inspect completeness, provider IDs, normalized names and any collision response. Do not confirm-import or activate until the user explicitly approves the actual import.
4. Verify DT One service/subservice identifiers and benefit shapes from read-only provider responses. If IDs/shapes differ, adjust classifier and tests before catalog sync.
5. After that, implement and test range-aware products as a separate scoped task if still needed; do not mix it into the fixed-product flow.
6. Keep PR #255 open and draft. Ask before merge/deploy/migration/activation.

## New-chat instruction
Start from this checkpoint and the latest live GitHub PR #255 head—not from older summaries or an earlier commit. First inspect the current PR/head/CI, compare it with this checkpoint, and continue only the exact next step above. Do not redo completed work or reset/rebuild the project.
