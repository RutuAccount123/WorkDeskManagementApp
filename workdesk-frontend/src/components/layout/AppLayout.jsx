import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { bulletinService, notificationService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import NotificationPanel from '@/features/notifications/NotificationPanel.jsx';
import Congratulations from '@/features/events/Congratulations.jsx';
import EventReminderPopup from '@/features/events/EventReminderPopup.jsx';
import { BULLETIN_SEEN, lastSeenBulletin } from '@/features/bulletin/BulletinPage.jsx';
import { desktopEnabled, showDesktop } from '@/features/notifications/desktopNotify.js';
import Topbar from './Topbar.jsx';
import SectionNav from './SectionNav.jsx';

const POLL_MS = 60000;

/** Page frame for every signed-in screen: sidebar + top bar + page content. */
export default function AppLayout() {
  const [unread, setUnread] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const { user } = useAuth();
  const [bulletinNew, setBulletinNew] = useState(false);
  const newestId = (list) => list.reduce((m, b) => Math.max(m, b.id), 0);

  // the bulletin button shows a dot while there is a post I have not seen
  useEffect(() => {
    if (!user?.id) return undefined;
    const check = () => bulletinService.list().then((l) => setBulletinNew(newestId(l) > lastSeenBulletin(user.id))).catch(() => {});
    check();
    const id = setInterval(check, 5 * POLL_MS);
    const seen = () => setBulletinNew(false);
    window.addEventListener(BULLETIN_SEEN, seen);
    return () => { clearInterval(id); window.removeEventListener(BULLETIN_SEEN, seen); };
  }, [user?.id]);

  // Check for new notifications every minute so reminders appear without a refresh.
  useEffect(() => {
    const load = () => notificationService.unreadCount().then((r) => {
      setUnread(r.count);
      if (r.count > 0 && desktopEnabled()) {
        notificationService.list(20).then((list) => list.filter((n) => !n.read).reverse().forEach(showDesktop)).catch(() => {});
      }
    }).catch(() => {});
    load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="app-shell">
      <div className="app-main">
        <Topbar unread={unread} onOpenNotifications={() => setShowNotes(true)} bulletinNew={bulletinNew} />
        {/* inside a group: its topics on the left (laptop) or in a bar on top (phone), then the page */}
        <div className="app-body">
          <SectionNav />
          <main className="app-content">
            <Outlet />
          </main>
        </div>
      </div>
      {showNotes && <NotificationPanel onClose={() => setShowNotes(false)} onChange={setUnread} />}
      <EventReminderPopup />
      <Congratulations />
    </div>
  );
}
