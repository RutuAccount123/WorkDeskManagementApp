-- Events: upcoming company events (exhibitions, health check camps, trainings, celebrations...). Admins post them with
-- the date, time, place and details; everyone sees them on the Events page and gets a notification, and a reminder
-- the day before (reminder_sent is set once it went out).
create table company_event (
  id             bigint generated always as identity primary key,
  title          varchar(150) not null,
  kind           varchar(20) not null,
  event_date     date not null,
  start_time     time,
  end_time       time,
  place          varchar(200) not null default '',
  details        varchar(4000) not null default '',
  reminder_sent  boolean not null default false,
  created_by_id  bigint references employee(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index company_event_date on company_event (event_date);
