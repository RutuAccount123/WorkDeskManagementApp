-- Policy reminders: a notice before a policy's due (end) date and when it has expired,
-- shown on the Policies page (Notifications tab) and emailed to the people in the settings / on the policy.

-- who else gets this policy's reminder emails (comma separated), besides the people in the settings
alter table policy add column reminder_emails varchar(1000) not null default '';
-- what was already reminded for the current end date (a new end date starts again)
alter table policy add column reminded_end_date date;
alter table policy add column reminded_days integer;
alter table policy add column expired_notified boolean not null default false;

create table policy_reminder (
  id            bigint generated always as identity primary key,
  policy_id     bigint not null references policy(id) on delete cascade,
  kind          varchar(10) not null check (kind in ('BEFORE', 'EXPIRED')),
  days_before   integer,
  due_date      date not null,
  message       varchar(600) not null,
  email_status  varchar(20) not null check (email_status in ('SENT', 'FAILED', 'NOT_SET_UP', 'NO_RECIPIENTS')),
  email_to      varchar(2000) not null default '',
  email_error   varchar(500) not null default '',
  created_at    timestamptz not null default now(),
  read_at       timestamptz
);
create index policy_reminder_created on policy_reminder (created_at desc);

-- reminder settings (for all policies), one row per setting
create table policy_setting (
  key    varchar(60) primary key,
  value  varchar(2000) not null
);
-- defaults: remind 1 month, 15 days and 8 days before, and when expired; no extra emails
insert into policy_setting (key, value) values
  ('policy.reminder_days', '30,15,8'),
  ('policy.remind_on_expiry', 'true'),
  ('policy.reminder_emails', '')
on conflict (key) do nothing;
