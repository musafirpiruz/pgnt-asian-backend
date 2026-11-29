# PGNT ASIAN TOPUP — Master Catalog Alignment Audit
**Audit date:** 2026-11-30  
**Source of truth:** `PGNT_ASIAN_TOPUP_MASTER_CATALOG_ALL_COUNTRIES-1.xlsx` (user-provided workbook)  
**Repository:** `musafirpiruz/pgnt-asian-backend`  
**Purpose:** Align the existing app, backend catalog, pricing and Admin Panel to the user's master workbook without rebuilding the project or changing production.

## 1. Workbook integrity and exact totals

The workbook contains these sheets: `Operator_Summary`, `Service_Summary`, `All_Products`, `Duplicate_ID_Audit`, `Afghanistan`, `Pakistan`, `India`, and `Bangladesh`.

The `All_Products` sheet contains **1,960 product rows** and 19 columns. Audit results from the actual uploaded workbook:

| Check | Result |
|---|---:|
| Product rows | 1,960 |
| Unique product IDs | 1,960 |
| Duplicate product IDs | 0 |
| Missing product IDs | 0 |
| Missing wholesale EUR values | 0 |
| Missing retail EUR values | 0 |
| Product types: fixed-value recharge | 1,929 |
| Product types: ranged-value recharge | 14 |
| Product types: fixed-value PIN purchase | 14 |
| Product types: ranged-value payment | 3 |

These are workbook facts only. They do not prove that a product is currently available, correctly mapped, or priced the same in live DT One.

## 2. Workbook country and service inventory

| Country | Workbook rows | Mobile rows | Utilities rows | eSIM rows | Destination currency in main mobile catalog |
|---|---:|---:|---:|---:|---|
| Afghanistan | 542 | 542 | 0 | 0 | AFN |
| Bangladesh | 488 | 485 | 0 | 3 | BDT (485 mobile rows) |
| India | 147 | 120 | 20 | 7 | INR (120 mobile rows) |
| Pakistan | 783 | 779 | 0 | 4 | PKR (779 mobile rows) |
| **Total** | **1,960** | **1,926** | **20** | **14** | |

The 14 eSIM rows use USD destination values in the workbook. They are not local mobile airtime products. The 20 India Utilities/Television rows are not mobile recharge. The 3 Pakistan ranged-value-payment rows are postpaid payment products and must remain a separate review class; do not silently treat them as ordinary prepaid top-ups.

## 3. Workbook operator inventory (do not silently rename or add networks)

| Country | Exact operator names in workbook | Rows |
|---|---|---:|
| Afghanistan | ATOMA Afghanistan; Afghan Wireless Afghanistan; Etisalat Afghanistan; Roshan Afghanistan; Salaam Afghanistan | 542 |
| Bangladesh | Airtel Bangladesh; Banglalink Bangladesh; GrameenPhone Bangladesh; Robi Bangladesh; Teletalk Bangladesh; eSIM Bangladesh | 488 |
| India | Airtel India; BSNL India; Reliance Jio India; DTH Airtel; DTH Dish TV; DTH Sun Direct; DTH Tata-Sky; DTH Videocon; eSIM India | 147 |
| Pakistan | Jazz Pakistan; Jazz Pakistan Postpaid; Telenor Pakistan; Telenor Pakistan Postpaid; Ufone Pakistan; Ufone Pakistan Postpaid; Zong Pakistan; eSIM Pakistan | 783 |

The workbook operator inventory is not identical to the previously requested app-facing network roster. In particular, the workbook does not list MTN Afghanistan or Vi India; it includes Salaam Afghanistan, Teletalk Bangladesh, BSNL India, separate postpaid entries and excluded eSIM/TV rows. Keep exact source identities in the audit and require DT One identity verification before mapping aliases or presenting a network as available. Do not fabricate workbook prices for absent operators.

## 4. Product classification and inclusion rules

- **Candidate mobile airtime:** workbook rows with `SERVICE=Mobile`, `SUBSERVICE=Airtime`, and a supported recharge product type. Verify exact DT One product ID, operator identity, country, destination currency, amount/range, wholesale EUR and retail EUR before catalog import.
- **Mobile data:** `SERVICE=Mobile`, `SUBSERVICE=Data`; verify exact DT One product identity and benefit before import.
- **Bundles:** keep in review until DT One confirms a DATA benefit. A label containing “Bundle” alone is not sufficient.
- **Ranged recharge:** keep separate from fixed denominations and enforce only the exact provider min/max/increment and supported destination currency. Do not apply a PGNT-wide 75–3000 cap; the user's later decision removed that global cap.
- **Ranged payment/postpaid:** separate review class; do not classify as prepaid airtime without an explicit product-policy decision and provider verification.
- **PIN/eSIM, Utilities/Television:** exclude from the current PGNT mobile airtime/data catalog.
- **Activation:** every newly imported or unverified product remains disabled. This audit does not authorize activation.

## 5. Pricing source and validation rules

The workbook supplies these separate source fields: destination currency and amount, wholesale price (EUR), retail price (EUR), retail profit (EUR), wholesale rate, retail margin, discount, retail rate and wholesale fee (EUR).

Implementation must preserve the source wholesale and retail EUR values as separate amounts. Do not overwrite the workbook's retail price with a calculated guess, and do not infer provider FX from the displayed wholesale/retail rates. Before a product is customer-visible, validate:
1. DT One product ID and live product identity match the workbook row.
2. Country, operator, service, subservice, product type and destination currency match.
3. Fixed denomination or provider ranged limits/increment match exactly.
4. Live DT One wholesale EUR is compared with workbook wholesale EUR.
5. Workbook retail EUR is preserved as the approved customer retail source.
6. App fee and estimated Stripe fee are applied using the existing server-side EUR pricing logic; Stripe fee remains an estimate until actual account/method fee is known.
7. Any mismatch is sent to manual review; never auto-correct a source price or activate the row.

## 6. Existing system safety checkpoint

- Continue the existing Flutter + Node/Express + PostgreSQL + Stripe + DT One project. No rebuild.
- PR #255 remains open/draft/unmerged; do not merge or deploy as part of this audit.
- Production catalog previously inspected read-only contains only 9 rows (AF ATOMA 5, AF Etisalat 1, AF Roshan 1, IN Airtel 1, PK Jazz 1; no BD rows), all inactive. Eight rows had missing/non-positive wholesale values. This is not the 1,960-row master catalog.
- Production migration ledger and schema have known gaps relative to the current branch. Do not deploy or run migrations until a complete migration preflight, backup and rollback plan are reviewed.
- No production database, pricing, catalog, wallet, Stripe, DT One, activation or customer data was changed during this workbook audit.
- International Calling is postponed to the final project phase, per the user's latest instruction.

## 7. Next implementation sequence

1. **Catalog reconciliation (first):** build a deterministic workbook-to-provider comparison for all 1,960 IDs, retaining excluded/review classes and reporting missing/changed IDs, operator mismatches, currency mismatches and wholesale/retail differences. No production writes.
2. **Network rate verification:** reconcile each supported mobile operator's Airtime/Data rows against live DT One pre-production details and the workbook's EUR prices. Record verification timestamp and source; missing operator/product results remain “not verified”, not zero or assumed.
3. **Admin completion:** make the existing Admin Panel show the same source-backed network/product/pricing state, with safe preview, explicit review, fee controls, audit trail and disabled-by-default catalog handling. Verify every admin API/UI action with tests.
4. **Release readiness:** only after tests and user review, plan migrations and deployment separately. No product activation without explicit approval.
5. **International Calling:** leave until the final phase.

**Important:** The workbook audit is complete as a source-file inspection. Live DT One rate verification and the Admin Panel implementation are not yet complete.
