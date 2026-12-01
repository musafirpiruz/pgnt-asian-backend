'use strict';

const MOBILE_SERVICE_ID = 1;
const MOBILE_SUBSERVICES = Object.freeze({
  11: Object.freeze({ name: 'Airtime', customerCategory: 'AIRTIME' }),
  12: Object.freeze({ name: 'Bundle', customerCategory: 'INTERNET' }),
  13: Object.freeze({ name: 'Data', customerCategory: 'INTERNET' }),
});
const SUPPORTED_MOBILE_PRODUCT_TYPES = new Set([
  'FIXED_VALUE_RECHARGE',
  'RANGED_VALUE_RECHARGE',
]);

function normalizedList(values) {
  return Array.isArray(values)
    ? [...new Set(values.map(value => String(value || '').trim().toUpperCase()).filter(Boolean))]
    : [];
}

function classifyDtOneMobileProduct(product) {
  const service = product?.service || {};
  const subservice = service.subservice || {};
  const serviceId = Number(service.id);
  const subserviceId = Number(subservice.id);
  const productType = String(product?.type || '').trim().toUpperCase();
  const serviceName = String(service.name || '').trim();
  const subserviceName = String(subservice.name || '').trim();
  const productName = String(product?.name || '').trim();
  const description = String(product?.description || '').trim();
  const tags = normalizedList(product?.tags);
  const benefitTypes = normalizedList((product?.benefits || []).map(benefit => benefit?.type));
  const definition = MOBILE_SUBSERVICES[subserviceId];
  const reasons = [];

  if (serviceId !== MOBILE_SERVICE_ID || serviceName.toUpperCase() !== 'MOBILE') {
    reasons.push('not_mobile_service');
  }
  if (!definition || subserviceName.toUpperCase() !== definition.name.toUpperCase()) {
    reasons.push('unsupported_mobile_subservice');
  }
  if (!SUPPORTED_MOBILE_PRODUCT_TYPES.has(productType)) {
    reasons.push('unsupported_mobile_product_type');
  }
  if (!productName) reasons.push('missing_product_name');
  if (product?.id == null || !Number.isSafeInteger(Number(product.id)) || Number(product.id) <= 0) {
    reasons.push('invalid_provider_product_id');
  }

  const isDataProduct = subserviceId === 13;
  const isDataBundle = subserviceId === 12;
  // A DATA tag or product name is not authoritative. Only an explicit
  // DT One DATA benefit qualifies a Data/Bundle product for Internet.
  const hasDataBenefit = benefitTypes.includes('DATA');
  if ((isDataProduct || isDataBundle) && !hasDataBenefit) {
    reasons.push(isDataBundle ? 'bundle_does_not_confirm_data_benefit' : 'data_product_missing_data_benefit');
  }

  const customerCategory = definition ? definition.customerCategory : null;
  const fixedCatalogEligible = productType === 'FIXED_VALUE_RECHARGE';
  if (productType === 'RANGED_VALUE_RECHARGE') {
    reasons.push('ranged_product_requires_range_catalog');
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    productId: product?.id == null ? null : String(product.id),
    productName,
    description,
    serviceId: Number.isSafeInteger(serviceId) ? serviceId : null,
    serviceName,
    subserviceId: Number.isSafeInteger(subserviceId) ? subserviceId : null,
    subserviceName,
    productType,
    customerCategory,
    tags,
    benefitTypes,
    providerBenefits: Array.isArray(product?.benefits) ? product.benefits : [],
    providerValidity: product?.validity && typeof product.validity === 'object' ? product.validity : null,
    fixedCatalogEligible,
  };
}

module.exports = {
  MOBILE_SERVICE_ID,
  MOBILE_SUBSERVICES,
  classifyDtOneMobileProduct,
};
