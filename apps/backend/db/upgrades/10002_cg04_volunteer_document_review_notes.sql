-- Human reviewer verdicts are distinct from malware scan proof and are retained as audit history.
CREATE TABLE volunteer_document_review(
 root_realm_id uuid NOT NULL,case_id uuid NOT NULL,snapshot_id uuid NOT NULL,file_id uuid NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(),actor_ref uuid NOT NULL,request_key uuid NOT NULL,
 verdict text NOT NULL CHECK(verdict IN('VERIFIED','REJECTED')),remarks text NOT NULL DEFAULT '' CHECK(length(remarks)<=500),
 payload_digest char(64) NOT NULL CHECK(payload_digest~'^[a-f0-9]{64}$'),occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,id),UNIQUE(root_realm_id,request_key),
 FOREIGN KEY(case_id,root_realm_id) REFERENCES cg03_case(id,realm_id),
 FOREIGN KEY(root_realm_id,snapshot_id,file_id) REFERENCES volunteer_review_file(root_realm_id,snapshot_id,file_id),
 FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id));
CREATE INDEX ix_volunteer_document_review_latest ON volunteer_document_review(root_realm_id,case_id,file_id,occurred_at DESC,id DESC);
CREATE TRIGGER volunteer_document_review_immutable BEFORE UPDATE OR DELETE ON volunteer_document_review FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE FUNCTION cg04_volunteer_document_review_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM cg03_case c WHERE c.realm_id=NEW.root_realm_id AND c.id=NEW.case_id AND c.volunteer_review_ref=NEW.snapshot_id
 AND c.case_kind='VOLUNTEER_APPLICATION' AND c.status='SUBMITTED' AND c.proposer_id<>NEW.actor_ref FOR SHARE)
 THEN RAISE EXCEPTION 'A current independent volunteer case is required'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER volunteer_document_review_insert BEFORE INSERT ON volunteer_document_review FOR EACH ROW EXECUTE FUNCTION cg04_volunteer_document_review_guard();
CREATE TABLE volunteer_internal_note(
 root_realm_id uuid NOT NULL,case_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),actor_ref uuid NOT NULL,
 request_key uuid NOT NULL,note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 500),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,id),UNIQUE(root_realm_id,request_key),
 FOREIGN KEY(case_id,root_realm_id) REFERENCES cg03_case(id,realm_id),
 FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id));
CREATE INDEX ix_volunteer_internal_note_case ON volunteer_internal_note(root_realm_id,case_id,occurred_at DESC,id DESC);
CREATE TRIGGER volunteer_internal_note_immutable BEFORE UPDATE OR DELETE ON volunteer_internal_note FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
