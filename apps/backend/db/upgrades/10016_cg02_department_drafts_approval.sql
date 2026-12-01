-- New draft-only records; existing operational departments remain unchanged.
CREATE TABLE cg02_department_draft(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),root_realm_id uuid NOT NULL REFERENCES access_realm(id),creator_ref uuid NOT NULL,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN('DRAFT','SUBMITTED','APPROVED','RETURNED','REJECTED')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),department_ref uuid,updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(root_realm_id,id),FOREIGN KEY(creator_ref,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,
 FOREIGN KEY(department_ref,root_realm_id) REFERENCES department(id,root_realm_id) ON DELETE RESTRICT,
 CHECK((status='APPROVED')=(department_ref IS NOT NULL)));
CREATE TABLE cg02_department_draft_revision(
 root_realm_id uuid NOT NULL,draft_id uuid NOT NULL,version integer NOT NULL CHECK(version>0),
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),source_digest char(64) NOT NULL CHECK(source_digest~'^[a-f0-9]{64}$'),
 PRIMARY KEY(root_realm_id,draft_id,version),UNIQUE(root_realm_id,draft_id,version,source_digest),
 FOREIGN KEY(root_realm_id,draft_id) REFERENCES cg02_department_draft(root_realm_id,id) ON DELETE RESTRICT);
CREATE TRIGGER cg02_department_draft_revision_immutable BEFORE UPDATE OR DELETE ON cg02_department_draft_revision FOR EACH ROW EXECUTE FUNCTION cg02_deny_event_mutation();
CREATE FUNCTION cg02_guard_department_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.id<>OLD.id OR NEW.root_realm_id<>OLD.root_realm_id OR NEW.creator_ref<>OLD.creator_ref OR OLD.status='APPROVED'
 OR NOT ((OLD.status IN('DRAFT','RETURNED','REJECTED') AND NEW.status='DRAFT' AND NEW.version=OLD.version+1)
 OR (OLD.status='DRAFT' AND NEW.status='SUBMITTED' AND NEW.version=OLD.version)
 OR (OLD.status='SUBMITTED' AND NEW.status IN('APPROVED','RETURNED','REJECTED') AND NEW.version=OLD.version)) THEN
 RAISE EXCEPTION 'Invalid department draft transition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg02_department_draft_transition BEFORE UPDATE ON cg02_department_draft FOR EACH ROW EXECUTE FUNCTION cg02_guard_department_draft();
ALTER TABLE foundation_command DROP CONSTRAINT foundation_command_action_check;
ALTER TABLE foundation_command ADD CONSTRAINT foundation_command_action_check CHECK(action IN('PROFILE_SAVE','AREA_CREATE','AREA_UPDATE','DEPARTMENT_CREATE','DEPARTMENT_UPDATE','PARTICIPANT_ADD','PARTICIPANT_END','DEPARTMENT_COMMENT_ADD','DEPARTMENT_DRAFT_SAVE'));
ALTER TABLE foundation_event DROP CONSTRAINT foundation_event_entity_kind_check;
ALTER TABLE foundation_event ADD CONSTRAINT foundation_event_entity_kind_check CHECK(entity_kind IN('PROFILE','AREA','DEPARTMENT','PARTICIPANT','DEPARTMENT_DRAFT'));
ALTER TABLE cg03_case ADD COLUMN department_draft_id uuid,ADD COLUMN department_source_revision integer,ADD COLUMN department_source_digest char(64),
 ADD CONSTRAINT fk_cg03_department_draft_exact FOREIGN KEY(realm_id,department_draft_id,department_source_revision,department_source_digest)
 REFERENCES cg02_department_draft_revision(root_realm_id,draft_id,version,source_digest) ON DELETE RESTRICT;
CREATE UNIQUE INDEX ux_cg03_department_draft_revision ON cg03_case(realm_id,department_draft_id,department_source_revision) WHERE case_kind='DEPARTMENT_CREATION';
DO $department$
DECLARE rec record; original text; source_guard text; other_cols text;
BEGIN
 SELECT string_agg(format('%I',column_name),',') INTO other_cols FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='cg03_case'
 AND column_name NOT IN('id','realm_id','case_number','process_id','process_version','proposer_id','target_account_id','target_role_id','account_name_snapshot','role_name_snapshot','expected_access_version','expected_role_revision','proposal_revision','proposal_digest','request_digest','request_key','previous_case_id','status','current_step','revision','submitted_at','updated_at','case_kind','department_draft_id','department_source_revision','department_source_digest');
 source_guard:='case_kind=''DEPARTMENT_CREATION'' AND num_nonnulls(department_draft_id,department_source_revision,department_source_digest)=3 AND department_source_revision=proposal_revision AND department_source_digest=proposal_digest AND target_account_id IS NULL AND target_role_id IS NULL AND expected_access_version IS NULL AND expected_role_revision IS NULL';
 IF other_cols IS NOT NULL THEN source_guard:=source_guard||' AND num_nonnulls('||other_cols||')=0'; END IF;
 FOR rec IN SELECT * FROM (VALUES ('cg03_process','cg03_process_kind_finance','process_kind=''DEPARTMENT_CREATION'''),('cg03_case','cg03_case_kind_finance','case_kind=''DEPARTMENT_CREATION'''),('cg03_case','cg03_case_finance_source_disjoint',source_guard)) v(table_name,constraint_name,owner_guard)
 LOOP
 SELECT substring(pg_get_constraintdef(oid) FROM 7) INTO original FROM pg_constraint WHERE conrelid=rec.table_name::regclass AND conname=rec.constraint_name AND contype='c';
 IF original IS NULL THEN RAISE EXCEPTION 'Original CG03 constraint unavailable: %',rec.constraint_name; END IF;
 EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I',rec.table_name,rec.constraint_name);
 EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (((%s) OR (%s)) IS TRUE)',rec.table_name,rec.constraint_name,original,rec.owner_guard);
 END LOOP;
END; $department$;
ALTER TABLE cg03_case ADD CONSTRAINT cg03_department_draft_disjoint CHECK((case_kind='DEPARTMENT_CREATION' AND num_nonnulls(department_draft_id,department_source_revision,department_source_digest)=3 AND department_source_revision=proposal_revision AND department_source_digest=proposal_digest) OR (case_kind<>'DEPARTMENT_CREATION' AND num_nonnulls(department_draft_id,department_source_revision,department_source_digest)=0));
CREATE FUNCTION cg03_department_draft_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.department_draft_id,NEW.department_source_revision,NEW.department_source_digest) IS DISTINCT FROM (OLD.department_draft_id,OLD.department_source_revision,OLD.department_source_digest) THEN RAISE EXCEPTION 'Original department approval source cannot change'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg03_department_draft_frozen BEFORE UPDATE ON cg03_case FOR EACH ROW EXECUTE FUNCTION cg03_department_draft_frozen();
