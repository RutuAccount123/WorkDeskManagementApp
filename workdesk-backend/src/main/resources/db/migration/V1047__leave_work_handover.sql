-- Leave requests: the person who covers the employee's work while they are away ("Work handover to").
-- They are told by a Work Desk notification when the leave is approved. Tasks stay with the employee.
alter table leave_request add column handover_id bigint references employee(id) on delete set null;
