ALTER TABLE project ADD COLUMN department_ref uuid, ADD CONSTRAINT fk_project_department FOREIGN KEY(department_ref,root_realm_id) REFERENCES department(id,root_realm_id) ON DELETE RESTRICT;
CREATE TABLE project_comment (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),root_realm_id uuid NOT NULL,project_id uuid NOT NULL,actor_ref uuid NOT NULL,request_key uuid NOT NULL,payload_digest text NOT NULL CHECK(payload_digest ~ '^[a-f0-9]{64}$'),body_private text NOT NULL CHECK(char_length(btrim(body_private)) BETWEEN 1 AND 2000),occurred_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(root_realm_id,request_key),FOREIGN KEY(root_realm_id,project_id) REFERENCES project(root_realm_id,id) ON DELETE RESTRICT,FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT
);
CREATE INDEX ix_project_comment ON project_comment(root_realm_id,project_id,occurred_at DESC,id DESC);
CREATE TRIGGER project_comment_immutable BEFORE UPDATE OR DELETE ON project_comment FOR EACH ROW EXECUTE FUNCTION cg05_immutable_project_event();
