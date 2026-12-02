-- Existing tasks with unmeasured in-progress work remain unknown; completed status is a reliable 100%.
ALTER TABLE project_task ADD COLUMN location_label text NOT NULL DEFAULT '' CHECK(char_length(location_label)<=250), ADD COLUMN progress_percent smallint CHECK(progress_percent BETWEEN 0 AND 100);
