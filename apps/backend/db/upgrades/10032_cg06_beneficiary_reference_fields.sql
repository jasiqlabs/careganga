-- CG-06 reference intake completeness: guardian name, remarks, planned scheme/assistance type,
-- normalized planned benefit line items, and database-backed assistance type options.
-- Strictly additive & backward-compatible for all existing beneficiary records.
ALTER TABLE beneficiary
 ADD COLUMN guardian_name text CHECK(guardian_name IS NULL OR char_length(btrim(guardian_name)) BETWEEN 2 AND 160),
 ADD COLUMN remarks text CHECK(remarks IS NULL OR char_length(btrim(remarks)) BETWEEN 2 AND 300),
 ADD COLUMN benefit_scheme text CHECK(benefit_scheme IS NULL OR char_length(btrim(benefit_scheme)) BETWEEN 2 AND 160),
 ADD COLUMN assistance_type text CHECK(assistance_type IS NULL OR char_length(btrim(assistance_type)) BETWEEN 2 AND 80),
 ADD COLUMN planned_benefit_amount_minor bigint CHECK(planned_benefit_amount_minor IS NULL OR planned_benefit_amount_minor BETWEEN 0 AND 999999999999999);

CREATE TABLE beneficiary_benefit_item (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 root_realm_id uuid NOT NULL,
 beneficiary_id uuid NOT NULL,
 line_order integer NOT NULL CHECK(line_order BETWEEN 1 AND 50),
 item_label text NOT NULL CHECK(char_length(btrim(item_label)) BETWEEN 2 AND 160),
 quantity numeric(14,3) NOT NULL CHECK(quantity > 0 AND quantity <= 1000000),
 unit_amount_minor bigint NOT NULL CHECK(unit_amount_minor BETWEEN 0 AND 99999999999999),
 total_amount_minor bigint NOT NULL CHECK(total_amount_minor BETWEEN 0 AND 999999999999999),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(root_realm_id, id),
 UNIQUE(root_realm_id, beneficiary_id, line_order),
 FOREIGN KEY(root_realm_id, beneficiary_id) REFERENCES beneficiary(root_realm_id, id) ON DELETE RESTRICT
);

CREATE INDEX ix_cg06_benefit_item_beneficiary
 ON beneficiary_benefit_item(root_realm_id, beneficiary_id, line_order);

DO $cg06$
DECLARE rec record;
BEGIN
 FOR rec IN
  SELECT c.conrelid::regclass::text AS table_name, c.conname AS constraint_name
  FROM pg_constraint c
  WHERE c.conrelid IN ('operation_option_default'::regclass, 'operation_option_custom'::regclass)
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%beneficiaryType%'
 LOOP
  EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', rec.table_name, rec.constraint_name);
  EXECUTE format(
   'ALTER TABLE %s ADD CONSTRAINT %I CHECK (kind IN(''projectCategory'',''fundingSource'',''taskType'',''visitType'',''activityCategory'',''activityType'',''beneficiaryType'',''beneficiaryCategory'',''guardianOccupation'',''incomeGroup'',''assistanceType''))',
   rec.table_name, rec.constraint_name
  );
 END LOOP;
END;
$cg06$;

INSERT INTO operation_option_default(kind, label, sort_order) VALUES
 ('assistanceType', 'Financial Assistance', 1),
 ('assistanceType', 'Material / Kit Support', 2),
 ('assistanceType', 'Medical Assistance', 3),
 ('assistanceType', 'Education Support', 4),
 ('assistanceType', 'Food & Nutrition', 5),
 ('assistanceType', 'Livelihood Support', 6),
 ('assistanceType', 'Other', 7)
ON CONFLICT DO NOTHING;
