import { Link } from 'react-router-dom';

/** The big back arrow on pages opened from the Tasks page (Tickets, Repeating tasks). */
export default function BackToTasks() {
  return (
    <Link to="/tasks" className="back-to-tasks" aria-label="Back to Tasks">
      <span className="back-to-tasks-arrow" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 5l-7 7 7 7" />
        </svg>
      </span>
      <span className="back-to-tasks-text">Back to Tasks</span>
    </Link>
  );
}
