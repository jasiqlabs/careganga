-- A gateway attempt is not a finance collection or membership approval.
CREATE TABLE membership_online_attempt(
 root_realm_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),application_id uuid NOT NULL,
 application_version integer NOT NULL CHECK(application_version>1),source_digest char(64) NOT NULL CHECK(source_digest~'^[a-f0-9]{64}$'),
 amount_minor bigint NOT NULL CHECK(amount_minor BETWEEN 1 AND 999999999999999),
 merchant_ref text NOT NULL,merchant_key_id text NOT NULL,
 status text NOT NULL DEFAULT 'RESERVED' CHECK(status IN('RESERVED','UNKNOWN','LINK_READY','CAPTURED','CLOSED')),
 provider_link_id text CHECK(provider_link_id~'^plink_[A-Za-z0-9]+$'),checkout_url text,provider_payment_id text CHECK(provider_payment_id~'^pay_[A-Za-z0-9]+$'),
 expires_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,id),FOREIGN KEY(root_realm_id,application_id) REFERENCES membership_application(root_realm_id,id),
 UNIQUE(provider_link_id),UNIQUE(provider_payment_id),
 CHECK((status<>'LINK_READY') OR (provider_link_id IS NOT NULL AND checkout_url IS NOT NULL)),
 CHECK((status<>'CAPTURED') OR (provider_link_id IS NOT NULL AND provider_payment_id IS NOT NULL))
);
CREATE UNIQUE INDEX ux_membership_online_live ON membership_online_attempt(root_realm_id,application_id) WHERE status<>'CLOSED';
CREATE INDEX ix_membership_online_history ON membership_online_attempt(root_realm_id,application_id,created_at DESC,id);
CREATE FUNCTION cg09_membership_online_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Online payment history is retained'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'RESERVED' OR NOT EXISTS(SELECT 1 FROM membership_application a JOIN cg03_case c ON c.realm_id=a.root_realm_id AND c.membership_application_id=a.id AND c.membership_application_version=a.version AND c.membership_review_digest=a.submitted_digest
   WHERE a.root_realm_id=NEW.root_realm_id AND a.id=NEW.application_id AND a.status='SUBMITTED' AND a.version=NEW.application_version AND a.submitted_digest=NEW.source_digest AND a.accepted_fee_minor=NEW.amount_minor AND c.case_kind='MEMBER_APPLICATION' AND c.status IN('SUBMITTED','PENDING_OWNER'))
   THEN RAISE EXCEPTION 'Original payable application is required'; END IF;
 ELSE
  IF (to_jsonb(NEW)-'status'-'provider_link_id'-'checkout_url'-'provider_payment_id'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'provider_link_id'-'checkout_url'-'provider_payment_id'-'updated_at')
   OR OLD.status IN('CAPTURED','CLOSED') OR (OLD.provider_link_id IS NOT NULL AND NEW.provider_link_id IS DISTINCT FROM OLD.provider_link_id)
   THEN RAISE EXCEPTION 'Original online payment attempt is immutable'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg09_membership_online_write BEFORE INSERT OR UPDATE OR DELETE ON membership_online_attempt FOR EACH ROW EXECUTE FUNCTION cg09_membership_online_guard();
