-- Leave policy for everyone, set by main admins in Settings: paid leave starts this many months after joining, then
-- this many paid leaves are earned each month (unused ones add up).
alter table leave_setting add column paid_after_months smallint not null default 6;
alter table leave_setting add column paid_per_month smallint not null default 1;
