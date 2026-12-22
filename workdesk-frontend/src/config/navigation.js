// The parts of Work Desk, shown as cards on the Home page (there is no side menu).
// `icon` is a key in src/components/ui/Icon.jsx; `tone` colours the card (green or blue).
// `for` says who sees the card: 'all', 'employee' (not admins), 'admin' (main and department admins),
// 'fullAdmin' (main admins only). A group's `color` → `color2` fills its Home card (the text sits on the deep `color` side); its `start` is the topic its Home card opens (else its first topic).
export const APP_GROUPS = [
  {
    key: 'work', title: 'WorkDesk', icon: 'tasks', tone: 'blue', color: '#0A74A3', color2: '#2E9440', desc: 'Tasks, your day, workflows and reports', start: '/tasks',
    apps: [
      { to: '/dashboard', label: 'Dashboard', desc: 'Everyone’s work today, overdue and waiting for review', icon: 'dashboard', tone: 'blue', for: 'admin' },
      { to: '/my-work', label: 'My work', desc: 'Your work day by day, reminders and your calendar', icon: 'calendar', tone: 'green', for: 'employee' },
      { to: '/my-dashboard', label: 'My Profile', desc: 'Your ID card and your points, month by month', icon: 'user', tone: 'green', for: 'all' },
      { to: '/tasks', label: 'Tasks', employeeLabel: 'My tasks', desc: 'All tasks in one list, tickets and repeating work', icon: 'tasks', tone: 'blue', for: 'all',
        // on a laptop these show under Tasks in the left menu; on a phone they are buttons on the Tasks page
        subs: [{ to: '/tickets', label: 'Tickets', icon: 'ticket' }, { to: '/recurring', label: 'Repeating tasks', icon: 'repeat' }] },
      { to: '/workflows', label: 'Workflows (FMS)', desc: 'Step-by-step work that moves from person to person', icon: 'flow', tone: 'green', for: 'all' },
      { to: '/reports', label: 'Reports', employeeLabel: 'My summary', desc: 'Work done, on time and points by month', icon: 'reports', tone: 'blue', for: 'all' },
    ],
  },
  {
    key: 'time-off', title: 'Time off', icon: 'leave', tone: 'green', color: '#1F6B33', color2: '#0F9D8A', desc: 'Leave, balances, approvals and holidays',
    apps: [
      { to: '/leave', label: 'Leave', desc: 'Apply for leave, see your balance and approvals', icon: 'leave', tone: 'green', for: 'all' },
      { to: '/holidays', label: 'Holidays', desc: 'Office holidays and off days this year', icon: 'holiday', tone: 'blue', for: 'all' },
    ],
  },
  {
    key: 'company', title: 'Company', icon: 'award', tone: 'blue', color: '#C2410C', color2: '#E11D48', desc: 'Events, bulletin, policies, instruments and notes',
    apps: [
      { to: '/events', label: 'Events', desc: 'Upcoming events, awards and appraisals', icon: 'award', tone: 'blue', for: 'all' },
      { to: '/bulletin', label: 'Bulletin', desc: 'The monthly bulletin and company news', icon: 'bulletin', tone: 'green', for: 'all' },
      { to: '/my-policies', label: 'My policies', desc: 'Your insurance and other policies, and requests', icon: 'policy', tone: 'blue', for: 'all' },
      { to: '/instruments', label: 'Instruments', desc: 'Tools and materials, units, repairs', icon: 'instrument', tone: 'green', for: 'all' },
      { to: '/notes', label: 'Notes', desc: 'Your private notepad; send a copy to a colleague', icon: 'note', tone: 'blue', for: 'all' },
    ],
  },
  {
    key: 'manage', title: 'Manage', icon: 'settings', tone: 'green', color: '#6D28D9', color2: '#C026D3', desc: 'Employees, company policies and settings',
    apps: [
      { to: '/employees', label: 'Employees', desc: 'People, departments, access and joining details', icon: 'people', tone: 'blue', for: 'admin' },
      { to: '/policies', label: 'Policies', desc: 'Set up company policies and their members', icon: 'policy', tone: 'green', for: 'fullAdmin' },
      { to: '/settings', label: 'Settings', desc: 'Leave policy for everyone, leave approver and holidays', icon: 'settings', tone: 'green', for: 'admin' },
    ],
  },
];

/** The cards this person sees, by group (empty groups left out). */
export function appsFor({ isAdmin, isFullAdmin }) {
  const allowed = (a) => a.for === 'all' || (a.for === 'employee' && !isAdmin) || (a.for === 'admin' && isAdmin)
    || (a.for === 'fullAdmin' && isFullAdmin);
  return APP_GROUPS
    .map((g) => ({ ...g, apps: g.apps.filter(allowed).map((a) => ({ ...a, label: !isAdmin && a.employeeLabel ? a.employeeLabel : a.label })) }))
    .filter((g) => g.apps.length);
}

/** Pages that are not cards but belong to a card (their group's topic bar shows, with that card picked). */
const BELONGS_TO = [
  [/^\/(tickets|recurring)/, '/tasks'],
  [/^\/tasks\//, '/tasks'],
  [/^\/workflows\//, '/workflows'],
  [/^\/employees\//, '/employees'],
  [/^\/policies\//, '/policies'],
  [/^\/my-policies\//, '/my-policies'],
];

/** The card (app) a page belongs to, and its group, for this person; null for Home and My account. */
export function sectionOf(pathname, roles) {
  const groups = appsFor(roles);
  const owner = BELONGS_TO.find(([re]) => re.test(pathname))?.[1] || pathname;
  for (const g of groups) {
    const app = g.apps.find((a) => a.to === owner);
    if (app) return { group: g, app };
  }
  return null;
}

/** Titles for pages that are not cards, matched in order. */
export const PAGE_TITLES = [
  [/^\/employees\/\d+/, 'Employee profile'],
  [/^\/tasks\/\d+/, 'Task'],
  [/^\/policies\/\d+/, 'Policy'],
  [/^\/my-policies\/\d+/, 'My policy'],
  [/^\/workflows\/new/, 'New FMS'],
  [/^\/workflows\/\d+\/edit/, 'Edit FMS'],
  [/^\/workflows\/\d+/, 'FMS sheet'],
  [/^\/account/, 'My account'],
  [/^\/tickets/, 'Tickets'],
  [/^\/recurring/, 'Repeating tasks'],
];

/**
 * The title for a page. Card pages use their card label, so the Home card, the top bar and the page heading always say
 * the same thing.
 */
export function pageTitle(pathname, roles) {
  if (pathname === '/') return 'Home';
  const extra = PAGE_TITLES.find(([re]) => re.test(pathname));
  if (extra) return extra[1];
  const apps = appsFor(typeof roles === 'object' ? roles : { isAdmin: !!roles, isFullAdmin: !!roles }).flatMap((g) => g.apps);
  return apps.find((a) => a.to === pathname)?.label || '';
}
