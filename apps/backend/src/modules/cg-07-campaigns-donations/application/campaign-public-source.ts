import {BadRequestException} from "@nestjs/common";
import type {Pool,PoolClient} from "pg";

/** Original CG03 operational approval and current CG07 publication intent.
 * CMS teaser placement is editorial only. Private files and financial data remain protected. */
const PUBLIC_SLUG=/^cg-camp-[0-9]{8}$/;
const BASE=`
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
 WHERE c.source_status='APPROVED'
 AND (c.start_at IS NULL OR c.start_at<=(now() AT TIME ZONE 'Asia/Kolkata')::date)
 AND (c.end_at IS NULL OR c.end_at>=(now() AT TIME ZONE 'Asia/Kolkata')::date)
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
 `;
type Source={sourceRef:string;slug:string;title:string;category:string;summary:string;organizer:string;
 description:string;goalMinor:string|null;raisedMinor:string;startAt:string|null;endAt:string|null;
 area:string;coverSrc:string|null;heroSrc:string|null;heroAlt:string};
const PUBLIC_COLUMNS=`c.id AS "sourceRef",lower(c.code_norm) AS slug,c.title,c.category,
  left(rev.step1_basic->>'summary',500) AS summary,
  left(coalesce(rev.step1_basic->>'organizer',''),120) AS organizer,
  left(rev.step1_basic->>'description',4000) AS description,
  c.goal_minor::text AS "goalMinor",
 (
  coalesce((SELECT sum(d.amount_minor) FROM donation d
   JOIN donation_finance_effect e ON e.root_realm_id=d.root_realm_id AND e.donation_id=d.id
   JOIN journal j ON j.root_realm_id=e.root_realm_id AND j.id=e.journal_id
   WHERE d.root_realm_id=c.root_realm_id AND d.campaign_id=c.id
     AND d.source_status='RECEIVED_POSTED' AND e.status='POSTED'
     AND j.status='POSTED' AND j.source_ref=d.id),0)
  -
  coalesce((SELECT sum(r.amount_minor) FROM donation_refund_request r
   JOIN donation d ON d.root_realm_id=r.root_realm_id AND d.id=r.donation_id
   JOIN journal j ON j.root_realm_id=r.root_realm_id AND j.id=r.reversal_journal_ref
   WHERE d.root_realm_id=c.root_realm_id AND d.campaign_id=c.id
     AND r.status='FINANCE_REVERSED' AND j.status='POSTED' AND j.source_ref=r.id),0)
 )::text AS "raisedMinor",c.start_at::text AS "startAt",c.end_at::text AS "endAt",
  left(coalesce(rev.step2_project_and_geo->>'location',''),250) AS area,
  CASE WHEN rev.step5_media_refs->>'coverRef' IS NOT NULL THEN
   '/api/public/campaigns/media/'||(rev.step5_media_refs->>'coverRef') END AS "coverSrc",
  CASE WHEN rev.step5_media_refs->>'fileRef' IS NOT NULL THEN
   '/api/public/campaigns/media/'||(rev.step5_media_refs->>'fileRef') END AS "heroSrc",
  left(coalesce(nullif(rev.step5_media_refs->>'alt',''),c.title),240) AS "heroAlt"`;

export function campaignTeaserRefs(raw:unknown):string[]{
 if(!Array.isArray(raw)||raw.length>12||
  raw.some(v=>typeof v!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))||
  new Set(raw.map(v=>String(v).toLowerCase())).size!==raw.length)
  throw new BadRequestException({code:"CMS_CAMPAIGN_SOURCE_INVALID",field:"sourceRefs"});
 return (raw as string[]).map(v=>v.toLowerCase());
}
export async function eligibleCampaignSources(db:Pool|PoolClient,root:string,refs?:string[],publishedOnly=false){
 const rows=await db.query<Source>(`SELECT ${PUBLIC_COLUMNS}${BASE}${publishedOnly?PUBLISHED:""}
  AND c.root_realm_id=$1
  ${refs?"AND c.id=ANY($2::uuid[])":""}
  ORDER BY c.created_at DESC,c.id DESC LIMIT 100`,refs?[root,refs]:[root]);
 return rows.rows;
}
export async function validateCampaignTeaser(db:PoolClient,root:string,fields:Record<string,unknown>){
 const refs=campaignTeaserRefs(fields.sourceRefs??[]);
 if(refs.length&&(await eligibleCampaignSources(db,root,refs)).length!==refs.length)
  throw new BadRequestException({code:"CMS_CAMPAIGN_SOURCE_UNAVAILABLE",field:"sourceRefs"});
}
/** Latest immutable publication choice is bound to the exact approved revision. */
const latestPublication=(alias:string)=>`SELECT e.sequence,e.operation,e.source_revision,e.source_digest FROM cg07_campaign_publication_event e WHERE e.root_realm_id=${alias}.root_realm_id AND e.campaign_id=${alias}.id ORDER BY e.sequence DESC LIMIT 1`;
const PUBLISHED=` AND EXISTS(SELECT 1 FROM (${latestPublication("c")}) publication
 WHERE publication.operation IN('PUBLISH','MIGRATED') AND publication.source_revision=c.current_revision
 AND publication.source_digest=rev.immutable_digest)`;
export const campaignPublicationProjection=`
 COALESCE((SELECT x.sequence::text FROM (${latestPublication("c")}) x),'0') AS "publicationVersion",
 EXISTS(SELECT 1 FROM (${latestPublication("c")}) x WHERE x.operation IN('PUBLISH','MIGRATED') AND x.source_revision=c.current_revision AND x.source_digest=r.immutable_digest) AS "publicationEnabled",
 (c.root_realm_id,c.id) IN(SELECT c.root_realm_id,c.id ${BASE}${PUBLISHED}) AS "publicLive"`;
export async function campaignCanPublish(db:PoolClient,root:string,id:string){
 const q=await db.query(`SELECT 1 ${BASE} AND c.root_realm_id=$1 AND c.id=$2 LIMIT 1`,[root,id]);
 return q.rows.length===1;
}
/** Public DTO deliberately strips the opaque source id. No donation CTA
 * becomes active until US002's genuine verified donation route exists.
 */
/** Actual live public count under the caller's current CG02 branch scope.
 * Uses exactly the same original CG07/CG03/CG19 eligibility as the
 * public cards (no 100-item pagination), unlike operational APPROVED totals.
 */
export async function countPublishedCampaignSources(db:Pool|PoolClient,root:string,
 allBranches:boolean,branches:string[]){
 const rows=await db.query<{total:number}>(`SELECT count(DISTINCT c.id)::integer AS total
  ${BASE}${PUBLISHED}
  AND c.root_realm_id=$1
  AND ($2::boolean OR c.branch_ref=ANY($3::uuid[]))`,[root,allBranches,branches]);
 return rows.rows[0]?.total??0;
}
export async function publicCampaignSources(db:Pool|PoolClient,slug?:string){
 if(slug!==undefined&&!PUBLIC_SLUG.test(slug))return [];
 const rows=await db.query<Source>(`SELECT DISTINCT ON (c.id) ${PUBLIC_COLUMNS}${BASE}${PUBLISHED}
  ${slug?" AND lower(c.code_norm)=$1":""}
  ORDER BY c.id,c.updated_at DESC LIMIT 100`,slug?[slug]:[]);
 return rows.rows.map(({sourceRef,...publicData})=>publicData);
}
export async function publicCampaignMedia(db:Pool|PoolClient,fileRef:string){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(fileRef))return null;
 const rows=await db.query<{
  object_key:string;object_version:string;original_mime:string;
  verified_sha256:string;verified_size_bytes:string;revision:number}>(`
 SELECT f.object_key,f.object_version,f.original_mime,f.verified_sha256,
  f.verified_size_bytes::text,f.revision
 FROM cg19_stored_file f JOIN cg19_upload_intent i ON i.id=f.upload_intent_id
  AND i.realm_id=f.realm_id
 JOIN campaign c ON c.id=f.campaign_id AND c.root_realm_id=f.realm_id
 JOIN campaign_revision rev ON rev.root_realm_id=c.root_realm_id
  AND rev.campaign_id=c.id AND rev.revision_no=c.current_revision
 WHERE f.id=$1 AND f.owner_kind='CG07_CAMPAIGN' AND f.scan_status='CLEAN_VERIFIED'
  AND f.revoked_at IS NULL AND f.proposal_revision<=rev.revision_no
  AND f.original_mime IN('image/jpeg','image/png','image/webp')
  AND i.owner_kind='CG07_CAMPAIGN' AND i.campaign_id=c.id
  AND i.status='VALIDATED' AND i.campaign_media_rights_confirmed
  AND ((i.classification='CAMPAIGN_COVER' AND
    rev.step5_media_refs->>'coverRef'=f.id::text AND f.original_mime IN('image/jpeg','image/png'))
   OR (i.classification='CAMPAIGN_BANNER' AND
    rev.step5_media_refs->>'fileRef'=f.id::text))
  AND EXISTS(SELECT 1 ${BASE}${PUBLISHED} AND c.id=f.campaign_id)
 LIMIT 1`,[fileRef]);
 return rows.rows[0]??null;
}

export async function onlineDonationReady(db:Pool|PoolClient):Promise<boolean>{
 const ref=process.env.CG07_RAZORPAY_SECRET_REF?.trim()??"",
  key=process.env.CG07_RAZORPAY_KEY_ID?.trim()??"",
  secret=process.env.CG07_RAZORPAY_KEY_SECRET?.trim()??"",
  hook=process.env.CG07_RAZORPAY_WEBHOOK_SECRET?.trim()??"";
 if(!/^secretref:[A-Za-z0-9/_-]{10,230}$/.test(ref)||
  !/^rzp_(live|test)_[A-Za-z0-9]{8,}$/.test(key)||
  secret.length<16||hook.length<16||
  (process.env.NODE_ENV==="production"&&!key.startsWith("rzp_live_")))return false;
 const root=await db.query<{id:string}>(
  "SELECT id FROM access_realm WHERE realm_key='FOUNDATION_ROOT' LIMIT 2");
 if(root.rows.length!==1)return false;
 const ready=await db.query(
  "SELECT 1 FROM integration_connection WHERE foundation_realm_id=$1 "+
   "AND scope_kind='FOUNDATION' AND provider='razorpay' AND purpose='donations' "+
   "AND secret_reference=$2 AND verification_status='VERIFIED' "+
   "AND credential_revision=last_checked_credential_revision LIMIT 1",
   [root.rows[0].id,ref]);
 return ready.rowCount===1;
}
