'use strict';

const COUNTRY_CURRENCIES = Object.freeze({
  AF: 'AFN',
  PK: 'PKR',
  IN: 'INR',
  BD: 'BDT',
});
const COUNTRY_PROVIDER_CODES = Object.freeze({
  AF: 'AFG',
  PK: 'PAK',
  IN: 'IND',
  BD: 'BGD',
});
const OPERATOR_ALIASES = Object.freeze({
  AF: Object.freeze({ 'ATOMA AFGHANISTAN': 'ATOMA' }),
});
const SUPPORTED_PRODUCT_TYPES = new Set(['FIXED_VALUE_RECHARGE']);
const { classifyDtOneMobileProduct } = require('./dtone-mobile-product');

function normalizeOperator(country, value) {
  const label = String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
  return OPERATOR_ALIASES[country]?.[label] || label;
}

function positiveMoneyCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const scaled = amount * 100;
  const cents = Math.round(scaled);
  if (!Number.isSafeInteger(cents) || cents <= 0 || Math.abs(scaled - cents) >= 1e-8) return null;
  return cents;
}

/**
 * Compare one local disabled catalog row with one authoritative DT One
 * product response. This is a pure evaluator: it performs no I/O and writes
 * nothing. Callers must persist an audit record and keep activation separate.
 */
function evaluateDtOneCatalogMatch(catalog, providerProduct) {
  const reasons = [];
  if (!catalog || typeof catalog !== 'object' ||
      !providerProduct || typeof providerProduct !== 'object') {
    return { verified: false, reasons: ['missing_catalog_or_provider_record'] };
  }

  const localProductId = String(catalog.product_id ?? '').trim();
  const providerProductId = String(providerProduct.id ?? '').trim();
  if (!localProductId || !providerProductId || localProductId !== providerProductId) {
    reasons.push('provider_product_id_mismatch');
  }

  const iso = String(providerProduct.operator?.country?.iso_code || '').trim().toUpperCase();
  const providerCountry = Object.keys(COUNTRY_PROVIDER_CODES)
    .find((code) => COUNTRY_PROVIDER_CODES[code] === iso) || null;
  if (!providerCountry || providerCountry !== String(catalog.country || '').trim().toUpperCase()) {
    reasons.push('country_mismatch');
  }

  const providerOperator = String(providerProduct.operator?.name || '').trim();
  const providerOperatorId = String(providerProduct.operator?.id ?? '').trim();
  if (!providerOperatorId || !/^[A-Za-z0-9_-]{1,80}$/.test(providerOperatorId)) {
    reasons.push('missing_or_invalid_provider_operator_id');
  }
  if (!providerOperator ||
      normalizeOperator(String(catalog.country || '').toUpperCase(), catalog.operator) !==
      normalizeOperator(providerCountry || '', providerOperator)) {
    reasons.push('operator_mismatch');
  }

  const providerCurrency = String(
    providerProduct.destination?.unit ||
    providerProduct.benefits?.[0]?.amount?.unit || ''
  ).trim().toUpperCase();
  const expectedCurrency = COUNTRY_CURRENCIES[String(catalog.country || '').trim().toUpperCase()];
  if (!expectedCurrency || providerCurrency !== expectedCurrency ||
      String(catalog.currency || '').trim().toUpperCase() !== providerCurrency) {
    reasons.push('currency_mismatch');
  }

  const providerType = String(providerProduct.type || '').trim().toUpperCase();
  if (!SUPPORTED_PRODUCT_TYPES.has(providerType)) {
    reasons.push('unsupported_product_type');
  }

  const normalizeProductName = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase();
  const catalogProductName = normalizeProductName(catalog.product_name ?? catalog.productName);
  const providerProductName = normalizeProductName(providerProduct.name);
  if (!catalogProductName) reasons.push('missing_catalog_product_name');
  if (!providerProductName) reasons.push('missing_provider_product_name');
  if (catalogProductName && providerProductName && catalogProductName !== providerProductName) {
    reasons.push('product_name_mismatch');
  }
  const metadata = classifyDtOneMobileProduct(providerProduct);
  if (!metadata.eligible) reasons.push(...metadata.reasons);
  if (Number(catalog.service_id ?? catalog.serviceId) !== metadata.serviceId ||
      Number(catalog.subservice_id ?? catalog.subserviceId) !== metadata.subserviceId ||
      String(catalog.product_type ?? catalog.productType ?? '').trim().toUpperCase() !== providerType ||
      String(catalog.customer_category ?? catalog.customerCategory ?? '').trim().toUpperCase() !== metadata.customerCategory) {
    reasons.push('catalog_product_classification_mismatch');
  }

  const amountValue = providerProduct.destination?.amount ??
    providerProduct.benefits?.[0]?.amount?.base;
  const providerAmount = Number(
    amountValue && typeof amountValue === 'object'
      ? amountValue.base ?? amountValue.min
      : amountValue
  );
  if (!Number.isSafeInteger(providerAmount) || providerAmount <= 0 ||
      Number(catalog.amount) !== providerAmount) {
    reasons.push('denomination_mismatch');
  }

  const retailUnit = String(providerProduct.prices?.retail?.unit || '').trim().toUpperCase();
  const wholesaleUnit = String(providerProduct.prices?.wholesale?.unit || '').trim().toUpperCase();
  const retailCents = positiveMoneyCents(providerProduct.prices?.retail?.amount);
  const wholesaleCents = positiveMoneyCents(providerProduct.prices?.wholesale?.amount);
  if (retailUnit !== 'EUR' || wholesaleUnit !== 'EUR' ||
      retailCents === null || wholesaleCents === null || retailCents < wholesaleCents) {
    reasons.push('invalid_or_missing_eur_prices');
  }

  if (catalog.active === true) reasons.push('active_catalog_row_not_eligible_for_auto_verification');

  return {
    verified: reasons.length === 0,
    reasons,
    provider: reasons.length === 0 ? {
      productId: providerProductId,
      operatorId: providerOperatorId,
      country: providerCountry,
      operator: providerOperator,
      currency: providerCurrency,
      productType: providerType,
      productName: providerProductName,
      productDescription: String(providerProduct.description || '').trim(),
      serviceId: metadata.serviceId,
      serviceName: metadata.serviceName,
      subserviceId: metadata.subserviceId,
      subserviceName: metadata.subserviceName,
      customerCategory: metadata.customerCategory,
      tags: metadata.tags,
      benefitTypes: metadata.benefitTypes,
      providerBenefits: metadata.providerBenefits,
      providerValidity: metadata.providerValidity,
      amount: providerAmount,
      retailPriceEurCents: retailCents,
      wholesalePriceEurCents: wholesaleCents,
    } : null,
    activationChanged: false,
    databaseModified: false,
    transactionCreated: false,
  };
}

function normalizeCatalogOperatorName(country, value) {
  const code = String(country || '').trim().toUpperCase();
  const label = String(value || '').trim().replace(/\s+/g, ' ');
  const normalized = normalizeOperator(code, label);
  // Explicit provider alias confirmed by the existing ATOMA product fixture.
  // Do not strip arbitrary country suffixes: that could merge distinct operators.
  return code === 'AF' && normalized === 'ATOMA' ? 'ATOMA' : label;
}

module.exports = { evaluateDtOneCatalogMatch, normalizeCatalogOperatorName };
