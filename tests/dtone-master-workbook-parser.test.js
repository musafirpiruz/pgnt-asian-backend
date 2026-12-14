'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const {
  parseOfficialMasterWorkbook,
  parseWorkbookSheet,
  OFFICIAL_WORKBOOK_SHA256,
  LATEST_EXPORT_SHA256,
  EXPECTED_COUNTRY_COUNTS,
  LATEST_EXPORT_COUNTRY_COUNTS,
  REQUIRED_HEADERS,
} = require('../dtone-master-workbook-parser');

const LATEST_SOURCE_NAME = 'PGNT_DTONE_4_COUNTRY_LATEST_PRICE_EXPORT.xlsx';
const TEST_PROFILE = Object.freeze({
  name: 'test-profile',
  rowCount: 1,
  countryCounts: Object.freeze({ Afghanistan: 1 }),
});

function productRow(overrides = {}) {
  const values = {
    'PRODUCT ID': 100001,
    'PRODUCT NAME': 'Test product',
    'OPERATOR COUNTRY': 'Afghanistan',
    'OPERATOR NAME': 'Test operator',
    SERVICE: 'Mobile',
    SUBSERVICE: 'Airtime',
    'PRODUCT TYPE': 'FIXED_VALUE_RECHARGE',
    'DESTINATION CURRENCY': 'AFN',
    'DESTINATION AMOUNT': 100,
    'WHOLESALE PRICE (EUR)': 0.50,
    'RETAIL PRICE (EUR)': 0.60,
    ...overrides,
  };
  return REQUIRED_HEADERS.map((header) => values[header]);
}

async function makeWorkbook({ rows = [productRow()], headers = REQUIRED_HEADERS } = {}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('All_Products');
  sheet.addRow(headers);
  for (const row of rows) sheet.addRow(row);
  return workbook;
}

test('keeps both approved workbook profiles pinned to server-owned SHA-256 values', () => {
  assert.match(OFFICIAL_WORKBOOK_SHA256, /^[a-f0-9]{64}$/);
  assert.match(LATEST_EXPORT_SHA256, /^[a-f0-9]{64}$/);
  assert.deepEqual(EXPECTED_COUNTRY_COUNTS, {
    Afghanistan: 542, Pakistan: 783, India: 147, Bangladesh: 488,
  });
  assert.deepEqual(LATEST_EXPORT_COUNTRY_COUNTS, {
    Afghanistan: 542, Pakistan: 803, India: 248, Bangladesh: 487,
  });
});

test('parses a valid workbook sheet and returns normalized product and country counts', async () => {
  const workbook = await makeWorkbook();
  const parsed = parseWorkbookSheet(workbook.getWorksheet('All_Products'), TEST_PROFILE, 'test.xlsx');
  assert.equal(parsed.rowCount, 1);
  assert.deepEqual(parsed.countryCounts, { Afghanistan: 1 });
  assert.deepEqual(parsed.productTypeCounts, { FIXED_VALUE_RECHARGE: 1 });
  assert.equal(parsed.rows[0].productId, '100001');
  assert.equal(parsed.rows[0].destinationCurrency, 'AFN');
});

test('rejects duplicate Product IDs before staging', async () => {
  const workbook = await makeWorkbook({ rows: [productRow(), productRow({ 'PRODUCT ID': 100001 })] });
  const profile = { ...TEST_PROFILE, rowCount: 2, countryCounts: { Afghanistan: 2 } };
  assert.throws(() => parseWorkbookSheet(workbook.getWorksheet('All_Products'), profile), /Duplicate workbook Product ID/);
});

test('rejects duplicate headers', async () => {
  const workbook = await makeWorkbook({ headers: [...REQUIRED_HEADERS, 'PRODUCT ID'], rows: [productRow()] });
  assert.throws(() => parseWorkbookSheet(workbook.getWorksheet('All_Products'), TEST_PROFILE), /duplicate column headers/);
});

test('rejects missing required headers', async () => {
  const headers = REQUIRED_HEADERS.filter((header) => header !== 'OPERATOR NAME');
  const workbook = await makeWorkbook({ headers, rows: [productRow()] });
  assert.throws(() => parseWorkbookSheet(workbook.getWorksheet('All_Products'), TEST_PROFILE), /missing required columns: OPERATOR NAME/);
});

test('rejects an unsupported country and an altered country distribution', async () => {
  const unsupported = await makeWorkbook({ rows: [productRow({ 'OPERATOR COUNTRY': 'France' })] });
  assert.throws(() => parseWorkbookSheet(unsupported.getWorksheet('All_Products'), TEST_PROFILE), /Unsupported operator country/);

  const wrongCount = await makeWorkbook({
    rows: [
      productRow(),
      productRow({ 'PRODUCT ID': 100002, 'OPERATOR COUNTRY': 'Pakistan' }),
    ],
  });
  const countryDistributionProfile = {
    ...TEST_PROFILE,
    rowCount: 2,
    countryCounts: { Afghanistan: 1, Pakistan: 0 },
  };
  assert.throws(() => parseWorkbookSheet(wrongCount.getWorksheet('All_Products'), countryDistributionProfile), /Unexpected Pakistan product count/);
});

test('rejects unsupported product types and invalid destination currencies', async () => {
  const unsupportedType = await makeWorkbook({ rows: [productRow({ 'PRODUCT TYPE': 'UNKNOWN_TYPE' })] });
  assert.throws(() => parseWorkbookSheet(unsupportedType.getWorksheet('All_Products'), TEST_PROFILE), /Unsupported product type/);

  const invalidCurrency = await makeWorkbook({ rows: [productRow({ 'DESTINATION CURRENCY': 'AF' })] });
  assert.throws(() => parseWorkbookSheet(invalidCurrency.getWorksheet('All_Products'), TEST_PROFILE), /Invalid destination currency/);
});

test('rejects a workbook whose content hash is not the pinned approved file', async () => {
  const workbook = await makeWorkbook();
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME),
    /SHA-256 does not match the approved latest-four-country-export-2080 file/,
  );
});

test('does not allow a caller-supplied digest to bypass the pinned workbook hash', async () => {
  const workbook = await makeWorkbook();
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const callerSuppliedDigest = crypto.createHash('sha256').update(buffer).digest('hex');
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME, callerSuppliedDigest),
    /SHA-256 does not match the approved latest-four-country-export-2080 file/,
  );
});

test('accepts Android duplicate-download suffix while still enforcing the pinned SHA-256', async () => {
  const workbook = await makeWorkbook();
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, 'PGNT_DTONE_4_COUNTRY_LATEST_PRICE_EXPORT-2.xlsx'),
    /SHA-256 does not match the approved latest-four-country-export-2080 file/,
  );
});

test('accepts multiple Android duplicate-download suffixes while still enforcing the pinned SHA-256', async () => {
  const workbook = await makeWorkbook();
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, 'PGNT_DTONE_4_COUNTRY_LATEST_PRICE_EXPORT-2-3.xlsx'),
    /SHA-256 does not match the approved latest-four-country-export-2080 file/,
  );
});

test('rejects an unrecognized workbook filename before parsing workbook content', async () => {
  const workbook = await makeWorkbook();
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, 'other-catalog.xlsx'),
    /approved 1,960-product official master workbook/,
  );
});
