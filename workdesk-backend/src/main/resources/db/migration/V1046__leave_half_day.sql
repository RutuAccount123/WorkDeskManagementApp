-- Half-day leave: a paid or unpaid leave of one day can be the first half (office opening to 14:00) or the second
-- half (14:00 to closing). It counts as 0.5 day. Null: full days.
alter table leave_request add column half_day varchar(6) check (half_day in ('FIRST', 'SECOND'));
