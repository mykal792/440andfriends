// What the guy standing by the box says (owner, Dec 2026: realistic and personal, out of the years of league updates).
// Kinds: 3 = in the can, 1 = in the box, no = any miss, Short / Long / Side = that miss only.
// LEFT = always what he says to a game's first one off to the left (owner).
// ALL = anybody. BY[who's talking] = his own words. AT[who tossed] = said to him by anybody. VS['talking>tossing'] = rivals.
// This is a public site: no drugs, politics, families or health. Nothing that goes out of date (who's champ right now, his record this year). Keep each under 60 letters.
export const LEFT = 'I think that one is in Stork’s yard.';
export const ALL = {
  3: ['Tinker!', 'You snake in the grass.', 'That\'s a tinker. Ugh.', 'Another tinker? Come on.', 'No way.', 'Lucky.', 'Oh, come on.', 'Do that again. I dare you.', 'Dink. Unreal.', 'I hate this game.', 'You called that? Nobody heard it.', 'That can has a magnet in it.', 'Okay. That was pretty.', 'You\'ve been practicing.', 'Who moved the can closer?', 'I had something in my eye.', 'Wind helped.', 'That noise makes me sick.', 'I want that can inspected.', 'Somebody hold my beer.'],
  1: ['One point. Big deal.', 'That\'s it?', 'The can is the thing in the middle.', 'I\'ll allow it.', 'Wood counts. Barely.', 'Take your one.', 'Everybody gets one of those.', 'A game of inches.', 'That\'s a participation point.', 'Fine. You hit the big part.', 'Closer than I wanted.', 'One. Write it down.'],
  no: ['Beautiful. Do it again.', 'The bushes were closer.', 'Was that your good hand?', 'And that\'s why we play.', 'You had one job.', 'I felt that one.', 'The box is the wooden thing.', 'Neighbors are watching, man.', 'Blame the sun.', 'Next man up.', 'Zero. That one I can count.', 'Go get it. I\'ll wait.', 'Animals. Bunch of animals.'],
  Short: ['Short.', 'Did you even try?', 'It\'s farther than that.', 'Eat something.', 'You left it on the sidewalk.', 'Was that a practice one?'],
  Long: ['Easy, Hulk.', 'Check the bushes.', 'That\'s the neighbor\'s now.', 'Settle down.', 'Snake in the grass. Literally.', 'The door was open, at least.', 'Lay off the triceps.'],
  Side: ['Wrong way.', 'The box is over here.', 'Who are you aiming at?', 'Straight. The word is straight.', 'You hit the wrong yard.', 'That one had a slice on it.', 'Watch for snakes over there.'],
};

export const BY = {
  schilling: {
    3: ['Fine. I invented the tinker.', 'I drew you, and I can erase you.', 'As commish, I\'m reviewing that.'],
    1: ['Cute. I was D1 at this.', 'In 2013 I never missed.', 'I\'ll put it in the update.'],
    no: ['That\'s going in the update.', 'I was D1 potential, you know.', 'Seven titles. Just saying.', 'Dynasties don\'t miss there.'],
  },
  scarpitti: {
    3: ['Okay. With that being said, luck.', 'The Lorax saw that. He\'s upset.', 'I need a refill.'],
    1: ['With that being said, one point.', 'Mind the foam. You\'re fine.', 'I\'ve seen better in the woods.'],
    no: ['Keg or something for tonight?', 'I\'m going to rock in my chair now.', 'Betting a slice of Big Onion on this.', 'With that being said, terrible.'],
  },
  garrett: {
    3: ['I hate everyone.', 'Snake in the grass. All of you.', 'Lucky ducky.'],
    1: ['Lucky ducky.', 'I hate everyone. You a little less.', 'I\'d have gotten zero for that.'],
    no: ['No excuses.', 'Finally, somebody else.', 'Is that my dance? That\'s my dance.', 'Not so chatty now, huh?'],
  },
  hayden: {
    3: ['Hey, nice one. Now stop.', 'I just fixed that can, too.', 'Maintenance will look into it.'],
    1: ['Good for you, buddy. Really.', 'That box could use a nail.', 'Solid. Maybe garbage. Solid.'],
    no: ['Maybe garbage.', 'You\'ll get the next one. Maybe.', 'I\'ll put in a work order.', 'Brian the Maintenance Guy hits that.'],
  },
  gangus: {
    3: ['I HATE washers.', 'This is the curse. My curse.', 'Put an asterisk on that.'],
    1: ['Asterisk.', 'I lose by one point. Watch.', 'I hate this. Good toss.'],
    no: ['The doll works.', 'Where\'s my megaphone?', 'Finally, the curse got you.', 'WAKE UP. It\'s 10 a.m.'],
  },
  anthony: {      // his bit (owner): he always pretends he doesn't know things, so he sticks to his own lines until they run out
    always: true,
    3: ['Wait, we started?', 'There\'s a can in there?', 'Three? Since when is it three?', 'Is that good? That looked good.', 'Who\'s keeping score? Are we?'],
    1: ['What date is the draft?', 'Is that good or bad?', 'We\'re playing to what?', 'There\'s a box now?', 'So is this for the league?'],
    no: ['There\'s a website?', 'We have a league chat?', 'What date is the draft?', 'Wait, there\'s dues?', 'Whose house is this?', 'There\'s an update every week?', 'Is it my turn? Whose turn is it?', 'Who\'s the commish again?'],
  },
  graham: {
    3: ['Do it with glow sticks.', 'You woke me up for that?', 'Huh. Cool. Whatever.'],
    1: ['I win with less than that.', 'Participation award.', 'I was napping. Did it go in?'],
    no: ['Zero research, and I still do better.', 'Crackers.', 'And they gave me the Plate?', 'That\'s going up in my cobwebs.'],
  },
  greg: {
    3: ['Praise be Science!', 'Hold my Bud Heavy.', 'I\'ll run that can over with the mower.'],
    1: ['Silver. I know the feeling.', 'You should\'ve started the other one.', 'More triceps.'],
    no: ['Next man up.', 'I\'ve got a mower that throws better.', 'That\'s my quarterback luck.', 'No triceps. I can tell.'],
  },
  scotty: {
    3: ['I\'d have benched that one.', 'I had you on my bench.', 'Bacon\'s on you now.'],
    1: ['That\'s a bonus somewhere.', 'I lost by less than that once.', 'I\'ll take it. Oh, it\'s yours.'],
    no: ['Kyle Pitts would\'ve caught it.', 'You started that guy? Me too.', 'I\'ll make bacon. You fetch it.', 'Is he out? He looks out.'],
  },
  coyne: {
    3: ['Hello? Hello? It\'s open!', 'FML.', 'I have a tab for this. I hate it.'],
    1: ['Logged. Column B.', 'I\'ve lost by less than that.', 'One point, with a footnote.'],
    no: ['Did you even look at the spreadsheet?', 'Chips? They\'re unsanctioned.', 'Do the opposite next time.', 'Coach Coyne says: aim.'],
  },
  cam: {
    3: ['I leave for a few years and this?', 'See, this is why I left.', 'I came back for this?'],
    1: ['We used to call that a miss.', 'I still have more medals.'],
    no: ['Nothing\'s changed, I see.', 'I took years off and I\'d hit that.', 'Good to be back.'],
  },
  chipper: {
    3: ['Even the O\'s don\'t get that lucky.', 'I\'m new here. Is that legal?', 'I\'m keeping the hat on for that.'],
    1: ['I got here early for this?', 'Good. Not Orioles good.'],
    no: ['Worse than the Ravens. Love it.', 'I\'ve drafted better than that.', 'I got here early to see that.'],
  },
};

export const AT = {
  schilling: {
    3: ['We know. 16-0. We know.', 'Commish fixed the can.', 'Please don\'t write about it.'],
    1: ['The dynasty gets one point.', 'D1 potential. D3 toss.'],
    no: ['D1 potential, everybody.', '16-0 can\'t help you out here.', 'Go draw somebody.', 'You have a Plate now, remember?', 'Commish is going to redo that one.'],
  },
  scarpitti: {
    3: ['There\'s that grin.', 'Great. Now he\'ll talk all day.', 'Galaxy gets one.'],
    1: ['Back to the rocking chair.', 'Smoother than your golf game.'],
    no: ['Quiet now, huh, Scarps?', 'That\'s your golf swing, all right.', 'Two Plates and zero points.', 'You\'re not in the woods, Scarps.'],
  },
  garrett: {
    3: ['Even Garrett smiled at that tinker.', 'Do you only toss when you win?', 'Cowboys fans get one a year.'],
    1: ['Shocker. He\'s still mad.', 'More than you got from Dallas.'],
    no: ['That\'s a Cowboys playoff toss.', 'Do the Girouarding dance.', 'Tell us who you hate, Garrett.', 'Anderton gets no revenge today.'],
  },
  hayden: {
    3: ['Can\'t even be mad at him.', 'He\'ll buy us dinner, too.', 'The Maintenance Guy fixed it.'],
    1: ['Nicest one point in the league.', 'Too nice to take the three.'],
    no: ['Can\'t even make fun of him.', 'Call maintenance. Oh, wait.', 'Leaving early, Hayden?', 'Put in a work order for that arm.'],
  },
  gangus: {
    3: ['He still hates it.', 'Even the curse took a day off.', 'Do not get the megaphone.'],
    1: ['Asterisk.', 'Gango gets one. Asterisk.'],
    no: ['You cursed your own washer.', 'He drafted that one. It\'s hurt.', 'Say it. You hate washers.', 'Couch cushion for you, Gango.'],
  },
  anthony: {
    3: ['He didn\'t even see it go in.', 'Nice. You still owe dues.', 'Does he know he scored?', 'Yes, Anthony. That\'s good.'],
    1: ['One. Pay your dues.', 'Read the rules yet, Tony?', 'That\'s one, Anthony. One.'],
    no: ['Yes, Anthony. There\'s a website.', 'The draft\'s in August, Anthony.', 'Set your lineup, Anthony.', 'Did you read the update? No?', 'It\'s called washers, Anthony.', 'Your brother got the arm, I guess.'],
  },
  graham: {
    3: ['He was asleep when he threw it.', '#mathlete can count that one.', 'No research. No clue. Three.'],
    1: ['Add it up, #mathlete.', 'Participation award, Graham.'],
    no: ['Three Plates. We remember.', 'Wake up, Crackers.', 'Autopilot off, Graham.', 'Dust off that shelf first.'],
  },
  greg: {
    3: ['Those are the triceps.', 'Science be praised, I guess.', 'Somebody get him a Bud Heavy.'],
    1: ['Close. Second place close.', 'That\'s a silver cup toss.'],
    no: ['Wrong washer. Start the other one.', 'All triceps, no touch.', '761 days without a bonus, too.', 'You\'d hit it from the mower.'],
  },
  scotty: {
    3: ['He finally started the right one.', 'Reags! Okay, that\'s real.', 'Take a bonus, Scotty.'],
    1: ['Should\'ve started the other one.', 'Another bonus for Scotty.'],
    no: ['You benched the good one.', 'He was listed as out, Scotty.', 'Stick to bacon.', 'That one\'s a Kyle Pitts target.'],
  },
  coyne: {
    3: ['Put that in the spreadsheet.', 'Do the opposite. It works!', 'Hello? Hello? It went in!'],
    1: ['One, and you\'ll lose by a half.', 'Sanctioned. Barely.'],
    no: ['Wrong tab, James.', 'Unsanctioned toss.', 'Eat an Uncrustable. Try again.', 'Did you look at the spreadsheet?'],
  },
  cam: {
    3: ['Okay, Cam\'s back.', 'Where was that in 2017?'],
    1: ['Welcome back. One point.', 'Rusty, but it counts.'],
    no: ['Don\'t be like Cam.', 'Leaving again already?', 'That\'s some rust, Cam.'],
  },
  chipper: {
    3: ['New guy\'s a problem.', 'Rookie of the year.'],
    1: ['Not bad, rookie.', 'The hat gets an assist.'],
    no: ['Is the hat too low, Chip?', 'That\'s your Michael Thomas pick.', 'Welcome to the league, rookie.'],
  },
};

export const VS = {
  'scarpitti>schilling': { 3: ['You owe me a slice.', 'Blitz. N64. Right now.'], no: ['Solo Cup shot, that one.', 'That\'s a slice you owe me.'] },
  'schilling>scarpitti': { 3: ['That\'s a slice. Big Onion.', 'Enjoy it. I\'ve got seven rings.'], no: ['Gateway Classic nerves.', 'You toss like you putt.'] },
  'coyne>scotty': { 3: ['See you in the cage, Reags.'], no: ['This is why there\'s a Dope Bowl.', 'Reagan\'s Raiders raided nothing.'] },
  'scotty>coyne': { 3: ['Steel cage. You and me.'], no: ['The Dope Bowl starts early.', 'Undercooked, like the pork.'] },
  'gangus>anthony': { 3: ['And that\'s why it\'s the Hate Trophy.'], no: ['West Virginia\'s finest.', 'I hate you less now.'] },
  'anthony>gangus': { 3: ['Do we hate each other? Since when?'], no: ['Wait, we have a trophy?'] },
  'hayden>garrett': { 3: ['You can have my leftovers.'], no: ['Doggy bag for that one?', 'It\'s okay, Garrett. Hug?'] },
  'garrett>hayden': { 3: ['Stop being nice about it.'], no: ['Eat your leftovers.', 'Even you. I hate even you.'] },
  'greg>graham': { 3: ['Worst roommate ever.'], no: ['You tossed your keys better.', 'Brumbaugh remembers that arm.'] },
  'graham>greg': { 3: ['You never cleaned the room either.'], no: ['Great roommate. Bad aim.', 'You flexed too early, Gig.'] },
  'greg>anthony': { 3: ['I taught him that.'], no: ['And that\'s my little brother.', 'I\'m telling Mom.'] },
  'anthony>greg': { 3: ['Since when do you play this?'], no: ['Wait, you\'re in this league too?'] },
  'hayden>scotty': { 3: ['You own me. I get it.'], no: ['Wait. Am I beating Scotty?'] },
  'scotty>hayden': { 3: ['Still own you.'], no: ['I own this guy.'] },
};

// Everybody watching sees the same words: the order comes from the game itself, not from chance. Every other line is a personal one while they last,
// and nothing comes up twice until its list has run out.
const mix = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const order = (l, seed) => [...new Set(l)].sort((a, b) => mix(seed + a) - mix(seed + b));
// tosses = every toss up to this one: [talking, tossing (or null), 3 | 1 | 'Short' | 'Long' | 'Left' | 'Right']
export function lineFor(tosses, seed) {
  const used = new Set(), n = {}; let line = '';
  for (const [who, him, way] of tosses) {
    const side = way === 'Left' || way === 'Right' ? 'Side' : way, k = way === 3 || way === 1 ? way : 'no', at = (o) => o?.[k] ?? [];
    const own = order([...at(VS[`${who}>${him}`]), ...at(BY[who]), ...(BY[who]?.always ? [] : at(AT[him]))], seed), all = order(k === 'no' ? [...ALL[side], ...ALL.no] : ALL[k], seed), c = (n[k] = (n[k] ?? mix(seed + k) % 2) + 1);
    const free = (l) => l.find((x) => !used.has(x)); let x = way === 'Left' && free([LEFT]) || (c % 2 || BY[who]?.always ? free(own) ?? free(all) : free(all) ?? free(own));
    if (!x) { for (const y of [...own, ...all]) used.delete(y); x = all.find((y) => y !== line) ?? all[0]; }
    used.add(line = x);
  }
  return line;
}
