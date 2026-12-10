-- Leave types and paid-leave balance.
--  - employee.joining_date: entered by a main admin in Leave -> Leave dashboard. Paid leave starts 6 months after it:
--    1 paid leave then, and 1 more every month on the same date; unused paid leaves add up.
--  - leave_request.leave_type: PAID, UNPAID or WEEKLY_OFF. A weekly off is one day (not Sunday); that week's Sunday
--    becomes a working day for the employee. Requests made before this change count as unpaid.
alter table employee add column joining_date date;
alter table leave_request add column leave_type varchar(10) not null default 'UNPAID'
  check (leave_type in ('PAID', 'UNPAID', 'WEEKLY_OFF'));
