import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { sectionOf } from '@/config/navigation.js';
import Icon from '@/components/ui/Icon.jsx';

/** One colour per topic, in order (each deep enough for white text on the picked topic). */
const TOPIC_COLORS = ['#0A74A3', '#23743A', '#C2410C', '#6D28D9', '#C81E4A', '#0F766E'];

/**
 * The topic bar under the top bar: every topic of the group the current page belongs to (e.g. WorkDesk: Dashboard,
 * My Profile, Tasks, Workflows, Reports), after a big Back arrow to Home. Clicking a topic switches the page without a
 * reload. Hidden on Home.
 */
export default function SectionNav() {
  const { isAdmin, isFullAdmin } = useAuth();
  const { pathname } = useLocation();
  const section = sectionOf(pathname, { isAdmin, isFullAdmin });
  if (!section) return null;
  const { group, app: current } = section;

  return (
    <nav className="section-nav" style={{ '--tone': group.color }} aria-label={`${group.title} topics`}>
      <Link to="/" className="section-back" aria-label="Back to Home" title="Back to Home">
        <span className="section-back-arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 5l-7 7 7 7" />
          </svg>
        </span>
        <span className="section-back-text">Back</span>
      </Link>
      <span className="section-nav-title"><Icon name={group.icon} size={18} /> {group.title}</span>
      <div className="section-nav-links">
        {group.apps.map((a, i) => (
          <Link key={a.to} to={a.to} className={`section-nav-link${a.to === current.to ? ' on' : ''}`} style={{ '--c': TOPIC_COLORS[i % TOPIC_COLORS.length] }}
            aria-current={a.to === current.to ? 'page' : undefined}>
            <Icon name={a.icon} size={17} />
            <span>{a.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
