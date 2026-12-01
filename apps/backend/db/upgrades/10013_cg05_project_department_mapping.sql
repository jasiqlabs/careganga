-- Optional current project-to-Foundation-department mapping owned by CG-05.
-- Existing projects, branch moves, budgets and journals remain unchanged.
ALTER TABLE public.project ADD COLUMN department_ref uuid;
ALTER TABLE public.project ADD CONSTRAINT fk_cg05_project_department
  FOREIGN KEY(department_ref,root_realm_id) REFERENCES public.department(id,root_realm_id) ON DELETE RESTRICT;
CREATE INDEX ix_cg05_project_department ON public.project(root_realm_id,department_ref,status,id) WHERE department_ref IS NOT NULL;
CREATE FUNCTION public.cg05_guard_project_department() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.department_ref IS NULL THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.department_ref IS NOT DISTINCT FROM OLD.department_ref THEN RETURN NEW; END IF;
  END IF;
  PERFORM 1 FROM public.department d WHERE d.id=NEW.department_ref AND d.root_realm_id=NEW.root_realm_id
    AND d.scope_kind='FOUNDATION' AND d.active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Choose an active Foundation department' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cg05_project_department_scope BEFORE INSERT OR UPDATE OF department_ref ON public.project
  FOR EACH ROW EXECUTE FUNCTION public.cg05_guard_project_department();
ALTER TABLE public.project_event DROP CONSTRAINT project_event_action_check;
ALTER TABLE public.project_event ADD CONSTRAINT project_event_action_check
  CHECK(action IN ('CREATE','EDIT','STATUS','BRANCH_MOVE','DEPARTMENT_CHANGE'));
ALTER TABLE public.project_event ADD COLUMN prior_department_ref uuid, ADD COLUMN resulting_department_ref uuid;
ALTER TABLE public.project_event ADD CONSTRAINT fk_cg05_event_prior_department
  FOREIGN KEY(prior_department_ref,root_realm_id) REFERENCES public.department(id,root_realm_id) ON DELETE RESTRICT;
ALTER TABLE public.project_event ADD CONSTRAINT fk_cg05_event_result_department
  FOREIGN KEY(resulting_department_ref,root_realm_id) REFERENCES public.department(id,root_realm_id) ON DELETE RESTRICT;
ALTER TABLE public.project_event ADD CONSTRAINT ck_cg05_event_department_change
  CHECK((action='DEPARTMENT_CHANGE' AND prior_department_ref IS DISTINCT FROM resulting_department_ref)
    OR (action<>'DEPARTMENT_CHANGE' AND prior_department_ref IS NULL AND resulting_department_ref IS NULL));
