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
