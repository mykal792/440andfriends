// A press conference's due day ('2026-12-31') in words, and the usual one: the next Thursday (kickoff).
const at = (d) => new Date(`${d}T12:00:00`), iso = (d) => d.toLocaleDateString('en-CA');
export const nextThursday = (from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7 || 7)); return iso(d); };
export const late = (d) => d < iso(new Date());
export const dueWords = (d) => (at(d) - Date.now() < 6.6 * 864e5 && !late(d) ? at(d).toLocaleDateString('en-US', { weekday: 'long' }) : at(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }));
