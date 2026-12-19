/** The badges an award can have. `ideas` are title suggestions shown when the badge is picked. */
export const BADGES = [
  { code: 'TROPHY', emoji: '🏆', label: 'Award', ideas: ['Employee of the Month', 'Employee of the Year'] },
  { code: 'STAR', emoji: '⭐', label: 'Star performer', ideas: ['Star Performer of the Month', 'Outstanding Performance'] },
  { code: 'TARGET', emoji: '🎯', label: 'Target achieved', ideas: ['Monthly Target Achieved', 'Sales Target Smashed'] },
  { code: 'APPRAISAL', emoji: '📈', label: 'Appraisal', ideas: ['Promotion', 'Annual Appraisal: Excellent'] },
  { code: 'APPRECIATION', emoji: '🙌', label: 'Appreciation', ideas: ['Thank You for Going the Extra Mile', 'Customer Appreciation'] },
  { code: 'IDEA', emoji: '💡', label: 'Best idea', ideas: ['Best Idea of the Month', 'Innovation Award'] },
  { code: 'TEAMWORK', emoji: '🤝', label: 'Teamwork', ideas: ['Best Team of the Month', 'Team Spirit Award'] },
];
export const badgeOf = (code) => BADGES.find((b) => b.code === code) || BADGES[0];
export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
