import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { achievementService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { fmtDate } from '@/utils/format.js';
import { badgeOf, firstName } from './badges.js';

const CHECK_MS = 60000;
const CONFETTI = Array.from({ length: 36 }, (_, i) => i);

/**
 * The full-screen "Congratulations" shown the first time someone opens Work Desk after getting an award (to them or
 * their team). Several new awards are shown one after another. Closing it marks them seen, so it never comes back;
 * the person then carries on with their normal Work Desk.
 */
export default function Congratulations() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [at, setAt] = useState(0);
  const [closing, setClosing] = useState(false);

  const check = useCallback(() => {
    achievementService.unseen().then((l) => setList((cur) => (cur.length ? cur : l || []))).catch(() => {});
  }, []);
  useEffect(() => {
    check();
    const id = setInterval(check, CHECK_MS);
    return () => clearInterval(id);
  }, [check]);

  useEffect(() => {
    if (!list.length) return undefined;
    const onKey = (e) => e.key === 'Escape' && finish();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!list.length) return null;
  const a = list[Math.min(at, list.length - 1)];
  const badge = badgeOf(a.badge);
  const last = at >= list.length - 1;

  async function finish(goTo) {
    if (closing) return;
    setClosing(true);
    await achievementService.markSeen().catch(() => {});
    setList([]); setAt(0); setClosing(false);
    if (goTo) navigate(goTo);
  }

  return (
    <div className="congrats-scrim" role="dialog" aria-modal="true" aria-labelledby="congrats-title">
      <div className="congrats-confetti" aria-hidden="true">
        {CONFETTI.map((i) => <span key={i} style={{ '--i': i }} />)}
      </div>
      <div className="congrats-card">
        <div className="congrats-badge" aria-hidden="true">{badge.emoji}</div>
        <p className="congrats-kicker">🎉 Congratulations{user?.fullName ? `, ${firstName(user.fullName)}` : ''}! 🎉</p>
        <h2 id="congrats-title">{a.title}</h2>
        <p className="congrats-for">
          {a.team ? <>Your team <strong>{a.team}</strong> got this {badge.label.toLowerCase()}</> : <>You got this {badge.label.toLowerCase()}</>}
        </p>
        {a.message && <blockquote className="congrats-message">“{a.message}”</blockquote>}
        <p className="muted small">{a.givenBy ? `From ${a.givenBy.fullName} · ` : ''}{fmtDate(a.createdAt)}</p>
        {list.length > 1 && <p className="muted small" aria-live="polite">{at + 1} of {list.length}</p>}
        <div className="congrats-actions">
          {last ? (
            <>
              <button type="button" className="btn ghost" onClick={() => finish('/events?tab=mine')} disabled={closing}>See Events</button>
              <button type="button" className="btn primary" onClick={() => finish()} disabled={closing} autoFocus>Continue to WorkDesk</button>
            </>
          ) : (
            <button type="button" className="btn primary" onClick={() => setAt((n) => n + 1)} autoFocus>Next award</button>
          )}
        </div>
      </div>
    </div>
  );
}
