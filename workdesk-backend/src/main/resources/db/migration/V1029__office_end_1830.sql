-- Office day ends at 18:30: new repeating tasks default to that due time.
alter table recurring_template alter column due_time set default '18:30';
