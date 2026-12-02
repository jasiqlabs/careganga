-- Stable business identifiers for every Foundation/branch department or committee.
-- Historical baseline is frozen. Backfill existing records without changing IDs or versions.
CREATE SEQUENCE public.cg02_department_code_seq AS bigint START WITH 100000 MAXVALUE 99999999999 NO CYCLE;
ALTER TABLE public.department ADD COLUMN department_code text
  NOT NULL DEFAULT ('CGF/DPT/' || nextval('public.cg02_department_code_seq'::regclass)::text);
ALTER SEQUENCE public.cg02_department_code_seq OWNED BY public.department.department_code;
ALTER TABLE public.department ADD CONSTRAINT cg02_department_code_format
  CHECK (department_code ~ '^CGF/DPT/[0-9]{6,11}$');
CREATE UNIQUE INDEX ux_cg02_department_code ON public.department(department_code);
CREATE FUNCTION public.cg02_keep_department_code() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.department_code IS DISTINCT FROM OLD.department_code THEN
    RAISE EXCEPTION 'Department code is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cg02_department_code_immutable BEFORE UPDATE OF department_code ON public.department
  FOR EACH ROW EXECUTE FUNCTION public.cg02_keep_department_code();
