-- Separate publication intent from immutable operational approval and CMS editorial placement.
CREATE TABLE cg07_campaign_publication_event(
 sequence bigint NOT NULL CHECK(sequence>0),
 root_realm_id uuid NOT NULL,
 campaign_id uuid NOT NULL,
 source_revision integer NOT NULL,
 source_digest char(64) NOT NULL CHECK(source_digest~'^[a-f0-9]{64}$'),
 operation text NOT NULL CHECK(operation IN('PUBLISH','UNPUBLISH','MIGRATED')),
 actor_ref uuid,
 request_key uuid,
 expected_campaign_version integer NOT NULL CHECK(expected_campaign_version>0),
 expected_publication_version bigint NOT NULL CHECK(expected_publication_version>=0),
 at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(root_realm_id,campaign_id,source_revision) REFERENCES campaign_revision(root_realm_id,campaign_id,revision_no) ON DELETE RESTRICT,
 FOREIGN KEY(actor_ref,root_realm_id) REFERENCES account(id,realm_id) ON DELETE RESTRICT,
 PRIMARY KEY(root_realm_id,campaign_id,sequence),
 UNIQUE(root_realm_id,actor_ref,request_key),
 CHECK(sequence=expected_publication_version+1),
 CHECK((operation='MIGRATED' AND actor_ref IS NULL AND request_key IS NULL) OR (operation IN('PUBLISH','UNPUBLISH') AND actor_ref IS NOT NULL AND request_key IS NOT NULL))
);
CREATE INDEX ix_cg07_publication_latest ON cg07_campaign_publication_event(root_realm_id,campaign_id,sequence DESC);
CREATE TRIGGER cg07_publication_immutable BEFORE UPDATE OR DELETE ON cg07_campaign_publication_event
 FOR EACH ROW EXECUTE FUNCTION cg07_campaign_event_immutable();
-- Carry forward existing independently approved effective CMS placements, without
-- inventing an operator or altering any existing CMS revision or campaign status.
INSERT INTO cg07_campaign_publication_event(root_realm_id,campaign_id,sequence,source_revision,source_digest,operation,expected_campaign_version,expected_publication_version)
SELECT DISTINCT c.root_realm_id,c.id,1,c.current_revision,rev.immutable_digest,'MIGRATED',c.version,0

 FROM campaign c
 JOIN campaign_revision rev ON rev.root_realm_id=c.root_realm_id AND rev.campaign_id=c.id
  AND rev.revision_no=c.current_revision
 JOIN access_realm root ON root.id=c.root_realm_id AND root.realm_key='FOUNDATION_ROOT'
 JOIN cg03_case review ON review.realm_id=c.root_realm_id
  AND review.campaign_id=c.id AND review.case_kind='CAMPAIGN_LAUNCH'
  AND review.campaign_source_revision=c.current_revision
  AND review.campaign_source_digest=rev.immutable_digest AND review.status='OWNER_COMPLETED'
 JOIN cg03_case_decision decision ON decision.realm_id=review.realm_id AND decision.case_id=review.id
  AND decision.action='APPROVE' AND decision.actor_id<>review.proposer_id
  AND decision.fresh_password_verified_at IS NOT NULL
 WHERE c.source_status IN('APPROVED','PAUSED')
 AND (c.branch_ref IS NULL OR EXISTS(SELECT 1 FROM branch b
    WHERE b.root_realm_id=c.root_realm_id AND b.id=c.branch_ref AND b.status='ACTIVE'))
 AND (c.project_source_ref IS NULL OR EXISTS(SELECT 1 FROM project p
    WHERE p.root_realm_id=c.root_realm_id AND p.id=c.project_source_ref
      AND p.status='ACTIVE' AND p.branch_ref IS NOT DISTINCT FROM c.branch_ref))
 AND (c.event_source_ref IS NULL OR EXISTS(SELECT 1 FROM project_activity e
    WHERE e.root_realm_id=c.root_realm_id AND e.id=c.event_source_ref
      AND e.kind='EVENT' AND e.status IN('SCHEDULED','ONGOING')
      AND e.project_id IS NOT DISTINCT FROM c.project_source_ref
      AND e.branch_ref IS NOT DISTINCT FROM c.branch_ref))
 AND (c.volunteer_source_ref IS NULL OR EXISTS(SELECT 1 FROM volunteer v
    WHERE v.root_realm_id=c.root_realm_id AND v.id=c.volunteer_source_ref
      AND cg04_current_volunteer(v.root_realm_id,v.id,v.account_ref,c.branch_ref)))
 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(COALESCE(rev.step3_team->'volunteerRefs','[]'::jsonb)) extra(ref)
   WHERE NOT EXISTS(SELECT 1 FROM volunteer v WHERE v.root_realm_id=c.root_realm_id AND v.id=extra.ref::uuid
     AND cg04_current_volunteer(v.root_realm_id,v.id,v.account_ref,c.branch_ref)))
 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(
  COALESCE(rev.step5_media_refs->'supportingFileRefs','[]'::jsonb)
 ) supporting(ref) WHERE NOT EXISTS(
  SELECT 1 FROM cg19_stored_file f JOIN cg19_upload_intent i
    ON i.id=f.upload_intent_id AND i.realm_id=f.realm_id
  WHERE f.id=supporting.ref::uuid AND f.realm_id=c.root_realm_id
    AND f.campaign_id=c.id AND f.proposal_revision<=rev.revision_no
    AND f.owner_kind='CG07_CAMPAIGN' AND f.scan_status='CLEAN_VERIFIED'
    AND f.revoked_at IS NULL AND i.owner_kind='CG07_CAMPAIGN'
    AND i.status='VALIDATED' AND i.campaign_id=c.id
    AND i.classification='CAMPAIGN_DOCUMENT' AND i.campaign_media_rights_confirmed
 ))
 AND (rev.step5_media_refs->>'coverRef' IS NULL OR EXISTS(
    SELECT 1 FROM cg19_stored_file f JOIN cg19_upload_intent i
       ON i.id=f.upload_intent_id AND i.realm_id=f.realm_id
    WHERE f.id=(rev.step5_media_refs->>'coverRef')::uuid
      AND f.realm_id=c.root_realm_id AND f.campaign_id=c.id
      AND f.owner_kind='CG07_CAMPAIGN' AND f.proposal_revision<=rev.revision_no
      AND f.scan_status='CLEAN_VERIFIED' AND f.revoked_at IS NULL
      AND f.original_mime IN('image/jpeg','image/png')
      AND i.owner_kind='CG07_CAMPAIGN' AND i.status='VALIDATED'
      AND i.campaign_media_rights_confirmed AND i.classification='CAMPAIGN_COVER'))
 AND (rev.step5_media_refs->>'fileRef' IS NULL OR EXISTS(
    SELECT 1 FROM cg19_stored_file f JOIN cg19_upload_intent i
       ON i.id=f.upload_intent_id AND i.realm_id=f.realm_id
    WHERE f.id=(rev.step5_media_refs->>'fileRef')::uuid
      AND f.realm_id=c.root_realm_id AND f.campaign_id=c.id
      AND f.owner_kind='CG07_CAMPAIGN' AND f.proposal_revision<=rev.revision_no
      AND f.scan_status='CLEAN_VERIFIED' AND f.revoked_at IS NULL
      AND f.original_mime IN('image/jpeg','image/png','image/webp')
      AND i.owner_kind='CG07_CAMPAIGN' AND i.status='VALIDATED'
      AND i.campaign_media_rights_confirmed AND i.classification='CAMPAIGN_BANNER'))
 
 AND EXISTS(SELECT 1 FROM cms_page p
  JOIN cms_page_effective effective ON effective.page_id=p.id
    AND effective.foundation_root_id=p.foundation_root_id
  JOIN cms_publication publication ON publication.id=effective.publication_id
    AND publication.page_id=p.id AND publication.foundation_root_id=p.foundation_root_id
  JOIN cg03_case cg18review ON cg18review.realm_id=p.foundation_root_id
    AND cg18review.case_kind='CMS_PUBLICATION'
    AND cg18review.cms_page_id=p.id AND cg18review.cms_page_revision_id=publication.page_revision_id
    AND cg18review.cms_content_digest=publication.source_content_digest
    AND cg18review.status='OWNER_COMPLETED'
  JOIN cg03_case_decision cms_decision ON cms_decision.realm_id=cg18review.realm_id
    AND cms_decision.case_id=cg18review.id
    AND cms_decision.id=publication.cg03_final_decision_ref
    AND cms_decision.action='APPROVE'
    AND cms_decision.actor_id<>cg18review.proposer_id
    AND cms_decision.fresh_password_verified_at IS NOT NULL
  JOIN cms_section_revision section ON section.foundation_root_id=p.foundation_root_id
    AND section.page_revision_id=publication.page_revision_id
  WHERE p.foundation_root_id=c.root_realm_id AND p.kind IN('HOME','ABOUT')
    AND p.archived_at IS NULL
    AND publication.state='EFFECTIVE' AND publication.effective_at<=now()
    AND (publication.expires_at IS NULL OR publication.expires_at>now())
    AND section.section_kind='CAMPAIGN_TEASER'
    AND (section.structured_fields->'sourceRefs') ? c.id::text);

-- Runtime can append only a current, version-bound publication decision.
CREATE FUNCTION cg07_publication_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $cg07$
DECLARE current_campaign campaign%ROWTYPE;
DECLARE last_sequence bigint;
BEGIN
 IF NEW.operation='MIGRATED' THEN RAISE EXCEPTION 'Migration publication cannot be recreated'; END IF;
 SELECT * INTO current_campaign FROM campaign
 WHERE root_realm_id=NEW.root_realm_id AND id=NEW.campaign_id FOR UPDATE;
 IF NOT FOUND OR current_campaign.version<>NEW.expected_campaign_version OR current_campaign.current_revision<>NEW.source_revision THEN
  RAISE EXCEPTION 'Campaign version changed' USING ERRCODE='23514';
 END IF;
 SELECT COALESCE(max(sequence),0) INTO last_sequence FROM cg07_campaign_publication_event
 WHERE root_realm_id=NEW.root_realm_id AND campaign_id=NEW.campaign_id;
 IF last_sequence<>NEW.expected_publication_version THEN
  RAISE EXCEPTION 'Campaign publication changed' USING ERRCODE='23514';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM campaign_revision r WHERE r.root_realm_id=NEW.root_realm_id AND r.campaign_id=NEW.campaign_id
 AND r.revision_no=NEW.source_revision AND r.immutable_digest=NEW.source_digest) THEN
  RAISE EXCEPTION 'Campaign revision changed' USING ERRCODE='23514';
 END IF;
 IF NEW.operation='PUBLISH' AND (current_campaign.source_status<>'APPROVED' OR NOT EXISTS(
  SELECT 1 FROM cg03_case c JOIN cg03_case_decision d ON d.realm_id=c.realm_id AND d.case_id=c.id
  WHERE c.realm_id=NEW.root_realm_id AND c.campaign_id=NEW.campaign_id AND c.case_kind='CAMPAIGN_LAUNCH'
  AND c.campaign_source_revision=NEW.source_revision AND c.campaign_source_digest=NEW.source_digest
  AND c.status='OWNER_COMPLETED' AND d.action='APPROVE' AND d.actor_id<>c.proposer_id AND d.fresh_password_verified_at IS NOT NULL
 )) THEN RAISE EXCEPTION 'Independent approval required' USING ERRCODE='23514'; END IF;
 IF NEW.operation='UNPUBLISH' AND current_campaign.source_status NOT IN('APPROVED','PAUSED','CLOSED','WITHDRAWN') THEN
  RAISE EXCEPTION 'Invalid campaign publication state' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $cg07$;
CREATE TRIGGER cg07_publication_insert_guard BEFORE INSERT ON cg07_campaign_publication_event
 FOR EACH ROW EXECUTE FUNCTION cg07_publication_insert_guard();
