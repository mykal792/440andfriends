// New members who aren't in season.json yet (their first season is still ahead), with
// the name to show. They get a profile page, a Jump to Profile pill and their avatars
// synced, like everyone in season.json. Drop them from here once season.json has them.
export const NEW_MEMBERS = [
  { key: 'cam', name: 'CAM' },
  { key: 'chipper', name: 'CHIPPER' },
];

// everyone with a profile: this season's managers, then the new members
export function allMembers(season) {
  const have = new Set(season.managers.map((m) => m.key));
  return [...season.managers.map((m) => ({ key: m.key, name: m.name })), ...NEW_MEMBERS.filter((m) => !have.has(m.key))];
}

// Full names, where the champions page shows first + last (hero card). Anyone
// missing here shows their league name.
export const FULL_NAMES = {
  greg: 'Greg Cameron',
  schilling: 'Mike Schilling',
  garrett: 'Garrett Girouard',
  gangus: 'Michael Conn',
  scarpitti: 'Mark Scarpitti',
  hayden: 'Mark Hayden',
  anthony: 'Anthony Cameron',
  scotty: 'Scott Reagan',
  coyne: 'James Coyne',
  graham: 'Graham Spiller',
  cam: 'Cam Carone',
  chipper: 'Chipper',
};

// the big name is always his league display name (the key, like everywhere else on the site; owner: Greg is GREG,
// not CAMERON); his real first name goes above it only when the display name isn't his first name (MIKE / SCHILLING)
export function fullName(key) {
  const last = String(key).toUpperCase(), n = FULL_NAMES[key];
  const first = n ? n.split(' ')[0].toUpperCase() : '';
  return { first: first && !last.startsWith(first) ? first : '', last };
}
