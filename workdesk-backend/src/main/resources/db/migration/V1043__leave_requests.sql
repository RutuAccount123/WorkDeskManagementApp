-- Leave requests: an employee applies for leave from the Leave tab; it goes to the one leave approver chosen by a
-- main admin (by notification and email). Only the approver sees and decides requests. Approving adds the leave.
create table leave_setting (
  id           smallint primary key default 1 check (id = 1),
  approver_id  bigint references employee(id) on delete set null
);
insert into leave_setting (id) values (1);

create table leave_request (
  id             bigint generated always as identity primary key,
  employee_id    bigint not null references employee(id) on delete cascade,
  start_date     date not null,
  end_date       date not null,
  days           int not null,            -- leave days, not counting Sundays and office holidays
  reason         varchar(1000) not null default '',
  status         varchar(10) not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  approver_id    bigint references employee(id) on delete set null,
  decided_by_id  bigint references employee(id) on delete set null,
  decided_at     timestamptz,
  decision_note  varchar(1000) not null default '',
  leave_id       bigint references employee_leave(id) on delete set null,
  created_at     timestamptz not null default now(),
  check (end_date >= start_date)
);
create index leave_request_employee on leave_request (employee_id, created_at desc);
create index leave_request_status on leave_request (status, created_at desc);
