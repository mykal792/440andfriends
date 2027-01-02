// League settings: the facts about how THIS league runs, in one place, so a feature
// reads them here instead of hard-coding them (see CLAUDE.md > Future: multi-league).

// The commissioner's member key (Constitution Article 1; the database marks him too: members.is_commish).
export const COMMISH = 'schilling';

// Weekly bonuses: one category per week + the week's high score (names, weeks and amounts come
// from 440-data bonus-categories.json). on:false hides the Bonus page's content.
export const BONUS = {
  on: true,
};

// Team songs (Settings > Team songs, 440 Radio): how many songs a team keeps and the biggest file.
// Files live in Cloudflare R2 (public bucket 440-songs, uploaded through the Supabase Edge Function
// r2-file); the database cap is team_songs_max() in migration 032 - keep the two in step.
export const SONGS = {
  max: 20,
  maxMb: 30,
};

export const SQUID = {
  on: true,
  home: false,         // the Squid Game box on the home page: true = shown (turn it back on when next season starts)
  prize: '$100.00',
  earnWeeks: 3,        // weeks 1..earnWeeks: weekly high score earns a Duel Token
  elimStartWeek: 4,    // one team out per week from here until two are left
  // the final is the week after the last elimination: elimStartWeek + teams - 2
  // (10 teams -> week 12, 12 teams -> week 14)
  tieBreak: { game: 'rps', bestOf: 7 },   // exact ties: Rock Paper Scissors, best of 7
};

// Playoffs (owner, Dec 2026): from the first week after the regular season the home page swaps the match-ups,
// bonus board and Dot Pot for the playoff bracket (src/components/Playoffs.astro). Team counts and weeks come from
// the data (season.json league.regular_weeks / playoff_teams, seasons.json end_week + playoff_seed), not from here.
// consolation: how many teams play for 5th on (Yahoo: the next 4 seeds); 0 = no consolation box.
// on:false = the home page stays on the in-season boards all year.
export const PLAYOFFS = {
  on: true,
  consolation: 4,
  refreshS: 60,
  names: { final: 'Championship', third: '3rd place', semi: 'Semifinals', cons: 'Consolation' },
};

// The starting lineup, top to bottom, for the match-up breakdown's box score (src/lib/matchup-stats.js):
// [spot, how many, positions that can fill it].
export const LINEUP = [['QB', 1, ['QB']], ['WR', 2, ['WR']], ['RB', 2, ['RB']], ['TE', 1, ['TE']], ['W/R', 1, ['WR', 'RB', 'TE']], ['K', 1, ['K']], ['DEF', 1, ['DEF']]];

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

// The press conference (/podium/): four made-up reporters, one per mic on the table (mic = data-mic in
// PressStage.astro). Names and voices can be tried out on the page's Setup side; these are the starting ones.
// voice = the kind picked for him until the commish picks one. maxS = seconds he gets per answer. sample = the test questions (the real ones will be written each week and approved
// by the commish); by = the reporter's id;
// intro = how he opens (intros below; mixed on purpose, not everybody says who he is); mood = the face our guy wears while he
// hears it and pauses (good = smile, flat = straight, bad = frown). aloud = how the voice says an outlet's name. Numbers are spelled out so the voice reads them right.
export const PRESS = {
  maxS: 45,
  reporters: [
    { id: 'dottie', voice: 'female', name: 'Dottie Banks', from: 'The Dot Pot Daily', kind: 'The friendly one', mic: 'dots' },
    { id: 'rex', voice: 'male', name: 'Rex Parlay', from: 'Touchdown Syndicate', kind: 'The gambler', mic: 'tds' },
    { id: 'norm', voice: 'male', name: 'Norm Decimal', from: '440 Sports', aloud: 'Four-Forty Sports', kind: 'The stats nerd', mic: '440' },
    { id: 'vince', voice: 'male', name: 'Vince Gripes', from: 'The Skull Report', kind: 'The jerk', mic: 'skull' },
  ],
  intros: {
    full: { label: 'Full intro', say: 'Hey {him}, {me}, {from}.' },
    short: { label: 'No hello', say: '{me}, {from}.' },
    name: { label: 'Name only', say: '{him}, {me} here.' },
    again: { label: 'Back again', say: '{him}, {first} again.' },
    none: { label: 'No intro', say: '' },
  },
  // names the voices get wrong, spelled the way they sound (member key: what the voice reads; the screen keeps the real name).
  // The commish can change or add one in Setup ("How the voices say X").
  sounds: { scarpitti: 'Scar-pitty' },
  moods: { good: 'Smile', flat: 'Straight face', bad: 'Frown' },
  // the usual five Setup starts from. set = their name: a new one throws out what the Setup side kept of the last set.
  // topic = what it's about, as in "Greg on the season"
  set: 'season',
  topic: 'the season',
  sample: [
    { by: 'dottie', intro: 'full', mood: 'good', text: 'Sum up your season in one sentence. Then tell us what you really think.' },
    { by: 'norm', intro: 'short', mood: 'flat', text: 'Looking back at your draft, which pick are you proudest of, and which one keeps you up at night?' },
    { by: 'vince', intro: 'none', mood: 'bad', text: 'Let’s talk about the losses. How much of that was bad luck, and how much was you?' },
    { by: 'rex', intro: 'name', mood: 'good', text: 'You’ve got a hundred bucks to put on one guy to win it all next year, and it can’t be you. Who’s getting your money?' },
    { by: 'dottie', intro: 'again', mood: 'good', text: 'Last one. Anything you want to say to the league while the mics are on?' },
  ],
  newDays: 10, // how long the latest one stays in the home page's What's new
  // round every posted one: the theme over a title card, then a reporter wraps it up, the cameras go off and the theme takes it
  // out (public/press/open.mp3 + close.mp3, made by scripts/press-theme.py, which prints these numbers). on:false = straight in and out.
  // hit = the theme's last chord, clicks = when a camera goes off (seconds). wrap = his sign-off, recorded once per member (press-closer.js)
  frame: {
    on: true,
    open: { dur: 8.05, hit: 5.45, clicks: [6.07, 6.29, 6.69, 6.95, 7.39] },
    close: { dur: 7.49, card: 1.35, clicks: [.05, .3, .46, .8, 1.05] },
    wrap: { by: 'dottie', say: 'All right, that’s all the time we have for {him}. Thank you, everybody!' },
  },
};

// The Podcast (/podcast/): episodes in Supabase (migration 031), audio in the league's Cloudflare R2
// bucket. Hosts are a table (podcast_hosts), not code. on:false hides the page's content.
// NEW = an episode you haven't started, from the last newDays days. audioUrl = the bucket's public
// address (owner: anyone may listen); empty = members only, played through r2-file's short-lived links.
export const PODCAST = {
  on: true,
  audioUrl: 'https://pub-af0fad07a2f948a8abd0da1326cee2a1.r2.dev',
  name: 'The 440 & Friends Podcast',
  tagline: 'The matchups, the triumphs, the heartbreaks, and whatever else comes up.',
  newDays: 30,
};

// Dot Pot: $dotValue to whoever has the week's highest-scoring STARTER at each position.
// The pot = dotValue x positions x weeks. dots.json (440-data pull_dots.py) carries its own
// pot numbers; these are the fallback and the page's rules text.
// Live ticker (owner, Dec 2026: an ESPN-style score line along the bottom). The week's scores, who holds each dot, the
// bonus + high score leaders, from 440-data scoreboard.json / top-players.json / bonus.json. on:false = gone everywhere;
// Every page but home (Base.astro; a page can pass ticker={false}), game days only: from `from` (Thursday kickoff) until
// `to` (the boards flip to the new week, 440-data pull_live.py FLIP_AT), Eastern time. Days: 0 = Sunday ... 6 = Saturday.
export const TICKER = {
  on: true,
  label: '440 Live',
  refreshS: 60,
  pxPerS: 70,          // scroll speed
  from: { day: 4, at: '20:00' },   // Thursday 8 PM ET
  to: { day: 2, at: '06:30' },     // Tuesday 6:30 AM ET
};

// The Plate (Constitution): the regular season's last place hangs a license plate frame. It started in 2020 (owner):
// earlier last places get no plate on their shelf. on: false = no plates at all.
export const PLATE = { on: true, from: 2020 };

// Touchdown Syndicate: the board ranks on last season's numbers through this week (440-data pull_td.py LAST_SEASON_WEEKS, keep in step).
// home: the tracker on the home page (who picked who, check or X; src/components/TdHome.astro).
// stake: dollars a pick. bets: the real FanDuel slip per week (what was bet, what it pays), from the commish's screenshot; a week
// without one shows an estimate from the odds.
// remindH: the home page's "Make your TD pick" reminder starts with the first odds pulled this many hours or less before the Sunday
// noon lock (84 = Thursday on; the pull is 9 AM Thursday, when every game has had its odds).
export const TD = { lastSeasonWeeks: 4, home: true, stake: 0.5, remindH: 84, bets: { 2026: { 16: { bet: 2, pays: 22.9 } } } };

export const DOT_POT = {
  on: true,
  positions: ['QB', 'RB', 'WR', 'TE'],
  dotValue: 5,
  weeks: 15,
};

// Season Medals: a medal to the team with each position's top scorer over the fantasy weeks
// (440-data history/medals.json, pull_medal_stats.py; the commish's calls in medal-teams.json).
// on:false hides the Medals page and the profile's MEDALS drawer content.
// Shown as "Big Dots" (owner, Dec 2026: a season-long Dot Pot, was "Super Dots"; a tab on the Dot Pot page). value = $ a Big Dot, proposed, waiting on the
// league's vote: approved:false shows it as "Proposed" and pays nothing; firstSeason = the first season it pays.
export const MEDALS = {
  on: true,
  name: 'Big Dots', one: 'Big Dot',
  positions: ['QB', 'RB', 'WR', 'TE'],
  value: 25, approved: false, firstSeason: 2027,
};

// Dues calculator (Settings > Commissioner > Dues calculator, src/lib/dues-calc.js).
// now = what the league paid before (the "change from" column). The calculator starts from the agreed money
// (MONEY in src/data/constitution.js: the Constitution's words, dues bar and cups are built from it too).
export const DUES = {
  on: true,
  now:  { label: '2026', teams: 10, dues: 210, playoffs: [500, 300, 200], bonus: { amt: 25, weeks: 15 }, high: { amt: 15, weeks: 15 },
          dot: { amt: 5, weeks: 15 }, squid: 100, tg: [75, 25] },
};

// Draft Weekend "Houses to consider": the areas a house can be in (picked as buttons when posting; "Another state" lets
// the poster type one). This league moves between the two ends of Pennsylvania.
export const TRIP = {
  regions: ['Eastern PA', 'Western PA'],
};

// Table talk (owner, Dec 2026): what you type at the poker / blackjack table pops up by your face for `secs` (a longer line a
// bit longer) and lands in the Card Table chat. on:false = the box and the bubbles are gone. The Stoop + online washers / beer pong
// matches have it too; a match can go on for days, so its box keeps the last few messages up longer (matchHours).
export const TABLE_TALK = { on: true, secs: 8, max: 500, hours: 6, matchHours: 72 };

// Hold'em (/poker/): a live no-limit table, PLAY CHIPS ONLY (owner: no real money, ever).
// Blinds, buy-in, seats and the turn clock live on the table row in Supabase (migration 048);
// this is just the switch and the page's words.
// Blackjack (/blackjack/, the Card Room's second table; migration 054): everyone plays the dealer, never each other,
// so it's PLAY CHIPS ONLY and has nothing to do with the poker bank. 1,000 to start; Reload = another 1,000 (counted).
// Table rules (6 decks, dealer stands on soft 17, 3 to 2) live on the table row in Supabase; these are the page's words.
export const BLACKJACK = {
  on: true,
  tableId: 1,
  name: 'Blackjack',
  start: 1000,                 // chips to start / per reload (the database's number; keep them in step)
  bets: [10, 25, 100, 500],    // the chip buttons
  couch: { on: true },         // the slouch couch at this table (slouch-couch.js; on:false = gone)
  video: { on: true },         // video faces, the same as poker's (table-cams.js); on:false = avatars only
};
// chip colors to pick from (both tables): a striped casino chip in the member's color. Text only ever sits on the white middle.
export const CHIPS = [
  { key: 'charcoal', name: 'Charcoal', base: '#333333', edge: '#ffffff' },
  { key: 'blue', name: 'Blue', base: '#0c9bd7', edge: '#ffffff' },
  { key: 'green', name: 'Green', base: '#2eb57b', edge: '#ffffff' },
  { key: 'orange', name: 'Orange', base: '#f4862c', edge: '#ffffff' },
  { key: 'mint', name: 'Mint', base: '#8aebc1', edge: '#333333' },
  { key: 'gray', name: 'Gray', base: '#bababa', edge: '#333333' },
];

export const POKER = {
  on: true,
  tableId: 1,
  name: 'The Card Table',
  // small raise nudges in the raise panel, in cents (owner, Dec 2026: the slider jumped $1 to $5 too easily)
  nudges: [25, 50, 75, 100],
  // games a table can play (set-up card / Table settings > Game); the database knows these keys (migrations 049, 050)
  games: [
    { key: 'holdem', name: "Hold'em", blurb: '2 cards each, 5 shared in the middle. The classic.' },
    { key: 'omaha', name: 'Omaha', blurb: '4 cards each, play exactly 2 of them. Pot limit.' },
    { key: 'draw', name: '5-Card Draw', blurb: '5 cards each, swap up to 3. | Nothing shared.' },
    // Mixed (migration 050): the three above in turn, each for one trip of the deal around the table
    { key: 'mixed', name: 'Mixed', blurb: 'All three, switching each time the deal goes around.', mix: ['holdem', 'omaha', 'draw'] },
  ],
  // table colors to pick from (Table settings on the page); the first is the default. felt2 = the lighter middle.
  felts: [
    { key: 'green', name: 'Green', felt: '#205b46', felt2: '#2b7a5c' },   // owner, Dec 2026: deep and muted, so the cards stand out
    { key: 'gray', name: 'Gray', felt: '#4b4b4b', felt2: '#5d5d5d' },
    { key: 'blue', name: 'Blue', felt: '#0c9bd7', felt2: '#4fb7e3' },
  ],
  // card backs: 'flag' (the skull flag) is built in; every SVG in src/components/poker-backs/ is another choice
  defaultBack: 'flag',
  // the slouch couch: hang out on voice and watch without playing (slouch-couch.js; on:false = gone)
  couch: { on: true },
  // video faces: a guy's camera in his circle at the table (table-cams.js, through Cloudflare; on:false = gone, voice is separate)
  video: { on: true },
};

// The Stoop (/stoop/; owner, Dec 2026; working name): the college house with the old furniture dragged out on the lawn. Sit down, hang out on voice / video, put a game on.
export const STOOP = {
  on: true,
  name: 'The Stoop',
  video: true,                      // cameras over the faces, the same as the card tables' (table-cams.js); false = voice only
  // the games the TV gets (ESPN's public scoreboard, read by each guy's own browser: src/lib/game-tracker.js). `all` = how to ask for every team.
  leagues: [
    { key: 'cfb', name: 'College football', short: 'College FB', path: 'football/college-football', all: 'groups=80&limit=300' },
    { key: 'nfl', name: 'NFL', path: 'football/nfl' },
    { key: 'cbb', name: 'College hoops', path: 'basketball/mens-college-basketball', all: 'groups=50&limit=400' },
    { key: 'nba', name: 'NBA', path: 'basketball/nba' },
    { key: 'nhl', name: 'NHL', path: 'hockey/nhl' },
    { key: 'mlb', name: 'MLB', path: 'baseball/mlb' },
  ],
  champChair: true,                 // the pink recliner is only for the reigning champion, his trophy next to it; false = anybody's chair, no trophy
  liveS: 20,                        // seconds between looks at the score while the game is on
  newYear: { on: true, hours: 12, fireworks: { show: 180, hours: 1, replay: 35, button: 72 } },  // December 31: the TV counts down to midnight Eastern while no game is on, then says Happy New Year for this many hours; fireworks over the yard at midnight (the big show in seconds, then one now and then for an hour; a button replays a short one for 72 hours; null = none)
  night: { on: true, lat: 40.79, lon: -77.86 },   // the yard goes dark at sunset; the sun is the old house's (State College, PA), the same for everybody
};

// RPO, the run or pass game (/rpo/; owner, Dec 2026): a real NFL game play by play, call run or pass before the snap.
// The games are in scripts/run-or-pass-games.json (weekly = the Games of the Week in order, one each Tuesday from `first`).
export const RUN_OR_PASS = {
  on: true,
  name: 'RPO',                      // owner, Dec 2026 (run-pass option)
  first: '2026-12-29',              // the first Game of the Week's Tuesday (changes 6:30 AM Eastern)
  seasons: [{ name: '2026 season', from: '2026-12-29' }],   // standings start over at each `from` (a Tuesday)
  drive: { T: 3, F: 5, N: 2 },      // points for saying how a drive ends: touchdown, field goal (the rarest), no points
  hot: 3,                           // right calls in a row to be on a roll
  rollMax: 10,                      // most points a roll can add in one game
  freeMin: 3,                       // old games before you're ranked, in 5 Drives and in Full Game
  perfect: { on: true, name: 'Perfect 10' },      // one random 10-play touchdown drive, every call right (owner, Dec 2026)
  long: { f: ['About 130 plays', '25 minutes'], d: ['About 33 plays', '7 minutes'], p: ['10 plays', '2 minutes'] },   // under each tab, so you know what you're getting into (owner, Dec 2026)
  music: { on: true, tunes: { f: 'chalk', d: 'kickoff', p: 'drill' }, vol: 0.16 },   // while a game is played: Full Game, 5 Drives, Perfect 10 (src/lib/run-or-pass-music.js)
};

// Alma Mater (/alma-mater/; owner, Dec 2026): ten NFL players, say what college each one went to.
// The players are picked by scripts/alma-mater.py (src/data/alma-mater.json: players, schools, the weekly lists).
export const ALMA_MATER = {
  on: true,
  name: 'Alma Mater',
  first: '2026-12-29',              // the first weekly ten's Tuesday (changes 6:30 AM Eastern)
  seasons: [{ name: '2026 season', from: '2026-12-29' }],   // standings start over at each `from` (a Tuesday)
  named: 2,                         // points for typing or saying the school
  choice: 1,                        // points for getting it from four choices
  freeMin: 3,                       // random rounds before you're ranked
};

// The boombox in the yard (src/lib/yard-radio.js): free internet radio, sound only (owner, Dec 2026: late 90s / early 2000s, no video, nothing to upload).
// url = the station's sound, next = where to go if it's off the air, now = its "what's playing" page (none = read from the sound itself), by + site = who runs it.
// 181.FM offers these addresses for putting a station on your own page (its Embed page). A new station: it has to be https and play in a browser.
export const YARD_RADIO = {
  on: true,
  stations: [
    { key: 'alt', name: 'Alt rock', about: '90s and 2000s', url: 'https://r.bgp.rodeo/listen/static/radio.mp3', now: 'https://r.bgp.rodeo/api/nowplaying/static', next: 'https://listen.181fm.com/181-90salt_128k.mp3', by: 'Static', site: 'https://r.bgp.rodeo/public/static' },
    { key: 'pop80', name: '80s pop', about: 'The big hits', url: 'https://listen.181fm.com/181-awesome80s_128k.mp3', next: 'https://listen.181fm.com/181-lite80s_128k.mp3', by: '181.FM', site: 'https://www.181.fm/' },
    { key: 'alt90', name: '90s alt', about: 'Grunge and one-hit wonders', url: 'https://listen.181fm.com/181-90salt_128k.mp3', by: '181.FM', site: 'https://www.181.fm/' },
    { key: 'hits', name: '90s hits', about: 'Pop and pop rock', url: 'https://listen.181fm.com/181-star90s_128k.mp3', by: '181.FM', site: 'https://www.181.fm/' },
    { key: 'country', name: 'Country', about: '90s and 2000s', url: 'https://countrymusic.stream.laut.fm/countrymusic', now: 'https://api.laut.fm/station/countrymusic/current_song', next: 'https://listen.181fm.com/181-90scountry_128k.mp3', by: 'laut.fm', site: 'https://laut.fm/countrymusic' },
    { key: 'rap', name: 'Rap + R&B', about: 'Late 90s, early 2000s', url: 'https://og90s.stream.laut.fm/og90s', now: 'https://api.laut.fm/station/og90s/current_song', next: 'https://listen.181fm.com/181-oldschool_128k.mp3', by: 'laut.fm', site: 'https://laut.fm/og90s' },
  ],
};

// Washers (/washers/; owner, Dec 2026): flick washers at the box in the front yard. Boxes + can as the guys had them: one navy, one white, a silver Folgers can.
export const WASHERS = {
  on: true,
  name: 'Washers',
  call: true,                       // voice + video in online matches, the Stoop's own call (washers-call.js); false = avatars only
  solo: 10,                         // washers in a solo game (washer_solo() in migration 100 wants the same number)
  target: 21,                       // a match; overtime = first to 7 (OT in washers-core.js, washer_state() in migration 102)
  levels: { Easy: [0.3, 0.14], Good: [0.17, 0.08], Tough: [0.1, 0.05] },   // the computer: how far off his tosses are (speed, aim). About 5, 10 and 16 points per ten washers
  days: 7,                          // no toss for this long = forfeit
  // what the guy standing by the box says (the other man in a match, somebody from the league when you're alone)
};
// Pennsylvania Pizza Party (/playroom/pizza/; owner, Jan 2027; his daughter Izzy's name for it): the kids' pizza game in the Playroom. on:false = gone.
// What's in the kitchen + what each guy likes: src/data/pizza.js.
export const PIZZA = {
  on: true,
  name: 'Pennsylvania Pizza Party',
  golden: 5,                        // seconds in the oven until it's just right; it stays that way for about 4.5, then it burns
  keep: 12,                         // finished pizzas kept on the device, per kid
};
// Beer pong (/pong/; owner, Dec 2026): the guys' own table, lit up in the front yard at night. In the Stoop's world, but no table in the yard itself. on:false = gone.
export const PONG = {
  on: true,
  name: 'Beer Pong',
  call: true,                                           // voice + video in online matches, the Stoop's own call (washers-call.js); false = avatars only
  cups: 6, racks: [6, 10],
  levels: { Easy: 0.2, Good: 0.13, Tough: 0.085 },      // the computer: how far off it throws, in feet
  drunk: { full: 24, wear: 8 },                         // this many cups made on you = as wobbly as it gets; one wears off every 8 minutes (it carries into the next game)
  days: 7,                                              // no throw for this long = forfeit
};

// The Playroom (/playroom/; owner, Jan 2027): things for the members' kids. No log in, no chat; everything is kept on the kid's own device.
// `things` = the doors on its front page, in order. A door opens by itself once src/pages/playroom/<slug>.astro exists; until then it says Coming soon.
// Its picture = src/components/playroom-art/<slug>.svg (or .webp).
export const PLAYROOM = {
  on: true,
  name: 'Playroom',
  things: [
    { slug: 'shelf', name: 'Trophy Shelf', blurb: 'Build your own shelf with trophies, toys and more.' },
    { slug: 'connect-4', name: 'Connect 4', blurb: 'Get four in a row before they do.' },
    { slug: 'draw', name: 'Drawing', blurb: 'Make a picture.' },
    { slug: 'pizza', name: 'Pizza Party', blurb: 'Make a pizza and feed it to the guys.' },
  ],
  // the play shelf's tray = the guys' kit without these (440-data shelf-kit/kit.json): whole `subs`, single pieces (`hide`), or a sub with `only` these.
  // A new piece shows up for the kids by itself, so check new ones against this list.
  shelf: {
    subs: ['bottles', 'beer'],
    only: { fridge: ['drink-kraft', 'drink-sierra-mist', 'drink-diet-coke', 'drink-coke', 'drink-coke-zero', 'drink-fresca'] },
    hide: ['hot-sauce', 'five-hour-energy', 'ripped-fuel', 'bleach', 'spark-cups', 'spark-battery', 'spark-can', 'bong', 'hat-maga', 'ammo-box', 'bb-gun',
      'poster-deer-hunter', 'wordle-board', 'dk-trophy', 'squid-belt', 'rival-dope', 'rival-hate', 'plate'],
  },
};
