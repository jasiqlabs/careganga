-- Append-only department comments use the existing command and event records.
ALTER TABLE public.foundation_command DROP CONSTRAINT foundation_command_action_check;
ALTER TABLE public.foundation_command ADD CONSTRAINT foundation_command_action_check
 CHECK(action IN ('PROFILE_SAVE','AREA_CREATE','AREA_UPDATE','DEPARTMENT_CREATE','DEPARTMENT_UPDATE','PARTICIPANT_ADD','PARTICIPANT_END','DEPARTMENT_COMMENT_ADD'));
ALTER TABLE public.foundation_event ADD COLUMN comment_text text;
ALTER TABLE public.foundation_event ADD CONSTRAINT ck_cg02_department_comment
 CHECK((action='DEPARTMENT_COMMENT_ADD' AND entity_kind='DEPARTMENT' AND comment_text IS NOT NULL AND char_length(btrim(comment_text)) BETWEEN 1 AND 2000)
 OR (action<>'DEPARTMENT_COMMENT_ADD' AND comment_text IS NULL));
CREATE INDEX ix_cg02_department_comment ON public.foundation_event(root_realm_id,entity_ref,at DESC,id DESC)
 WHERE action='DEPARTMENT_COMMENT_ADD' AND entity_kind='DEPARTMENT';
