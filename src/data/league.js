// League settings: the facts about how THIS league runs, in one place, so a feature
// reads them here instead of hard-coding them (see CLAUDE.md > Future: multi-league).

export const SQUID = {
  on: true,
  prize: '$100.00',
  earnWeeks: 3,        // weeks 1..earnWeeks: weekly high score earns a Duel Token
  elimStartWeek: 4,    // one team out per week from here until two are left
  // the final is the week after the last elimination: elimStartWeek + teams - 2
  // (10 teams -> week 12, 12 teams -> week 14)
  tieBreak: { game: 'rps', bestOf: 7 },   // exact ties: Rock Paper Scissors, best of 7
};
