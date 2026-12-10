-- Waiting leave requests belong to the current leave approver. Requests sent before the approver was changed
-- still named the old approver: move them to the current one (the app now does this whenever the approver changes).
update leave_request r
   set approver_id = s.approver_id
  from leave_setting s
 where r.status = 'PENDING'
   and s.approver_id is not null
   and r.approver_id is distinct from s.approver_id;
