BEGIN;

INSERT INTO dtone_master_reconciliation_runs
  (id, source_file_name, source_sha256, api_origin, sheet_name, report_version,
   total_products, country_counts, product_type_counts, status)
VALUES
  ('03800000-0000-4000-8000-000000000001', 'approved-1960.xlsx', repeat('a', 64),
   'https://api.dtone.com', 'All_Products', 1, 1960, '{}'::jsonb, '{}'::jsonb, 'queued'),
  ('03800000-0000-4000-8000-000000000002', 'approved-2080.xlsx', repeat('b', 64),
   'https://api.dtone.com', 'All_Products', 1, 2080, '{}'::jsonb, '{}'::jsonb, 'queued');

DO $$
BEGIN
  BEGIN
    INSERT INTO dtone_master_reconciliation_runs
      (id, source_file_name, source_sha256, api_origin, sheet_name, report_version,
       total_products, country_counts, product_type_counts, status)
    VALUES
      ('03800000-0000-4000-8000-000000000003', 'unsupported.xlsx', repeat('c', 64),
       'https://api.dtone.com', 'All_Products', 1, 2079, '{}'::jsonb, '{}'::jsonb, 'queued');
    RAISE EXCEPTION 'The reconciliation total_products constraint accepted unsupported count 2079.';
  EXCEPTION
    WHEN check_violation THEN
      NULL;
  END;
END $$;

ROLLBACK;
