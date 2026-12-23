import { useCallback, useEffect, useState } from 'react';
import { taskService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { isoDay, statusGroup, workDate, sameDay } from '@/utils/format.js';
import { desktopEnabled, desktopSupported, disableDesktop, enableDesktop } from '@/features/notifications/desktopNotify.js';
import AddWorkForm from '@/features/my-work/AddWorkForm.jsx';
import PerformanceCard from '@/features/performance/PerformanceCard.jsx';
import TaskPanel from '@/features/tasks/TaskPanel.jsx';
import WorkCalendar from '@/features/calendar/WorkCalendar.jsx';
import LeaveTasksPanel from '@/features/leave/LeaveTasksPanel.jsx';
import RepeatingTaskList from '@/features/my-work/RepeatingTaskList.jsx';
import TaskForm from '@/features/tasks/TaskForm.jsx';
import TaskBoard from '@/features/tasks/TaskBoard.jsx';
import { groupFmsTasks } from '@/features/tasks/taskGroups.js';
import { Link } from 'react-router-dom';
import EmployeeProfileCard from '@/features/dashboard/EmployeeProfileCard.jsx';
import { useOpenTask } from '@/features/tickets/ticketLink.js';
import IdCard, { downloadIdCardPdf } from '@/features/profile/IdCard.jsx';
import PointsCard from '@/features/profile/PointsCard.jsx';

/** Personal home: today's reminder, day/week/month/year views, and monthly performance. */
export default function MyWork({ personalDashboard = false }) {
  const { user, isAdmin } = useAuth();
  const [today, setToday] = useState(null);
  const [late, setLate] = useState(0);
  const [adding, setAdding] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [toReview, setToReview] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [desktop, setDesktop] = useState(desktopEnabled());
  const [photoUrl, setPhotoUrl] = useState(null);
  const bump = useCallback(() => setRefresh((n) => n + 1), []);
  const openTask = useOpenTask(setOpenId);

  useEffect(() => {
    const d = isoDay(new Date());
    const personalScope = personalDashboard ? { scope: 'assigned' } : {};
    const yesterday = isoDay(new Date(Date.now() - 86400000));
    const tomorrow = isoDay(new Date(Date.now() + 86400000));
    Promise.all([
      taskService.list({ ...personalScope, workFrom: d, workTo: d }),
      taskService.list({ ...personalScope, overdue: 'true' }),
      // unfinished work from earlier days carries over to today
      taskService.list({ ...personalScope, status: ['TODO', 'IN_PROGRESS', 'SUBMITTED', 'REOPENED'], workTo: yesterday }),
      // due on a later day but shown in To do every day until then
      taskService.list({ ...personalScope, status: ['TODO', 'IN_PROGRESS', 'SUBMITTED', 'REOPENED'], workFrom: tomorrow }),
    ]).then(([list, overdue, earlier, ahead]) => {
      const todays = list.filter((t) => t.status !== 'CANCELLED' && sameDay(workDate(t), new Date()));
      const ids = new Set(todays.map((t) => t.id));
      const daily = ahead.filter((t) => t.showDaily && !ids.has(t.id));
      const mine = groupFmsTasks([...earlier.filter((t) => !ids.has(t.id)), ...todays, ...daily]);
      const c = { todo: 0, progress: 0, done: 0 };
      mine.forEach((t) => { c[statusGroup(t)] += 1; });
      setToday({ total: mine.length, ...c, next: mine.find((t) => statusGroup(t) !== 'done') });
      setLate(overdue.length);
    }).catch(() => {});
    taskService.list({ scope: 'review', status: ['SUBMITTED'] }).then(setToReview).catch(() => {});
  }, [refresh, personalDashboard]);

  const turnOnDesktop = async () => {
    const r = await enableDesktop();
    setDesktop(r === 'granted');
    if (r === 'denied') window.alert('Notifications are blocked for this site. Allow them from the lock icon next to the address bar.');
  };
  const turnOffDesktop = () => {
    disableDesktop();
    setDesktop(false);
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  // shared by My work and My Profile: today's summary with desktop reminders, and work waiting for my review
  const reminder = today && (
    <section className={`reminder ${late ? 'has-late' : ''}`} aria-live="polite">
      <div>
        <h2 className="reminder-title">
          {today.total === 0 ? 'Nothing planned for today yet'
            : today.done === today.total ? 'All of today’s work is done'
              : `${today.total - today.done} of ${today.total} tasks left for today`}
        </h2>
        <p className="reminder-text">
          {today.total > 0 && <>{today.todo} to do, {today.progress} in progress, {today.done} done. </>}
          {late > 0 && <strong className="text-overdue">{late} overdue. </strong>}
          {today.next && <>Next up: <button className="link-btn" onClick={() => openTask(today.next)}>{today.next.title}</button></>}
          {today.total === 0 && 'Add what you plan to do so it shows in your record.'}
        </p>
      </div>
      {desktopSupported() && !desktop && (
        <button className="btn ghost small" onClick={turnOnDesktop}
          title="Pops up on the desktop only on the day before a task is due and on its due day">Turn on desktop reminders</button>
      )}
      {desktop && (
        <span className="row desktop-toggle">
          <span className="muted small" title="Only the day before a task is due and its due day pop up; everything else is in the bell">Desktop reminders on (due tomorrow / due today)</span>
          <button className="btn ghost small" onClick={turnOffDesktop}>Stop desktop reminders</button>
        </span>
      )}
    </section>
  );
  const reviewList = toReview.length > 0 && (
    <section className="panel">
      <div className="perf-head">
        <h2 className="section-title">Waiting for my review <span className="count">{toReview.length}</span></h2>
        <Link to="/tasks?scope=review&status=SUBMITTED" className="small">See all</Link>
      </div>
      <TaskBoard tasks={toReview} onOpen={setOpenId} showAssignee />
    </section>
  );

  // My Profile: the ID card and points by month, then notifications (today + desktop reminders), work waiting for my
  // review, the calendar (day / week / month / year) and repeating tasks, as on My work. No leave panel or task buttons.
  if (personalDashboard) {
    return (
      <div className="page">
        <header className="page-head hero">
          <div>
            <h1>{greeting}, {user.fullName.split(' ')[0]}</h1>
            <p className="muted">Your ID card and your points, month by month.</p>
          </div>
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => setAdding(true)}>Add my work</button>
            <button type="button" className="btn primary" onClick={() => downloadIdCardPdf(user, photoUrl)}>⬇ Download ID card (PDF)</button>
          </div>
        </header>
        <IdCard person={user} onPhoto={setPhotoUrl} />
        <PointsCard today={today} refreshKey={refresh} />
        {reminder}
        {reviewList}
        <WorkCalendar employeeId={user.id} onOpen={setOpenId} refreshKey={refresh} initialView="day" />
        <RepeatingTaskList refreshKey={refresh} onChanged={bump} employeeId={isAdmin ? user.id : undefined} />
        <TaskPanel openId={openId} onClose={() => setOpenId(null)} onChanged={bump} />
        {adding && (
          <AddWorkForm onClose={() => setAdding(false)} onSaved={() => { setAdding(false); bump(); }} />
        )}
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head hero">
        <div>
          <h1>{greeting}, {user.fullName.split(' ')[0]}</h1>
          <p className="muted">Your work, day by day.</p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={() => setAssigning(true)}>Assign a task</button>
          <button className="btn primary" onClick={() => setAdding(true)}>Add my work</button>
        </div>
      </header>

      <EmployeeProfileCard user={user} today={today} refreshKey={refresh} />
      <PerformanceCard refreshKey={refresh} />

      {reminder}
      {reviewList}

      <LeaveTasksPanel refreshKey={refresh} onChanged={bump} />
      <WorkCalendar employeeId={personalDashboard ? user.id : undefined}
        onOpen={setOpenId} refreshKey={refresh} initialView="day" />
      <RepeatingTaskList refreshKey={refresh} onChanged={bump}
        employeeId={personalDashboard && isAdmin ? user.id : undefined} />

      <TaskPanel openId={openId} onClose={() => setOpenId(null)} onChanged={bump} />
      {assigning && (
        <TaskForm onClose={() => setAssigning(false)} onSaved={() => { setAssigning(false); bump(); }} />
      )}
      {adding && (
        <AddWorkForm onClose={() => setAdding(false)} onSaved={() => { setAdding(false); bump(); }} />
      )}
    </div>
  );
}
