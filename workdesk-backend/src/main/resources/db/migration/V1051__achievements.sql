-- Events: rewards and appraisals. An admin gives an award to one or more people, or to a whole team (department).
-- Every award shows on the Events wall for everyone. Each person who got it sees a full-screen congratulations the
-- first time they open Work Desk afterwards (achievement_recipient.seen_at is set when they close it).
create table achievement (
  id           bigint generated always as identity primary key,
  title        varchar(150) not null,
  badge        varchar(20) not null,
  message      varchar(2000) not null default '',
  team         varchar(120),
  given_by_id  bigint references employee(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index achievement_created on achievement (created_at desc);

create table achievement_recipient (
  id              bigint generated always as identity primary key,
  achievement_id  bigint not null references achievement(id) on delete cascade,
  employee_id     bigint not null references employee(id) on delete cascade,
  seen_at         timestamptz,
  unique (achievement_id, employee_id)
);
create index achievement_recipient_employee on achievement_recipient (employee_id, seen_at);
