-- Add a separate private, revision-pinned project review case to CG03.
-- Existing project lifecycle, CMS eligibility, and financial approvals are independent.
CREATE TABLE project_internal_review(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),root_realm_id uuid NOT NULL,
 project_id uuid NOT NULL,project_version integer NOT NULL CHECK(project_version>0),
 source_digest char(64) NOT NULL CHECK(source_digest~'^[a-f0-9]{64}$'),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 submitted_by uuid NOT NULL,request_key uuid NOT NULL,submitted_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(root_realm_id,id),UNIQUE(root_realm_id,project_id,project_version),
 UNIQUE(root_realm_id,request_key),UNIQUE(root_realm_id,id,project_id,project_version,source_digest),
 FOREIGN KEY(root_realm_id,project_id,project_version) REFERENCES project_event(root_realm_id,project_id,result_version) ON DELETE RESTRICT,
 FOREIGN KEY(submitted_by,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT
);
CREATE FUNCTION cg05_internal_snapshot_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Project review snapshot is immutable'; END $$;
CREATE TRIGGER cg05_internal_snapshot_immutable BEFORE UPDATE OR DELETE ON project_internal_review
 FOR EACH ROW EXECUTE FUNCTION cg05_internal_snapshot_guard();
ALTER TABLE cg03_case ADD COLUMN project_internal_ref uuid,ADD COLUMN project_internal_id uuid,
 ADD COLUMN project_internal_version integer,ADD COLUMN project_internal_digest char(64),
 ADD CONSTRAINT fk_cg03_project_internal_exact FOREIGN KEY(realm_id,project_internal_ref,project_internal_id,project_internal_version,project_internal_digest)
 REFERENCES project_internal_review(root_realm_id,id,project_id,project_version,source_digest);
CREATE UNIQUE INDEX ux_cg03_project_internal_case ON cg03_case(realm_id,project_internal_ref)
 WHERE case_kind='PROJECT_INTERNAL_REVIEW';
DO $cg05$
DECLARE rec record; orig text; source_guard text; cols text;
BEGIN
 SELECT string_agg(format('%I',column_name),',') INTO cols FROM information_schema.columns
 WHERE table_schema=current_schema() AND table_name='cg03_case'
 AND column_name NOT IN ('project_internal_ref','project_internal_id','project_internal_version','project_internal_digest','previous_case_id')
 AND (column_name LIKE 'project_public_%' OR column_name LIKE 'hr_%' OR column_name LIKE 'health_%' OR column_name LIKE 'cg15_%' OR column_name LIKE 'cg16_%' OR column_name LIKE 'cg17_%' OR column_name LIKE 'cms_%' OR column_name LIKE 'branch_source_%' OR column_name LIKE 'finance_%' OR column_name LIKE 'material_%' OR column_name LIKE 'adjustment_%' OR column_name LIKE 'inventory_%');
 source_guard:='case_kind=''PROJECT_INTERNAL_REVIEW'' AND num_nonnulls(project_internal_ref,project_internal_id,project_internal_version,project_internal_digest)=4 AND project_internal_version=proposal_revision AND project_internal_digest=proposal_digest AND target_account_id IS NULL AND target_role_id IS NULL AND expected_access_version IS NULL AND expected_role_revision IS NULL';
 IF cols IS NOT NULL THEN source_guard:=source_guard||' AND num_nonnulls('||cols||')=0'; END IF;
 FOR rec IN SELECT * FROM (VALUES ('cg03_process','cg03_process_kind_finance','process_kind=''PROJECT_INTERNAL_REVIEW'''),('cg03_case','cg03_case_kind_finance','case_kind=''PROJECT_INTERNAL_REVIEW'''),('cg03_case','cg03_case_finance_source_disjoint',source_guard)) v(t,n,guard)
 LOOP
 SELECT substring(pg_get_constraintdef(oid) FROM 7) INTO orig FROM pg_constraint WHERE conrelid=rec.t::regclass AND conname=rec.n AND contype='c';
 IF orig IS NULL THEN RAISE EXCEPTION 'Original CG03 constraint absent: %',rec.n; END IF;
 EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I',rec.t,rec.n);
 EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (((%s) OR (%s)) IS TRUE)',rec.t,rec.n,orig,rec.guard);
 END LOOP;
END $cg05$;
ALTER TABLE cg03_case ADD CONSTRAINT cg03_project_internal_disjoint CHECK(
 (case_kind='PROJECT_INTERNAL_REVIEW' AND num_nonnulls(project_internal_ref,project_internal_id,project_internal_version,project_internal_digest)=4 AND project_internal_version=proposal_revision AND project_internal_digest=proposal_digest)
 OR (case_kind<>'PROJECT_INTERNAL_REVIEW' AND num_nonnulls(project_internal_ref,project_internal_id,project_internal_version,project_internal_digest)=0));
CREATE FUNCTION cg05_internal_case_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.project_internal_ref IS DISTINCT FROM OLD.project_internal_ref OR NEW.project_internal_id IS DISTINCT FROM OLD.project_internal_id OR NEW.project_internal_version IS DISTINCT FROM OLD.project_internal_version OR NEW.project_internal_digest IS DISTINCT FROM OLD.project_internal_digest THEN RAISE EXCEPTION 'Frozen project review cannot change'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cg05_internal_case_frozen BEFORE UPDATE ON cg03_case FOR EACH ROW EXECUTE FUNCTION cg05_internal_case_frozen();
CREATE TABLE cg03_project_internal_process_current(
 realm_id uuid PRIMARY KEY REFERENCES access_realm(id),process_id uuid NOT NULL,
 FOREIGN KEY(process_id,realm_id) REFERENCES cg03_process(id,realm_id)
);
