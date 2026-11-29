-- Append-only internal administrative notes; never update a submitted application snapshot.
CREATE TABLE member_staff_note(
 root_realm_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),member_id uuid NOT NULL,
 actor_ref uuid NOT NULL,request_key uuid NOT NULL,note text NOT NULL CHECK(char_length(btrim(note)) BETWEEN 3 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,id),UNIQUE(root_realm_id,actor_ref,request_key),
 FOREIGN KEY(root_realm_id,member_id) REFERENCES member(root_realm_id,id),
 FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id)
);
CREATE INDEX ix_cg04_member_note_history ON member_staff_note(root_realm_id,member_id,created_at DESC,id);
CREATE TRIGGER cg04_member_note_immutable BEFORE UPDATE OR DELETE ON member_staff_note
 FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE FUNCTION cg04_member_note_actor_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM member m JOIN account a ON a.realm_id=m.root_realm_id AND a.id=NEW.actor_ref AND a.status='ACTIVE'
 JOIN account_role ar ON ar.realm_id=a.realm_id AND ar.account_id=a.id AND ar.revoked_at IS NULL
 JOIN role r ON r.realm_id=ar.realm_id AND r.id=ar.role_id AND r.active AND r.is_protected
 WHERE m.root_realm_id=NEW.root_realm_id AND m.id=NEW.member_id AND m.account_ref<>a.id)
 THEN RAISE EXCEPTION 'Original protected staff actor required for member note'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_member_note_actor BEFORE INSERT ON member_staff_note FOR EACH ROW EXECUTE FUNCTION cg04_member_note_actor_guard();
