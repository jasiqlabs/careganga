-- U08 client reference: role area level is a prerequisite, not a geographic grant.
-- CG02 remains the owner of actual, separately authorized staff area assignments.
ALTER TABLE role ADD COLUMN area_level text NOT NULL DEFAULT 'ORGANISATION'
 CHECK(area_level IN ('ORGANISATION','STATE','DISTRICT','SUBDIVISION','BLOCK'));
ALTER TABLE role ADD CONSTRAINT cg01_protected_role_area CHECK(NOT is_protected OR area_level='ORGANISATION');

CREATE FUNCTION cg01_role_area_ready(p_realm uuid,p_account uuid,p_level text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN p_level='ORGANISATION' THEN true
 ELSE EXISTS(
   SELECT 1 FROM cg02_staff_scope_assignment s JOIN geography_area g
     ON g.id=s.area_ref AND g.root_realm_id=s.root_realm_id
   WHERE s.root_realm_id=p_realm AND s.account_ref=p_account
     AND s.ended_at IS NULL AND s.scope_kind='AREA'
     AND g.level=p_level AND g.status='ACTIVE'
 ) AND NOT EXISTS(
   SELECT 1 FROM cg02_staff_scope_assignment s LEFT JOIN geography_area g
     ON g.id=s.area_ref AND g.root_realm_id=s.root_realm_id
   WHERE s.root_realm_id=p_realm AND s.account_ref=p_account AND s.ended_at IS NULL
     AND (s.scope_kind<>'AREA' OR g.level IS DISTINCT FROM p_level OR g.status IS DISTINCT FROM 'ACTIVE')
 ) END
$$;
-- No grant is manufactured. A new scoped staff account can be staged by the
-- existing account owner; login remains denied until CG02's protected grant.
