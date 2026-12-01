-- Guest membership intake has no account login, password, OTP or verified-contact claim.
-- The principal exists only to preserve original membership ownership and FK history.
ALTER TABLE account ADD COLUMN membership_guest boolean NOT NULL DEFAULT false;
ALTER TABLE account DROP CONSTRAINT ck_cg01_login_mobile_or_email_present;
ALTER TABLE account ADD CONSTRAINT ck_cg01_login_mobile_or_email_present CHECK(
 (NOT membership_guest AND (normalized_mobile IS NOT NULL OR normalized_email IS NOT NULL))
 OR (membership_guest AND normalized_mobile IS NULL AND normalized_email IS NULL AND contact_phone_verified_at IS NULL AND email_verified_at IS NULL AND contact_phone IS NOT NULL));
CREATE TABLE membership_guest_session(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),root_realm_id uuid NOT NULL,account_id uuid NOT NULL UNIQUE,
 token_digest char(64) NOT NULL UNIQUE CHECK(token_digest~'^[a-f0-9]{64}$'),
 claimed_email text NOT NULL CHECK(char_length(claimed_email) BETWEEN 3 AND 254),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(account_id,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,
 CHECK(expires_at>created_at)
);
-- Never allow a guest principal to be assigned staff or ordinary account credentials.
CREATE FUNCTION cg04_guest_deny_credentials() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM account WHERE id=NEW.account_id AND membership_guest)
 THEN RAISE EXCEPTION 'Guest registration cannot receive login credentials or role grants'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_guest_no_credential BEFORE INSERT OR UPDATE ON identity_credential FOR EACH ROW EXECUTE FUNCTION cg04_guest_deny_credentials();
CREATE TRIGGER cg04_guest_no_role BEFORE INSERT OR UPDATE ON account_role FOR EACH ROW EXECUTE FUNCTION cg04_guest_deny_credentials();
CREATE OR REPLACE FUNCTION cg04_application_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Membership application history must be retained'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'DRAFT' OR NEW.version<>1 OR NEW.submitted_digest IS NOT NULL THEN RAISE EXCEPTION 'Invalid membership application start'; END IF;
 ELSE
  IF NEW.version<>OLD.version+1 OR (NEW.id,NEW.root_realm_id,NEW.application_ref,NEW.applicant_account_ref,NEW.created_at)
   IS DISTINCT FROM (OLD.id,OLD.root_realm_id,OLD.application_ref,OLD.applicant_account_ref,OLD.created_at)
   OR NOT ((OLD.status IN('DRAFT','RETURNED') AND NEW.status IN('DRAFT','CANCELLED','SUBMITTED')) OR (OLD.status='SUBMITTED' AND NEW.status IN('RETURNED','REJECTED','APPROVED')))
   THEN RAISE EXCEPTION 'Invalid membership application revision'; END IF;
  IF NEW.status IN('SUBMITTED','RETURNED','REJECTED','CANCELLED','APPROVED')
   AND (to_jsonb(NEW)-'status'-'version'-'updated_at'-'submitted_at'-'submitted_digest') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'version'-'updated_at'-'submitted_at'-'submitted_digest')
   THEN RAISE EXCEPTION 'A review transition cannot change the accepted applicant source'; END IF;
  IF OLD.status='SUBMITTED' AND (NEW.submitted_digest,NEW.submitted_at) IS DISTINCT FROM (OLD.submitted_digest,OLD.submitted_at)
   THEN RAISE EXCEPTION 'Original submitted snapshot is immutable'; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM access_realm r WHERE r.id=NEW.root_realm_id AND r.realm_key='FOUNDATION_ROOT') THEN RAISE EXCEPTION 'Invalid Foundation membership scope'; END IF;
 IF NEW.status IN('DRAFT','SUBMITTED') THEN
  IF NOT EXISTS(SELECT 1 FROM account a WHERE a.id=NEW.applicant_account_ref AND a.realm_id=NEW.root_realm_id
    AND a.status='ACTIVE' AND a.contact_phone=NEW.contact_mobile AND a.display_name=NEW.display_name
    AND ((NOT a.membership_guest AND a.contact_phone_verified_at IS NOT NULL AND a.normalized_email IS NOT DISTINCT FROM NEW.contact_email)
      OR (a.membership_guest AND EXISTS(SELECT 1 FROM membership_guest_session g WHERE g.account_id=a.id AND g.root_realm_id=a.realm_id AND g.claimed_email=NEW.contact_email))) FOR SHARE)
   THEN RAISE EXCEPTION 'Original applicant contact is required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM membership_tier_version v JOIN membership_tier t ON t.root_realm_id=v.root_realm_id AND t.id=v.tier_id
   WHERE v.root_realm_id=NEW.root_realm_id AND v.id=NEW.tier_version_id AND t.version=v.version_no AND t.status='ACTIVE'
    AND v.status='ACTIVE' AND v.published_at<=now() FOR SHARE OF t) AND NOT EXISTS(SELECT 1 FROM finance_membership_collection fee WHERE fee.root_realm_id=NEW.root_realm_id AND fee.application_id=NEW.id AND fee.amount_minor=NEW.accepted_fee_minor AND fee.branch_id IS NOT DISTINCT FROM NEW.branch_ref) THEN RAISE EXCEPTION 'Select a current published membership plan'; END IF;
  IF NEW.branch_ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branch b WHERE b.root_realm_id=NEW.root_realm_id AND b.id=NEW.branch_ref AND b.status='ACTIVE' FOR SHARE) THEN RAISE EXCEPTION 'Select an active branch'; END IF;
  IF NOT EXISTS(SELECT 1 FROM geography_area s JOIN geography_area d ON d.root_realm_id=s.root_realm_id AND d.parent_area_id=s.id WHERE s.root_realm_id=NEW.root_realm_id AND s.id=NEW.state_ref AND s.level='STATE' AND s.status='ACTIVE' AND d.id=NEW.district_ref AND d.level='DISTRICT' AND d.status='ACTIVE' FOR SHARE OF s,d) THEN RAISE EXCEPTION 'Select current state and district'; END IF;
 END IF;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION cg04_member_approved_source(realm uuid,app uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM membership_application a
 JOIN cg03_case c ON c.realm_id=a.root_realm_id AND c.membership_application_id=a.id
 JOIN cg03_case_decision d ON d.realm_id=c.realm_id AND d.case_id=c.id
 JOIN account reviewer ON reviewer.id=d.actor_id AND reviewer.realm_id=d.realm_id AND reviewer.status='ACTIVE'
 JOIN account_role ar ON ar.account_id=reviewer.id AND ar.realm_id=reviewer.realm_id AND ar.revoked_at IS NULL
 JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id AND r.active AND r.is_protected
 JOIN cg03_process p ON p.id=c.process_id AND p.realm_id=c.realm_id AND p.process_kind='MEMBER_APPLICATION'
 JOIN cg03_process_step step ON step.process_id=p.id AND step.ordinal=d.step_ordinal AND step.protected_root_required AND step.capability_key='approvals.review'
 WHERE a.root_realm_id=realm AND a.id=app AND a.status='SUBMITTED' AND c.case_kind='MEMBER_APPLICATION' AND c.status='PENDING_OWNER'
 AND c.membership_application_version=a.version AND c.membership_review_digest=a.submitted_digest
 AND d.action='APPROVE' AND d.actor_id<>a.applicant_account_ref AND d.fresh_password_verified_at IS NOT NULL AND d.step_ordinal=1 AND d.accepted_case_revision=c.revision
 AND (a.accepted_fee_minor=0 OR EXISTS(SELECT 1 FROM finance_membership_verified_collection v WHERE v.root_realm_id=a.root_realm_id AND v.application_id=a.id AND v.amount_minor=a.accepted_fee_minor))
 AND NOT EXISTS(SELECT 1 FROM finance_membership_refund_request rr WHERE rr.root_realm_id=a.root_realm_id AND rr.application_id=a.id)
 AND EXISTS(SELECT 1 FROM membership_review_file f JOIN cg19_membership_private_file doc ON doc.realm_id=f.root_realm_id AND doc.id=f.file_id
 WHERE f.root_realm_id=c.realm_id AND f.snapshot_id=c.membership_review_ref AND f.application_id=a.id AND f.classification='MEMBER_IDENTITY_PROOF' AND doc.revoked_at IS NULL AND doc.scan_status='CLEAN_VERIFIED' AND doc.revision=f.file_version AND doc.sha256=f.sha256)
 AND NOT EXISTS(SELECT 1 FROM membership_review_file f JOIN cg19_membership_private_file doc ON doc.realm_id=f.root_realm_id AND doc.id=f.file_id WHERE f.root_realm_id=c.realm_id AND f.snapshot_id=c.membership_review_ref AND (doc.revoked_at IS NOT NULL OR doc.revision<>f.file_version OR doc.sha256<>f.sha256 OR doc.scan_status<>'CLEAN_VERIFIED'))
 AND EXISTS(SELECT 1 FROM account owner WHERE owner.realm_id=a.root_realm_id AND owner.id=a.applicant_account_ref AND owner.status='ACTIVE' AND (owner.contact_phone_verified_at IS NOT NULL OR (owner.membership_guest AND EXISTS(SELECT 1 FROM membership_guest_session g WHERE g.account_id=owner.id AND g.root_realm_id=owner.realm_id AND g.claimed_email=a.contact_email AND owner.contact_phone=a.contact_mobile AND owner.display_name=a.display_name))))
 AND (a.branch_ref IS NULL OR EXISTS(SELECT 1 FROM branch b WHERE b.root_realm_id=a.root_realm_id AND b.id=a.branch_ref AND b.status='ACTIVE')));
$$;

