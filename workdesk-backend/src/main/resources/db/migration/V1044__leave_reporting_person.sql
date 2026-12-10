-- Leave requests get a first step: the employee chooses their reporting person, who approves or rejects first.
-- After the reporting person approves, the leave approver gives the final approval (that adds the leave).
-- reporting_status is null when there is no separate first step (older requests, or the reporting person is the approver).
alter table leave_request
  add column reporting_id         bigint references employee(id) on delete set null,
  add column reporting_status     varchar(10) check (reporting_status in ('PENDING', 'APPROVED', 'REJECTED')),
  add column reporting_decided_at timestamptz,
  add column reporting_note       varchar(1000) not null default '';
create index leave_request_reporting on leave_request (reporting_id, created_at desc);
