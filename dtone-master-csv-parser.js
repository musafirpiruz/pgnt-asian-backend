'use strict';

const crypto = require('node:crypto');
const { normalizeWorkbookRow } = require('./dtone-master-catalog-reconciliation');

const SOURCE_SHA256 = '5eaa40d0f19a3b3c26653a2be0a7d5e983286252ecdc618feec7bffb451519b7';
const COUNTRY_COUNTS = Object.freeze({
  Afghanistan: 542,
  Pakistan: 803,
  India: 248,
  Bangladesh: 487,
});
const TARGET_COUNTRIES = new Set(Object.keys(COUNTRY_COUNTS));
const HEADERS = Object.freeze([
  'PRODUCT ID', 'PRODUCT NAME', 'OPERATOR COUNTRY', 'OPERATOR NAME',
  'SERVICE', 'SUBSERVICE', 'PRODUCT TYPE', 'DESTINATION CURRENCY',
  'DESTINATION AMOUNT', 'WHOLESALE PRICE (EUR)', 'RETAIL PRICE (EUR)',
]);

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (quoted) throw new Error('CSV contains an unterminated quoted field.');
  if (field.length || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

function parseOfficialMasterCsv(buffer, sourceFileName) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 100 || buffer.length > 10 * 1024 * 1024) {
    throw new Error('CSV must be between 100 bytes and 10 MB.');
  }
  const sourceSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  if (sourceSha256 !== SOURCE_SHA256) {
    throw new Error('CSV SHA-256 does not match the exact uploaded 14,112-row source file.');
  }
  const source = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const parsedRows = parseCsv(source);
  const headers = parsedRows.shift();
  if (!headers || new Set(headers).size !== headers.length) throw new Error('CSV contains duplicate or missing headers.');
  const index = new Map(headers.map((name, i) => [name.trim(), i]));
  const missing = HEADERS.filter((name) => !index.has(name));
  if (missing.length) throw new Error('CSV is missing required columns: ' + missing.join(', '));

  const ids = new Set();
  const targetRows = [];
  const countryCounts = {};
  const productTypeCounts = {};
  for (let line = 2; line <= parsedRows.length + 1; line += 1) {
    const cells = parsedRows[line - 2];
    if (cells.length === 1 && cells[0] === '') continue;
    const raw = {};
    for (const header of HEADERS) raw[header] = cells[index.get(header)] ?? '';
    const id = String(raw['PRODUCT ID']).trim();
    if (!/^\d+$/.test(id)) throw new Error('Invalid Product ID at CSV row ' + line + '.');
    if (ids.has(id)) throw new Error('Duplicate CSV Product ID: ' + id);
    ids.add(id);
    const country = String(raw['OPERATOR COUNTRY']).trim();
    if (!TARGET_COUNTRIES.has(country)) continue;
    const normalized = normalizeWorkbookRow(raw);
    countryCounts[country] = (countryCounts[country] || 0) + 1;
    productTypeCounts[normalized.productType] = (productTypeCounts[normalized.productType] || 0) + 1;
    targetRows.push(normalized);
  }
  for (const [country, count] of Object.entries(COUNTRY_COUNTS)) {
    if (countryCounts[country] !== count) throw new Error('Unexpected ' + country + ' product count; expected ' + count + '.');
  }
  if (targetRows.length !== 2080) throw new Error('CSV must contain exactly 2,080 products for the four supported countries.');
  return Object.freeze({
    sourceFileName: String(sourceFileName || 'uploaded-dtone-products.csv'),
    profile: 'user-uploaded-csv-pinned',
    sheetName: 'CSV',
    rowCount: targetRows.length,
    countryCounts,
    productTypeCounts,
    rows: targetRows,
    sourceSha256,
  });
}

module.exports = { parseOfficialMasterCsv, SOURCE_SHA256, COUNTRY_COUNTS };
