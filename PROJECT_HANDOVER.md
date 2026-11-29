# PGNT ASIAN TOPUP — Project Handover Checkpoint

Last verified: 2026-11-29 (UTC, after APK artifact verification)

## Current working point
- Repository: `musafirpiruz/pgnt-asian-backend`
- Active PR: #255 — https://github.com/musafirpiruz/pgnt-asian-backend/pull/255
- PR title: `Use DT One destination amount limits and complete operator auto-verification`
- Head branch: `feature/local-currency-minimum-amount`
- Base branch: `feature/referral-links-no-manual-codes`
- Latest app/backend code commit: `f887b73371c53a8032270790369661f57a427692`.
- Latest workflow-only fix commit: `a37457f615a6267a86e7e68af7e278b44d6286de` (switch Android build JDK from 17 to 21 after confirmed Android Lint runtime crash).
- Latest PR head verified on 2026-11-29: `9b5e37a4b992ce8755a3177c013a3c1c9e3bb953`; latest functional code/workflow fix: `a37457f615a6267a86e7e68af7e278b44d6286de`.
- PR state at checkpoint: OPEN, DRAFT, UNMERGED. No merge/deploy/production action.
- Changed files at prior code checkpoint: 22; workflow and handover files have since been updated.
- Latest CI for code commit `f887b733...`: Backend Syntax Check SUCCESS; Backend Tests SUCCESS (398 passed / 0 failed); Dart Analyze SUCCESS.
- APK workflow run `46216347496` for `f887b733...` FAILED at `:firebase_core:lintVitalAnalyzeRelease`; Android Lint crashed with `NoSuchMethodError: java.util.List.removeLast()` under JDK 17. Dart analysis had passed; APK verification/upload were skipped.
- Targeted workflow fix committed as `a37457f...`: use Temurin JDK 21 for Android release lint compatibility.
- 🟢 New APK workflow run `46267347159` for `a37457f...` COMPLETED SUCCESS. All steps passed, including `Build release APK`, `Verify APK`, and `Upload APK`.
- 🟢 Artifact `pgnt-asian-topup-apk` exists (artifact ID `15312053972`, 25,206,427 bytes, SHA-256 `c497a2c76f0e9099e803ab214da394ba6f86ee6df2195dd48e6da6e521c64096`); retained until `2026-12-13T13:29:59Z`.
- 🟢 Flutter amount-input parity/build subtask is complete and verified at workflow level. This is a CI artifact, not a Play Store release or production deployment.
- Do not merge, deploy, run production database migrations, activate products/operators/countries, or perform live payments/top-ups/refunds without explicit approval.

## User's non-negotiable workflow
1. Continue the existing PGNT ASIAN TOPUP project. Never rebuild from scratch.
2. Work on one task at a time; finish and verify it before moving to another.
3. When a feature is implemented and verified, reflect it consistently across Backend, Admin Panel, and Flutter where each layer uses it. Do not leave one layer showing an obsolete or incomplete version.
4. Keep every code change committed to the active GitHub branch so it survives chat changes.
5. Before any new chat handoff, update this file with latest branch, commit SHA, CI state, completed work, pending work, and exact next step.
6. Never claim a test, migration, deployment, provider check, or production action succeeded without evidence.
7. Never request or print secrets. Do not ask the user to paste DT One credentials, ADMIN_API_KEY, Stripe secrets, or Firebase secrets into chat.
8. Preserve production safety: no activation, real DT One transaction, real Stripe charge, refund, production migration or deployment without explicit approval.
9. Report in Pashto. Use 🟢 complete, 🟡 partial, 🔴 failed.

## Confirmed scope
- Supported countries: Afghanistan (AF/AFG, AFN), Pakistan (PK/PAK, PKR), India (IN/IND, INR), Bangladesh (BD/BGD, BDT).
- Customer-facing services: Mobile Airtime and Internet/Data. Bundles are eligible only when DT One confirms a DATA benefit.
- Exclude eSIM, Television/DTH, utilities, PIN products, and voice/SMS-only bundles.
- Stripe remains the existing payment provider and EUR remains the customer payment currency. Do not duplicate or replace Stripe integration.
- Use the user's approved Excel RETAIL PRICE (EUR) as the catalog retail price source; do not silently recalculate or overwrite that price.
- The generic 75–3000 destination amount cap was removed. Product-specific fixed denomination or provider range, country currency, positive safe integer, and Stripe's EUR minimum must still be validated.

## Work committed in PR #255
- 🟢 Removed generic 75–3000 amount cap in `destination-amount-policy.js`; validates supported country currency and positive safe integer.
- 🟢 Existing fixed-product quote and checkout paths validate destination country/currency and exact catalog denomination.
- 🟢 Added `dtone-mobile-product.js` classification for Mobile/Airtime, Mobile/Data, and bundles only when a DATA benefit is confirmed.
- 🟢 Product discovery/import excludes eSIM, TV/utilities, PIN/payment, voice-only bundles, and other unsupported categories.
- 🟢 Added provider product identity/classification metadata to catalog schema and migration `029_dtone_mobile_product_metadata.sql`; migration registered but NOT run in production.
- 🟢 Product name/classification checks are integrated into sample and automatic verification; metadata persists for inactive catalog records.
- 🟢 Manual product import uses the same eligibility checks and stores provider metadata.
- 🟢 Batch preview includes product identity metadata in unchanged-record checks.
- 🟢 Separate operator-sync endpoint previews first, requires explicit confirmation to save discovered operators as INACTIVE, validates provider IDs and identity conflicts, rolls back on conflicts, and is idempotent.
- 🟢 Admin Panel has separate operator-sync controls; existing read-only discovery remains read-only.
- 🟢 Admin auto-verification can continue through all pages in batches up to 25, recording technical verification only; it does not activate products or create transactions.
- 🟢 Flutter `main.dart` no longer enforces the obsolete 10–3000 input limit; it accepts positive safe integers up to JavaScript's exact safe-integer ceiling, allows 16 digits, and leaves product denomination/range validation to the server.
- 🟢 Flutter now starts with the first suggested amount and resets to the first suggested amount for the selected country's currency instead of hard-coding 10.
- 🟢 Added a regression test proving Flutter amount input follows the backend positive safe-integer policy.
- 🟢 Updated the country-change regression test to assert the new country-specific suggested amount behavior.
- 🟢 Updated `.github/workflows/build-apk.yml` so APK validation runs on PRs targeting `feature/referral-links-no-manual-codes` as well as `main`.
- 🟢 Investigated failed APK workflow `46216347496`: exact failure was Android Lint in `firebase_core` throwing `NoSuchMethodError: java.util.List.removeLast()` under Java 17 (toolchain/runtime incompatibility, not a Dart analyzer failure).
- 🟢 Committed targeted build-toolchain fix `a37457f...` to use Temurin Java 21.
- 🟢 Retest workflow `46267347159` succeeded; APK file verification and artifact upload succeeded, and artifact presence was independently confirmed.
- 🟢 Latest Backend Syntax Check passed at `f887b733...`.
- 🟢 Latest Backend Tests passed: 398 passed / 0 failed at `f887b733...`.
- 🟢 Dart Analyze passed at `f887b733...`.
- 🟢 Android release APK built and uploaded successfully under workflow run `46267347159`; artifact verified. Flutter build task complete (CI only; not Play Store release).
- 🟢 PR remains open, draft, unmerged. No deployment or production migration has been performed.

## International Call and Contacts audit (2026-11-29)
- 🟢 Located the earlier UI implementation in PR #250: https://github.com/musafirpiruz/pgnt-asian-backend/pull/250, branch `ui/redesign-pgnt-maroon-white`, head `eda84ed1aa9d6921b319a4ef6c05fd805d315b82`.
- 🟢 PR #250 adds a Call bottom-navigation destination, international phone-number input, read-only device Contacts access, Contacts picker on the Top-Up phone field, and translations for all six app languages.
- 🟢 The earlier call action is explicitly a native phone-dialer handoff using `tel:` and `url_launcher`; the PR says this is NOT in-app VoIP. It does not debit the PGNT Wallet or calculate per-minute prices.
- 🟢 Device contacts are read-only and loaded only after permission is requested; no contact upload or editing/deletion is implemented in that PR.
- 🔴 PR #250 is OPEN and UNMERGED. Its Call/Contacts UI is not present in the current PR #255 `main.dart` or the APK built from PR #255. Current PR #255 `main.dart` has no Call/Contacts screen or `flutter_contacts` dependency.
- 🔴 Current Admin Panel and backend do not expose a call-rate, call-provider, call-session, call-duration billing, or call-wallet debit feature. The current repository search only found phone-auth references, not a telephony provider integration.
- 🟡 Therefore the missing Call tab in the APK is explained by the branch mismatch: the UI was developed separately in PR #250 and was not merged/ported into the active PR #255 branch. Do not describe a paid in-app international calling service as already implemented.

## Important incomplete items / risks
- 🟡 DT One live operator/catalog preview has not been verified using the configured environment. The new operator sync endpoint has not been exercised against live read-only DT One responses.
- 🟡 Confirm actual DT One service/subservice identifiers and benefit shapes from read-only provider responses before claiming catalog coverage.
- 🟡 Ranged products are NOT customer-ready end-to-end. Current branch can discover ranged candidates and save verified ranged capability metadata as INACTIVE through an admin import endpoint. The customer `/api/pricing/quote` and `/api/payments/checkout` paths still use the fixed-denomination catalog; the Flutter app has no ranged-product selection/min/max/increment flow, and the Admin Panel does not yet provide a complete ranged-product workflow. Do not claim ranged top-ups are active or ready.
- 🟡 The range capability parser and admin metadata import do not yet establish safe customer pricing, Stripe checkout, DT One fulfillment/confirmation, failure reconciliation, or app UI for ranged amounts.
- 🟡 The Excel workbook's 1,960 rows still need comparison against provider catalog by product ID, product name, country, operator, service/subservice, product type, destination currency/amount, and RETAIL PRICE (EUR). Exclude non-mobile products and bundles without confirmed DATA benefit.
- 🟡 Stripe EUR minimum, fixed denomination and any range limits must remain enforced on the actual server quote/checkout path.
- 🟡 No live DT One preview, production migration, product/operator/country activation, production deployment, real payment/top-up/refund, or app release has been completed.

## Exact next step
1. APK workflow and artifact verification are complete; do not repeat or rebuild unless a later code change requires it.
2. First restore/port the already-designed Call and Contacts UI from PR #250 into the current active PR #255 branch, adapting it to the latest `main.dart` rather than replacing the file or merging unrelated old changes. Preserve the current four-tab navigation, support placement, translations, Top-Up contact picker, read-only contacts permission, and native `tel:` handoff unless the earlier user-approved specification in project history explicitly says otherwise. Add regression tests and build the APK after the port.
3. Be precise about scope: PR #250 only implemented native carrier dialer handoff, not VoIP or paid in-app calls. Before any paid call service is designed, recover the user's earlier detailed specification from project conversation/history and verify whether a telephony provider was previously selected. Do not invent a provider or claim wallet-per-minute billing exists.
4. After the Call/Contacts restoration is complete and verified, return to the pending read-only DT One operator preview for AFG, PAK, IND, and BGD. No authenticated Admin Panel session is available through current GitHub tools; ask for non-secret preview JSON if needed. Do not call operator sync/import confirmation at this stage.
5. Then inspect DT One service/subservice identifiers and DATA benefit shapes, compare coverage against approved Excel data, and scope ranged products end-to-end. Keep products inactive until verified.
6. Keep PR #255 open and draft. Ask before merge, production migration, deployment, or product/operator/country activation.

## New-chat instruction
Start from this checkpoint and latest live PR #255 head. APK CI and artifact verification are complete; do not repeat them. Continue with the read-only DT One operator preview for AFG, PAK, IND, and BGD. If no authenticated Admin Panel session is available, request the user's non-secret preview JSON output. Do not perform sync/import, activation, merge, migration, or deployment without explicit approval.
