-- Add a CG02 department owner to the original CG19 scanned-file authority.
-- Keep every existing owner predicate intact. No change to historical files.
ALTER TABLE cg19_upload_intent ADD COLUMN department_id uuid,
 ADD CONSTRAINT fk_cg19_department_intent FOREIGN KEY(department_id,realm_id) REFERENCES department(id,root_realm_id) ON DELETE RESTRICT,
 ADD CONSTRAINT uq_cg19_department_intent UNIQUE(id,realm_id,department_id,proposal_revision);
ALTER TABLE cg19_stored_file ADD COLUMN department_id uuid,
 ADD CONSTRAINT fk_cg19_department_file FOREIGN KEY(department_id,realm_id) REFERENCES department(id,root_realm_id) ON DELETE RESTRICT,
 ADD CONSTRAINT fk_cg19_department_file_intent FOREIGN KEY(upload_intent_id,realm_id,department_id,proposal_revision)
 REFERENCES cg19_upload_intent(id,realm_id,department_id,proposal_revision) ON DELETE RESTRICT,
 ADD CONSTRAINT uq_cg19_department_file UNIQUE(id,realm_id,department_id,proposal_revision);
DO $department$
DECLARE rec record; original text; extra text;
BEGIN
 FOR rec IN SELECT * FROM (VALUES
 ('cg19_upload_intent','cg19_upload_intent_owner_kind_check','OWNER'),
 ('cg19_stored_file','cg19_stored_file_owner_kind_check','OWNER'),
 ('cg19_upload_intent','cg19_intent_branch_source','SOURCE'),
 ('cg19_stored_file','cg19_file_branch_source','SOURCE'),
 ('cg19_upload_intent','cg19_intent_source_classification','CLASS')
 ) AS v(table_name,constraint_name,guard_kind)
 LOOP
  SELECT substring(pg_get_constraintdef(oid) FROM 7) INTO original FROM pg_constraint
   WHERE conrelid=rec.table_name::regclass AND conname=rec.constraint_name AND contype='c';
  IF original IS NULL THEN RAISE EXCEPTION 'Original CG19 owner constraint missing: %',rec.constraint_name; END IF;
  IF rec.guard_kind='OWNER' THEN extra:='owner_kind=''CG02_DEPARTMENT''';
  ELSIF rec.guard_kind='CLASS' THEN extra:='owner_kind=''CG02_DEPARTMENT'' AND classification=''DEPARTMENT_COMPLIANCE'' AND mime IN(''image/jpeg'',''image/png'',''image/webp'',''application/pdf'')';
  ELSE extra:='owner_kind=''CG02_DEPARTMENT'' AND department_id IS NOT NULL AND num_nonnulls(case_id,registration_id,registration_draft_version,branch_id,branch_version,voucher_id,voucher_version,claim_id,claim_version,reconciliation_id,health_provider_id,health_center_id,health_doctor_id,health_source_version,support_case_id,hr_application_id,hr_source_version,inventory_receipt_id,inventory_operation_id,project_id,activity_id,visit_id,beneficiary_id)=0';
  END IF;
  EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I',rec.table_name,rec.constraint_name);
  EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (((%s) OR (%s)) IS TRUE)',rec.table_name,rec.constraint_name,original,extra);
 END LOOP;
END; $department$;
ALTER TABLE cg19_upload_intent ADD CONSTRAINT cg19_department_intent_disjoint CHECK ((owner_kind='CG02_DEPARTMENT')=(department_id IS NOT NULL));
ALTER TABLE cg19_stored_file ADD CONSTRAINT cg19_department_file_disjoint CHECK ((owner_kind='CG02_DEPARTMENT')=(department_id IS NOT NULL)),
 ADD CONSTRAINT cg19_department_file_mime CHECK(owner_kind<>'CG02_DEPARTMENT' OR original_mime IN('image/jpeg','image/png','image/webp','application/pdf'));
CREATE INDEX ix_cg19_department_files ON cg19_stored_file(realm_id,department_id,created_at DESC,id DESC) WHERE owner_kind='CG02_DEPARTMENT' AND revoked_at IS NULL;
CREATE FUNCTION cg19_department_evidence_identity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.department_id IS DISTINCT FROM OLD.department_id THEN RAISE EXCEPTION 'Department document owner is immutable'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg19_department_intent_identity BEFORE UPDATE ON cg19_upload_intent FOR EACH ROW EXECUTE FUNCTION cg19_department_evidence_identity_guard();
CREATE TRIGGER cg19_department_file_identity BEFORE UPDATE ON cg19_stored_file FOR EACH ROW EXECUTE FUNCTION cg19_department_evidence_identity_guard();
CREATE TABLE cg19_department_evidence_event(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), realm_id uuid NOT NULL,department_id uuid NOT NULL,actor_ref uuid NOT NULL,
 intent_ref uuid,file_ref uuid,source_revision integer NOT NULL CHECK(source_revision>0),
 action text NOT NULL CHECK(action IN('UPLOAD_INITIATED','UPLOAD_VERIFIED','UPLOAD_REJECTED','UPLOAD_UNKNOWN','FILE_READ')),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(department_id,realm_id) REFERENCES department(id,root_realm_id) ON DELETE RESTRICT,
 FOREIGN KEY(actor_ref,realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,
 FOREIGN KEY(intent_ref,realm_id,department_id,source_revision) REFERENCES cg19_upload_intent(id,realm_id,department_id,proposal_revision) ON DELETE RESTRICT,
 FOREIGN KEY(file_ref,realm_id,department_id,source_revision) REFERENCES cg19_stored_file(id,realm_id,department_id,proposal_revision) ON DELETE RESTRICT
);
CREATE INDEX ix_cg19_department_evidence_events ON cg19_department_evidence_event(realm_id,department_id,occurred_at DESC,id DESC);
CREATE TRIGGER cg19_department_evidence_event_immutable BEFORE UPDATE OR DELETE ON cg19_department_evidence_event FOR EACH ROW EXECUTE FUNCTION cg19_document_event_immutable();
