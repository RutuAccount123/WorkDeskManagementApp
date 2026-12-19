-- The bulletin shows pictures only: the sample post gets the wide poster (4 topics in one row) and no points.
update stored_image
   set data = convert_to($svg$<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 820" width="1920" height="820" font-family="Segoe UI, Arial, sans-serif">
  <defs>
    <linearGradient id="hd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#23797F"/><stop offset="1" stop-color="#14474B"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F59E0B"/><stop offset="1" stop-color="#FBBF24"/></linearGradient>
  </defs>
  <rect width="1920" height="820" fill="#F4F7F6"/>

  <!-- header -->
  <rect width="1920" height="130" fill="url(#hd)"/>
  <circle cx="1840" cy="0" r="130" fill="#ffffff" opacity=".06"/>
  <circle cx="40" cy="130" r="70" fill="#ffffff" opacity=".05"/>
  <text x="40" y="50" fill="#5FD3A6" font-size="20" font-weight="700" letter-spacing="6">WORKDESK</text>
  <text x="40" y="104" fill="#ffffff" font-size="50" font-weight="800">Monthly Bulletin</text>
  <text x="490" y="102" fill="#CFE9E6" font-size="26">November 2026 · What we achieved together</text>
  <rect x="1710" y="42" width="170" height="48" rx="24" fill="url(#gold)"/>
  <text x="1795" y="75" fill="#3B2A05" font-size="22" font-weight="800" text-anchor="middle">SAMPLE</text>

  <!-- 1. achievements -->
  <rect x="40" y="160" width="442" height="440" rx="20" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="40" y="160" width="442" height="9" rx="4" fill="#F59E0B"/>
  <text x="66" y="218" font-size="30" font-weight="800" fill="#1E3236">🏆 Achievements</text>
  <text x="66" y="272" font-size="22" fill="#1E3236">⭐ Star Performer of the Month</text>
  <text x="96" y="303" font-size="18" fill="#5B6E70">Accounts · books closed early</text>
  <text x="66" y="360" font-size="22" fill="#1E3236">🎯 Sales target: 112% achieved</text>
  <text x="96" y="391" font-size="18" fill="#5B6E70">Thanks to the whole sales team</text>
  <text x="66" y="448" font-size="22" fill="#1E3236">🤝 Best Team: Projects</text>
  <text x="96" y="479" font-size="18" fill="#5B6E70">3 sites handed over on time</text>
  <text x="66" y="565" font-size="19" fill="#B45309" font-weight="700">🎉 Congratulations to all winners!</text>

  <!-- 2. events -->
  <rect x="506" y="160" width="442" height="440" rx="20" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="506" y="160" width="442" height="9" rx="4" fill="#23797F"/>
  <text x="532" y="218" font-size="30" font-weight="800" fill="#1E3236">📅 Events</text>
  <text x="532" y="272" font-size="22" fill="#1E3236">🏛️ Home Decor Exhibition</text>
  <text x="562" y="303" font-size="18" fill="#5B6E70">Our stall welcomed 400+ visitors</text>
  <text x="532" y="360" font-size="22" fill="#1E3236">🩺 Free health check camp</text>
  <text x="562" y="391" font-size="18" fill="#5B6E70">BP, sugar and eye check for all</text>
  <text x="532" y="448" font-size="22" fill="#1E3236">🎉 Diwali celebration</text>
  <text x="562" y="479" font-size="18" fill="#5B6E70">Rangoli contest and sweets</text>
  <text x="532" y="565" font-size="19" fill="#23797F" font-weight="700">See Events in WorkDesk for more</text>

  <!-- 3. company news -->
  <rect x="972" y="160" width="442" height="440" rx="20" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="972" y="160" width="442" height="9" rx="4" fill="#0EA5E9"/>
  <text x="998" y="218" font-size="30" font-weight="800" fill="#1E3236">📰 Company news</text>
  <text x="998" y="272" font-size="21" fill="#1E3236">• Leave requests in WorkDesk</text>
  <text x="998" y="322" font-size="21" fill="#1E3236">• Private Notes for everyone</text>
  <text x="998" y="372" font-size="21" fill="#1E3236">• Events, rewards and Bulletin</text>
  <text x="998" y="422" font-size="21" fill="#1E3236">• New showroom samples arrived</text>
  <text x="998" y="472" font-size="21" fill="#1E3236">• Welcome, 4 new colleagues!</text>
  <text x="998" y="565" font-size="19" fill="#0369A1" font-weight="700">Growing together, month by month</text>

  <!-- 4. vendor feedback -->
  <rect x="1438" y="160" width="442" height="440" rx="20" fill="#ffffff" stroke="#E2E8E7"/>
  <rect x="1438" y="160" width="442" height="9" rx="4" fill="#8B5CF6"/>
  <text x="1464" y="218" font-size="30" font-weight="800" fill="#1E3236">💬 Vendor feedback</text>
  <text x="1464" y="270" font-size="24" fill="#F59E0B">★★★★★</text>
  <text x="1464" y="305" font-size="19" font-style="italic" fill="#1E3236">"Clear purchase orders and</text>
  <text x="1464" y="333" font-size="19" font-style="italic" fill="#1E3236">on-time payments."</text>
  <text x="1464" y="390" font-size="24" fill="#F59E0B">★★★★☆</text>
  <text x="1464" y="425" font-size="19" font-style="italic" fill="#1E3236">"Quick approvals from the</text>
  <text x="1464" y="453" font-size="19" font-style="italic" fill="#1E3236">Purchase team."</text>
  <text x="1464" y="565" font-size="19" fill="#6D28D9" font-weight="700">Thank you, partners!</text>

  <!-- thought of the month -->
  <rect x="40" y="622" width="1840" height="96" rx="20" fill="#FFFBEB" stroke="#FCD34D"/>
  <text x="70" y="679" font-size="24" font-weight="800" fill="#92400E">💡 Thought of the month</text>
  <text x="1110" y="682" font-size="32" font-style="italic" fill="#1E3236" text-anchor="middle">"Small steps every day lead to big results."</text>

  <!-- footer -->
  <rect x="0" y="740" width="1920" height="80" fill="#1E3236"/>
  <text x="40" y="790" font-size="26" font-weight="800" fill="#ffffff">Thank you, team! 🙌</text>
  <text x="1880" y="789" font-size="19" fill="#A8C4C2" text-anchor="end">This is a sample bulletin. Admins can remove it and post the real one.</text>
</svg>$svg$, 'UTF8')
 where content_type = 'image/svg+xml'
   and id in (select image_id from bulletin where title = 'Monthly bulletin (sample)');

update bulletin set points = '' where title = 'Monthly bulletin (sample)';
