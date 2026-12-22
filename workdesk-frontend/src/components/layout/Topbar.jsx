import { Link, useLocation } from 'react-router-dom';
import { APP_NAME } from '@/config/env.js';
import { pageTitle } from '@/config/navigation.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import Icon from '@/components/ui/Icon.jsx';
import { personColor } from '@/utils/colors.js';

const dateFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Top bar (there is no side menu): Home, where you are, today's date, bulletin, notifications, account. */
export default function Topbar({ unread, onOpenNotifications, bulletinNew }) {
  const { user, isAdmin, isFullAdmin } = useAuth();
  const { pathname } = useLocation();
  const title = pageTitle(pathname, { isAdmin, isFullAdmin });
  const atHome = pathname === '/';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <Link to="/" className="topbar-home" aria-label="Home: all of Work Desk">
          <img src="/decent-decor-login.png" alt="" className="topbar-logo" />
          <span className="topbar-app">{APP_NAME}</span>
        </Link>
        {!atHome && (
          <Link to="/" className="btn ghost small topbar-home-btn"><Icon name="home" size={16} /> Home</Link>
        )}
        {!atHome && <p className="crumbs"><span aria-hidden="true">/</span><strong>{title}</strong></p>}
      </div>
      <div className="topbar-right">
        <span className="today">{dateFmt.format(new Date())}</span>
        <Link to="/bulletin" className={`bulletin-btn${pathname === '/bulletin' ? ' on' : ''}`} aria-label={bulletinNew ? 'Bulletin, new posts' : 'Bulletin'}>
          <span className="bulletin-btn-icon" aria-hidden="true">📰</span><span className="bulletin-btn-text">Bulletin</span>
          {bulletinNew && <span className="bulletin-dot" aria-hidden="true">NEW</span>}
        </Link>
        <button className="topbar-btn" onClick={onOpenNotifications} aria-label={`Notifications, ${unread} unread`}>
          <Icon name="bell" size={20} />
          {unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
        </button>
        <Link to="/account" className="avatar topbar-avatar" style={{ background: personColor(user.fullName) }}
          aria-label="My account">{user.fullName.charAt(0)}</Link>
      </div>
    </header>
  );
}
