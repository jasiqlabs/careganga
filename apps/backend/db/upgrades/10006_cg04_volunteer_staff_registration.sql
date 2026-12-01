-- Staff-assisted registrations retain actual staff provenance without granting a login or asserting contact verification.
CREATE TABLE volunteer_staff_registration(
 root_realm_id uuid NOT NULL,applicant_account_id uuid NOT NULL,created_by uuid NOT NULL,
 consent_attested_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,applicant_account_id),
 FOREIGN KEY(applicant_account_id,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,
 FOREIGN KEY(created_by,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,
 CHECK(applicant_account_id<>created_by));
CREATE TRIGGER cg04_volunteer_staff_registration_immutable BEFORE UPDATE OR DELETE ON volunteer_staff_registration FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE FUNCTION cg04_volunteer_staff_registration_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM account a JOIN volunteer_guest_session g ON g.account_id=a.id AND g.root_realm_id=a.realm_id WHERE a.id=NEW.applicant_account_id AND a.realm_id=NEW.root_realm_id AND a.volunteer_guest AND a.status='ACTIVE' AND g.revoked_at IS NULL)
 OR NOT EXISTS(SELECT 1 FROM account a WHERE a.id=NEW.created_by AND a.realm_id=NEW.root_realm_id AND a.status='ACTIVE')
 THEN RAISE EXCEPTION 'Current assisted intake provenance required'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_volunteer_staff_registration_insert BEFORE INSERT ON volunteer_staff_registration FOR EACH ROW EXECUTE FUNCTION cg04_volunteer_staff_registration_guard();
CREATE FUNCTION cg04_volunteer_staff_independent_review() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE reviewer uuid;
BEGIN
 IF TG_TABLE_NAME='cg03_case_decision' THEN reviewer:=NEW.actor_id; ELSE reviewer:=NEW.actor_ref; END IF;
 IF EXISTS(SELECT 1 FROM cg03_case c JOIN volunteer_application v ON v.root_realm_id=c.realm_id AND v.id=c.volunteer_application_id
 JOIN volunteer_staff_registration i ON i.root_realm_id=v.root_realm_id AND i.applicant_account_id=v.applicant_account_ref
 WHERE c.id=NEW.case_id AND c.realm_id=CASE WHEN TG_TABLE_NAME='cg03_case_decision' THEN (to_jsonb(NEW)->>'realm_id')::uuid ELSE (to_jsonb(NEW)->>'root_realm_id')::uuid END AND i.created_by=reviewer)
 THEN RAISE EXCEPTION 'Another Foundation reviewer must review staff-assisted registration'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_volunteer_staff_decision_guard BEFORE INSERT ON cg03_case_decision FOR EACH ROW EXECUTE FUNCTION cg04_volunteer_staff_independent_review();
CREATE TRIGGER cg04_volunteer_staff_document_guard BEFORE INSERT ON volunteer_document_review FOR EACH ROW EXECUTE FUNCTION cg04_volunteer_staff_independent_review();
