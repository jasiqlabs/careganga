-- Three named department review stages are additive. Original two-stage owners
-- retain their existing bounds, role assignment semantics and protected final proof.
ALTER TABLE cg03_process_step ADD COLUMN department_reviewer_role_id uuid,ADD COLUMN department_realm_id uuid,
 ADD CONSTRAINT fk_cg03_department_step_process FOREIGN KEY(process_id,department_realm_id) REFERENCES cg03_process(id,realm_id) ON DELETE RESTRICT,
 ADD CONSTRAINT fk_cg03_department_step_role FOREIGN KEY(department_reviewer_role_id,department_realm_id) REFERENCES role(id,realm_id) ON DELETE RESTRICT,
 ADD CONSTRAINT ck_cg03_department_step_pair CHECK((department_reviewer_role_id IS NULL)=(department_realm_id IS NULL));
ALTER TABLE cg03_process_step DROP CONSTRAINT cg03_process_step_ordinal_check,DROP CONSTRAINT cg03_process_step_capability_key_check,DROP CONSTRAINT cg03_process_step_check;
ALTER TABLE cg03_process_step ADD CONSTRAINT ck_cg03_step_original_or_department CHECK(
 (department_reviewer_role_id IS NULL AND ordinal BETWEEN 1 AND 2 AND ((capability_key='approvals.review' AND protected_root_required) OR (capability_key='roles.assign' AND NOT protected_root_required)))
 OR (department_reviewer_role_id IS NOT NULL AND ((ordinal=1 AND capability_key='foundation.departments.manage' AND NOT protected_root_required)
 OR (ordinal=2 AND capability_key='finance.budgets.review' AND NOT protected_root_required)
 OR (ordinal=3 AND capability_key='approvals.review' AND protected_root_required))));
CREATE FUNCTION cg03_guard_department_stage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.department_reviewer_role_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM cg03_process WHERE id=NEW.process_id AND realm_id=NEW.department_realm_id AND process_kind='DEPARTMENT_CREATION') THEN RAISE EXCEPTION 'Department stage requires department process'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg03_department_stage_owner BEFORE INSERT ON cg03_process_step FOR EACH ROW EXECUTE FUNCTION cg03_guard_department_stage();
ALTER TABLE cg03_case DROP CONSTRAINT cg03_case_current_step_check;
ALTER TABLE cg03_case ADD CONSTRAINT ck_cg03_case_step_bound CHECK(current_step BETWEEN 1 AND 2 OR (case_kind='DEPARTMENT_CREATION' AND current_step=3));
ALTER TABLE cg03_case_event DROP CONSTRAINT cg03_case_event_step_ordinal_check;
ALTER TABLE cg03_case_event ADD CONSTRAINT ck_cg03_event_step_bound CHECK(step_ordinal BETWEEN 1 AND 3);
ALTER TABLE cg03_case_decision DROP CONSTRAINT cg03_case_decision_step_ordinal_check;
ALTER TABLE cg03_case_decision ADD CONSTRAINT ck_cg03_decision_step_bound CHECK(step_ordinal BETWEEN 1 AND 3);
CREATE FUNCTION cg03_guard_department_event_stage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.step_ordinal=3 AND NOT EXISTS(SELECT 1 FROM cg03_case c JOIN cg03_process_step s ON s.process_id=c.process_id AND s.ordinal=3
  WHERE c.id=NEW.case_id AND c.realm_id=NEW.realm_id AND c.case_kind='DEPARTMENT_CREATION' AND s.department_reviewer_role_id IS NOT NULL) THEN RAISE EXCEPTION 'Only a configured department case can reach step three'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg03_department_event_stage BEFORE INSERT ON cg03_case_event FOR EACH ROW EXECUTE FUNCTION cg03_guard_department_event_stage();
CREATE TRIGGER cg03_department_decision_stage BEFORE INSERT ON cg03_case_decision FOR EACH ROW EXECUTE FUNCTION cg03_guard_department_event_stage();
