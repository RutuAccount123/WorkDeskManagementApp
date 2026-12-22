import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { appsFor } from '@/config/navigation.js';
import Icon from '@/components/ui/Icon.jsx';

const dateFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * The page after signing in: one card for each group (WorkDesk, Time off, Company, Manage). A card opens its group
 * (WorkDesk opens Tasks); all the group's topics then show in a bar at the top, and switching needs no reload.
 */
export default function HomePage() {
  const { user, isAdmin, isFullAdmin, isDepartmentAdmin } = useAuth();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const groups = appsFor({ isAdmin, isFullAdmin });

  return (
    <div className="page home-page">
      <header className="page-head hero home-hero">
        <div>
          <h1>{greeting}, {user.fullName.split(' ')[0]}</h1>
          <p>{dateFmt.format(new Date())} · {isDepartmentAdmin ? 'Department admin' : isAdmin ? 'Administrator' : user.designation || 'Employee'}{user.department ? ` · ${user.department}` : ''}</p>
        </div>
        <img src="/decent-decor-login.png" alt="Decent Decor Pvt. Ltd." className="home-hero-logo" />
      </header>

      <div className="home-groups">
        {groups.map((g) => (
          <Link key={g.key} to={g.start || g.apps[0].to} className="home-group-card" style={{ '--fill': g.color, '--fill2': g.color2 }} aria-label={g.title}>
            <span className="home-group-icon" aria-hidden="true"><Icon name={g.icon} size={34} strokeWidth={1.9} /></span>
            <span className="home-group-body">
              <strong className="home-group-name">{g.title}</strong>
              <span className="home-group-desc">{g.desc}</span>
              <span className="home-group-topics" aria-hidden="true">
                {g.apps.map((a) => <span key={a.to} className="home-topic-chip">{a.label}</span>)}
              </span>
            </span>
            <span className="home-group-open" aria-hidden="true">Open <Icon name="arrowRight" size={18} strokeWidth={2.2} /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}
