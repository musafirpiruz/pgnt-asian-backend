'use strict';

const { LATEST_EXPORT_SHA256 } = require('./dtone-master-workbook-parser');
const { SOURCE_SHA256: CSV_SOURCE_SHA256 } = require('./dtone-master-csv-parser');

const PRICE_ONLY_DIFFERENCES = new Set(['retailPriceEur', 'wholesalePriceEur']);
const MAX_PRICE_REFRESH_RUN_AGE_MS = 24 * 60 * 60 * 1000;

function isFreshPriceRefreshRun(completedAt, now = Date.now()) {
  const completedAtMs = completedAt == null ? NaN : new Date(completedAt).getTime();
  return Number.isFinite(completedAtMs) && Number.isFinite(now) &&
    completedAtMs <= now && now - completedAtMs <= MAX_PRICE_REFRESH_RUN_AGE_MS;
}
const COUNTRY_CURRENCY = Object.freeze({ AF: 'AFN', PK: 'PKR', IN: 'INR', BD: 'BDT' });
const OPERATOR_ALIASES = Object.freeze({
  AF: Object.freeze({ 'ATOMA AFGHANISTAN': 'ATOMA' }),
});

function canonicalOperator(country, value) {
  const label = String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
  return OPERATOR_ALIASES[country]?.[label] || label;
}

function exactEuroCents(value) {
  const text = String(value == null ? '' : value).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function numericAmount(value) {
  const text = String(value == null ? '' : value).trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function isPriceOnlyMismatch(item) {
  return item?.status === 'mismatch' &&
    Array.isArray(item.differences) &&
    item.differences.length > 0 &&
    item.differences.every((field) => PRICE_ONLY_DIFFERENCES.has(field));
}

function classifyPriceRefreshItem(item, catalogRows) {
  if (!isPriceOnlyMismatch(item)) return { status: 'not_price_only_mismatch' };
  const expected = item.expected || {};
  const provider = item.provider || {};
  if (expected.productType !== 'FIXED_VALUE_RECHARGE' || provider.productType !== 'FIXED_VALUE_RECHARGE') {
    return { status: 'unsupported_product_type' };
  }
  if (expected.service !== 'Mobile' || provider.service !== 'Mobile') {
    return { status: 'unsupported_service' };
  }
  if (String(expected.country || '').toUpperCase() !== String(provider.country || '').toUpperCase() ||
      String(expected.productId || item.product_id) !== String(provider.productId || '') ||
      canonicalOperator(expected.country, expected.operator) !== canonicalOperator(provider.country, provider.operator) ||
      String(expected.subservice || '') !== String(provider.subservice || '') ||
      String(expected.destinationCurrency || '').toUpperCase() !== String(provider.destinationCurrency || '').toUpperCase() ||
      numericAmount(expected.destinationAmount) !== numericAmount(provider.destinationAmount)) {
    return { status: 'provider_identity_mismatch' };
  }
  const country = String(expected.country || '').toUpperCase();
  const currency = String(expected.destinationCurrency || '').toUpperCase();
  if (COUNTRY_CURRENCY[country] !== currency) return { status: 'unsupported_destination_currency' };
  if (String(provider.wholesalePriceCurrency || '').toUpperCase() !== 'EUR' ||
      String(provider.retailPriceCurrency || '').toUpperCase() !== 'EUR') {
    return { status: 'provider_price_currency_invalid' };
  }
  const retailCents = exactEuroCents(provider.retailPriceEur);
  const wholesaleCents = exactEuroCents(provider.wholesalePriceEur);
  if (retailCents == null || wholesaleCents == null || retailCents < wholesaleCents) {
    return { status: 'provider_eur_prices_invalid' };
  }
  if (!Array.isArray(catalogRows) || catalogRows.length === 0) return { status: 'catalog_product_not_found' };
  if (catalogRows.length !== 1) return { status: 'catalog_product_ambiguous' };
  const catalog = catalogRows[0];
  const sameCatalogIdentity =
    String(catalog.product_id) === String(expected.productId) &&
    String(catalog.country || '').toUpperCase() === country &&
    canonicalOperator(country, catalog.operator) === canonicalOperator(country, expected.operator) &&
    numericAmount(catalog.amount) === numericAmount(expected.destinationAmount) &&
    String(catalog.currency || '').toUpperCase() === currency &&
    String(catalog.product_type || '').toUpperCase() === 'FIXED_VALUE_RECHARGE' &&
    String(catalog.service_name || '') === 'Mobile' &&
    String(catalog.subservice_name || '') === String(expected.subservice || '');
  if (!sameCatalogIdentity) return { status: 'catalog_identity_mismatch' };
  if (catalog.active === true) return { status: 'active_product_requires_separate_review' };
  if (Number(catalog.price_eur_cents) === retailCents &&
      Number(catalog.wholesale_price_eur_cents) === wholesaleCents) {
    return { status: 'already_current' };
  }
  return { status: 'eligible', retailCents, wholesaleCents, catalog };
}

function classifyPricingFailure(error) {
  const message = String(error?.message || 'Pricing could not be verified.').slice(0, 180);
  return {
    status: message === 'DT One Retail price cannot cover DT One Wholesale, Stripe fees, and the configured PGNT fee.'
      ? 'margin_blocked'
      : 'unverified',
    message,
  };
}

function registerDtOneMasterPriceRefreshRoutes({
  app, express, pool, requireAdmin, getPricingSettings, resolveProductPricing, calculateFinalPrice,
}) {
  if (!app || !express || !pool || typeof requireAdmin !== 'function' ||
      typeof getPricingSettings !== 'function' || typeof resolveProductPricing !== 'function' ||
      typeof calculateFinalPrice !== 'function') {
    throw new Error('DT One bulk price refresh routes require the app, database, admin middleware, and pricing functions.');
  }

  async function loadPlan(runId, client) {
    const run = await client.query(
      `SELECT r.id, r.status, r.source_sha256, r.api_origin, r.total_products, r.completed_at,
              COUNT(i.product_id) FILTER (WHERE i.status IN ('matched','mismatch','missing_at_provider')) AS verified_item_count,
              COUNT(i.product_id) FILTER (WHERE i.status = 'lookup_error') AS lookup_error_count,
              COUNT(i.product_id) FILTER (WHERE i.status = 'pending') AS pending_item_count,
              COUNT(i.product_id) FILTER (WHERE i.status = 'in_progress') AS in_progress_item_count
         FROM dtone_master_reconciliation_runs r
         LEFT JOIN dtone_master_reconciliation_items i ON i.run_id = r.id
        WHERE r.id = $1
        GROUP BY r.id`,
      [runId]
    );
    if (!run.rowCount) return null;
    const runSummary = run.rows[0];
    if (runSummary.status !== 'completed' || !isFreshPriceRefreshRun(runSummary.completed_at) || Number(runSummary.total_products) !== 2080 ||
        Number(runSummary.verified_item_count) !== 2080 ||
        Number(runSummary.lookup_error_count) !== 0 ||
        Number(runSummary.pending_item_count) !== 0 ||
        Number(runSummary.in_progress_item_count) !== 0 ||
        ![LATEST_EXPORT_SHA256, CSV_SOURCE_SHA256].includes(String(runSummary.source_sha256).toLowerCase())) {
      return { run: runSummary, invalidRun: true, rows: [] };
    }
    const result = await client.query(
      `SELECT i.product_id, i.expected, i.provider, i.status, i.differences,
              p.id AS catalog_id, p.product_id AS catalog_product_id,
              p.country AS catalog_country, p.operator AS catalog_operator,
              p.amount AS catalog_amount, p.currency AS catalog_currency,
              p.product_type AS catalog_product_type, p.service_name AS catalog_service_name,
              p.subservice_name AS catalog_subservice_name,
              p.price_eur_cents AS previous_retail_cents,
              p.wholesale_price_eur_cents AS previous_wholesale_cents,
              p.active AS catalog_active
         FROM dtone_master_reconciliation_items i
         LEFT JOIN product_catalog p
           ON p.product_id::text = i.product_id AND p.country = i.country_code
        WHERE i.run_id = $1 AND i.status = 'mismatch'
        ORDER BY i.product_id::bigint ASC`,
      [runId]
    );
    const grouped = new Map();
    for (const row of result.rows) {
      const key = String(row.product_id);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(row);
    }
    const rows = [];
    for (const [productId, matches] of grouped) {
      const first = matches[0];
      const catalogRows = matches.filter((row) => row.catalog_id != null).map((row) => ({
        id: row.catalog_id, product_id: row.catalog_product_id, country: row.catalog_country,
        operator: row.catalog_operator, amount: row.catalog_amount, currency: row.catalog_currency,
        product_type: row.catalog_product_type, service_name: row.catalog_service_name,
        subservice_name: row.catalog_subservice_name, price_eur_cents: row.previous_retail_cents,
        wholesale_price_eur_cents: row.previous_wholesale_cents, active: row.catalog_active,
      }));
      rows.push({
        product_id: productId,
        expected: first.expected,
        provider: first.provider,
        status: first.status,
        differences: first.differences,
        catalogRows,
      });
    }
    return { run: run.rows[0], invalidRun: false, rows };
  }

  async function buildPreview(plan, client) {
    const counts = {};
    const candidates = [];
    const classificationSamples = {};
    for (const item of plan.rows) {
      const decision = classifyPriceRefreshItem(item, item.catalogRows);
      counts[decision.status] = (counts[decision.status] || 0) + 1;
      if (!classificationSamples[decision.status]) classificationSamples[decision.status] = [];
      if (classificationSamples[decision.status].length < 5) {
        classificationSamples[decision.status].push({
          productId: String(item.product_id),
          expectedProductType: String(item.expected?.productType || ''),
          providerProductType: String(item.provider?.productType || ''),
          expectedService: String(item.expected?.service || ''),
          providerService: String(item.provider?.service || ''),
          differences: Array.isArray(item.differences) ? item.differences : [],
          catalogRowsFound: Array.isArray(item.catalogRows) ? item.catalogRows.length : 0,
        });
      }
      if (decision.status === 'eligible') {
        let marginStatus = 'unverified';
        let marginError = null;
        try {
          const countryPricing = await getPricingSettings(client, item.expected.country);
          const productPricing = await resolveProductPricing(
            client,
            item.expected.country,
            item.expected.operator,
            { wholesalePriceCents: decision.wholesaleCents },
            countryPricing
          );
          calculateFinalPrice({
            priceCents: decision.retailCents,
            wholesalePriceCents: decision.wholesaleCents,
          }, productPricing);
          marginStatus = 'margin_ok';
        } catch (error) {
          // Only a confirmed Retail margin shortfall is margin_blocked.
          // Configuration, database and unexpected failures remain unverified.
          const failure = classifyPricingFailure(error);
          marginStatus = failure.status;
          marginError = failure.message;
        }
        candidates.push({
          productId: String(item.product_id),
          country: String(item.expected.country || '').toUpperCase(),
          operator: item.expected.operator,
          service: String(item.expected.service || ''),
          subservice: String(item.expected.subservice || ''),
          previousRetailCents: Number(decision.catalog.price_eur_cents),
          previousWholesaleCents: Number(decision.catalog.wholesale_price_eur_cents),
          providerRetailCents: decision.retailCents,
          providerWholesaleCents: decision.wholesaleCents,
          marginStatus,
          marginError,
        });
      }
    }
    const approvalGroups = new Map();
    for (const candidate of candidates) {
      const key = [
        candidate.country,
        canonicalOperator(candidate.country, candidate.operator),
        String(candidate.service || ''),
        String(candidate.subservice || ''),
      ].join('|');
      if (!approvalGroups.has(key)) {
        approvalGroups.set(key, {
          groupKey: key,
          country: candidate.country,
          operator: canonicalOperator(candidate.country, candidate.operator),
          service: candidate.service,
          subservice: candidate.subservice,
          eligibleCount: 0,
          marginBlockedCount: 0,
          unverifiedCount: 0,
          sampleProductId: null,
          productIds: [],
        });
      }
      const group = approvalGroups.get(key);
      if (candidate.marginStatus === 'margin_ok') {
        group.eligibleCount += 1;
        group.productIds.push(candidate.productId);
        if (!group.sampleProductId) group.sampleProductId = candidate.productId;
      } else if (candidate.marginStatus === 'margin_blocked') {
        group.marginBlockedCount += 1;
      } else {
        group.unverifiedCount += 1;
      }
    }
    return {
      runId: plan.run.id,
      status: 'preview',
      totalMismatchItems: plan.rows.length,
      counts,
      classificationSamples,
      candidates,
      approvalGroups: [...approvalGroups.values()],
      safeToApply: candidates.some((candidate) => candidate.marginStatus === 'margin_ok'),
      productActivationChanged: false,
      pricingSettingsChanged: false,
      paymentsCreated: false,
      topupsCreated: false,
      note: 'Only exact-identity disabled FIXED_VALUE_RECHARGE Mobile catalog rows are eligible. Provider Retail/Wholesale values are copied exactly in EUR cents. Margin-blocked products remain disabled; active, ranged, PIN, missing and ambiguous products are skipped.',
    };
  }

  app.get('/api/admin/dtone/master-reconciliation/runs/:runId/price-refresh-preview', requireAdmin, async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(String(req.params.runId || ''))) {
      return res.status(400).json({ error: 'Invalid reconciliation run ID.' });
    }
    const client = await pool.connect();
    try {
      const plan = await loadPlan(req.params.runId, client);
      if (!plan) return res.status(404).json({ error: 'Reconciliation run not found.' });
      if (plan.invalidRun) return res.status(409).json({ error: 'Only a fully verified 2,080-product DT One run completed within the last 24 hours can be used for price refresh.' });
      return res.json(await buildPreview(plan, client));
    } catch (error) {
      console.error('DT One price refresh preview failed:', error.message);
      return res.status(500).json({ error: 'Could not safely preview DT One price corrections.' });
    } finally {
      client.release();
    }
  });

  app.post('/api/admin/dtone/master-reconciliation/runs/:runId/price-refresh-approve-network', express.json(), requireAdmin, async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(String(req.params.runId || ''))) {
      return res.status(400).json({ error: 'Invalid reconciliation run ID.' });
    }
    if (req.body?.confirmNetworkPriceRefresh !== true) {
      return res.status(400).json({ confirmationRequired: true, error: 'Explicit network price approval is required.' });
    }
    const sampleProductId = String(req.body?.sampleProductId || '');
    if (!/^[0-9]+$/.test(sampleProductId)) {
      return res.status(400).json({ error: 'Provide one exact eligible sample Product ID for this network.' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const plan = await loadPlan(req.params.runId, client);
      if (!plan) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Reconciliation run not found.' });
      }
      if (plan.invalidRun) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Only a fully verified 2,080-product DT One run completed within the last 24 hours can be used for price refresh.' });
      }
      const preview = await buildPreview(plan, client);
      const sample = preview.candidates.find((item) =>
        String(item.productId) === sampleProductId && item.marginStatus === 'margin_ok'
      );
      if (!sample) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'The sample product is no longer eligible or does not meet the Stripe + PGNT margin requirements.' });
      }
      const groupOperator = canonicalOperator(sample.country, sample.operator);
      const groupCandidates = preview.candidates.filter((item) =>
        item.marginStatus === 'margin_ok' &&
        item.country === sample.country &&
        canonicalOperator(item.country, item.operator) === groupOperator &&
        String(item.service || '') === String(sample.service || '') &&
        String(item.subservice || '') === String(sample.subservice || '')
      );
      if (!groupCandidates.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'No eligible products remain in this exact network/service group.' });
      }
      const applied = [];
      const skipped = { margin_blocked: preview.candidates.filter((x) =>
        x.country === sample.country && canonicalOperator(x.country, x.operator) === groupOperator &&
        String(x.service || '') === String(sample.service || '') &&
        String(x.subservice || '') === String(sample.subservice || '') && x.marginStatus === 'margin_blocked').length,
        unverified: preview.candidates.filter((x) =>
        x.country === sample.country && canonicalOperator(x.country, x.operator) === groupOperator &&
        String(x.service || '') === String(sample.service || '') &&
        String(x.subservice || '') === String(sample.subservice || '') && x.marginStatus === 'unverified').length,
      };
      for (const candidate of groupCandidates) {
        const item = plan.rows.find((row) => String(row.product_id) === String(candidate.productId));
        if (!item) continue;
        const decision = classifyPriceRefreshItem(item, item.catalogRows);
        if (decision.status !== 'eligible') continue;
        const updated = await client.query(
          `UPDATE product_catalog
              SET price_eur_cents = $1, wholesale_price_eur_cents = $2, updated_at = NOW()
            WHERE id = $3 AND product_id = $4::bigint AND country = $5
              AND active = FALSE
              AND price_eur_cents IS NOT DISTINCT FROM $6
              AND wholesale_price_eur_cents IS NOT DISTINCT FROM $7
            RETURNING id`,
          [candidate.providerRetailCents, candidate.providerWholesaleCents,
            decision.catalog.id, candidate.productId, candidate.country,
            candidate.previousRetailCents, candidate.previousWholesaleCents]
        );
        if (updated.rowCount !== 1) {
          skipped.concurrent_change = (skipped.concurrent_change || 0) + 1;
          continue;
        }
        await client.query(
          `INSERT INTO dtone_catalog_price_refresh_audit
             (run_id, product_id, country_code, product_catalog_id,
              previous_retail_cents, previous_wholesale_cents,
              provider_retail_cents, provider_wholesale_cents, margin_status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (run_id, product_id) DO NOTHING`,
          [req.params.runId, candidate.productId, candidate.country, decision.catalog.id,
            candidate.previousRetailCents, candidate.previousWholesaleCents,
            candidate.providerRetailCents, candidate.providerWholesaleCents, candidate.marginStatus]
        );
        applied.push(candidate.productId);
      }
      if (applied.length > 0) {
        await client.query(
          `INSERT INTO dtone_network_price_approvals
             (run_id, country_code, operator_key, service_name, subservice_name, sample_product_id, approved_product_count)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (run_id, country_code, operator_key, service_name, subservice_name)
           DO UPDATE SET sample_product_id = EXCLUDED.sample_product_id,
                         approved_product_count = EXCLUDED.approved_product_count,
                         approved_at = NOW()`,
          [req.params.runId, sample.country, groupOperator, sample.service, sample.subservice,
            sampleProductId, applied.length]
        );
      }
      await client.query('COMMIT');
      return res.json({
        applied: true,
        runId: req.params.runId,
        approvalMode: 'network_sample_approval',
        approvedNetwork: { country: sample.country, operator: groupOperator, service: sample.service, subservice: sample.subservice },
        sampleProductId,
        updatedProducts: applied.length,
        updatedProductIds: applied,
        eligibleProductsInGroup: groupCandidates.length,
        skipped,
        productActivationChanged: false,
        pricingSettingsChanged: false,
        paymentsCreated: false,
        topupsCreated: false,
        note: 'One admin approval authorizes only this exact country/operator/service/subservice group. Only margin_ok disabled products were price-corrected; margin-blocked or unverified products remain unchanged and disabled. No product was activated.',
      });
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      console.error('DT One network price approval failed:', error.message);
      return res.status(500).json({ applied: false, error: 'Could not safely approve and refresh this DT One network group.' });
    } finally {
      client.release();
    }
  });
}

module.exports = {
  exactEuroCents,
  isPriceOnlyMismatch,
  classifyPriceRefreshItem,
  classifyPricingFailure,
  isFreshPriceRefreshRun,
  MAX_PRICE_REFRESH_RUN_AGE_MS,
  registerDtOneMasterPriceRefreshRoutes,
};
