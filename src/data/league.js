// League settings: the facts about how THIS league runs, in one place, so a feature
// reads them here instead of hard-coding them (see CLAUDE.md > Future: multi-league).

// The commissioner's member key (Constitution Article 1; the database marks him too: members.is_commish).
export const COMMISH = 'schilling';

// Weekly bonuses: one category per week + the week's high score (names, weeks and amounts come
// from 440-data bonus-categories.json). on:false hides the Bonus page's content.
export const BONUS = {
  on: true,
};

export const SQUID = {
  on: true,
  prize: '$100.00',
  earnWeeks: 3,        // weeks 1..earnWeeks: weekly high score earns a Duel Token
  elimStartWeek: 4,    // one team out per week from here until two are left
  // the final is the week after the last elimination: elimStartWeek + teams - 2
  // (10 teams -> week 12, 12 teams -> week 14)
  tieBreak: { game: 'rps', bestOf: 7 },   // exact ties: Rock Paper Scissors, best of 7
};

// Each member's line color on the power lines (the home page widget's colors, so a member
// wears the same color everywhere). A member with no color here gets the next spare one.
export const TEAM_COLORS = {
  greg: '#FF8A2A', graham: '#22D3EE', anthony: '#FFC200', scotty: '#0E97C1', gangus: '#8AEBC1',
  hayden: '#E094FF', garrett: '#3CAF94', coyne: '#FF4858', scarpitti: '#D0ECF2', schilling: '#93A8C9',
  cam: '#A6D93B', chipper: '#7E6BF2', // joining 2027
};
// On LIGHT pages a few colors are too pale to see on white: those members get a deeper shade there.
export const TEAM_COLORS_LIGHT = { scarpitti: '#8CC4D8' };
export const SPARE_COLORS = ['#F4862C', '#7E57C2', '#FB287E', '#D9A400'];

// Dot Pot: $dotValue to whoever has the week's highest-scoring STARTER at each position.
// The pot = dotValue x positions x weeks. dots.json (440-data pull_dots.py) carries its own
// pot numbers; these are the fallback and the page's rules text.
export const DOT_POT = {
  on: true,
  positions: ['QB', 'RB', 'WR', 'TE'],
  dotValue: 5,
  weeks: 15,
};

// Dues calculator (Settings > Commissioner > Dues calculator, src/lib/dues-calc.js).
// now  = what the league pays today (the Constitution's dues breakdown), the calculator's "vs" column
// plan = where the calculator starts (the commish's 2027 plan: 12 teams, playoffs from Week 15, so
//        High Score + Dot Pot pay 14 weeks; 15 bonuses = 14 weekly + the season's Points Against award). Playoff places are dollars; the sliders work in percent.
export const DUES = {
  on: true,
  now:  { label: '2026', teams: 10, dues: 210, playoffs: [500, 300, 200], bonus: { amt: 25, weeks: 15 }, high: { amt: 15, weeks: 15 },
          dot: { amt: 5, weeks: 15 }, squid: 100, tg: [75, 25] },
  plan: { label: '2027 plan', season: 2027, teams: 12, dues: 210, playoffs: [650, 375, 250], bonus: { amt: 25, weeks: 15 }, high: { amt: 20, weeks: 14 },
          dot: { amt: 5, weeks: 14 }, squid: 150, tg: [80, 40] },
};
