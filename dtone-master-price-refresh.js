'use strict';

const { LATEST_EXPORT_SHA256 } = require('./dtone-master-workbook-parser');

const PRICE_ONLY_DIFFERENCES = new Set(['retailPriceEur', 'wholesalePriceEur']);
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
      'SELECT id, status, source_sha256, api_origin, total_products FROM dtone_master_reconciliation_runs WHERE id = $1',
      [runId]
    );
    if (!run.rowCount) return null;
    if (run.rows[0].status !== 'completed' || Number(run.rows[0].total_products) !== 2080 ||
        String(run.rows[0].source_sha256).toLowerCase() !== LATEST_EXPORT_SHA256) {
      return { run: run.rows[0], invalidRun: true, rows: [] };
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
    for (const item of plan.rows) {
      const decision = classifyPriceRefreshItem(item, item.catalogRows);
      counts[decision.status] = (counts[decision.status] || 0) + 1;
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
          marginStatus = 'margin_blocked';
          marginError = String(error?.message || 'Pricing margin could not be verified.').slice(0, 180);
        }
        candidates.push({
          productId: item.product_id,
          country: item.expected.country,
          operator: item.expected.operator,
          previousRetailCents: Number(decision.catalog.price_eur_cents),
          previousWholesaleCents: Number(decision.catalog.wholesale_price_eur_cents),
          providerRetailCents: decision.retailCents,
          providerWholesaleCents: decision.wholesaleCents,
          marginStatus,
          marginError,
        });
      }
    }
    return {
      runId: plan.run.id,
      status: 'preview',
      totalMismatchItems: plan.rows.length,
      counts,
      candidates,
      safeToApply: candidates.length > 0,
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
      if (plan.invalidRun) return res.status(409).json({ error: 'Only a completed 2,080-product DT One verification run can be used.' });
      return res.json(await buildPreview(plan, client));
    } catch (error) {
      console.error('DT One price refresh preview failed:', error.message);
      return res.status(500).json({ error: 'Could not safely preview DT One price corrections.' });
    } finally {
      client.release();
    }
  });

  app.post('/api/admin/dtone/master-reconciliation/runs/:runId/price-refresh-apply', express.json(), requireAdmin, async (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(String(req.params.runId || ''))) {
      return res.status(400).json({ error: 'Invalid reconciliation run ID.' });
    }
    if (req.body?.confirmPriceRefresh !== true) {
      return res.status(400).json({ confirmationRequired: true, error: 'Explicit price refresh confirmation is required.' });
    }
    const requestedIds = req.body?.productIds;
    if (!Array.isArray(requestedIds) || requestedIds.length < 1 || requestedIds.length > 2080 ||
        requestedIds.some((id) => !/^[0-9]+$/.test(String(id))) ||
        new Set(requestedIds.map(String)).size !== requestedIds.length) {
      return res.status(400).json({
        error: 'Select one or more exact Product IDs for explicit admin approval.',
        approvalRequiredPerProduct: true,
      });
    }
    const selectedIds = new Set(requestedIds.map(String));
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
        return res.status(409).json({ error: 'Only a completed 2,080-product DT One verification run can be used.' });
      }
      const preview = await buildPreview(plan, client);
      const applied = [];
      const skipped = { ...preview.counts };
      const eligibleById = new Map(preview.candidates.map((candidate) => [String(candidate.productId), candidate]));
      const notEligible = [...selectedIds].filter((id) => !eligibleById.has(id));
      if (notEligible.length) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'One or more selected products are no longer eligible. Refresh the preview before approving.',
          notEligibleProductIds: notEligible,
          approvalRequiredPerProduct: true,
        });
      }
      for (const candidate of preview.candidates) {
        if (!selectedIds.has(String(candidate.productId))) continue;
        if (candidate.marginStatus === 'margin_blocked' || candidate.marginStatus === 'unverified') {
          // Prices are still corrected to provider truth; the existing checkout
          // margin guard keeps these disabled products unpurchasable.
        }
        const item = plan.rows.find((row) => row.product_id === candidate.productId);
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
      await client.query('COMMIT');
      return res.json({
        applied: true,
        runId: req.params.runId,
        updatedProducts: applied.length,
        updatedProductIds: applied,
        selectedForApproval: [...selectedIds],
        approvalMode: selectedIds.size === 1 ? 'single_product' : 'explicitly_selected_products',
        approvalRequiredPerProduct: true,
        skipped,
        pricesFrom: 'verified DT One provider detail responses in the completed read-only run',
        productActivationChanged: false,
        pricingSettingsChanged: false,
        paymentsCreated: false,
        topupsCreated: false,
        note: 'Only disabled, exact-identity fixed Mobile products were updated. Margin-blocked products remain disabled and checkout remains fail-closed.',
      });
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      console.error('DT One bulk price refresh failed:', error.message);
      return res.status(500).json({ applied: false, error: 'Could not safely apply DT One provider prices.' });
    } finally {
      client.release();
    }
  });
}

module.exports = {
  exactEuroCents,
  isPriceOnlyMismatch,
  classifyPriceRefreshItem,
  registerDtOneMasterPriceRefreshRoutes,
};
