import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { companyEventService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import StoredImage from '@/components/ui/StoredImage.jsx';
import { Linked } from '@/features/notes/NotesPage.jsx';
import { KINDS } from './UpcomingEvents.jsx';

const CHECK_MS = 5 * 60000;
const keyFor = (userId) => `wd.eventPopupSeen.${userId}`;
const seenIds = (userId) => { try { return JSON.parse(localStorage.getItem(keyFor(userId)) || '[]'); } catch { return []; } };
const time = (t) => (t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');

/**
 * The day before an event, everyone sees it once as a pop-up when they use Work Desk ("Tomorrow: ...").
 * Closing it remembers that on this device, so it does not come back.
 */
export default function EventReminderPopup() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [queue, setQueue] = useState([]);

  const check = useCallback(() => {
    if (!user?.id) return;
    companyEventService.list().then((d) => {
      const seen = seenIds(user.id);
      const due = (d?.upcoming || []).filter((e) => e.daysAway === 1 && !seen.includes(e.id));
      setQueue((cur) => (cur.length ? cur : due));
    }).catch(() => {});
  }, [user?.id]);
  useEffect(() => {
    check();
    const id = setInterval(check, CHECK_MS);
    return () => clearInterval(id);
  }, [check]);

  if (!queue.length) return null;
  const e = queue[0];
  const k = KINDS.find((x) => x.code === e.kind) || KINDS[KINDS.length - 1];
  const close = (goTo) => {
    localStorage.setItem(keyFor(user.id), JSON.stringify([...seenIds(user.id), e.id].slice(-200)));
    setQueue((q) => q.slice(1));
    if (goTo) navigate(goTo);
  };
  const when = new Date(`${e.date}T00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="scrim center event-pop-scrim">
      <div className="modal event-pop" role="dialog" aria-modal="true" aria-labelledby="event-pop-title">
        <p className="event-pop-kicker">⏰ Tomorrow · {k.emoji} {k.label}</p>
        <h2 id="event-pop-title">{e.title}</h2>
        {e.imageId != null && <StoredImage id={e.imageId} alt={e.title} className="event-pop-img" />}
        <p className="cevent-when">
          🗓️ {when} · 🕙 {e.startTime ? `${time(e.startTime)}${e.endTime ? ` – ${time(e.endTime)}` : ''}` : 'All day'}
          {e.place && <> · 📍 {e.place}</>}
        </p>
        {e.details && <p className="cevent-details"><Linked text={e.details} /></p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={() => close('/events')}>See all events</button>
          <button type="button" className="btn primary" onClick={() => close()} autoFocus>Got it</button>
        </div>
      </div>
    </div>
  );
}
