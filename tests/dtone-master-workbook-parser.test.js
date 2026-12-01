'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const {
  parseOfficialMasterWorkbook,
  REQUIRED_HEADERS,
} = require('../dtone-master-workbook-parser');

const OLD_SOURCE_NAME = 'PGNT_ASIAN_TOPUP_MASTER_CATALOG_ALL_COUNTRIES-1.xlsx';
const LATEST_SOURCE_NAME = 'PGNT_DTONE_4_COUNTRY_LATEST_PRICE_EXPORT.xlsx';

async function makeWorkbook({ counts, duplicateId = false } = {}) {
  const countryRows = Object.entries(counts).flatMap(([country, count]) => Array(count).fill(country));
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('All_Products');
  sheet.addRow(REQUIRED_HEADERS);
  for (let index = 0; index < countryRows.length; index += 1) {
    let productType = 'FIXED_VALUE_RECHARGE';
    if (index >= countryRows.length - 59 && index < countryRows.length - 45) productType = 'RANGED_VALUE_RECHARGE';
    else if (index >= countryRows.length - 45 && index < countryRows.length - 4) productType = 'FIXED_VALUE_PIN_PURCHASE';
    else if (index >= countryRows.length - 4) productType = 'RANGED_VALUE_PAYMENT';

    const country = countryRows[index];
    const currency = { Afghanistan: 'AFN', Pakistan: 'PKR', India: 'INR', Bangladesh: 'BDT' }[country];
    const destinationCurrency = productType === 'FIXED_VALUE_PIN_PURCHASE' ? 'USD' : currency;
    const ranged = productType === 'RANGED_VALUE_RECHARGE' || productType === 'RANGED_VALUE_PAYMENT';
    const destinationAmount = ranged ? '30 - 4000' : productType === 'FIXED_VALUE_PIN_PURCHASE' ? 1.69 : 100;
    const wholesale = ranged ? '0.5 - 66.33' : productType === 'FIXED_VALUE_PIN_PURCHASE' ? 1.29 : 0.5;
    const retail = ranged ? '0.56 - 73.7' : productType === 'FIXED_VALUE_PIN_PURCHASE' ? 1.44 : 0.6;
    const productId = duplicateId && index === 1 ? 100000 : 100000 + index;
    sheet.addRow([
      productId,
      'Test product ' + index,
      country,
      'Test operator',
      productType === 'FIXED_VALUE_PIN_PURCHASE' ? 'eSIM' : 'Mobile',
      '',
      productType,
      destinationCurrency,
      destinationAmount,
      wholesale,
      retail,
    ]);
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function sha(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

test('parses the approved 1,960-row workbook profile', async () => {
  const buffer = await makeWorkbook({ counts: {
    Afghanistan: 542, Pakistan: 783, India: 147, Bangladesh: 488,
  } });
  const parsed = await parseOfficialMasterWorkbook(buffer, OLD_SOURCE_NAME, sha(buffer));
  assert.equal(parsed.profile, 'official-master-1960');
  assert.equal(parsed.rowCount, 1960);
  assert.deepEqual(parsed.countryCounts, {
    Afghanistan: 542, Pakistan: 783, India: 147, Bangladesh: 488,
  });
  assert.equal(parsed.rows[parsed.rows.length - 59].productType, 'RANGED_VALUE_RECHARGE');
  assert.match(parsed.sourceSha256, /^[a-f0-9]{64}$/);
});

test('parses the approved 2,080-row four-country export profile', async () => {
  const buffer = await makeWorkbook({ counts: {
    Afghanistan: 542, Pakistan: 803, India: 248, Bangladesh: 487,
  } });
  const parsed = await parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME, sha(buffer));
  assert.equal(parsed.profile, 'latest-four-country-export-2080');
  assert.equal(parsed.rowCount, 2080);
  assert.deepEqual(parsed.countryCounts, {
    Afghanistan: 542, Pakistan: 803, India: 248, Bangladesh: 487,
  });
});

test('rejects duplicate Product IDs before staging for the latest export', async () => {
  const buffer = await makeWorkbook({
    counts: { Afghanistan: 542, Pakistan: 803, India: 248, Bangladesh: 487 },
    duplicateId: true,
  });
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME, sha(buffer)),
    /Duplicate workbook Product ID/
  );
});

test('rejects an unrecognized workbook filename', async () => {
  const buffer = await makeWorkbook({
    counts: { Afghanistan: 542, Pakistan: 803, India: 248, Bangladesh: 487 },
  });
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, 'other-catalog.xlsx', sha(buffer)),
    /approved 1,960-product official master workbook/
  );
});

test('rejects a workbook whose content hash is not the pinned approved file', async () => {
  const buffer = await makeWorkbook({
    counts: { Afghanistan: 542, Pakistan: 803, India: 248, Bangladesh: 487 },
  });
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME),
    /SHA-256 does not match the approved latest-four-country-export-2080 file/
  );
});

test('rejects a latest export with altered country counts even when its fixture hash is supplied', async () => {
  const buffer = await makeWorkbook({
    counts: { Afghanistan: 542, Pakistan: 802, India: 249, Bangladesh: 487 },
  });
  await assert.rejects(
    () => parseOfficialMasterWorkbook(buffer, LATEST_SOURCE_NAME, sha(buffer)),
    /Unexpected Pakistan product count; expected 803/
  );
});
