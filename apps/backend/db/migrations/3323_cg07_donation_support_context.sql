-- Supplementary staff-entered donor purpose/source. Original accounting provenance stays immutable.
CREATE TABLE cg07_donation_support_context(
 root_realm_id uuid NOT NULL,donation_id uuid NOT NULL,
 support_type text NOT NULL CHECK(support_type IN('GENERAL','SPECIFIC_CAMPAIGN','PROJECT_SUPPORT','CSR_INSTITUTIONAL','OTHER')),
 donation_source text NOT NULL CHECK(donation_source IN('INDIVIDUAL','CORPORATE','INSTITUTIONAL','OTHER')),
 project_ref uuid,created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,donation_id),
 FOREIGN KEY(root_realm_id,donation_id) REFERENCES donation(root_realm_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(root_realm_id,project_ref) REFERENCES project(root_realm_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(created_by,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,
 CHECK(support_type<>'PROJECT_SUPPORT' OR project_ref IS NOT NULL)
);
CREATE INDEX ix_cg07_support_project ON cg07_donation_support_context(root_realm_id,project_ref) WHERE project_ref IS NOT NULL;
CREATE FUNCTION cg07_support_context_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_branch uuid;original_kind text;original_status text;selected_branch uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Original donation support context is immutable'; END IF;
 SELECT d.branch_ref,d.donation_kind,d.source_status INTO original_branch,original_kind,original_status
  FROM donation d WHERE d.root_realm_id=NEW.root_realm_id AND d.id=NEW.donation_id FOR SHARE;
 IF NOT FOUND OR original_status<>'REQUESTED' THEN RAISE EXCEPTION 'Original requested donation required'; END IF;
 IF (NEW.support_type='GENERAL' AND original_kind<>'GENERAL') OR (NEW.support_type='SPECIFIC_CAMPAIGN' AND original_kind<>'CAMPAIGN')
  THEN RAISE EXCEPTION 'Support purpose must match original donation kind'; END IF;
 IF NEW.project_ref IS NOT NULL THEN
  SELECT p.branch_ref INTO selected_branch FROM project p
   WHERE p.root_realm_id=NEW.root_realm_id AND p.id=NEW.project_ref AND p.status='ACTIVE' FOR SHARE;
  IF NOT FOUND OR selected_branch IS DISTINCT FROM original_branch
   THEN RAISE EXCEPTION 'Support project must match original donation branch'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg07_support_context_immutable BEFORE INSERT OR UPDATE OR DELETE ON cg07_donation_support_context
 FOR EACH ROW EXECUTE FUNCTION cg07_support_context_guard();
