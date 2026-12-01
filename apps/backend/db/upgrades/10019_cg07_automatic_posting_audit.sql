-- Associate the immutable posted effect with the precise approved policy version.
ALTER TABLE cg07_online_posting_policy ADD CONSTRAINT cg07_online_policy_amount_required CHECK(NOT enabled OR max_amount_minor IS NOT NULL);
CREATE TABLE cg07_automatic_posting_audit(
 root_realm_id uuid NOT NULL, donation_id uuid NOT NULL,
 policy_version integer NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(root_realm_id,donation_id),
 FOREIGN KEY(root_realm_id,donation_id) REFERENCES donation_finance_effect(root_realm_id,donation_id) ON DELETE RESTRICT,
 FOREIGN KEY(root_realm_id,policy_version) REFERENCES cg07_online_posting_policy(root_realm_id,version) ON DELETE RESTRICT
);
CREATE TRIGGER cg07_automatic_posting_audit_immutable BEFORE UPDATE OR DELETE ON cg07_automatic_posting_audit
 FOR EACH ROW EXECUTE FUNCTION cg07_campaign_event_immutable();
