import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { employeeService } from '@/services/index.js';
import IdCard, { downloadIdCardPdf } from '@/features/profile/IdCard.jsx';
import PerformanceCard from '@/features/performance/PerformanceCard.jsx';
import TaskForm from '@/features/tasks/TaskForm.jsx';
import TaskPanel from '@/features/tasks/TaskPanel.jsx';
import WorkCalendar from '@/features/calendar/WorkCalendar.jsx';
import EmployeeLeavePanel from '@/features/leave/EmployeeLeavePanel.jsx';
import { useAuth } from '@/features/auth/AuthContext.jsx';

/** Admin: everything about one employee — their ID card, performance, and their work by day/week/month/year. */
export default function EmployeeDetail() {
  const { isFullAdmin } = useAuth();
  const { id } = useParams();
  const empId = Number(id);
  const [emp, setEmp] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const bump = useCallback(() => setRefresh((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    setError('');
    employeeService.get(empId).then((employee) => {
      if (active) setEmp(employee);
    }).catch((e) => {
      if (active) setError(e.message);
    });
    employeeService.list().then(setEmployees).catch(() => {});
    return () => { active = false; };
  }, [empId]);

  if (error) return <div className="page"><p className="error">{error}</p><Link to="/employees" className="back-link">‹ All employees</Link></div>;
  if (!emp) return <div className="page"><p className="muted">Loading…</p></div>;

  return (
    <div className="page">
      <Link to="/employees" className="back-link">‹ All employees</Link>
      <header className="page-head">
        <div className="profile">
          <div>
            <h1>Employee dashboard</h1>
            <p className="muted">
              {[emp.fullName, emp.designation, emp.department].filter(Boolean).join(' · ')}
              {!emp.active && <strong> (inactive)</strong>}
            </p>
          </div>
        </div>
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => downloadIdCardPdf(emp, photoUrl)}>⬇ Download ID card (PDF)</button>
          <Link className="btn ghost" to={`/tasks?scope=all&assigneeId=${emp.id}`}>All their tasks</Link>
          {emp.active && isFullAdmin && <button className="btn primary" onClick={() => setAssigning(true)}>Assign a task</button>}
        </div>
      </header>

      <IdCard person={emp} employeeId={empId} onPhoto={setPhotoUrl} />
      <PerformanceCard employeeId={empId} refreshKey={refresh} />
      <WorkCalendar employeeId={empId} employeeName={emp.fullName} onOpen={setOpenId} refreshKey={refresh} initialView="day" />
      <EmployeeLeavePanel employeeId={empId} employeeName={emp.fullName} onChanged={() => setRefresh((n) => n + 1)} />

      <TaskPanel openId={openId} onClose={() => setOpenId(null)} onChanged={bump} />
      {assigning && isFullAdmin && (
        <TaskForm task={null} employees={employees} defaultAssigneeId={emp.id}
          onClose={() => setAssigning(false)} onSaved={() => { setAssigning(false); bump(); }} />
      )}
    </div>
  );
}
