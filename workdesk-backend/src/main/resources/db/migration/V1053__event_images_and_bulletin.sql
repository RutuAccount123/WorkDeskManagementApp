-- Pictures for events and the bulletin, kept apart so lists stay light (uploads are stored as JPEG).
create table stored_image (
  id            bigint generated always as identity primary key,
  content_type  varchar(40) not null,
  data          bytea not null,
  created_at    timestamptz not null default now()
);

alter table company_event add column image_id bigint references stored_image(id) on delete set null;

-- The bulletin: posts admins share with everyone (points and / or a picture), opened from the top bar.
create table bulletin (
  id             bigint generated always as identity primary key,
  title          varchar(150) not null,
  points         varchar(4000) not null default '',
  image_id       bigint references stored_image(id) on delete set null,
  created_by_id  bigint references employee(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index bulletin_created on bulletin (created_at desc);

-- A sample post so the bulletin is not empty; admins can remove it.
with img as (
  insert into stored_image (content_type, data) values ('image/svg+xml', convert_to($svg$<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1500" width="1080" height="1500" font-family="Segoe UI, Arial, sans-serif">
  <defs>
    <linearGradient id="hd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#23797F"/><stop offset="1" stop-color="#14474B"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F59E0B"/><stop offset="1" stop-color="#FBBF24"/></linearGradient>
  </defs>
  <rect width="1080" height="1500" fill="#F4F7F6"/>
  <rect width="1080" height="250" fill="url(#hd)"/>
  <circle cx="980" cy="40" r="120" fill="#ffffff" opacity=".06"/><circle cx="90" cy="230" r="90" fill="#ffffff" opacity=".05"/>
  <text x="60" y="95" fill="#5FD3A6" font-size="26" font-weight="700" letter-spacing="6">WORKDESK</text>
  <text x="60" y="160" fill="#ffffff" font-size="64" font-weight="800">Monthly Bulletin</text>
  <text x="60" y="210" fill="#CFE9E6" font-size="28">November 2026 · What we achieved together</text>
  <rect x="820" y="80" width="200" height="56" rx="28" fill="url(#gold)"/>
  <text x="920" y="117" fill="#3B2A05" font-size="24" font-weight="800" text-anchor="middle">SAMPLE</text>

  <!-- achievements -->
  <rect x="40" y="290" width="490" height="400" rx="22" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="40" y="290" width="490" height="10" rx="5" fill="#F59E0B"/>
  <text x="70" y="355" font-size="34" font-weight="800" fill="#1E3236">🏆 Achievements</text>
  <text x="70" y="410" font-size="25" fill="#1E3236">⭐ Star Performer of the Month</text>
  <text x="100" y="445" font-size="22" fill="#5B6E70">Accounts team member · books closed early</text>
  <text x="70" y="500" font-size="25" fill="#1E3236">🎯 Sales target achieved: 112%</text>
  <text x="100" y="535" font-size="22" fill="#5B6E70">Thanks to the whole sales team</text>
  <text x="70" y="590" font-size="25" fill="#1E3236">🤝 Best Team: Projects</text>
  <text x="100" y="625" font-size="22" fill="#5B6E70">3 sites handed over on time</text>
  <text x="70" y="668" font-size="20" fill="#B45309" font-weight="700">🎉 Congratulations to all winners!</text>

  <!-- events -->
  <rect x="550" y="290" width="490" height="400" rx="22" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="550" y="290" width="490" height="10" rx="5" fill="#23797F"/>
  <text x="580" y="355" font-size="34" font-weight="800" fill="#1E3236">📅 Events</text>
  <text x="580" y="410" font-size="25" fill="#1E3236">🏛️ Home Decor Exhibition</text>
  <text x="610" y="445" font-size="22" fill="#5B6E70">Our stall welcomed 400+ visitors</text>
  <text x="580" y="500" font-size="25" fill="#1E3236">🩺 Free health check camp</text>
  <text x="610" y="535" font-size="22" fill="#5B6E70">BP, sugar and eye check for all</text>
  <text x="580" y="590" font-size="25" fill="#1E3236">🎉 Diwali celebration</text>
  <text x="610" y="625" font-size="22" fill="#5B6E70">Rangoli contest and sweets</text>
  <text x="580" y="668" font-size="20" fill="#23797F" font-weight="700">See Events in WorkDesk for what's next</text>

  <!-- thought -->
  <rect x="40" y="720" width="1000" height="170" rx="22" fill="#FFFBEB" stroke="#FCD34D"/>
  <text x="70" y="780" font-size="30" font-weight="800" fill="#92400E">💡 Thought of the month</text>
  <text x="540" y="845" font-size="34" font-style="italic" fill="#1E3236" text-anchor="middle">"Small steps every day lead to big results."</text>

  <!-- news -->
  <rect x="40" y="920" width="490" height="330" rx="22" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="40" y="920" width="490" height="10" rx="5" fill="#0EA5E9"/>
  <text x="70" y="985" font-size="34" font-weight="800" fill="#1E3236">📰 Company news</text>
  <text x="70" y="1040" font-size="23" fill="#1E3236">• Leave requests now in WorkDesk</text>
  <text x="70" y="1085" font-size="23" fill="#1E3236">• Private Notes for everyone</text>
  <text x="70" y="1130" font-size="23" fill="#1E3236">• Events, rewards and this Bulletin</text>
  <text x="70" y="1175" font-size="23" fill="#1E3236">• New showroom samples arrived</text>
  <text x="70" y="1220" font-size="23" fill="#1E3236">• Welcome to our 4 new colleagues</text>

  <!-- vendor feedback -->
  <rect x="550" y="920" width="490" height="330" rx="22" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="550" y="920" width="490" height="10" rx="5" fill="#8B5CF6"/>
  <text x="580" y="985" font-size="34" font-weight="800" fill="#1E3236">💬 Vendor feedback</text>
  <text x="580" y="1040" font-size="26" fill="#F59E0B">★★★★★</text>
  <text x="580" y="1078" font-size="22" font-style="italic" fill="#1E3236">"Clear purchase orders and</text>
  <text x="580" y="1108" font-size="22" font-style="italic" fill="#1E3236">on-time payments."</text>
  <text x="580" y="1160" font-size="26" fill="#F59E0B">★★★★☆</text>
  <text x="580" y="1198" font-size="22" font-style="italic" fill="#1E3236">"Quick approvals from the</text>
  <text x="580" y="1228" font-size="22" font-style="italic" fill="#1E3236">Purchase team."</text>

  <!-- footer -->
  <rect x="0" y="1290" width="1080" height="210" fill="#1E3236"/>
  <text x="540" y="1370" font-size="34" font-weight="800" fill="#ffffff" text-anchor="middle">Thank you, team! 🙌</text>
  <text x="540" y="1420" font-size="24" fill="#A8C4C2" text-anchor="middle">Have news to share? Tell your admin to add it to the next bulletin.</text>
  <text x="540" y="1465" font-size="20" fill="#5FD3A6" text-anchor="middle">This is a sample bulletin. Admins can remove it and post the real one.</text>
</svg>$svg$, 'UTF8')) returning id
)
insert into bulletin (title, points, image_id)
select 'Monthly bulletin (sample)',
       'Achievements and rewards of the month' || chr(10) || 'Events and exhibitions' || chr(10) || 'Thought of the month' || chr(10) ||
       'Company news' || chr(10) || 'Feedback from our vendors',
       id from img;
