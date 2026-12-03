'use strict';

const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const { normalizeWorkbookRow } = require('./dtone-master-catalog-reconciliation');

const OFFICIAL_WORKBOOK_SHA256 = '89dbffdb414d45b2e3475c788bfeefe3374e679de150a8a3dd13a7a8ba8f568c';
const LATEST_EXPORT_SHA256 = 'b7d45495ca03ce0ea4290b5dc95faf0fb0a719a759bdde6dd38b49afd410dc2e';
const EXPECTED_COUNTRY_COUNTS = Object.freeze({
  Afghanistan: 542,
  Pakistan: 783,
  India: 147,
  Bangladesh: 488,
});
const LATEST_EXPORT_COUNTRY_COUNTS = Object.freeze({
  Afghanistan: 542,
  Pakistan: 803,
  India: 248,
  Bangladesh: 487,
});
const REQUIRED_HEADERS = Object.freeze([
  'PRODUCT ID',
  'PRODUCT NAME',
  'OPERATOR COUNTRY',
  'OPERATOR NAME',
  'SERVICE',
  'SUBSERVICE',
  'PRODUCT TYPE',
  'DESTINATION CURRENCY',
  'DESTINATION AMOUNT',
  'WHOLESALE PRICE (EUR)',
  'RETAIL PRICE (EUR)',
]);
const ACCEPTED_PRODUCT_TYPES = new Set([
  'FIXED_VALUE_RECHARGE',
  'RANGED_VALUE_RECHARGE',
  'FIXED_VALUE_PIN_PURCHASE',
  'RANGED_VALUE_PAYMENT',
]);

const WORKBOOK_PROFILES = Object.freeze([
  Object.freeze({
    name: 'official-master-1960',
    filename: /^PGNT_ASIAN_TOPUP_MASTER_CATALOG_ALL_COUNTRIES-1(?:\(\d+\))?\.xlsx$/i,
    sha256: OFFICIAL_WORKBOOK_SHA256,
    rowCount: 1960,
    countryCounts: EXPECTED_COUNTRY_COUNTS,
  }),
  Object.freeze({
    name: 'latest-four-country-export-2080',
    filename: /^PGNT_DTONE_4_COUNTRY_LATEST_PRICE_EXPORT(?:-\d+)*\.xlsx$/i,
    sha256: LATEST_EXPORT_SHA256,
    rowCount: 2080,
    countryCounts: LATEST_EXPORT_COUNTRY_COUNTS,
  }),
]);

function cellScalar(value, rowNumber, header) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (typeof value === 'object' && value.text != null) return String(value.text);
  if (typeof value === 'object' && value.result != null) return value.result;
  throw new Error('Unsupported workbook cell value at row ' + rowNumber + ', column ' + header);
}

function parseWorkbookSheet(sheet, profile, sourceFileName) {
  if (!sheet) throw new Error('The workbook must contain the All_Products sheet.');
  if (!profile || !Number.isInteger(profile.rowCount) || !profile.countryCounts) {
    throw new Error('A valid server-owned workbook profile is required.');
  }
  if (sheet.rowCount !== profile.rowCount + 1) {
    throw new Error('All_Products must contain exactly 1 header row and ' + profile.rowCount.toLocaleString('en-US') + ' product rows for this approved file.');
  }

  const headerRow = sheet.getRow(1);
  const headerValues = headerRow.values.slice(1).map((value) => String(value == null ? '' : value).trim());
  const nonEmptyHeaders = headerValues.filter(Boolean);
  if (new Set(nonEmptyHeaders).size !== nonEmptyHeaders.length) {
    throw new Error('Workbook contains duplicate column headers.');
  }
  const headerIndexes = new Map(headerValues.map((header, index) => [header, index + 1]));
  const missingHeaders = REQUIRED_HEADERS.filter((header) => !headerIndexes.has(header));
  if (missingHeaders.length) {
    throw new Error('Workbook is missing required columns: ' + missingHeaders.join(', '));
  }

  const rows = [];
  const ids = new Set();
  const countryCounts = {};
  const productTypeCounts = {};

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const excelRow = sheet.getRow(rowNumber);
    const raw = {};
    for (const header of REQUIRED_HEADERS) {
      raw[header] = cellScalar(excelRow.getCell(headerIndexes.get(header)).value, rowNumber, header);
    }
    if (!String(raw['PRODUCT NAME'] || '').trim()) {
      throw new Error('Product name is missing at workbook row ' + rowNumber + '.');
    }

    const normalized = normalizeWorkbookRow(raw);
    if (ids.has(normalized.productId)) {
      throw new Error('Duplicate workbook Product ID: ' + normalized.productId);
    }
    ids.add(normalized.productId);

    if (!ACCEPTED_PRODUCT_TYPES.has(normalized.productType)) {
      throw new Error('Unsupported product type at row ' + rowNumber + ': ' + normalized.productType);
    }
    if (!/^[A-Z]{3}$/.test(normalized.destinationCurrency)) {
      throw new Error('Invalid destination currency at workbook row ' + rowNumber + '.');
    }

    const countryName = String(raw['OPERATOR COUNTRY']).trim();
    if (!Object.prototype.hasOwnProperty.call(profile.countryCounts, countryName)) {
      throw new Error('Unsupported operator country at workbook row ' + rowNumber + ': ' + countryName);
    }
    countryCounts[countryName] = (countryCounts[countryName] || 0) + 1;
    productTypeCounts[normalized.productType] = (productTypeCounts[normalized.productType] || 0) + 1;
    rows.push(normalized);
  }

  if (rows.length !== profile.rowCount) {
    throw new Error('Exactly ' + profile.rowCount.toLocaleString('en-US') + ' unique workbook products are required.');
  }
  for (const [country, expectedCount] of Object.entries(profile.countryCounts)) {
    if (countryCounts[country] !== expectedCount) {
      throw new Error('Unexpected ' + country + ' product count; expected ' + expectedCount + '.');
    }
  }
  if (Object.keys(countryCounts).length !== Object.keys(profile.countryCounts).length) {
    throw new Error('Workbook must contain exactly the countries approved for this profile.');
  }

  return Object.freeze({
    sourceFileName: String(sourceFileName || ''),
    profile: profile.name,
    sheetName: sheet.name,
    rowCount: rows.length,
    countryCounts,
    productTypeCounts,
    rows,
  });
}

async function parseOfficialMasterWorkbook(buffer, sourceFileName) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 100 || buffer.length > 2 * 1024 * 1024) {
    throw new Error('Workbook must be an XLSX file between 100 bytes and 2 MB.');
  }
  const filename = String(sourceFileName || '').trim();
  const profile = WORKBOOK_PROFILES.find((candidate) => candidate.filename.test(filename));
  if (!profile) {
    throw new Error('Upload either the approved 1,960-product official master workbook or PGNT_DTONE_4_COUNTRY_LATEST_PRICE_EXPORT.xlsx.');
  }

  const sourceSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  // The approved digest is selected only from the server-owned profile.
  // Callers cannot supply or override a digest to bypass workbook pinning.
  if (sourceSha256 !== profile.sha256) {
    throw new Error('Workbook SHA-256 does not match the approved ' + profile.name + ' file.');
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const parsed = parseWorkbookSheet(workbook.getWorksheet('All_Products'), profile, filename);
  return Object.freeze({ ...parsed, sourceSha256 });
}

module.exports = {
  parseOfficialMasterWorkbook,
  parseWorkbookSheet,
  OFFICIAL_WORKBOOK_SHA256,
  LATEST_EXPORT_SHA256,
  EXPECTED_COUNTRY_COUNTS,
  LATEST_EXPORT_COUNTRY_COUNTS,
  REQUIRED_HEADERS,
  ACCEPTED_PRODUCT_TYPES,
};
