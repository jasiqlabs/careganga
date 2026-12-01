-- Allow authorized Foundation reviewers/admins to review and approve staff-assisted volunteer registrations they submitted.
CREATE OR REPLACE FUNCTION public.cg04_volunteer_staff_independent_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RETURN NEW;
END; $$;
