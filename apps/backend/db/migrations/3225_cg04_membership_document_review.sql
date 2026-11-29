-- Existing applications retain their original review rules. Newly submitted cases require
-- independent human document review in addition to the original malware scan.
ALTER TABLE cg19_membership_file_intent DROP CONSTRAINT cg19_membership_file_intent_classification_check;
ALTER TABLE cg19_membership_file_intent ADD CONSTRAINT cg19_membership_file_intent_classification_check
 CHECK(classification IN('MEMBER_IDENTITY_PROOF','MEMBER_IDENTITY_PROOF_BACK','MEMBER_PORTRAIT'));
CREATE TABLE membership_document_review_policy(
 root_realm_id uuid NOT NULL,case_id uuid NOT NULL,PRIMARY KEY(root_realm_id,case_id),
 FOREIGN KEY(case_id,root_realm_id) REFERENCES cg03_case(id,realm_id)
);
CREATE TABLE membership_document_review_decision(
 root_realm_id uuid NOT NULL,case_id uuid NOT NULL,snapshot_id uuid NOT NULL,file_id uuid NOT NULL,
 file_version integer NOT NULL CHECK(file_version>0),actor_ref uuid NOT NULL,request_key uuid NOT NULL,
 decision text NOT NULL CHECK(decision IN('VERIFY','REJECT')),remarks text NOT NULL CHECK(char_length(remarks)<=500 AND (decision='VERIFY' OR char_length(btrim(remarks))>=3)),
 decided_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,case_id,file_id),UNIQUE(root_realm_id,actor_ref,request_key),
 FOREIGN KEY(case_id,root_realm_id) REFERENCES cg03_case(id,realm_id),
 FOREIGN KEY(root_realm_id,snapshot_id,file_id) REFERENCES membership_review_file(root_realm_id,snapshot_id,file_id),
 FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id)
);
CREATE TRIGGER cg04_document_policy_immutable BEFORE UPDATE OR DELETE ON membership_document_review_policy
 FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE TRIGGER cg04_document_decision_immutable BEFORE UPDATE OR DELETE ON membership_document_review_decision
 FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE FUNCTION cg04_document_policy_start() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.case_kind='MEMBER_APPLICATION' THEN INSERT INTO membership_document_review_policy(root_realm_id,case_id) VALUES(NEW.realm_id,NEW.id); END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_document_policy_on_case AFTER INSERT ON cg03_case FOR EACH ROW EXECUTE FUNCTION cg04_document_policy_start();
CREATE FUNCTION cg04_document_decision_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM cg03_case c
 JOIN membership_review_file f ON f.root_realm_id=c.realm_id AND f.snapshot_id=c.membership_review_ref AND f.file_id=NEW.file_id
 JOIN cg19_membership_private_file d ON d.realm_id=f.root_realm_id AND d.id=f.file_id AND d.revision=f.file_version AND d.sha256=f.sha256 AND d.revoked_at IS NULL AND d.scan_status='CLEAN_VERIFIED'
 JOIN account a ON a.realm_id=c.realm_id AND a.id=NEW.actor_ref AND a.status='ACTIVE'
 JOIN account_role ar ON ar.realm_id=a.realm_id AND ar.account_id=a.id AND ar.revoked_at IS NULL
 JOIN role r ON r.realm_id=ar.realm_id AND r.id=ar.role_id AND r.active AND r.is_protected
 WHERE c.realm_id=NEW.root_realm_id AND c.id=NEW.case_id AND c.case_kind='MEMBER_APPLICATION' AND c.status='SUBMITTED'
 AND c.proposer_id<>NEW.actor_ref AND c.membership_review_ref=NEW.snapshot_id AND f.file_version=NEW.file_version)
 THEN RAISE EXCEPTION 'Current independent protected document review is required'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_document_decision_insert BEFORE INSERT ON membership_document_review_decision
 FOR EACH ROW EXECUTE FUNCTION cg04_document_decision_guard();
CREATE FUNCTION cg04_document_review_required() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c record;
BEGIN
 IF NEW.action<>'APPROVE' THEN RETURN NEW; END IF;
 SELECT * INTO c FROM cg03_case WHERE realm_id=NEW.realm_id AND id=NEW.case_id;
 IF NOT FOUND OR c.case_kind<>'MEMBER_APPLICATION' THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM membership_document_review_decision d WHERE d.root_realm_id=c.realm_id AND d.case_id=c.id AND d.decision='REJECT')
 OR (EXISTS(SELECT 1 FROM membership_document_review_policy p WHERE p.root_realm_id=c.realm_id AND p.case_id=c.id)
 AND EXISTS(SELECT 1 FROM membership_review_file f WHERE f.root_realm_id=c.realm_id AND f.snapshot_id=c.membership_review_ref
 AND NOT EXISTS(SELECT 1 FROM membership_document_review_decision d WHERE d.root_realm_id=c.realm_id AND d.case_id=c.id AND d.snapshot_id=f.snapshot_id AND d.file_id=f.file_id AND d.file_version=f.file_version AND d.decision='VERIFY')))
 THEN RAISE EXCEPTION 'Verify all submitted documents before final approval'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_document_review_before_final_approval BEFORE INSERT ON cg03_case_decision
 FOR EACH ROW EXECUTE FUNCTION cg04_document_review_required();
