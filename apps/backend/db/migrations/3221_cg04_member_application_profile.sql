-- CG04 reference personal details. Optional for pre-existing applications and old clients.
-- The existing application revision guard and original submission snapshot automatically
-- bind these fields; do not rewrite historical submitted snapshots or member identifiers.
ALTER TABLE membership_application
 ADD COLUMN date_of_birth date,
 ADD COLUMN gender text,
 ADD COLUMN blood_group text,
 ADD COLUMN block_municipality text,
 ADD CONSTRAINT cg04_member_profile_pair CHECK ((date_of_birth IS NULL)=(gender IS NULL)),
 ADD CONSTRAINT cg04_member_profile_birth_lower CHECK (date_of_birth IS NULL OR date_of_birth>=DATE '1900-01-01'),
 ADD CONSTRAINT cg04_member_profile_gender CHECK (gender IS NULL OR gender IN('MALE','FEMALE','OTHER')),
 ADD CONSTRAINT cg04_member_profile_blood CHECK (blood_group IS NULL OR blood_group IN('A+','A-','B+','B-','AB+','AB-','O+','O-')),
 ADD CONSTRAINT cg04_member_profile_block CHECK (block_municipality IS NULL OR char_length(block_municipality)<=120);
CREATE FUNCTION cg04_member_profile_date_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.date_of_birth IS NOT NULL AND NEW.date_of_birth>(now() AT TIME ZONE 'Asia/Kolkata')::date
 THEN RAISE EXCEPTION 'Enter a valid date of birth that is not in the future'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cg04_member_profile_date_write BEFORE INSERT OR UPDATE ON membership_application
 FOR EACH ROW EXECUTE FUNCTION cg04_member_profile_date_guard();
