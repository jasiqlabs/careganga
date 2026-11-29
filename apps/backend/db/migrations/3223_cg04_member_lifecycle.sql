-- Only protected status transitions; the original approved identity and terms remain immutable.
CREATE TABLE member_lifecycle_batch(
 root_realm_id uuid NOT NULL,request_key uuid NOT NULL,actor_ref uuid NOT NULL,
 payload_digest char(64) NOT NULL CHECK(payload_digest~'^[a-f0-9]{64}$'),
 action text NOT NULL CHECK(action IN('SUSPEND','RESUME','CANCEL')),
 reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 3 AND 500),
 row_count integer NOT NULL CHECK(row_count BETWEEN 1 AND 25),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,request_key),
 FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id)
);
CREATE TABLE member_lifecycle_event(
 root_realm_id uuid NOT NULL,member_id uuid NOT NULL,request_key uuid NOT NULL,
 prior_version integer NOT NULL CHECK(prior_version>0),result_version integer NOT NULL CHECK(result_version=prior_version+1),
 prior_status text NOT NULL,next_status text NOT NULL,
 PRIMARY KEY(root_realm_id,member_id,result_version),
 UNIQUE(root_realm_id,request_key,member_id),
 FOREIGN KEY(root_realm_id,member_id) REFERENCES member(root_realm_id,id),
 FOREIGN KEY(root_realm_id,request_key) REFERENCES member_lifecycle_batch(root_realm_id,request_key),
 CHECK((prior_status='ACTIVE' AND next_status='SUSPENDED') OR
 (prior_status='SUSPENDED' AND next_status='ACTIVE') OR
 (prior_status IN('ACTIVE','SUSPENDED') AND next_status='CANCELLED'))
);
CREATE TRIGGER cg04_member_lifecycle_batch_immutable BEFORE UPDATE OR DELETE ON member_lifecycle_batch
 FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE TRIGGER cg04_member_lifecycle_event_immutable BEFORE UPDATE OR DELETE ON member_lifecycle_event
 FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE OR REPLACE FUNCTION cg04_member_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Original member must be retained'; END IF;
 IF TG_OP='UPDATE' THEN
  IF (to_jsonb(NEW)-'status'-'version') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'version') OR NEW.version<>OLD.version+1
   OR NOT EXISTS(SELECT 1 FROM member_lifecycle_event e JOIN member_lifecycle_batch b ON b.root_realm_id=e.root_realm_id AND b.request_key=e.request_key
    JOIN account actor ON actor.realm_id=b.root_realm_id AND actor.id=b.actor_ref AND actor.status='ACTIVE'
    JOIN account_role ar ON ar.realm_id=actor.realm_id AND ar.account_id=actor.id AND ar.revoked_at IS NULL
    JOIN role r ON r.realm_id=ar.realm_id AND r.id=ar.role_id AND r.active AND r.is_protected
    WHERE e.root_realm_id=OLD.root_realm_id AND e.member_id=OLD.id AND e.prior_version=OLD.version
     AND e.result_version=NEW.version AND e.prior_status=OLD.status AND e.next_status=NEW.status
     AND b.actor_ref<>OLD.account_ref AND b.action=CASE NEW.status WHEN 'SUSPENDED' THEN 'SUSPEND' WHEN 'ACTIVE' THEN 'RESUME' ELSE 'CANCEL' END)
  THEN RAISE EXCEPTION 'Protected member status change requires its original authorized lifecycle event'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.version<>1 OR NEW.status<>'ACTIVE' OR NOT cg04_member_approved_source(NEW.root_realm_id,NEW.original_application_id)
 OR NOT EXISTS(SELECT 1 FROM membership_application a WHERE a.root_realm_id=NEW.root_realm_id AND a.id=NEW.original_application_id AND a.applicant_account_ref=NEW.account_ref AND a.display_name=NEW.display_name AND a.branch_ref IS NOT DISTINCT FROM NEW.branch_ref)
 THEN RAISE EXCEPTION 'Member requires original approved verified application'; END IF;
 RETURN NEW;
END; $$;
CREATE FUNCTION cg04_member_lifecycle_completed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM member m WHERE m.root_realm_id=NEW.root_realm_id AND m.id=NEW.member_id
 AND m.version=NEW.result_version AND m.status=NEW.next_status)
 THEN RAISE EXCEPTION 'Lifecycle event requires matching member status'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER cg04_member_lifecycle_completed_at_commit AFTER INSERT ON member_lifecycle_event
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cg04_member_lifecycle_completed();
