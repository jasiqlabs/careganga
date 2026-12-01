-- One-time source-controlled footer policy publication. Staff approval paths are unchanged.
-- Existing edited, withdrawn, archived or otherwise published pages are never replaced.
ALTER TABLE cms_page_revision ADD COLUMN policy_release_v1 boolean NOT NULL DEFAULT false;
ALTER TABLE cms_page_revision DROP CONSTRAINT cg18_revision_creator_provenance,
 ADD CONSTRAINT cg18_revision_creator_provenance CHECK(
 (created_by IS NULL)=release_baseline AND
 (NOT release_baseline OR ((revision_no=1 OR (policy_release_v1 AND revision_no=2)) AND status='DRAFT' AND approval_case_ref IS NULL))
 AND (NOT policy_release_v1 OR release_baseline));
CREATE UNIQUE INDEX ux_cg18_policy_release_once ON cms_page_revision(foundation_root_id,page_id) WHERE policy_release_v1;
CREATE OR REPLACE FUNCTION cg18_release_frozen_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ref uuid; root uuid;
BEGIN
 IF TG_TABLE_NAME='cms_page_revision' THEN
  ref:=OLD.id; root:=OLD.foundation_root_id;
  IF OLD.release_baseline THEN RAISE EXCEPTION 'Release revision is immutable' USING ERRCODE='P1831'; END IF;
  IF TG_OP='UPDATE' AND (NEW.release_baseline IS DISTINCT FROM OLD.release_baseline OR NEW.policy_release_v1 IS DISTINCT FROM OLD.policy_release_v1) THEN RAISE EXCEPTION 'Release provenance cannot change' USING ERRCODE='P1831'; END IF;
 ELSIF TG_TABLE_NAME='cms_navigation_revision' THEN
  IF TG_OP='INSERT' THEN RETURN NEW; END IF;
  IF OLD.release_baseline OR (TG_OP='UPDATE' AND NEW.release_baseline IS DISTINCT FROM OLD.release_baseline) THEN RAISE EXCEPTION 'Release navigation is immutable' USING ERRCODE='P1835'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
 ELSE
  IF TG_OP='INSERT' THEN ref:=NEW.page_revision_id; root:=NEW.foundation_root_id;
  ELSE ref:=OLD.page_revision_id; root:=OLD.foundation_root_id; END IF;
  -- Only initial inserts for the dedicated policy release are permitted after V1 installation.
  IF TG_OP='INSERT' AND TG_TABLE_NAME='cms_section_revision' AND EXISTS(
   SELECT 1 FROM cms_page_revision v JOIN cms_page p ON p.id=v.page_id AND p.foundation_root_id=v.foundation_root_id
   WHERE v.foundation_root_id=root AND v.id=ref AND v.policy_release_v1 AND v.release_baseline
    AND p.release_baseline AND p.kind='POLICY' AND p.slug IN ('terms-and-conditions','privacy-policy','cookie-policy','disclaimer','refund-and-cancellation','grievance-redressal','copyright-and-intellectual-property')
    AND p.archived_at IS NULL AND p.draft_revision_no=v.revision_no
    AND NOT EXISTS(SELECT 1 FROM cms_publication q WHERE q.foundation_root_id=root AND q.page_id=p.id)
  ) THEN RETURN NEW; END IF;
  IF EXISTS(SELECT 1 FROM cms_page_revision v WHERE v.foundation_root_id=root AND v.id=ref AND v.release_baseline AND (EXISTS(SELECT 1 FROM cms_publication pub WHERE pub.foundation_root_id=root AND pub.page_revision_id=ref AND pub.release_baseline) OR EXISTS(SELECT 1 FROM cms_release_install i WHERE i.foundation_root_id=root)))
  THEN RAISE EXCEPTION 'Release content is immutable' USING ERRCODE='P1831'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION cg18_release_publication_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.release_baseline IS DISTINCT FROM OLD.release_baseline THEN RAISE EXCEPTION 'Publication provenance cannot change'; END IF;
  IF OLD.release_baseline AND (NEW.foundation_root_id,NEW.page_id,NEW.page_revision_id,NEW.source_content_digest,NEW.publication_key,NEW.effective_at)
    IS DISTINCT FROM (OLD.foundation_root_id,OLD.page_id,OLD.page_revision_id,OLD.source_content_digest,OLD.publication_key,OLD.effective_at)
   THEN RAISE EXCEPTION 'Release publication source cannot change'; END IF;
  IF OLD.release_baseline AND OLD.state<>'EFFECTIVE' AND NEW.state='EFFECTIVE'
   THEN RAISE EXCEPTION 'Withdrawn or superseded release cannot be restored'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.release_baseline THEN
  IF NEW.state<>'EFFECTIVE' OR NOT EXISTS(
   SELECT 1 FROM cms_page_revision v JOIN cms_page p ON p.id=v.page_id AND p.foundation_root_id=v.foundation_root_id
   WHERE v.id=NEW.page_revision_id AND v.page_id=NEW.page_id AND v.foundation_root_id=NEW.foundation_root_id
    AND v.release_baseline AND p.release_baseline AND p.archived_at IS NULL AND v.content_digest=NEW.source_content_digest
    AND (p.slug IN ('home','about','healthcare','contact','collaboration','our-impact','gallery','80g') OR
     (p.kind='POLICY' AND p.slug IN ('terms-and-conditions','privacy-policy','cookie-policy','disclaimer','refund-and-cancellation','grievance-redressal','copyright-and-intellectual-property') AND v.policy_release_v1 AND p.draft_revision_no=v.revision_no
      AND (SELECT count(*) FROM cms_section_revision s WHERE s.foundation_root_id=v.foundation_root_id AND s.page_revision_id=v.id) BETWEEN 1 AND 32
      AND NOT EXISTS(SELECT 1 FROM cms_section_revision s WHERE s.foundation_root_id=v.foundation_root_id AND s.page_revision_id=v.id AND
       (s.section_kind<>'RICH_TEXT' OR coalesce(char_length(btrim(s.structured_fields->>'heading')),0)<3 OR coalesce(char_length(btrim(s.structured_fields->>'body')),0)<5)))) )
   OR EXISTS(SELECT 1 FROM cms_publication WHERE foundation_root_id=NEW.foundation_root_id AND page_id=NEW.page_id)
   OR EXISTS(SELECT 1 FROM cms_asset_placement WHERE foundation_root_id=NEW.foundation_root_id AND page_revision_id=NEW.page_revision_id)
   THEN RAISE EXCEPTION 'Invalid first-install editorial release'; END IF;
 END IF;
 RETURN NEW;
END; $$;

