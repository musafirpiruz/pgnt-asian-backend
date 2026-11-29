# PGNT ASIAN TOPUP — Project Handover Checkpoint

Last verified: 2026-11-29 (UTC, after Call/Contacts audit and read-only SIP provider due diligence)

## Current working point
- Repository: `musafirpiruz/pgnt-asian-backend`
- Active PR: #255 — https://github.com/musafirpiruz/pgnt-asian-backend/pull/255
- PR title: `Use DT One destination amount limits and complete operator auto-verification`
- Head branch: `feature/local-currency-minimum-amount`
- Base branch: `feature/referral-links-no-manual-codes`
- Latest app/backend code commit: `f887b73371c53a8032270790369661f57a427692`.
- Latest workflow-only fix commit: `a37457f615a6267a86e7e68af7e278b44d6286de` (switch Android build JDK from 17 to 21 after confirmed Android Lint runtime crash).
- Latest PR head verified on 2026-11-29: `a4a6ed191f1d1275db00ab5b16294878f049f20f`; this supersedes the earlier `9b5e37a...` checkpoint.
- PR state at checkpoint: OPEN, DRAFT, UNMERGED; GitHub reports mergeable. No merge/deploy/production action.
- Latest CI on current PR head `a4a6ed1...`: Backend Tests SUCCESS; Backend Syntax Check SUCCESS; Android APK workflow SUCCESS including Dart Analyze, APK build, verification, and upload. Workflow runs: `46312444193`, `46312444189`, `46312444221`.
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

## International Calling Provider due diligence (2026-11-29)
- 🟢 Read-only public-source review completed for SIPTraffic and MyVoipTraffic; no account was created, no credentials requested, no deposit made, and no test/live calls placed.
- 🟢 SIPTraffic public documentation confirms prepaid EUR/USD accounts, SIP server sip.siptraffic.com, username/password or fixed-IP authentication, Bronze/Silver/Gold route tiers, per-second billing, and access to account rate lists, invoices and CDRs. It says approved clients can make a few test calls before prepayment. Public docs reviewed: https://www.siptraffic.com/product/wholesale_voip and https://www.siptraffic.com/calling-rates/.
- 🟡 SIPTraffic is the more practical first candidate for a controlled technical evaluation because test calls are advertised before prepayment and the service offers route quality tiers. The public pages reviewed do not establish a specific minimum deposit, a documented customer-facing REST API/webhook for live call events, explicit reseller/white-label permission, or contractual support for this exact PGNT use case. Obtain written confirmation before choosing it.
- 🟢 MyVoipTraffic public docs confirm wholesale SIP termination, EUR/USD prepaid accounts, SIP, real-time CDR/account portal, 1/1 billing and minimum top-up EUR/USD 300. Signup page says only businesses or registered organizations may apply and requires company registration documents. Public docs: https://www.myvoiptraffic.com/about and https://www.myvoiptraffic.com/signup.
- 🟡 MyVoipTraffic appears less suitable for an initial low-risk PGNT pilot because of the EUR 300 minimum top-up and business-document requirement, despite the published CDR portal and per-second billing.
- 🟡 SIPTraffic published rate table dated 2026-11-03 includes the four target countries and mobile operator rows. Displayed general EUR/min values include Afghanistan mobile AWCC 0.1076, Etisalat 0.1205, MTN 0.1038, Roshan 0.1200; Pakistan mobile Jazz 0.0389, Telenor 0.0489, Ufone 0.0519, Zong 0.0389; India mobile Airtel 0.0215, BSNL 0.0190, Jio 0.0215, Vodafone Idea 0.0215; Bangladesh mobile Banglalink 0.0170, Grameenphone 0.0108, Robi 0.0109. Route tier affects prices; these are published tariff figures only, not verified call quality or PGNT selling prices.
- 🟡 SIPTraffic Silver and Gold pages also show distinct route-specific rates; do not select a route solely by cheapest price. A/B test call quality, answer-seizure ratio, post-dial delay, CLI presentation, ASR, PDD, CDR timing, rounding and actual billed seconds for each mobile network.
- 🔴 No provider is approved or integrated yet. A wholesale SIP trunk is not by itself a complete mobile-app calling service. PGNT still needs a controlled SIP/softswitch or media gateway, authenticated call-session API, real-time duration/credit enforcement, signed/validated CDR reconciliation, fraud/abuse controls, emergency/special-number blocking, and customer support/reconciliation workflows.
- 🔴 Do not place SIP credentials in Flutter. Keep credentials server-side in protected secret storage; do not ask the user to paste secrets into chat.
- 🔴 No provider account, provider contract, production code, rate settings, wallet financial writes, real calls, deposits, or deployment have been created/performed.

## Updated exact next step
1. Keep PR #255 open and draft; no merge, deploy, migration, or activation.
2. Complete provider due diligence by confirming in writing with SIPTraffic: minimum deposit and refund/expiry terms; whether PGNT may resell/offer paid consumer calling; SIP trunk concurrency and CPS limits; live CDR/API access or supported integration method; real-time call termination capability or recommended softswitch; CLI/ANI rules; permitted traffic countries and compliance documents; and per-operator route quality/SLA for AFG, PAK, IND, BGD.
3. Do not pay or create a provider account until the user explicitly approves that step. Public information alone does not constitute provider approval.
4. After provider suitability is evidenced, design and implement one isolated server-side call-session/billing milestone on the existing project branch; do not enable customer calls or wallet deductions until idempotency, atomic reservation/debit, CDR reconciliation, and test coverage pass.
5. Restore/port the existing Call/Contacts UI from PR #250 only after aligning it with the approved paid-calling architecture; preserve local read-only contacts. Do not merge PR #250 wholesale.
6. After the call milestone is verified, continue with read-only DT One operator preview for AFG, PAK, IND, BGD, then Excel/provider catalog comparison and ranged products.

## New-chat instruction
Start from the latest live PR #255 head a4a6ed191f1d1275db00ab5b16294878f049f20f. Current-head CI is green. Call/Contacts code audit and public SIP provider due diligence are complete, but no provider is approved or integrated. Continue with written SIPTraffic suitability confirmation; do not create accounts, pay deposits, request secrets, make calls, or deploy without explicit user approval. Keep PR #255 open and draft.

## 2026-11-30 continuity and provider-license audit
- 🟢 Re-read the exact current PR #255 head `267aa78265b43c2706542a3042385f14316d664b`; it is still the branch head. The earlier handover's instruction to start from `a4a6ed1...` is stale and must not be used as the current branch pointer.
- 🟢 Re-verified current-head GitHub checks: Backend Syntax, Backend Tests, and Android APK workflow all completed successfully on `267aa782...` (workflow runs `46318034018`, `46318034038`, `46318034007`). This does not imply production deployment or Play Store release.
- 🟢 Re-checked production schema read-only: migration ledger still ends at `016_payment_currency_settings`; country registry/operator/mapping/approval/audit/progress tables are absent; `product_catalog` still lacks migration 029 metadata columns. No database writes were made.
- 🟢 Confirmed the 9 existing catalog rows group into AF ATOMA (5), AF Etisalat (1), AF Roshan (1), IN Airtel (1), PK Jazz (1); BD has no catalog rows. The 023 bootstrap's derived operator keys for these names are distinct. This is a read-only preflight observation, not proof that the full migration sequence is safe to execute.
- 🟢 Recovered the user's binding calling requirements from prior project conversation: real in-app paid international calls (not native dialer only); mobile numbers only for AF/PK/IN/BD; show country/operator per-minute price before call; wallet billing by actual call duration; safely terminate at insufficient balance; call history, duration, price and receipt; admin rate/profit controls; My Contacts stays local and is never uploaded without permission.
- 🔴 IMPORTANT SIPTraffic licensing blocker: its currently published Dellmont Licence Agreement describes the software license as personal, non-commercial, non-sublicensable and non-assignable (Article 2.1), prohibits acting as intermediary/provider or granting third-party rights (Article 2.2), and requires written consent and further commercial terms for exceptions (Article 3.4). Its Fair Use Policy also treats resupplying SIPTraffic service without consent so others can access it as fraudulent use (Article 13.12). Source: https://www.siptraffic.com/licenceagreement (reviewed 2026-11-30). Therefore SIPTraffic is NOT approved for PGNT paid consumer calling; do not integrate it, resell it, create an account, or pay it unless Dellmont first gives explicit written authorization covering this exact PGNT business model and API/service use.
- 🟡 Provider due diligence must now seek a provider contract/API explicitly permitting consumer-facing resale/white-label/in-app paid calling, server-side call control/termination, real-time balance enforcement or reliable CDRs, and AFG/PAK/IND/BDG mobile termination. Public SIP termination rates alone are insufficient.
- 🟡 No telephony provider is selected or approved. Do not treat earlier assistant preference for SIPTraffic as user approval.
- 🟢 No source code, application UI, production database, wallet ledger, provider account, payment, call, or deployment was changed/performed during this audit.
- Current exact PR #255 branch head remains `267aa78265b43c2706542a3042385f14316d664b`; PR #255 remains open/draft/unmerged. Preserve it. Do not merge, deploy, run migrations, activate products, or create provider accounts without the relevant explicit approval.


## 2026-11-30 — Master workbook and Admin Panel priority override
This section supersedes earlier "Exact next step" instructions in this file that prioritize Call/Contacts or telephony work.

- 🟢 Latest user instruction: postpone the International Calling feature until the FINAL project phase. Current work must focus on matching the app/backend/catalog/Admin Panel to the user's uploaded master workbook, verifying network product rates, then completing the Admin Panel.
- 🟢 Exact user-provided source file reopened and audited: `PGNT_ASIAN_TOPUP_MASTER_CATALOG_ALL_COUNTRIES-1.xlsx`. Full audit and rules are in `docs/MASTER_CATALOG_ALIGNMENT_2026-11-30.md`.
- 🟢 Workbook has 1,960 product rows, 1,960 unique IDs, zero duplicate IDs, zero missing wholesale EUR and zero missing retail EUR. The workbook has 1,929 fixed-value recharge, 14 ranged-value recharge, 14 fixed-value PIN purchase and 3 ranged-value payment rows.
- 🟢 Workbook inventory by country: AF 542; BD 488 (485 Mobile, 3 eSIM); IN 147 (120 Mobile, 20 Utilities/TV, 7 eSIM); PK 783 (779 Mobile, 4 eSIM). These are source-file counts, not live provider verification.
- 🟡 Exact operator names in workbook differ from app-facing requested roster: workbook includes Salaam AF, Teletalk BD, BSNL India and excludes MTN Afghanistan and Vi India; it also has postpaid variants, eSIM and TV entries. Do not silently map/rename/add missing operators. Compare against DT One's actual operator IDs and keep unresolved mappings for review.
- 🟡 Workbook product rules: Mobile/Airtime candidates; Mobile/Data candidates; Mobile/Bundle only when DT One confirms DATA benefit; ranged recharge separate; ranged payment/postpaid separate review; exclude PIN/eSIM and Utilities/Television. Never restore the removed global 75–3000 amount cap.
- 🟢 Added `docs/MASTER_CATALOG_ALIGNMENT_2026-11-30.md` to this branch. Commit: `33c093198f0be57c1f2acdd79444bfc0f20bded5`.
- 🟢 Found a concrete Admin Panel runtime defect in `admin-panel.html`: JavaScript registered click handlers on `loadQueue` and `loadPricing`, but those DOM buttons were missing, so the script could throw before the dashboard finished initializing. Added the missing buttons and a regression test.
- 🟢 Admin fix commit: `e032ef67efabffb4d6bb89c8df1f7fa687497366`; regression-test commit: `cb28ecfa7c46f377fc1a12df7dbac47a52edb789`.
- 🟡 CI for the latest HTML/test commits has not yet been observed; the GitHub workflow-run lookup returned no PR-triggered runs for the docs-only/test+HTML commits. Do not claim the fix is CI-verified yet.
- 🟡 Admin Panel still needs further completion. Current simple `/admin` includes authentication, support tickets, order review and Stripe/DT One checks, country pricing readout, product diagnostics, wallet preflight, referral link creation/report and network catalog verification UI. It does not yet provide full editable per-country and per-operator pricing controls in the simple dashboard, a refund workflow, or complete workbook-to-live-DT One reconciliation. Wallet financial writes remain deliberately disabled until ledger safeguards are completed.
- 🔴 Live DT One verification of all workbook products and all supported networks has NOT been performed in this audit. Workbook wholesale/retail EUR fields are source values, not confirmation of current live DT One prices.
- 🟢 No production DB writes, migrations, price updates, product activation, payments, refunds, Stripe changes, DT One transactions or deployment were performed.
- 🟢 International Calling is deferred to the final project phase.

### Current branch and PR checkpoint
- PR #255 remains OPEN, DRAFT, UNMERGED; no merge or deployment.
- Current PR head: `cb28ecfa7c46f377fc1a12df7dbac47a52edb789`.
- Branch: `feature/local-currency-minimum-amount`.
- Base: `feature/referral-links-no-manual-codes`.
- New workbook audit document: `docs/MASTER_CATALOG_ALIGNMENT_2026-11-30.md`.
- Admin panel fix: `admin-panel.html` plus regression test `tests/admin-panel.test.js`.

### Next steps (one task at a time)
1. Run and verify the backend test suite against the current head; fix any failure before proceeding.
2. Use the authenticated, read-only DT One Admin discovery to compare workbook product IDs and all four countries' actual provider operator/product details. No import confirmation or activation yet. If the current hosted environment cannot perform authenticated discovery through available tooling, record that limitation without asking for or exposing secrets.
3. Build a deterministic workbook-vs-provider discrepancy report (missing IDs, changed operator/product identity, service/subservice/type, destination currency/amount/range, wholesale EUR and retail EUR). Keep all uncertain records in manual review.
4. Complete the simple Admin Panel one section at a time: first editable country/operator pricing with validation and audit; then safe refund review workflow; then catalog/workbook reconciliation controls. Keep Support Admin limited to support permissions. Keep wallet financial actions disabled until the ledger safety design is implemented and tested.
5. Only after code/tests and user review, separately plan production migrations and deployment. Never activate products or change live prices without explicit approval.
