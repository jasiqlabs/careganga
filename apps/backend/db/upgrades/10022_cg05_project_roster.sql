-- Project roster is an operational association, never an account permission grant.
CREATE TABLE project_roster (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),root_realm_id uuid NOT NULL,project_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN('ACCOUNT','EMPLOYEE','VOLUNTEER')),source_ref uuid NOT NULL,account_ref uuid NOT NULL,project_branch_ref uuid,assignment_branch_ref uuid,role_label text NOT NULL CHECK(char_length(btrim(role_label)) BETWEEN 1 AND 80),assigned_by uuid NOT NULL,assigned_at timestamptz NOT NULL DEFAULT now(),ended_at timestamptz,ended_by uuid,
 UNIQUE(root_realm_id,project_id,id),FOREIGN KEY(root_realm_id,project_id) REFERENCES project(root_realm_id,id) ON DELETE RESTRICT,FOREIGN KEY(account_ref,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,FOREIGN KEY(assigned_by,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,FOREIGN KEY(ended_by,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,FOREIGN KEY(project_branch_ref,root_realm_id) REFERENCES branch(id,root_realm_id) ON DELETE RESTRICT,FOREIGN KEY(assignment_branch_ref,root_realm_id) REFERENCES branch(id,root_realm_id) ON DELETE RESTRICT,
 CHECK((ended_at IS NULL)=(ended_by IS NULL)),CHECK(ended_at IS NULL OR ended_at>=assigned_at)
);
CREATE UNIQUE INDEX ux_project_roster_open ON project_roster(root_realm_id,project_id,kind,source_ref,project_branch_ref) NULLS NOT DISTINCT WHERE ended_at IS NULL;
CREATE INDEX ix_project_roster_project ON project_roster(root_realm_id,project_id,kind,ended_at);
CREATE TABLE project_roster_event (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),root_realm_id uuid NOT NULL,project_id uuid NOT NULL,assignment_id uuid NOT NULL,actor_ref uuid NOT NULL,request_key uuid NOT NULL,payload_digest text NOT NULL CHECK(payload_digest ~ '^[a-f0-9]{64}$'),action text NOT NULL CHECK(action IN('ASSIGN','REMOVE')),occurred_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(root_realm_id,request_key),FOREIGN KEY(root_realm_id,project_id,assignment_id) REFERENCES project_roster(root_realm_id,project_id,id) ON DELETE RESTRICT,FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT
);
CREATE TRIGGER project_roster_event_immutable BEFORE UPDATE OR DELETE ON project_roster_event FOR EACH ROW EXECUTE FUNCTION cg05_immutable_project_event();
CREATE FUNCTION cg05_project_roster_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Project roster history is immutable'; END IF;
 IF OLD.ended_at IS NOT NULL OR NEW.ended_at IS NULL OR (to_jsonb(OLD)-ARRAY['ended_at','ended_by']) IS DISTINCT FROM (to_jsonb(NEW)-ARRAY['ended_at','ended_by']) THEN RAISE EXCEPTION 'Only closing an active assignment is permitted'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER project_roster_guard BEFORE UPDATE OR DELETE ON project_roster FOR EACH ROW EXECUTE FUNCTION cg05_project_roster_guard();
