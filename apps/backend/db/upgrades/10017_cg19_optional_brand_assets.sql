-- Retain every historical brand snapshot and asset; only future versions can omit assets.
ALTER TABLE cg19_member_brand_config ALTER COLUMN signature_asset_id DROP NOT NULL,
 ALTER COLUMN seal_asset_id DROP NOT NULL, ALTER COLUMN logo_asset_id DROP NOT NULL;
CREATE OR REPLACE FUNCTION cg19_member_brand_config_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.status='WITHDRAWN' AND NEW.status<>'WITHDRAWN' THEN
  RAISE EXCEPTION 'Withdrawn Foundation branding cannot be reapproved'; END IF;
 IF TG_OP='UPDATE' AND
  (NEW.root_realm_id,NEW.version,NEW.display_name,NEW.signatory_name,NEW.signature_asset_id,NEW.seal_asset_id,NEW.logo_asset_id,NEW.approved_by,NEW.request_key,NEW.request_digest,NEW.approved_at)
 IS DISTINCT FROM
  (OLD.root_realm_id,OLD.version,OLD.display_name,OLD.signatory_name,OLD.signature_asset_id,OLD.seal_asset_id,OLD.logo_asset_id,OLD.approved_by,OLD.request_key,OLD.request_digest,OLD.approved_at)
 THEN RAISE EXCEPTION 'Approved brand snapshot cannot change'; END IF;
 IF TG_OP='INSERT' AND (
  (NEW.signature_asset_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM cg19_member_brand_asset a WHERE a.root_realm_id=NEW.root_realm_id AND a.id=NEW.signature_asset_id AND a.kind='SIGNATURE' AND a.status='VALIDATED'))
  OR (NEW.seal_asset_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM cg19_member_brand_asset a WHERE a.root_realm_id=NEW.root_realm_id AND a.id=NEW.seal_asset_id AND a.kind='SEAL' AND a.status='VALIDATED'))
  OR (NEW.logo_asset_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM cg19_member_brand_asset a WHERE a.root_realm_id=NEW.root_realm_id AND a.id=NEW.logo_asset_id AND a.kind='LOGO' AND a.status='VALIDATED'))
 ) THEN RAISE EXCEPTION 'Selected Foundation branding must be verified'; END IF;
 RETURN NEW;
END; $$;
