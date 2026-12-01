-- Additive optional project profile fields. Existing rows and legacy clients remain valid.
ALTER TABLE project
 ADD COLUMN block_ref uuid,
 ADD COLUMN objectives text NOT NULL DEFAULT '' CHECK(char_length(objectives)<=4000),
 ADD COLUMN expected_outcomes text NOT NULL DEFAULT '' CHECK(char_length(expected_outcomes)<=4000),
 ADD COLUMN latitude double precision,
 ADD COLUMN longitude double precision,
 ADD CONSTRAINT fk_project_block FOREIGN KEY(block_ref,root_realm_id) REFERENCES geography_area(id,root_realm_id) ON DELETE RESTRICT,
 ADD CONSTRAINT ck_project_block_parent CHECK(block_ref IS NULL OR district_ref IS NOT NULL),
 ADD CONSTRAINT ck_project_coordinate_pair CHECK((latitude IS NULL)=(longitude IS NULL)),
 ADD CONSTRAINT ck_project_latitude CHECK(latitude BETWEEN -90 AND 90),
 ADD CONSTRAINT ck_project_longitude CHECK(longitude BETWEEN -180 AND 180);
