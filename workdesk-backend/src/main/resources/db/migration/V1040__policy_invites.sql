-- Sending a policy's eligibility checklist to employees inside Work Desk (instead of a link): the employee sees
-- it under My policies -> Requests with the reply-by date, confirms the points, uploads the PDFs and sends it.
-- It then waits in the policy's Requests tab like a link request; accepting it adds them with their employee code.
create table policy_invite (
  id           bigint generated always as identity primary key,
  policy_id    bigint not null references policy(id) on delete cascade,
  employee_id  bigint not null references employee(id),
  due_date     date,
  status       varchar(10) not null default 'PENDING' check (status in ('PENDING', 'SUBMITTED', 'CANCELLED')),
  sent_by_id   bigint not null references employee(id),
  sent_at      timestamptz not null default now(),
  request_id   bigint references policy_join_request(id) on delete set null
);
-- one open request per person and policy
create unique index policy_invite_open on policy_invite (policy_id, employee_id) where status = 'PENDING';
create index policy_invite_employee on policy_invite (employee_id, status);

-- a request sent from inside Work Desk knows who sent it
alter table policy_join_request add column employee_id bigint references employee(id);
