import { useEffect, useState } from 'react';
import { reportService } from '@/services/index.js';
import { fmtMonth, fmtMonthShort, fromMonthKey, monthKey } from '@/utils/format.js';
import { scoreTone } from '@/features/calendar/WorkCalendar.jsx';

/**
 * My points: this month's points (out of 100) with the work behind them, and the points of each of the last 6 months.
 * Points = 60% work done + 40% done on time.
 */
export default function PointsCard({ today, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    reportService.performance({}).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [refreshKey]);

  const completion = data?.completionRate ?? 0;
  const thisMonth = monthKey(new Date());

  return (
    <section className="panel points-card" aria-label="My points">
      <div className="points-head">
        <h2 className="section-title">My points</h2>
        <span className="muted small">{fmtMonth(new Date())}</span>
      </div>
      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && (
        <div className="points-body">
          <div className="points-now">
            <div className={`points-score score-${scoreTone(data.score)}`}>
              <span className="points-num">{data.score ?? '—'}</span>
              <span className="points-out">/ 100 points</span>
            </div>
            <span className={`points-rating score-${scoreTone(data.score)}`}>{data.rating}</span>
            <div className="employee-progress-heading">
              <strong>Work done</strong>
              <span>{`${completion.toFixed(completion % 1 ? 1 : 0)}% · ${data.completed} of ${data.total} tasks`}</span>
            </div>
            <div className="employee-progress-track" role="progressbar" aria-label="Monthly completion"
              aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(completion)}>
              <span style={{ width: `${completion}%` }} />
            </div>
            <div className="employee-profile-counts">
              <span><b>{today?.todo ?? '—'}</b> To do</span>
              <span><b>{today?.progress ?? '—'}</b> In progress</span>
              <span><b>{today?.done ?? '—'}</b> Done today</span>
              <span><b>{data.overdue ?? '—'}</b> Overdue</span>
            </div>
            <p className="muted small points-note">
              {data.onTimeRate != null ? `${data.onTimeRate}% done on time · ` : ''}Points = 60% work done + 40% done on time
            </p>
          </div>

          <div className="points-months" role="list" aria-label="Points by month">
            <p className="points-months-title">Points by month</p>
            <div className="points-bars">
              {data.trend.map((t) => (
                <div key={t.month} role="listitem" className={`points-bar${t.month === thisMonth ? ' on' : ''}`}
                  aria-label={`${fmtMonth(fromMonthKey(t.month))}: ${t.score ?? 'no work'} points`}>
                  <span className="points-bar-val">{t.score ?? '—'}</span>
                  <span className="points-bar-track"><span className={`points-bar-fill score-bg-${scoreTone(t.score)}`} style={{ height: `${t.score ?? 0}%` }} /></span>
                  <span className="points-bar-label">{fmtMonthShort(fromMonthKey(t.month))}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
