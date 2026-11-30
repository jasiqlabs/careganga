-- Transactional application notification outbox. No historical backfill.
CREATE TABLE cg19_application_notification (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 realm_id uuid NOT NULL,
 case_id uuid NOT NULL,
 event text NOT NULL CHECK(event IN('SUBMITTED','APPROVED','REJECTED','DOCUMENTS_READY','PAYMENT_CONFIRMED')),
 channel text NOT NULL CHECK(channel IN('EMAIL','WHATSAPP')),
 whatsapp_opt_in boolean NOT NULL DEFAULT false,
 state text NOT NULL DEFAULT 'QUEUED' CHECK(state IN('QUEUED','RESERVED','ACCEPTED','UNKNOWN','FAILED','SKIPPED')),
 created_at timestamptz NOT NULL DEFAULT now(),
 due_at timestamptz NOT NULL DEFAULT now(),
 reserved_at timestamptz,
 provider_ref text CHECK(length(provider_ref)<=160),
 outcome text CHECK(length(outcome)<=120),
 UNIQUE(realm_id,case_id,event,channel),
 FOREIGN KEY(case_id,realm_id) REFERENCES cg03_case(id,realm_id) ON DELETE RESTRICT
);
CREATE INDEX ix_cg19_application_notification_due ON cg19_application_notification(due_at,created_at,id) WHERE state='QUEUED';
CREATE INDEX ix_cg19_application_notification_reserved ON cg19_application_notification(reserved_at) WHERE state='RESERVED';
CREATE FUNCTION cg19_enqueue_application_notice(p_realm uuid,p_case uuid,p_event text,p_opt boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO cg19_application_notification(realm_id,case_id,event,channel,whatsapp_opt_in)
 SELECT p_realm,p_case,p_event,ch,p_opt FROM unnest(ARRAY['EMAIL','WHATSAPP']) AS channels(ch)
 ON CONFLICT(realm_id,case_id,event,channel) DO NOTHING;
END; $$;
CREATE FUNCTION cg19_application_notice_case() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE opt boolean; notice text;
BEGIN
 IF NEW.case_kind NOT IN('MEMBER_APPLICATION','VOLUNTEER_APPLICATION') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.status=OLD.status THEN RETURN NEW; END IF;
 END IF;
 IF NEW.status='SUBMITTED' AND TG_OP='INSERT' THEN
  opt:=coalesce(current_setting('careganga.application_whatsapp_opt_in',true),'')='true';
  PERFORM cg19_enqueue_application_notice(NEW.realm_id,NEW.id,'SUBMITTED',opt);
 ELSE
  -- A case created before this release must not unexpectedly message historical applicants.
  SELECT whatsapp_opt_in INTO opt FROM cg19_application_notification WHERE realm_id=NEW.realm_id AND case_id=NEW.id AND event='SUBMITTED' AND channel='EMAIL';
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF NEW.status='REJECTED' THEN notice:='REJECTED';
  ELSIF NEW.status='PENDING_OWNER' THEN notice:='APPROVED';
  ELSIF NEW.status='OWNER_COMPLETED' THEN notice:='DOCUMENTS_READY';
  ELSE RETURN NEW; END IF;
  PERFORM cg19_enqueue_application_notice(NEW.realm_id,NEW.id,notice,opt);
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg19_application_notice_case_write AFTER INSERT OR UPDATE OF status ON cg03_case FOR EACH ROW EXECUTE FUNCTION cg19_application_notice_case();
CREATE FUNCTION cg19_application_notice_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE source_case uuid; opt boolean;
BEGIN
 IF NEW.status<>'CAPTURED' OR OLD.status=NEW.status THEN RETURN NEW; END IF;
 SELECT c.id,n.whatsapp_opt_in INTO source_case,opt
 FROM cg03_case c JOIN cg19_application_notification n ON n.realm_id=c.realm_id AND n.case_id=c.id AND n.event='SUBMITTED' AND n.channel='EMAIL'
 WHERE c.realm_id=NEW.root_realm_id AND c.membership_application_id=NEW.application_id AND c.membership_application_version=NEW.application_version AND c.membership_review_digest=NEW.source_digest AND c.case_kind='MEMBER_APPLICATION';
 IF FOUND THEN PERFORM cg19_enqueue_application_notice(NEW.root_realm_id,source_case,'PAYMENT_CONFIRMED',opt); END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg19_application_notice_payment_write AFTER UPDATE OF status ON membership_online_attempt FOR EACH ROW EXECUTE FUNCTION cg19_application_notice_payment();
