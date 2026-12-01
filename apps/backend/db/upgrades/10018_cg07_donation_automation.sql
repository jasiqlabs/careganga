-- Explicit, versioned Foundation authorization; disabled until a root reviewer opts in.
CREATE TABLE cg07_online_posting_policy(
 root_realm_id uuid NOT NULL REFERENCES access_realm(id),
 version integer NOT NULL CHECK(version>0),
 enabled boolean NOT NULL,
 approved_by uuid NOT NULL,
 approved_access_version text NOT NULL,
 clearing_account_ref uuid,
 income_account_ref uuid,
 max_amount_minor bigint,
 merchant_reference text,
 credential_revision text,
 approved_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL,
 PRIMARY KEY(root_realm_id,version),
 UNIQUE(root_realm_id,request_key),
 FOREIGN KEY(approved_by,root_realm_id) REFERENCES account(id,realm_id),
 CHECK(NOT enabled OR (clearing_account_ref IS NOT NULL AND income_account_ref IS NOT NULL AND clearing_account_ref<>income_account_ref AND max_amount_minor>0 AND max_amount_minor<=99999999999999 AND merchant_reference IS NOT NULL AND credential_revision IS NOT NULL))
);
CREATE TRIGGER cg07_online_policy_immutable BEFORE UPDATE OR DELETE ON cg07_online_posting_policy
 FOR EACH ROW EXECUTE FUNCTION cg07_campaign_event_immutable();
-- Durable, bounded recovery of individual work; never represents a payment or ledger effect.
CREATE TABLE cg07_donation_automation_attempt(
 root_realm_id uuid NOT NULL, donation_id uuid NOT NULL,
 stage text NOT NULL CHECK(stage IN('POST','RECEIPT')),
 attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count>=0),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 last_result text NOT NULL CHECK(last_result IN('CLAIMED','RETRY','DONE')),
 PRIMARY KEY(root_realm_id,donation_id,stage),
 FOREIGN KEY(root_realm_id,donation_id) REFERENCES donation(root_realm_id,id)
);
CREATE INDEX ix_cg07_donation_automation_due ON cg07_donation_automation_attempt(stage,next_attempt_at);
CREATE INDEX ix_cg07_donation_automation_status ON donation(root_realm_id,source_status,updated_at,id) WHERE source_status IN('VERIFIED_EXTERNAL','RECEIVED_POSTED');
