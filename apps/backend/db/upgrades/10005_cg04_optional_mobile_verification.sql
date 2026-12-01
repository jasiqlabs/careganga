-- Make mobile verification (contact_phone_verified_at) optional for Membership and Volunteer applications, approvals, and activation.

CREATE OR REPLACE FUNCTION public.cg04_application_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
    AND ((NOT a.membership_guest AND a.normalized_email IS NOT DISTINCT FROM NEW.contact_email)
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

CREATE OR REPLACE FUNCTION public.cg04_member_approved_source(realm uuid,app uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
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
 AND EXISTS(SELECT 1 FROM account owner WHERE owner.realm_id=a.root_realm_id AND owner.id=a.applicant_account_ref AND owner.status='ACTIVE'
  AND owner.contact_phone=a.contact_mobile AND owner.display_name=a.display_name
  AND ((NOT owner.membership_guest AND owner.normalized_email IS NOT DISTINCT FROM a.contact_email)
    OR (owner.membership_guest AND EXISTS(SELECT 1 FROM membership_guest_session g WHERE g.account_id=owner.id AND g.root_realm_id=owner.realm_id AND g.claimed_email=a.contact_email))))
 AND (a.branch_ref IS NULL OR EXISTS(SELECT 1 FROM branch b WHERE b.root_realm_id=a.root_realm_id AND b.id=a.branch_ref AND b.status='ACTIVE')));
$$;

CREATE OR REPLACE FUNCTION public.cg04_volunteer_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
   AND ((NOT a.volunteer_guest AND a.normalized_email IS NOT DISTINCT FROM NEW.contact_email)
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

CREATE OR REPLACE FUNCTION public.cg04_volunteer_approved_source(root uuid, app uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(
 SELECT 1 FROM volunteer_application a
 JOIN cg03_case c ON c.realm_id=a.root_realm_id AND c.volunteer_application_id=a.id
 JOIN volunteer_review_snapshot snap ON snap.root_realm_id=c.realm_id AND snap.id=c.volunteer_review_ref
 JOIN cg03_case_decision decision ON decision.realm_id=c.realm_id AND decision.case_id=c.id
 JOIN account reviewer ON reviewer.realm_id=decision.realm_id AND reviewer.id=decision.actor_id AND reviewer.status='ACTIVE'
 JOIN account_role ar ON ar.realm_id=reviewer.realm_id AND ar.account_id=reviewer.id AND ar.revoked_at IS NULL
 JOIN role role_current ON role_current.realm_id=ar.realm_id AND role_current.id=ar.role_id AND role_current.active AND role_current.is_protected
 JOIN cg03_process process ON process.realm_id=c.realm_id AND process.id=c.process_id AND process.process_kind='VOLUNTEER_APPLICATION'
 JOIN cg03_process_step step ON step.process_id=process.id AND step.ordinal=1
  AND step.capability_key='approvals.review' AND step.protected_root_required
 JOIN department dept ON dept.root_realm_id=a.root_realm_id AND dept.id=a.department_ref
 JOIN account applicant ON applicant.realm_id=a.root_realm_id AND applicant.id=a.applicant_account_ref
 WHERE a.root_realm_id=root AND a.id=app AND a.status='SUBMITTED'
  AND c.case_kind='VOLUNTEER_APPLICATION' AND c.status='PENDING_OWNER'
  AND c.volunteer_application_version=a.version AND c.volunteer_review_digest=a.submitted_digest
  AND snap.application_id=a.id AND snap.application_version=a.version AND snap.source_digest=a.submitted_digest
  AND decision.action='APPROVE' AND decision.actor_id<>a.applicant_account_ref
  AND decision.accepted_case_revision=c.revision AND decision.step_ordinal=1
  AND decision.fresh_password_verified_at IS NOT NULL
  AND applicant.status='ACTIVE'
  AND applicant.contact_phone=a.contact_mobile
  AND ((NOT applicant.volunteer_guest AND applicant.normalized_email IS NOT DISTINCT FROM a.contact_email)
    OR (applicant.volunteer_guest AND EXISTS(SELECT 1 FROM volunteer_guest_session g WHERE g.account_id=applicant.id AND g.root_realm_id=applicant.realm_id AND g.claimed_email=a.contact_email)))
  AND dept.active AND dept.kind='DEPARTMENT'
  AND ((dept.scope_kind='FOUNDATION' AND (a.branch_ref IS NULL OR EXISTS(
    SELECT 1 FROM branch_department_link l WHERE l.root_realm_id=root AND l.branch_id=a.branch_ref
      AND l.foundation_department_id=dept.id AND l.ended_at IS NULL)))
   OR (dept.scope_kind='BRANCH' AND dept.branch_id=a.branch_ref))
  AND (a.branch_ref IS NULL OR EXISTS(SELECT 1 FROM branch b WHERE b.root_realm_id=root AND b.id=a.branch_ref AND b.status='ACTIVE'))
  AND EXISTS(SELECT 1 FROM volunteer_review_file f
   JOIN cg19_volunteer_private_file doc ON doc.realm_id=f.root_realm_id AND doc.id=f.file_id AND doc.application_id=f.application_id
   WHERE f.root_realm_id=root AND f.snapshot_id=c.volunteer_review_ref AND f.application_id=a.id
   AND f.classification='VOLUNTEER_IDENTITY_PROOF' AND doc.classification=f.classification
   AND doc.sha256=f.sha256 AND doc.revision=f.file_version AND doc.revoked_at IS NULL AND doc.scan_status='CLEAN_VERIFIED')
  AND NOT EXISTS(SELECT 1 FROM volunteer_review_file f
    JOIN cg19_volunteer_private_file doc ON doc.realm_id=f.root_realm_id AND doc.id=f.file_id AND doc.application_id=f.application_id
    WHERE f.root_realm_id=root AND f.snapshot_id=c.volunteer_review_ref AND
      (doc.revoked_at IS NOT NULL OR doc.sha256<>f.sha256 OR doc.revision<>f.file_version OR doc.scan_status<>'CLEAN_VERIFIED'))
 );
$$;

CREATE OR REPLACE FUNCTION public.cg04_current_volunteer(root uuid, volunteer_ref uuid, account_ref uuid, project_branch uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM volunteer v
 JOIN volunteer_application app ON app.root_realm_id=v.root_realm_id AND app.id=v.original_application_id AND app.status='APPROVED'
 JOIN volunteer_approval_effect effect ON effect.root_realm_id=v.root_realm_id AND effect.volunteer_id=v.id AND effect.application_id=app.id
 JOIN cg03_case review ON review.realm_id=effect.root_realm_id AND review.id=effect.case_id
  AND review.case_kind='VOLUNTEER_APPLICATION' AND review.status='OWNER_COMPLETED'
 JOIN account person ON person.realm_id=v.root_realm_id AND person.id=v.account_ref
  AND person.status='ACTIVE'
  AND person.contact_phone=app.contact_mobile AND person.normalized_email IS NOT DISTINCT FROM app.contact_email
 JOIN department d ON d.root_realm_id=v.root_realm_id AND d.id=v.department_ref AND d.active AND d.kind='DEPARTMENT'
 JOIN volunteer_affiliation_history affiliation ON affiliation.root_realm_id=v.root_realm_id
  AND affiliation.volunteer_id=v.id AND affiliation.effective_to IS NULL
  AND affiliation.branch_ref IS NOT DISTINCT FROM v.branch_ref AND affiliation.department_ref=v.department_ref
 WHERE v.root_realm_id=root AND v.id=volunteer_ref AND v.account_ref=account_ref AND v.status='ACTIVE'
  AND v.branch_ref IS NOT DISTINCT FROM project_branch
  AND (v.branch_ref IS NULL OR EXISTS(SELECT 1 FROM branch b WHERE b.root_realm_id=root AND b.id=v.branch_ref AND b.status='ACTIVE'))
  AND ((d.scope_kind='FOUNDATION' AND (v.branch_ref IS NULL OR EXISTS(
    SELECT 1 FROM branch_department_link link WHERE link.root_realm_id=root AND link.branch_id=v.branch_ref
      AND link.foundation_department_id=d.id AND link.ended_at IS NULL)))
    OR (d.scope_kind='BRANCH' AND d.branch_id=v.branch_ref))
  AND EXISTS(SELECT 1 FROM cg19_volunteer_private_file proof
    JOIN volunteer_review_file frozen ON frozen.root_realm_id=proof.realm_id AND frozen.file_id=proof.id
    JOIN cg03_case original ON original.realm_id=frozen.root_realm_id AND original.volunteer_review_ref=frozen.snapshot_id
      AND original.id=review.id
    WHERE proof.realm_id=root AND proof.application_id=app.id
      AND proof.classification='VOLUNTEER_IDENTITY_PROOF' AND proof.scan_status='CLEAN_VERIFIED' AND proof.revoked_at IS NULL));
$$;
