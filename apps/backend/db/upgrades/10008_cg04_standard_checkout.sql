-- Preserve hosted attempts; web checkout uses a separately pinned Razorpay order.
ALTER TABLE membership_online_attempt ADD COLUMN checkout_kind text NOT NULL DEFAULT 'LINK' CHECK(checkout_kind IN('LINK','ORDER'));
ALTER TABLE membership_online_attempt ADD COLUMN provider_order_id text UNIQUE CHECK(provider_order_id~'^order_[A-Za-z0-9]+$');
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='membership_online_attempt'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%provider_link_id IS NOT NULL%' LOOP
  EXECUTE format('ALTER TABLE membership_online_attempt DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE membership_online_attempt ADD CONSTRAINT membership_checkout_kind_binding CHECK((checkout_kind='LINK' AND provider_order_id IS NULL) OR (checkout_kind='ORDER' AND provider_link_id IS NULL AND checkout_url IS NULL));
ALTER TABLE membership_online_attempt ADD CONSTRAINT membership_checkout_ready CHECK(status<>'LINK_READY' OR (checkout_kind='LINK' AND provider_link_id IS NOT NULL AND checkout_url IS NOT NULL) OR (checkout_kind='ORDER' AND provider_order_id IS NOT NULL));
ALTER TABLE membership_online_attempt ADD CONSTRAINT membership_checkout_captured CHECK(status<>'CAPTURED' OR (provider_payment_id IS NOT NULL AND ((checkout_kind='LINK' AND provider_link_id IS NOT NULL) OR (checkout_kind='ORDER' AND provider_order_id IS NOT NULL))));
CREATE OR REPLACE FUNCTION cg09_membership_online_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Online payment history is retained'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'RESERVED' OR NEW.updated_by<>NEW.created_by OR NOT EXISTS(SELECT 1 FROM membership_application a JOIN cg03_case c ON c.realm_id=a.root_realm_id AND c.membership_application_id=a.id AND c.membership_application_version=a.version AND c.membership_review_digest=a.submitted_digest
   WHERE a.root_realm_id=NEW.root_realm_id AND a.id=NEW.application_id AND a.status='SUBMITTED' AND a.applicant_account_ref=NEW.created_by AND a.version=NEW.application_version AND a.submitted_digest=NEW.source_digest AND a.accepted_fee_minor=NEW.amount_minor AND c.case_kind='MEMBER_APPLICATION' AND c.status IN('SUBMITTED','PENDING_OWNER'))
   THEN RAISE EXCEPTION 'Original payable application is required'; END IF;
 ELSE
  IF (to_jsonb(NEW)-'status'-'provider_link_id'-'provider_order_id'-'checkout_url'-'provider_payment_id'-'updated_at'-'updated_by') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'provider_link_id'-'provider_order_id'-'checkout_url'-'provider_payment_id'-'updated_at'-'updated_by')
   OR (OLD.provider_order_id IS NOT NULL AND NEW.provider_order_id IS DISTINCT FROM OLD.provider_order_id) OR OLD.status IN('CAPTURED','CLOSED') OR (OLD.provider_link_id IS NOT NULL AND NEW.provider_link_id IS DISTINCT FROM OLD.provider_link_id)
   THEN RAISE EXCEPTION 'Original online payment attempt is immutable'; END IF;
 END IF;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION cg09_membership_online_event_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  INSERT INTO membership_online_event(root_realm_id,attempt_id,actor_ref,status) VALUES(NEW.root_realm_id,NEW.id,NEW.updated_by,NEW.status);
 ELSIF (NEW.status,NEW.provider_link_id,NEW.provider_order_id,NEW.provider_payment_id) IS DISTINCT FROM (OLD.status,OLD.provider_link_id,OLD.provider_order_id,OLD.provider_payment_id) THEN
  INSERT INTO membership_online_event(root_realm_id,attempt_id,actor_ref,status) VALUES(NEW.root_realm_id,NEW.id,NEW.updated_by,NEW.status);
 END IF;
 RETURN NULL;
END; $$;
