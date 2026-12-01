-- Additional original volunteer documents share the immutable credential and its verification lifecycle.
CREATE TABLE cg19_volunteer_pack_document(
 root_realm_id uuid NOT NULL,card_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN('CERTIFICATE','WELCOME')),
 object_key text NOT NULL UNIQUE CHECK(length(object_key) BETWEEN 24 AND 255),object_version text NOT NULL CHECK(length(object_version) BETWEEN 1 AND 160),
 content_sha256 char(64) NOT NULL CHECK(content_sha256~'^[a-f0-9]{64}$'),generated_by uuid NOT NULL,generated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,card_id,kind),
 FOREIGN KEY(root_realm_id,card_id) REFERENCES cg19_volunteer_card(root_realm_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(generated_by,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT);
CREATE TRIGGER cg19_volunteer_pack_document_immutable BEFORE UPDATE OR DELETE ON cg19_volunteer_pack_document FOR EACH ROW EXECUTE FUNCTION cg04_tier_history_immutable();
CREATE FUNCTION cg19_volunteer_pack_document_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM cg19_volunteer_card c WHERE c.root_realm_id=NEW.root_realm_id AND c.id=NEW.card_id AND c.state='ISSUED' AND NEW.object_key=regexp_replace(c.object_key,'/CARD$','/'||NEW.kind))
 THEN RAISE EXCEPTION 'Current issued volunteer credential required'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg19_volunteer_pack_document_insert BEFORE INSERT ON cg19_volunteer_pack_document FOR EACH ROW EXECUTE FUNCTION cg19_volunteer_pack_document_guard();
