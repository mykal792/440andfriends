// What the guy across the beer pong table says (owner's washers, Dec 2026, same idea). in = you made it, rim = off a rim, miss = nowhere near.
// ALL = anybody. BY[who's talking] = his own words. A public site: nothing private, nothing that goes out of date. Under 60 letters each.
export const ALL = {
  in: ['Fine. I was thirsty.', 'Ugh. Warm.', 'Luck.', 'Elbows!', 'Was your elbow over the table?', 'Okay. That was pretty.', 'That one had a map.', 'I hate that sound.', 'Don\'t look at me like that.', 'Bottoms up, I guess.', 'You\'ve been practicing.', 'I was going to drink that anyway.', 'Somebody fix the rack.', 'Great. There\'s grass in it.', 'Do it again. I dare you.', 'My cup. My favorite cup.'],
  rim: ['Rim. Doesn\'t count.', 'Off the rim. Beautiful.', 'So close. So sad.', 'The cup said no.', 'Almost. Drink water.', 'That cup moved. I saw it.', 'It thought about it.', 'A game of inches.', 'I felt the splash. No splash.'],
  miss: ['The cups are over here.', 'Go get it. I\'ll wait.', 'It\'s under the porch now.', 'Was that your good hand?', 'You\'re cut off.', 'Did you even aim?', 'Rinse that off first.', 'How many have you had?', 'Swing and a miss.', 'The neighbors have it now.', 'Next ball.', 'I didn\'t even flinch.', 'Wide open, too.', 'Blame the plexiglass.'],
};
export const BY = {
  schilling: { in: ['I built this website, you know.', 'As commish, I\'m reviewing that.'], rim: ['That\'s going in the update.'], miss: ['In 2013 I never missed.', 'I was D1 potential at this.'] },
  scarpitti: { in: ['With that being said, luck.', 'I needed a refill anyway.'], rim: ['Mind the foam. You\'re fine.'], miss: ['With that being said, terrible.', 'I\'ll be in my rocking chair.'] },
  garrett: { in: ['I hate everyone.', 'Lucky ducky.'], rim: ['Lucky ducky. For me.'], miss: ['No excuses.', 'Not so chatty now, huh?'] },
  hayden: { in: ['Hey, nice one. Now stop.', 'Good for you, buddy. Really.'], rim: ['Solid. Maybe garbage. Solid.'], miss: ['I\'ll put in a work order.', 'You\'ll get the next one. Maybe.'] },
  gangus: { in: ['I HATE beer pong.', 'This is the curse. My curse.'], rim: ['Asterisk.'], miss: ['The doll works.', 'Where\'s my megaphone?'] },
  anthony: { in: ['Wait, we started?', 'Do I drink that?', 'Is that good or bad?'], rim: ['Does that count? What counts?', 'Whose cups are these?'], miss: ['There\'s a website?', 'What date is the draft?', 'Is it my turn?'] },
  graham: { in: ['You woke me up for that?', 'Do it with glow sticks.'], rim: ['Participation award.'], miss: ['Zero practice, and I still do better.', 'Crackers.'] },
  greg: { in: ['Praise be Science!', 'Hold my Bud Heavy.'], rim: ['More triceps.'], miss: ['No triceps. I can tell.', 'Next man up.'] },
  scotty: { in: ['I\'d have benched that one.', 'Bacon\'s on you now.'], rim: ['I lost by less than that once.'], miss: ['Kyle Pitts would\'ve caught it.', 'You started that guy? Me too.'] },
  coyne: { in: ['FML.', 'I have a tab for this. I hate it.'], rim: ['Logged. Column B.'], miss: ['Did you even look at the spreadsheet?', 'Coach Coyne says: aim.'] },
  cam: { in: ['I leave for a few years and this?', 'I came back for this?'], rim: ['We used to call that a miss.'], miss: ['Nothing\'s changed, I see.', 'Good to be back.'] },
  chipper: { in: ['I\'m new here. Is that legal?', 'Even the O\'s don\'t get that lucky.'], rim: ['Good. Not Orioles good.'], miss: ['Worse than the Ravens. Love it.', 'I got here early to see that.'] },
};
// The same words for everybody watching: the order comes from the game, not from chance; nothing twice until its list runs out. shots = every throw up to this one: [who talks, 'in' | 'rim' | 'miss']
const mix = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const order = (l, seed) => [...l].sort((a, b) => mix(seed + a) - mix(seed + b));
export function lineFor(shots, seed) {
  const n = {}, [who, k] = shots.at(-1); for (const [w, x] of shots) n[w + x] = (n[w + x] ?? -1) + 1;
  const i = n[who + k], own = order(BY[who]?.[k] ?? [], seed + who), all = order(ALL[k], seed + who); return i % 2 === mix(seed + k) % 2 && own[i >> 1] ? own[i >> 1] : all[i % all.length];
}
