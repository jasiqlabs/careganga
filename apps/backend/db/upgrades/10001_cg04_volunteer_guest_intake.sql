-- Scoped anonymous volunteer intake. No login credentials, verified contact or staff grants.
ALTER TABLE account ADD COLUMN IF NOT EXISTS volunteer_guest boolean NOT NULL DEFAULT false;
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='account' AND column_name='membership_guest') THEN
  ALTER TABLE account DROP CONSTRAINT IF EXISTS ck_cg01_login_mobile_or_email_present;
  ALTER TABLE account ADD CONSTRAINT ck_cg01_login_mobile_or_email_present CHECK(
   ((NOT volunteer_guest) AND (NOT membership_guest) AND (normalized_mobile IS NOT NULL OR normalized_email IS NOT NULL))
   OR (volunteer_guest AND normalized_mobile IS NULL AND normalized_email IS NULL AND contact_phone_verified_at IS NULL AND email_verified_at IS NULL AND contact_phone IS NOT NULL)
   OR (membership_guest AND normalized_mobile IS NULL AND normalized_email IS NULL AND contact_phone_verified_at IS NULL AND email_verified_at IS NULL AND contact_phone IS NOT NULL));
 ELSE
  ALTER TABLE account DROP CONSTRAINT IF EXISTS ck_cg01_login_mobile_or_email_present;
  ALTER TABLE account ADD CONSTRAINT ck_cg01_login_mobile_or_email_present CHECK(
   (NOT volunteer_guest AND (normalized_mobile IS NOT NULL OR normalized_email IS NOT NULL))
   OR (volunteer_guest AND normalized_mobile IS NULL AND normalized_email IS NULL AND contact_phone_verified_at IS NULL AND email_verified_at IS NULL AND contact_phone IS NOT NULL));
 END IF;
END; $$;
CREATE TABLE volunteer_guest_session(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),root_realm_id uuid NOT NULL,account_id uuid NOT NULL UNIQUE,
 token_digest char(64) NOT NULL UNIQUE CHECK(token_digest~'^[a-f0-9]{64}$'),
 claimed_email text NOT NULL CHECK(char_length(claimed_email) BETWEEN 3 AND 254),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(account_id,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,CHECK(expires_at>created_at));
CREATE FUNCTION cg04_volunteer_guest_deny_credentials() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM account WHERE id=NEW.account_id AND volunteer_guest) THEN RAISE EXCEPTION 'Volunteer guest cannot receive credentials or role grants'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_volunteer_guest_no_credential BEFORE INSERT OR UPDATE ON identity_credential FOR EACH ROW EXECUTE FUNCTION cg04_volunteer_guest_deny_credentials();
CREATE TRIGGER cg04_volunteer_guest_no_role BEFORE INSERT OR UPDATE ON account_role FOR EACH ROW EXECUTE FUNCTION cg04_volunteer_guest_deny_credentials();
ALTER TABLE volunteer_application DROP CONSTRAINT volunteer_application_last_name_check;
ALTER TABLE volunteer_application ADD CONSTRAINT volunteer_application_last_name_check CHECK(length(btrim(last_name)) BETWEEN 0 AND 100);
ALTER TABLE volunteer_application ADD COLUMN reference_profile jsonb CHECK(reference_profile IS NULL OR jsonb_typeof(reference_profile)='object');
ALTER TABLE cg19_volunteer_file_intent DROP CONSTRAINT cg19_volunteer_file_intent_classification_check;
ALTER TABLE cg19_volunteer_file_intent ADD CONSTRAINT cg19_volunteer_file_intent_classification_check CHECK(classification IN('VOLUNTEER_IDENTITY_PROOF','VOLUNTEER_PORTRAIT','VOLUNTEER_IDENTITY_BACK','VOLUNTEER_PAN_FRONT','VOLUNTEER_PAN_BACK'));
CREATE OR REPLACE FUNCTION cg04_volunteer_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Volunteer application history must be retained'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'DRAFT' OR NEW.version<>1 OR NEW.submitted_digest IS NOT NULL THEN RAISE EXCEPTION 'Invalid volunteer application start'; END IF;
 ELSE
  IF NEW.version<>OLD.version+1 OR (NEW.id,NEW.root_realm_id,NEW.application_ref,NEW.applicant_account_ref,NEW.created_at)
   IS DISTINCT FROM (OLD.id,OLD.root_realm_id,OLD.application_ref,OLD.applicant_account_ref,OLD.created_at)
   OR NOT ((OLD.status IN('DRAFT','RETURNED') AND NEW.status IN('DRAFT','CANCELLED','SUBMITTED')) OR (OLD.status='SUBMITTED' AND NEW.status IN('RETURNED','REJECTED','APPROVED')))
   THEN RAISE EXCEPTION 'Invalid volunteer application revision'; END IF;
  IF NEW.status IN('SUBMITTED','RETURNED','REJECTED','CANCELLED','APPROVED')
   AND (to_jsonb(NEW)-'status'-'version'-'updated_at'-'submitted_at'-'submitted_digest') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'version'-'updated_at'-'submitted_at'-'submitted_digest')
   THEN RAISE EXCEPTION 'A review transition cannot change the accepted applicant source'; END IF;
  IF OLD.status='SUBMITTED' AND (NEW.submitted_digest,NEW.submitted_at) IS DISTINCT FROM (OLD.submitted_digest,OLD.submitted_at)
   THEN RAISE EXCEPTION 'Original submitted snapshot is immutable'; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM access_realm r WHERE r.id=NEW.root_realm_id AND r.realm_key='FOUNDATION_ROOT') THEN RAISE EXCEPTION 'Invalid Foundation volunteer scope'; END IF;
 IF NEW.status IN('DRAFT','SUBMITTED') THEN
  IF NOT EXISTS(SELECT 1 FROM access_realm r WHERE r.id=NEW.root_realm_id AND r.realm_key='FOUNDATION_ROOT') THEN
   RAISE EXCEPTION 'Wrong Foundation volunteer scope'; END IF;
  IF NOT EXISTS(SELECT 1 FROM account a WHERE a.id=NEW.applicant_account_ref AND a.realm_id=NEW.root_realm_id
   AND a.status='ACTIVE' AND a.contact_phone=NEW.contact_mobile
   AND ((NOT a.volunteer_guest AND a.contact_phone_verified_at IS NOT NULL AND a.normalized_email IS NOT DISTINCT FROM NEW.contact_email)
    OR (a.volunteer_guest AND EXISTS(SELECT 1 FROM volunteer_guest_session g WHERE g.account_id=a.id AND g.root_realm_id=a.realm_id AND g.claimed_email=NEW.contact_email AND g.revoked_at IS NULL AND g.expires_at>now()))) FOR SHARE)
  THEN RAISE EXCEPTION 'Verified applicant contact required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM geography_area s JOIN geography_area d ON d.root_realm_id=s.root_realm_id AND d.parent_area_id=s.id
   WHERE s.root_realm_id=NEW.root_realm_id AND s.id=NEW.state_ref AND s.status='ACTIVE' AND s.level='STATE'
    AND d.id=NEW.district_ref AND d.status='ACTIVE' AND d.level='DISTRICT' FOR SHARE OF s,d)
  THEN RAISE EXCEPTION 'Choose real current state and district'; END IF;
  IF NEW.branch_ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branch b WHERE b.root_realm_id=NEW.root_realm_id
   AND b.id=NEW.branch_ref AND b.status='ACTIVE' FOR SHARE)
  THEN RAISE EXCEPTION 'Choose a current Foundation branch'; END IF;
  IF NOT EXISTS(SELECT 1 FROM department d WHERE d.id=NEW.department_ref AND d.root_realm_id=NEW.root_realm_id
   AND d.active AND d.kind='DEPARTMENT' AND
   ((d.scope_kind='FOUNDATION' AND (NEW.branch_ref IS NULL OR EXISTS(
    SELECT 1 FROM branch_department_link l WHERE l.root_realm_id=NEW.root_realm_id AND l.branch_id=NEW.branch_ref
      AND l.foundation_department_id=d.id AND l.ended_at IS NULL)))
    OR (d.scope_kind='BRANCH' AND d.branch_id=NEW.branch_ref))
   FOR SHARE)
  THEN RAISE EXCEPTION 'Choose an eligible current Foundation department'; END IF;
 END IF;
 RETURN NEW;
END; $$;

