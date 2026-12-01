import type {Pool} from "pg";
import {lgdStates,lgdDistricts,LGD_SOURCE_REVISION} from "./india-lgd-geography";
/** Add missing reference geography, never overwrite, reactivate or relocate existing records.
 * Runs after protected root provisioning; existing CG02 keys and audit history are retained.
 */
export async function initializeGeography(pool:Pool){
 const tx=await pool.connect();
 try{
  await tx.query("BEGIN");
  const root=(await tx.query<{id:string}>("SELECT id FROM access_realm WHERE realm_key='FOUNDATION_ROOT' FOR UPDATE")).rows[0];
  if(!root)throw Error("Foundation geography initialization requires the root realm.");
  const actor=(await tx.query<{id:string}>(`SELECT a.id FROM account a JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id WHERE a.realm_id=$1 AND a.status='ACTIVE' AND r.active AND r.is_protected AND r.normalized_name='super admin' ORDER BY a.id LIMIT 1`,[root.id])).rows[0];
  if(!actor)throw Error("Foundation geography initialization requires a protected administrator.");
  // Batch inserts and audit events in the same transaction. Database-generated IDs
  // remain the original foreign-key source for all membership and other modules.
  const audit=`, commands AS (
   INSERT INTO foundation_command(root_realm_id,actor_ref,action,request_key,request_digest,result_ref,result_version)
   SELECT $1,$2,'AREA_CREATE',gen_random_uuid(),encode(sha256(convert_to('LGD:'||$4::text||':'||id::text,'UTF8')),'hex'),id,version FROM inserted
   RETURNING id,result_ref,result_version
  ), events AS (
   INSERT INTO foundation_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,version,safe_details,command_ref)
   SELECT $1,$2,'AREA',result_ref,'AREA_CREATE',result_version,jsonb_build_object('source','LGD','sourceRevision',$4::text),id FROM commands RETURNING id
  ) SELECT count(*)::int AS count FROM events`;
  const states=await tx.query<{count:number}>(`WITH source AS (SELECT * FROM jsonb_to_recordset($3::jsonb) AS x(code text,name text)), inserted AS (
   INSERT INTO geography_area(root_realm_id,level,display_name,normalized_name,code,updated_by)
   SELECT $1,'STATE',x.name,lower(btrim(x.name)),'LGD:'||x.code,$2 FROM source x
   WHERE NOT EXISTS(SELECT 1 FROM geography_area g WHERE g.root_realm_id=$1 AND g.level='STATE' AND (g.normalized_name=lower(btrim(x.name)) OR g.code='LGD:'||x.code))
   ON CONFLICT DO NOTHING RETURNING id,version
  )`+audit,[root.id,actor.id,JSON.stringify(lgdStates),LGD_SOURCE_REVISION]);
  const districtRows=lgdDistricts.map(d=>({...d,stateName:lgdStates.find(s=>s.code===d.stateCode)!.name}));
  const districts=await tx.query<{count:number}>(`WITH source AS (SELECT * FROM jsonb_to_recordset($3::jsonb) AS x(code text,name text,"stateCode" text,"stateName" text)), mapped AS (
   SELECT x.*,p.id AS parent_id FROM source x JOIN LATERAL (
    SELECT g.id,g.status FROM geography_area g WHERE g.root_realm_id=$1 AND g.level='STATE' AND (g.normalized_name=lower(btrim(x."stateName")) OR g.code='LGD:'||x."stateCode")
    ORDER BY (g.code='LGD:'||x."stateCode") DESC NULLS LAST,g.id LIMIT 1
   ) p ON p.status='ACTIVE'
  ), inserted AS (
   INSERT INTO geography_area(root_realm_id,level,parent_area_id,display_name,normalized_name,code,updated_by)
   SELECT $1,'DISTRICT',x.parent_id,x.name,lower(btrim(x.name)),'LGD:'||x.code,$2 FROM mapped x
   WHERE NOT EXISTS(SELECT 1 FROM geography_area g WHERE g.root_realm_id=$1 AND g.level='DISTRICT' AND (g.code='LGD:'||x.code OR (g.parent_area_id=x.parent_id AND g.normalized_name=lower(btrim(x.name)))))
   ON CONFLICT DO NOTHING RETURNING id,version
  )`+audit,[root.id,actor.id,JSON.stringify(districtRows),LGD_SOURCE_REVISION]);
  await tx.query("COMMIT");return {states:states.rows[0].count,districts:districts.rows[0].count};
 }catch(e){await tx.query("ROLLBACK").catch(()=>{});throw e;}finally{tx.release();}
}
