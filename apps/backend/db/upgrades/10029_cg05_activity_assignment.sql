-- Preserve legacy owners; unassigned activities cannot start or complete.
ALTER TABLE project_activity ALTER COLUMN owner_account_ref DROP NOT NULL,
 ADD COLUMN owner_volunteer_ref uuid,
 ADD CONSTRAINT fk_activity_volunteer FOREIGN KEY(root_realm_id,owner_volunteer_ref) REFERENCES volunteer(root_realm_id,id) ON DELETE RESTRICT,
 ADD CONSTRAINT ck_activity_volunteer_account CHECK(owner_volunteer_ref IS NULL OR owner_account_ref IS NOT NULL),
 ADD CONSTRAINT ck_activity_open_roster CHECK(owner_account_ref IS NOT NULL OR status IN('DRAFT','SCHEDULED','CANCELLED'));
ALTER TABLE project_activity_event ALTER COLUMN owner_account_ref DROP NOT NULL,
 ADD COLUMN owner_volunteer_ref uuid,
 ADD CONSTRAINT fk_activity_event_volunteer FOREIGN KEY(root_realm_id,owner_volunteer_ref) REFERENCES volunteer(root_realm_id,id) ON DELETE RESTRICT,
 ADD CONSTRAINT ck_activity_event_volunteer_account CHECK(owner_volunteer_ref IS NULL OR owner_account_ref IS NOT NULL);
CREATE OR REPLACE FUNCTION cg05_activity_event_match() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM project_activity_event e WHERE e.root_realm_id=NEW.root_realm_id
  AND e.activity_id=NEW.id AND e.result_version=NEW.version AND e.resulting_status=NEW.status
  AND e.owner_account_ref IS NOT DISTINCT FROM NEW.owner_account_ref AND e.owner_volunteer_ref IS NOT DISTINCT FROM NEW.owner_volunteer_ref) THEN
  RAISE EXCEPTION 'Activity revision requires an immutable matching event';
 END IF;
 RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION cg05_activity_event_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a project_activity%ROWTYPE; previous_status text;
BEGIN
 SELECT * INTO a FROM project_activity WHERE root_realm_id=NEW.root_realm_id AND id=NEW.activity_id FOR SHARE;
 IF NOT FOUND OR a.version<>NEW.result_version OR a.status<>NEW.resulting_status OR a.owner_account_ref IS DISTINCT FROM NEW.owner_account_ref OR a.owner_volunteer_ref IS DISTINCT FROM NEW.owner_volunteer_ref THEN
  RAISE EXCEPTION 'Activity event must match current operational revision';
 END IF;
 IF NEW.result_version=1 THEN
  IF NEW.action<>'CREATE' OR NEW.prior_status IS NOT NULL OR NEW.resulting_status NOT IN('DRAFT','SCHEDULED') THEN
   RAISE EXCEPTION 'Invalid initial activity event';
  END IF;
 ELSE
  SELECT resulting_status INTO previous_status FROM project_activity_event
   WHERE root_realm_id=NEW.root_realm_id AND activity_id=NEW.activity_id AND result_version=NEW.result_version-1;
  IF NOT FOUND OR NEW.prior_status IS DISTINCT FROM previous_status OR NEW.action='CREATE'
   OR (NEW.action='EDIT' AND NEW.prior_status<>NEW.resulting_status)
   OR (NEW.action='STATUS' AND NOT (
    (previous_status='DRAFT' AND NEW.resulting_status IN('SCHEDULED','CANCELLED'))
    OR (previous_status='SCHEDULED' AND NEW.resulting_status IN('ONGOING','CANCELLED'))
    OR (previous_status='ONGOING' AND NEW.resulting_status IN('COMPLETED','CANCELLED')))) THEN
    RAISE EXCEPTION 'Activity event must follow the preceding revision';
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION cg05_activity_volunteer_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.status='ONGOING' AND (OLD.owner_account_ref,OLD.owner_volunteer_ref) IS DISTINCT FROM (NEW.owner_account_ref,NEW.owner_volunteer_ref) THEN RAISE EXCEPTION 'Started activity assignment cannot change'; END IF;
 IF NEW.owner_volunteer_ref IS NOT NULL AND NEW.status NOT IN('CANCELLED','COMPLETED')
  AND NOT cg04_current_volunteer(NEW.root_realm_id,NEW.owner_volunteer_ref,NEW.owner_account_ref,NEW.branch_ref)
 THEN RAISE EXCEPTION 'Current approved volunteer affiliation required for activity'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cg05_activity_volunteer_guard BEFORE INSERT OR UPDATE ON project_activity FOR EACH ROW EXECUTE FUNCTION cg05_activity_volunteer_guard();
