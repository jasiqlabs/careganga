-- Keep original private documents bound to their draft; after approval, the
-- live department can read those originals without rewriting ownership.
ALTER TABLE cg19_upload_intent ADD COLUMN department_draft_id uuid,
 ADD CONSTRAINT fk_cg19_department_draft_intent FOREIGN KEY(realm_id,department_draft_id,proposal_revision) REFERENCES cg02_department_draft_revision(root_realm_id,draft_id,version) ON DELETE RESTRICT,
 ADD CONSTRAINT uq_cg19_department_draft_intent UNIQUE(id,realm_id,department_draft_id,proposal_revision);
ALTER TABLE cg19_stored_file ADD COLUMN department_draft_id uuid,
 ADD CONSTRAINT fk_cg19_department_draft_file FOREIGN KEY(realm_id,department_draft_id,proposal_revision) REFERENCES cg02_department_draft_revision(root_realm_id,draft_id,version) ON DELETE RESTRICT,
 ADD CONSTRAINT fk_cg19_department_draft_file_intent FOREIGN KEY(upload_intent_id,realm_id,department_draft_id,proposal_revision) REFERENCES cg19_upload_intent(id,realm_id,department_draft_id,proposal_revision) ON DELETE RESTRICT,
 ADD CONSTRAINT uq_cg19_department_draft_file UNIQUE(id,realm_id,department_draft_id,proposal_revision);
DO $draft$
DECLARE rec record; original text; extra text;
BEGIN
 FOR rec IN SELECT * FROM (VALUES
 ('cg19_upload_intent','cg19_upload_intent_owner_kind_check','OWNER'),('cg19_stored_file','cg19_stored_file_owner_kind_check','OWNER'),
 ('cg19_upload_intent','cg19_intent_branch_source','SOURCE'),('cg19_stored_file','cg19_file_branch_source','SOURCE'),
 ('cg19_upload_intent','cg19_intent_source_classification','CLASS')) AS v(table_name,constraint_name,guard_kind)
 LOOP
  SELECT substring(pg_get_constraintdef(oid) FROM 7) INTO original FROM pg_constraint
  WHERE conrelid=rec.table_name::regclass AND conname=rec.constraint_name AND contype='c';
  IF original IS NULL THEN RAISE EXCEPTION 'Original CG19 owner constraint missing: %',rec.constraint_name; END IF;
  IF rec.guard_kind='OWNER' THEN extra:='owner_kind=''CG02_DEPARTMENT_DRAFT''';
  ELSIF rec.guard_kind='CLASS' THEN extra:='owner_kind=''CG02_DEPARTMENT_DRAFT'' AND classification=''DEPARTMENT_COMPLIANCE'' AND mime IN(''image/jpeg'',''image/png'',''image/webp'',''application/pdf'')';
  ELSE extra:='owner_kind=''CG02_DEPARTMENT_DRAFT'' AND department_draft_id IS NOT NULL AND num_nonnulls(case_id,registration_id,registration_draft_version,branch_id,branch_version,voucher_id,voucher_version,claim_id,claim_version,reconciliation_id,health_provider_id,health_center_id,health_doctor_id,health_source_version,support_case_id,hr_application_id,hr_source_version,inventory_receipt_id,inventory_operation_id,project_id,activity_id,visit_id,beneficiary_id,department_id)=0';
  END IF;
  EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I',rec.table_name,rec.constraint_name);
  EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (((%s) OR (%s)) IS TRUE)',rec.table_name,rec.constraint_name,original,extra);
 END LOOP;
END; $draft$;
ALTER TABLE cg19_upload_intent ADD CONSTRAINT ck_cg19_department_draft_intent CHECK((owner_kind='CG02_DEPARTMENT_DRAFT')=(department_draft_id IS NOT NULL));
ALTER TABLE cg19_stored_file ADD CONSTRAINT ck_cg19_department_draft_file CHECK((owner_kind='CG02_DEPARTMENT_DRAFT')=(department_draft_id IS NOT NULL)),
 ADD CONSTRAINT ck_cg19_department_draft_mime CHECK(owner_kind<>'CG02_DEPARTMENT_DRAFT' OR original_mime IN('image/jpeg','image/png','image/webp','application/pdf'));
CREATE FUNCTION cg19_department_draft_identity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.department_draft_id IS DISTINCT FROM OLD.department_draft_id THEN RAISE EXCEPTION 'Department draft document owner is immutable'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg19_department_draft_intent_identity BEFORE UPDATE ON cg19_upload_intent FOR EACH ROW EXECUTE FUNCTION cg19_department_draft_identity_guard();
CREATE TRIGGER cg19_department_draft_file_identity BEFORE UPDATE ON cg19_stored_file FOR EACH ROW EXECUTE FUNCTION cg19_department_draft_identity_guard();
CREATE INDEX ix_cg19_department_draft_files ON cg19_stored_file(realm_id,department_draft_id,created_at DESC,id DESC) WHERE owner_kind='CG02_DEPARTMENT_DRAFT' AND revoked_at IS NULL;
ALTER TABLE cg19_department_evidence_event ALTER COLUMN department_id DROP NOT NULL,ADD COLUMN department_draft_id uuid,
 ADD CONSTRAINT ck_cg19_department_evidence_owner CHECK(num_nonnulls(department_id,department_draft_id)=1),
 ADD CONSTRAINT fk_cg19_department_draft_event FOREIGN KEY(realm_id,department_draft_id,source_revision) REFERENCES cg02_department_draft_revision(root_realm_id,draft_id,version) ON DELETE RESTRICT,
 ADD CONSTRAINT fk_cg19_department_draft_event_intent FOREIGN KEY(intent_ref,realm_id,department_draft_id,source_revision) REFERENCES cg19_upload_intent(id,realm_id,department_draft_id,proposal_revision) ON DELETE RESTRICT,
 ADD CONSTRAINT fk_cg19_department_draft_event_file FOREIGN KEY(file_ref,realm_id,department_draft_id,source_revision) REFERENCES cg19_stored_file(id,realm_id,department_draft_id,proposal_revision) ON DELETE RESTRICT;
