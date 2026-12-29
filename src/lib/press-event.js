// Which press conferences sit together in the Press Room (press_conferences.event, migration 089): a regular week is its own
// group ("2026 Week 5"), every playoff week shares one ("2026 Playoffs"). week = the week just played, which the questions are about.
export const pressEvent = (season, week, regular) => (week > regular ? `${season} Playoffs` : `${season} Week ${Math.max(1, week)}`);
