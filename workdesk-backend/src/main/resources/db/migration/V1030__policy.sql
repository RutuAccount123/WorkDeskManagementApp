-- Policies tab: the company's insurance policies. It stands on its own (no links to employees, tasks or anything else).
create table policy (
  id              bigint generated always as identity primary key,
  policy_name     varchar(200) not null check (btrim(policy_name) <> ''),
  policy_number   varchar(100) not null default '',
  branch          varchar(160) not null default '',
  start_date      date,
  end_date        date,
  annual_amount   numeric(14, 2) check (annual_amount is null or annual_amount >= 0),
  people_count    integer check (people_count is null or people_count >= 0),
  sum_insured     numeric(16, 2) check (sum_insured is null or sum_insured >= 0),
  holder_company  varchar(200) not null default '',
  holder_name     varchar(160) not null default '',
  status          varchar(40) not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (start_date is null or end_date is null or end_date >= start_date)
);
