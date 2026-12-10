import { useState } from 'react';
import { isoDay } from '@/utils/format.js';

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthName = (d) => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** Leave days from start to end (both included), without Sundays and office holidays (holidays: Map day -> name). */
export function leaveDays(start, end, holidays) {
  if (!start || !end || end < start) return 0;
  let n = 0;
  for (let d = new Date(`${start}T00:00`); isoDay(d) <= end; d.setDate(d.getDate() + 1)) {
    if (d.getDay() !== 0 && !holidays.has(isoDay(d))) n += 1;
  }
  return n;
}

/**
 * A month calendar to pick the leave days: click the first day, then the last day (click one day twice for a single
 * day). Past days cannot be picked. Sundays and office holidays are marked; they are not counted as leave days.
 */
export default function LeaveCalendar({ start, end, onChange, holidays, disabled = false, single = false }) {
  const today = isoDay(new Date());
  const [month, setMonth] = useState(() => { const d = new Date(`${start || today}T00:00`); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [picking, setPicking] = useState(false);   // the first day is chosen, waiting for the last day

  const first = new Date(month);
  const lead = (first.getDay() + 6) % 7;   // Monday first
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const canGoBack = isoDay(new Date(month.getFullYear(), month.getMonth(), 0)) >= today;

  const pick = (day) => {
    if (single) { onChange({ start: day, end: day }); return; }   // one day only (weekly off)
    if (!picking || day < start) { onChange({ start: day, end: day }); setPicking(true); return; }
    onChange({ start, end: day });
    setPicking(false);
  };

  return (
    <div className="leave-cal" aria-label="Choose leave days">
      <div className="leave-cal-head">
        <button type="button" className="icon-btn" aria-label="Previous month" disabled={disabled || !canGoBack}
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
        <strong>{monthName(month)}</strong>
        <button type="button" className="icon-btn" aria-label="Next month" disabled={disabled}
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
      </div>
      <div className="leave-cal-grid" role="grid">
        {WEEK.map((w) => <span key={w} className={`leave-cal-wd ${w === 'Sun' ? 'sun' : ''}`} aria-hidden="true">{w}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const day = isoDay(d);
          const holiday = holidays.get(day);
          const off = d.getDay() === 0 || !!holiday;
          const inRange = start && end && day >= start && day <= end;
          const cls = ['leave-cal-day', off && 'off', holiday && 'holiday', inRange && 'in', (day === start || day === end) && inRange && 'edge', day === today && 'today'].filter(Boolean).join(' ');
          const label = `${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${holiday ? `, holiday: ${holiday}` : d.getDay() === 0 ? ', Sunday' : ''}`;
          return (
            <button key={day} type="button" className={cls} disabled={disabled || day < today} aria-label={label}
              aria-pressed={!!inRange} title={holiday || (d.getDay() === 0 ? 'Sunday' : undefined)} onClick={() => pick(day)}>
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <p className="muted small leave-cal-help">
        {picking ? 'Now click the last day of your leave (or the same day again for one day).' : 'Click the first day of your leave, then the last day.'}
        {' '}<span className="leave-cal-key off">Sunday</span> <span className="leave-cal-key holiday">Holiday</span> are not counted.
      </p>
    </div>
  );
}
