'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const {
  parseOfficialMasterWorkbook,
  OFFICIAL_WORKBOOK_SHA256,
  LATEST_EXPORT_SHA256,
  EXPECTED_COUNTRY_COUNTS,
  LATEST_EXPORT_COUNTRY_COUNTS,
  REQUIRED_HEADERS,
} = require('../dtone-master-workbook-parser');

const LATEST_SOURCE_NAME = 'PGNT_DTONE_4_COUNTRY_LATEST_PRICE_EXPORT.xlsx';

async function makeWorkbook() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('All_Products');
  sheet.addRow(REQUIRED_HEADERS);
  sheet.addRow([
    100001, 'Test product', 'Afghanistan', 'Test operator', 'Mobile',
    'Airtime', 'FIXED_VALUE_RECHARGE', 'AFN', 100, 0.50, 0.60,
  ]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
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

test('rejects a workbook whose content hash is not the pinned approved file', async () => {
  const buffer = await makeWorkbook();
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME),
    /SHA-256 does not match the approved latest-four-country-export-2080 file/,
  );
});

test('does not allow a caller-supplied digest to bypass the pinned workbook hash', async () => {
  const buffer = await makeWorkbook();
  const callerSuppliedDigest = crypto.createHash('sha256').update(buffer).digest('hex');
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME, callerSuppliedDigest),
    /SHA-256 does not match the approved latest-four-country-export-2080 file/,
  );
});

test('rejects an unrecognized workbook filename before parsing workbook content', async () => {
  const buffer = await makeWorkbook();
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, 'other-catalog.xlsx'),
    /approved 1,960-product official master workbook/,
  );
});
