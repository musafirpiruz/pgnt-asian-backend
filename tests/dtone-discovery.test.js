'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const adminPanel = fs.readFileSync(path.join(__dirname, '..', 'admin-panel.html'), 'utf8');

test('DT One product discovery supports all four requested country ISO codes', () => {
  for (const code of ['AFG', 'PAK', 'IND', 'BGD']) {
    assert.match(server, new RegExp('<option value="' + code + '"'));
  }
  const routeStart = server.indexOf("app.get('/api/admin/dtone/operators', requireAdmin");
  const routeEnd = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const route = server.slice(routeStart, routeEnd);
  assert.match(route, /countryIsoCode/);
  assert.match(route, /operator\?\.country\?\.iso_code/);
});

test('DT One product discovery allows an omitted amount filter', () => {
  assert.match(server, /req\.query\.amount == null \|\| String\(req\.query\.amount\)\.trim\(\) === ''/);
  assert.match(server, /\? null\s*: Number\(req\.query\.amount\)/);
  assert.match(server, /amountQuery !== null && \(!Number\.isFinite\(amountQuery\) \|\| amountQuery <= 0\)/);
  assert.match(server, /amountQuery === null/);
  assert.match(server, /rangeAmountMatch/);
});

test('DT One product discovery remains read-only', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin");
  const end = server.indexOf("// Read-only verification of a catalog product", start);
  assert.ok(start >= 0 && end > start, 'product discovery route should be present');
  const route = server.slice(start, end);
  assert.match(route, /method: 'GET'/);
  assert.match(route, /transactionCreated: false/);
  assert.match(route, /catalogActivation: 'unchanged'/);
  assert.doesNotMatch(route, /INSERT INTO product_catalog|UPDATE product_catalog|POST.*\/v1\/transactions/i);
});

test('DT One operator discovery returns compact read-only network results', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/operators', requireAdmin");
  const end = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", start);
  assert.ok(start >= 0 && end > start, 'operator discovery route should be present before product discovery');
  const route = server.slice(start, end);
  assert.match(route, /\/v1\/operators/);
  assert.match(route, /operatorCount/);
  assert.match(route, /transactionCreated: false/);
  assert.match(route, /catalogActivation: 'unchanged'/);
  assert.doesNotMatch(route, /INSERT INTO product_catalog|UPDATE product_catalog|POST.*\/v1\/transactions/i);
  assert.match(server, /id="discoverOperators"/);
});

test('product-name denomination matching uses the selected country local currency', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin");
  const end = server.indexOf('// Read-only verification of a catalog product', start);
  const route = server.slice(start, end);
  assert.match(route, /AFG:\s*'AFN'.*PAK:\s*'PKR'.*IND:\s*'INR'.*BGD:\s*'BDT'/s);
  assert.match(route, /new RegExp\(`\\\\b\$\{amountQuery\}\\\\s\*\$\{localCurrency\}\\\\b/);
  const cases = [
    ['ATOMA 115 AFN', 115, 'AFN'],
    ['Jazz 500 PKR', 500, 'PKR'],
    ['Airtel 199 INR', 199, 'INR'],
    ['Grameenphone 100 BDT', 100, 'BDT'],
  ];
  for (const [name, amount, currency] of cases) {
    const matcher = new RegExp('\\b' + amount + '\\s*' + currency + '\\b|\\b' + currency + '\\s*' + amount + '\\b', 'i');
    assert.equal(matcher.test(name), true, name);
  }
});

test('product discovery explicitly flags a partial result when the page safety limit is reached', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin");
  const end = server.indexOf('// Read-only verification of a catalog product', start);
  const route = server.slice(start, end);
  assert.match(route, /let truncated = false/);
  assert.match(route, /if \(page === 20\) truncated = true/);
  assert.match(route, /truncated,/);
  assert.match(route, /complete: !truncated/);
  assert.match(route, /Partial read-only Mobile catalog search/);
});



test('automatic country catalog sync serializes bulk verification and throttles discovery plus detail requests', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(server, /DTONE_BULK_RATE_LOCK_ID = 71230941/);
  assert.match(server, /DTONE_BULK_REQUEST_INTERVAL_MS = 1000/);
  assert.match(route, /pg_try_advisory_lock\(\$1\)/);
  assert.match(route, /pg_advisory_unlock\(\$1\)/);
  assert.equal((route.match(/await waitForDtOneRequestSlot\(\);/g) || []).length, 2);
  assert.match(route, /Another DT One bulk catalog verification is running/);
});

test('automatic country catalog discovery supports only the four configured countries', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  assert.ok(start >= 0 && end > start, 'automatic country catalog sync route should exist');
  const route = server.slice(start, end);
  for (const code of ['AFG', 'PAK', 'IND', 'BGD']) assert.ok(route.includes(code));
  assert.match(route, /countryCurrency\(country\)/);
});

test('automatic country catalog sync previews before import and requires explicit confirmation', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(route, /confirmImport = req\.body\?\.confirmImport === true/);
  assert.match(route, /if \(!confirmImport\) return res\.json\(summary\)/);
  assert.match(route, /importRequiresExplicitConfirmation: true/);
  assert.match(server, /countryCatalogPreviewReady&&confirmCountryCatalogImport\.checked/);
});

test('automatic country catalog sync never activates products or creates transactions', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(route, /active, updated_at\)/);
  assert.match(route, /FALSE, NOW\(\)/);
  assert.match(route, /productsRemainDisabled: true/);
  assert.match(route, /transactionCreated: false/);
  assert.match(route, /paymentCreated: false/);
  assert.doesNotMatch(route, /UPDATE product_catalog SET active\s*=\s*TRUE|POST.*\/v1\/transactions/i);
});

test('automatic country catalog sync deduplicates DT One product IDs and denomination conflicts', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(route, /existingById\.get\(product\.productId\)/);
  assert.match(route, /metadataUpdates\.push\(product\)/);
  assert.match(route, /byDenomination\.has\(key\)/);
  assert.match(route, /ON CONFLICT DO NOTHING/);
  assert.match(route, /manual review required/);
});

test('admin DT One page exposes the automatic country catalog preview and confirmation controls', () => {
  assert.match(server, /id="autoBuildCountryCatalog"/);
  assert.match(server, /id="confirmCountryCatalogImport"/);
  assert.match(server, /Automatically build selected country catalog/);
});


test('automatic country catalog preview reports individual DT One detail failures without hiding verified products', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(route, /\/v1\/products\/\$\{listedProduct\.id\}/);
  assert.match(route, /detailProductsVerified: detailedProducts\.length/);
  assert.match(route, /detailLookupFailureCount: detailLookupFailures\.length/);
  assert.match(route, /detailLookupFailures/);
  assert.match(route, /detailLookupPendingCount/);
  assert.match(route, /rateLimitDetails/);
  assert.match(route, /detailResponse\.status === 429/);
  assert.match(route, /dtone_rate_limited/);
  assert.match(route, /break;/);
  assert.match(route, /complete: detailLookupFailures\.length === 0 && detailLookupPendingCount === 0/);
  assert.match(route, /if \(detailLookupFailures\.length > 0\)/);
  assert.match(route, /no catalog rows were changed/);
});

test('automatic catalog admin confirmation keeps the admin key available for the second step', () => {
  const start = server.indexOf("autoBuildCountryCatalog.addEventListener('click'");
  const end = server.indexOf("document.getElementById('catalogCountry').addEventListener", start);
  const handler = server.slice(start, end);
  assert.doesNotMatch(handler, /key\.value\s*=\s*''/);
  assert.match(handler, /countryCatalogPreviewReady&&confirmCountryCatalogImport\.checked/);
});


test('automatic country catalog preview calculates customer EUR pricing for every valid product', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.ok(route.includes('const productPricePreviews = await Promise.all(toInsert.map'));
  assert.ok(route.includes('priceCents: product.retailCents'));
  assert.ok(route.includes('eligibleForCheckout: true'));
  assert.ok(route.includes('eligibleForCheckout: false'));
  assert.match(route, /wholesaleCostEur:/);
  assert.match(route, /providerRetailPriceEur:/);
  assert.match(route, /estimatedStripeFeeEur:/);
  assert.match(route, /estimatedCustomerPriceEur:/);
  assert.match(route, /productPricePreviews,/);
});

test('DT One operator discovery accepts only the four supported provider country codes', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/operators', requireAdmin");
  const end = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", start);
  const route = server.slice(start, end);
  assert.match(route, /new Set\(\['AFG', 'PAK', 'IND', 'BGD'\]\)/);
  assert.match(route, /supportedOperatorCountries\.has\(countryIsoCode\)/);
  assert.match(route, /one of AFG, PAK, IND, or BGD/);
});

test('DT One operator discovery marks a page-limit result as partial', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/operators', requireAdmin");
  const end = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", start);
  const route = server.slice(start, end);
  assert.match(route, /const maxPages = 20/);
  assert.match(route, /const pageSize = 100/);
  assert.match(route, /if \(page === maxPages\) truncated = true/);
  assert.match(route, /truncated,/);
  assert.match(route, /complete: !truncated/);
  assert.match(route, /Partial read-only operator list/);
});

test('DT One operator discovery rejects an unexpected successful response shape', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/operators', requireAdmin");
  const end = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", start);
  const route = server.slice(start, end);
  assert.match(route, /Array\.isArray\(data\)/);
  assert.match(route, /Array\.isArray\(data\?\.items\)/);
  assert.match(route, /unexpected operator-list response/);
});

test('DT One operator discovery remains GET-only and does not mutate catalog or create transactions', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/operators', requireAdmin");
  const end = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", start);
  const route = server.slice(start, end);
  assert.match(route, /method: 'GET'/);
  assert.match(route, /catalogActivation: 'unchanged'/);
  assert.match(route, /transactionCreated: false/);
  assert.doesNotMatch(route, /INSERT INTO product_catalog|UPDATE product_catalog|POST.*\/v1\/transactions/i);
});

test('DT One discovery filters by documented product type and exposes ranged recharge capabilities', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin");
  const end = server.indexOf('// Read-only verification of a catalog product', start);
  const route = server.slice(start, end);
  assert.match(route, /allowedProductTypes/);
  assert.match(route, /url\.searchParams\.set\('type', requestedType\)/);
  assert.match(route, /RANGED_VALUE_RECHARGE/);
  assert.match(route, /accepted_calculation_modes/);
  assert.match(route, /minimumAmount: rangedCapability\?\.minAmount \?\? rangeMin/);
  assert.match(route, /maximumAmount: rangedCapability\?\.maxAmount \?\? rangeMax/);
  assert.match(route, /amountIncrement: rangedCapability\?\.increment \?\? null/);
  assert.match(route, /rangeCapabilityVerified: Boolean\(rangedCapability\)/);
  assert.match(route, /amountMode: isRanged \? 'ranged' : 'fixed_or_unclassified'/);
  assert.match(route, /adminApprovalRequiredForEachAmount: false/);
  assert.match(route, /requiresProviderCapabilityVerification: !rangedCapability/);
});

test('DT One ranged amount discovery matches values inside provider min/max bounds', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin");
  const end = server.indexOf('// Read-only verification of a catalog product', start);
  const route = server.slice(start, end);
  assert.match(route, /const rangedCapability = isRanged \? parseRangedProductCapability\(product\) : null/);
  assert.match(route, /isValidRangedDestinationAmount\(amountQuery, rangedCapability\)/);
  assert.match(route, /const amountMatches = isRanged \? rangeAmountMatch : exactAmountMatch/);
  assert.match(route, /const rangeAmountMatch = amountQuery !== null/);
});

test('DT One product discovery remains a read-only candidate search, not an approval or activation', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin");
  const end = server.indexOf('// Read-only verification of a catalog product', start);
  const route = server.slice(start, end);
  assert.match(route, /adminApprovalRequiredForEachAmount: false/);
  assert.match(route, /catalogActivation: 'unchanged'/);
  assert.match(route, /transactionCreated: false/);
  assert.doesNotMatch(route, /UPDATE product_catalog SET active\s*=\s*TRUE/);
});


test('new manual DT One imports create an inactive operator and product mapping in the same transaction', () => {
  assert.match(server, /async function ensureCatalogOperatorMapping\(client, country, operatorName, productCatalogId\)/);
  const start = server.indexOf("app.post('/api/admin/catalog/:productId/import', requireAdmin");
  const end = server.indexOf("// Automatically discover and prepare every valid product", start);
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.match(route, /await client\.query\('BEGIN'\)/);
  assert.match(route, /ensureCatalogOperatorMapping\(client, country, operator, inserted\.rows\[0\]\.id\)/);
  assert.match(route, /classifyDtOneMobileProduct\(providerProduct\)/);
  assert.match(route, /product_name, product_description/);
  assert.match(route, /product_tags, benefit_types/);
  assert.match(route, /classification\.eligible/);
  assert.match(route, /await client\.query\('COMMIT'\)/);
  assert.match(route, /activationChanged: false/);
});

test('country catalog batch import links every newly inserted disabled product to its operator', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.match(route, /ensureCatalogOperatorMapping\(\s*client, result\.rows\[0\]\.country, result\.rows\[0\]\.operator, result\.rows\[0\]\.id\s*\)/);
  assert.match(route, /active, updated_at\)/);
  assert.match(route, /FALSE, NOW\(\)/);
  assert.match(route, /productsRemainDisabled: true/);
  assert.match(route, /transactionCreated: false/);
  assert.match(route, /paymentCreated: false/);
});

test('operator mapping helper refuses currency conflicts and never activates country, operator, or product', () => {
  const start = server.indexOf('async function ensureCatalogOperatorMapping(');
  const end = server.indexOf('// Import one verified DT One product', start);
  assert.ok(start >= 0 && end > start);
  const helper = server.slice(start, end);
  assert.match(helper, /country_registry WHERE country_code=\$1/);
  assert.match(helper, /countryCurrency\(countryCode\)/);
  assert.match(helper, /provider_operator_id,operator_key,display_name,active,verified_at/);
  assert.match(helper, /VALUES\(\$1,'dtone',NULL,\$2,\$3,FALSE,NULL\)/);
  assert.match(helper, /product_catalog_id,active,verified_at/);
  assert.match(helper, /VALUES\(\$1,\$2,\$3,FALSE,NULL\)/);
  assert.doesNotMatch(helper, /SET\s+(?:active|verified_at)\s*=\s*TRUE/i);
});


test('ATOMA Afghanistan alias maps to the canonical operator and is included only by explicit AF alias matching', () => {
  assert.match(server, /normalizeCatalogOperatorName\(countryCode, operatorName\)/);
  const start = server.indexOf('const candidates=await pool.query');
  const end = server.indexOf('const items=[];', start);
  const query = server.slice(start, end);
  assert.match(query, /UPPER\(BTRIM\(p\.operator\)\)='ATOMA AFGHANISTAN'/);
  assert.match(query, /UPPER\(BTRIM\(\$5\)\)='ATOMA'/);
  assert.match(query, /NOT EXISTS/);
});


test('DT One catalog sync requests Mobile service and stores authoritative product metadata', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(route, /url\.searchParams\.set\('service_id', '1'\)/);
  assert.match(route, /classifyDtOneMobileProduct\(item\)/);
  assert.match(route, /productName: classification\.productName/);
  assert.match(route, /productType: classification\.productType/);
  assert.match(route, /customerCategory: classification\.customerCategory/);
  assert.match(route, /product_name, product_description/);
  assert.match(route, /metadataUpdateCount: metadataUpdates\.length/);
  assert.match(route, /confirmImport/);
});

test('DT One catalog sync excludes unsupported service categories and voice-only bundles', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(route, /classification\.eligible/);
  assert.match(route, /excludedReasonCounts/);
  assert.match(route, /Only Mobile\/Airtime and Mobile\/Data products plus bundles with a DATA benefit/);
  assert.match(server, /ranged_product_requires_range_catalog/);
  assert.match(route, /productType !== 'FIXED_VALUE_RECHARGE'/);
});

test('DT One product discovery only returns mobile airtime and data candidates', () => {
  const start = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin");
  const end = server.indexOf('// Read-only verification of a catalog product', start);
  const route = server.slice(start, end);
  assert.match(route, /url\.searchParams\.set\('service_id', '1'\)/);
  assert.match(route, /classifyDtOneMobileProduct\(product\)/);
  assert.match(route, /catalogImportEligible: mobileClassification\.eligible/);
  assert.match(route, /customerCategory: mobileClassification\.customerCategory/);
  assert.match(route, /Only Airtime, Data, and Bundles with a DATA benefit are returned/);
});

test('catalog sample and automatic verification compare and persist provider product names and categories', () => {
  assert.match(server, /p\.product_name,p\.product_description,p\.service_id,p\.service_name,p\.subservice_id,p\.subservice_name/);
  assert.match(server, /product_name=\$3/);
  assert.match(server, /product_type=\$9/);
  assert.match(server, /product_tags=\$11::jsonb/);
  assert.match(server, /product_name\|\|''\)===String\(row\.product_name\|\|''\)/);
});

test('product metadata migration is registered and included in the base schema', () => {
  const migrate = fs.readFileSync(path.join(__dirname, '..', 'migrate.js'), 'utf8');
  const baseSchema = fs.readFileSync(path.join(__dirname, '..', 'database.sql'), 'utf8');
  const migration = fs.readFileSync(path.join(__dirname, '..', 'migrations', '029_dtone_mobile_product_metadata.sql'), 'utf8');
  assert.match(migrate, /029_dtone_mobile_product_metadata/);
  for (const column of ['product_name','product_description','service_id','subservice_id','product_type','customer_category','product_tags','benefit_types']) {
    assert.match(baseSchema, new RegExp('ADD COLUMN IF NOT EXISTS ' + column));
    assert.match(migration, new RegExp('ADD COLUMN IF NOT EXISTS ' + column));
  }
});


test('country catalog sync fetches details only for fixed Mobile/Airtime, Data, and Bundle candidates', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/catalog/sync-country', requireAdmin");
  const end = server.indexOf("// Read-only product discovery in the configured DT One environment.", start);
  const route = server.slice(start, end);
  assert.match(route, /const serviceId = Number\(item\?\.service\?\.id\)/);
  assert.match(route, /const subserviceId = Number\(item\?\.service\?\.subservice\?\.id\)/);
  assert.match(route, /!\[11, 12, 13\]\.includes\(subserviceId\)/);
  assert.match(route, /productType !== 'FIXED_VALUE_RECHARGE'/);
});


test('batch preview loads and locks product identity metadata before DT One name verification', () => {
  const start = server.indexOf("app.post('/api/admin/country-operators/:operatorId/catalog-batch-preview'");
  const end = server.indexOf('// Small browser page for the owner to run the read-only product check', start);
  const route = server.slice(start, end);
  assert.equal((route.match(/p\.product_name,p\.product_description,p\.service_id,p\.service_name/g) || []).length, 2);
  assert.ok(route.includes("String(row.product_name||'')!==String(original.product_name||'')"));
  assert.match(route, /evaluateDtOneCatalogMatch\(\{\.\.\.row,active:row\.product_active\},providerProduct\)/);
});


test('admin sample selector displays the verified provider product name', () => {
  assert.match(adminPanel, /item\.productName\|\|'د محصول نوم نشته'/);
});


test('DT One operator sync previews first and requires explicit confirmation before persistence', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/operators/sync-country'");
  const end = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", start);
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.match(route, /confirmImport = req\.body\?\.confirmImport === true/);
  assert.match(route, /if \(!confirmImport\) return res\.json\(preview\)/);
  assert.match(route, /if \(truncated\)/);
  assert.match(route, /country_operator_localizations/);
  assert.match(route, /provider_operator_id/);
  assert.match(route, /ON CONFLICT\(country_code,operator_key\) DO NOTHING/);
  assert.match(route, /await client\.query\('COMMIT'\)/);
  assert.match(route, /await client\.query\('ROLLBACK'\)/);
  assert.match(route, /activationChanged: false/);
  assert.match(route, /transactionCreated: false/);
  assert.doesNotMatch(route, /active\s*=\s*TRUE|POST.*\/v1\/transactions/i);
});

test('DT One operator sync rejects provider ID and canonical operator identity conflicts', () => {
  const start = server.indexOf("app.post('/api/admin/dtone/operators/sync-country'");
  const end = server.indexOf("app.get('/api/admin/dtone/products', requireAdmin", start);
  const route = server.slice(start, end);
  assert.match(route, /provider_operator_id_identity_conflict/);
  assert.match(route, /existing_operator_identity_requires_manual_review/);
  assert.match(route, /all local changes were rolled back/);
});

test('admin UI provides a separate explicit confirmation for saving discovered operators inactive', () => {
  assert.match(server, /id="syncOperators"/);
  assert.match(server, /id="confirmOperatorSync"/);
  assert.match(server, /confirmImport:confirmed/);
  assert.match(server, /Saving all verified DT One networks as INACTIVE/);
});
