#!/usr/bin/env python3
"""Alma Mater (/alma-mater/): picks the players and writes src/data/alma-mater.json.

  python3 scripts/alma-mater.py [folder to keep the downloads in] [path to 440-data/docs]

Everything comes from nflverse (needs pandas): colleges (every school he attended, the last one first), seasons, teams, numbers.
Who gets in = how well known he is (`fame`): big fantasy seasons, Pro Bowls, and how often this league drafted him; the further
back he played, the better known he has to be (ERAS). A re-run keeps the weekly lists already written (never change a week that
has been played) and only adds weeks at the end.
"""
import importlib.util, json, os, random, re, sys, urllib.request
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'src', 'data', 'alma-mater.json')
TMP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/nv'
DATA = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', '440-data', 'docs')
NV = 'https://github.com/nflverse/nflverse-data/releases/download/'
FIRST, NOW = 1999, 2026                 # seasons read
WEEKS = 26                              # weekly lists to have ready
# last season played -> how much fame he needs
ERAS = [(2005, 9.5), (2010, 6.3), (2015, 4.4), (2020, 3.1), (2024, 2.3), (NOW, 1)]
STARTERS = {'QB': 12, 'RB': 24, 'WR': 30, 'TE': 10}

# the way people say it; anything not here keeps nflverse's name
NAMES = {
    'Mississippi': 'Ole Miss', 'N.C. State': 'NC State', 'North Carolina State': 'NC State', 'Connecticut': 'UConn',
    'University of South Florida': 'South Florida', 'Southern Mississippi': 'Southern Miss', 'Texas-El Paso': 'UTEP',
    'Texas-San Antonio': 'UTSA', 'Louisiana-Lafayette': 'Louisiana', 'Louisiana-Monroe': 'UL Monroe', 'Texas Christian': 'TCU',
    'Brigham Young': 'BYU', 'Louisiana State': 'LSU', 'Southern California': 'USC', 'Central Florida': 'UCF',
    'Alabama-Birmingham': 'UAB', 'Nevada-Las Vegas': 'UNLV', 'Miami (Fla.)': 'Miami', 'UMass Amherst': 'UMass',
    'Massachusetts': 'UMass', 'California': 'Cal', "Hawai'i": 'Hawaii', 'Northwestern State (LA)': 'Northwestern State',
    'Tennessee-Chattanooga': 'Chattanooga', 'Tennessee-Martin': 'UT Martin', 'Texas State-San Marcos': 'Texas State',
    'Jackson State University': 'Jackson State', 'University of Arkansas at Pine Bluff': 'Arkansas-Pine Bluff',
    'Bethune-Cookman College': 'Bethune-Cookman', 'Cal Poly (San Luis Obispo)': 'Cal Poly', 'California (PA)': 'California (Pa.)',
    'NW Missouri State University': 'Northwest Missouri State', 'Grand Valley': 'Grand Valley State', 'Towson State': 'Towson',
    'Indiana PA,  University of': 'Indiana (Pa.)', 'Texas A&M University-Kingsville': 'Texas A&M-Kingsville',
    'Stephen F. Austin State': 'Stephen F. Austin', 'Troy State': 'Troy', 'West Texas State': 'West Texas A&M',
    'Middle Tennessee State': 'Middle Tennessee', 'Lehigh University': 'Lehigh', 'Mount Union College': 'Mount Union',
    'Southwest Missouri State': 'Missouri State', 'Tennessee Technological Univ': 'Tennessee Tech',
    'Northeastern University, Mass': 'Northeastern', 'Winston Salem State University': 'Winston-Salem State',
    'Delta State University': 'Delta State', 'Tuskegee University': 'Tuskegee', 'Bucknell University': 'Bucknell',
    'Lafayette College': 'Lafayette', 'University of West Florida': 'West Florida', 'Campbell University': 'Campbell',
    'Pittsburgh': 'Pitt', 'Penn': 'Penn (Pennsylvania)', 'Nebraska-Omaha': 'Omaha',
    'Univ of California-San Diego': 'UC San Diego', 'Independence Comm. College': 'Independence CC', 'Fort Valley State College': 'Fort Valley State',
    'Langston University': 'Langston', 'Norwich University': 'Norwich', 'Carson Newman': 'Carson-Newman', 'Southern Utah State': 'Southern Utah',
}
# other ways to type or say it
ALSO = {
    'Ole Miss': 'mississippi', 'NC State': 'north carolina state', 'UConn': 'connecticut|you con', 'UCF': 'central florida', 'Cal': 'california|berkeley',
    'USC': 'southern california|southern cal|trojans', 'LSU': 'louisiana state', 'TCU': 'texas christian', 'BYU': 'brigham young',
    'SMU': 'southern methodist', 'UTEP': 'texas el paso', 'UTSA': 'texas san antonio', 'UAB': 'alabama birmingham',
    'UNLV': 'nevada las vegas', 'Miami': 'miami florida|the u', 'UMass': 'massachusetts', 'Louisiana': 'louisiana lafayette|ragin cajuns',
    'UL Monroe': 'louisiana monroe', 'UCLA': 'california los angeles', 'Pitt': 'pittsburgh', 'South Florida': 'usf', 'Miami (Ohio)': 'miami of ohio',
    'Texas A&M': 'texas a m|texas am', 'Army': 'west point', 'Appalachian State': 'app state', 'Southern Miss': 'southern mississippi', 'Virginia Tech': 'vt',
    'Georgia Tech': 'gt', 'Georgia': 'uga', 'Florida': 'uf', 'North Carolina': 'unc', 'Notre Dame': 'nd', 'Texas Tech': 'tt', 'Penn (Pennsylvania)': 'pennsylvania', 'Oklahoma': 'ou', 'Alabama': 'bama', 'Boston College': 'bc',
}
# nflverse leaves a few schools out
EXTRA = {'Justin Fields': ['Georgia']}
_rpo = importlib.util.spec_from_file_location('rpo', os.path.join(HERE, 'run-or-pass-games.py'))
_m = importlib.util.module_from_spec(_rpo); _rpo.loader.exec_module(_m)
TEAMS = {k: [v[0], v[1], v[2]] for k, v in _m.TEAMS.items()}        # name, jersey color, number trim: the RPO field's colors
TEAMS['WAS'][0] = 'Washington'                                       # three names since 1999
SKIP = {'Miles Killebrew'}                                          # Pro Bowls for special teams only
MOVED = {'OAK': 'LV', 'SD': 'LAC', 'STL': 'LA', 'LAR': 'LA', 'JAC': 'JAX', 'ARZ': 'ARI', 'BLT': 'BAL', 'CLV': 'CLE', 'HST': 'HOU', 'SL': 'LA'}
POS = {'DE': 'DL', 'DT': 'DL', 'NT': 'DL', 'EDGE': 'EDGE', 'OLB': 'LB', 'ILB': 'LB', 'MLB': 'LB', 'LB': 'LB', 'CB': 'CB', 'DB': 'DB', 'S': 'S', 'FS': 'S', 'SS': 'S', 'SAF': 'S'}


def get(path, name):
    f = os.path.join(TMP, name)
    if not os.path.exists(f):
        os.makedirs(TMP, exist_ok=True)
        urllib.request.urlretrieve(NV + path, f)
    return pd.read_csv(f, low_memory=False)


plain = lambda n: re.sub(r'[^a-z ]', '', re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?', '', str(n).lower())).strip()
school = lambda s: NAMES.get(s.strip(), re.sub(r'\s+', ' ', s.strip()))
team = lambda t: MOVED.get(t, t)

P = get('players/players.csv', 'players.csv').dropna(subset=['gsis_id'])
D = get('draft_picks/draft_picks.csv', 'draft_picks.csv').dropna(subset=['gsis_id']).set_index('gsis_id')
S = pd.concat([get(f'stats_player/stats_player_reg_{y}.csv', f's{y}.csv') for y in range(FIRST, NOW + 1)])
R = pd.concat([get(f'rosters/roster_{y}.csv', f'r{y}.csv')[['season', 'team', 'gsis_id', 'jersey_number']] for y in range(FIRST, NOW + 1)])
S = S[['player_id', 'season', 'position', 'recent_team', 'games', 'fantasy_points', 'fantasy_points_ppr']].copy()
S['position'] = S.position.replace('FB', 'RB')      # fullbacks count only if they scored like a back
S['team'] = S.recent_team.map(team)
R['team'] = R.team.map(team)
S['half'] = (S.fantasy_points + S.fantasy_points_ppr) / 2
S['rank'] = S.groupby(['season', 'position']).half.rank(ascending=False, method='first')
mine = {}
for s in json.load(open(os.path.join(DATA, 'history', 'drafts.json')))['seasons']:
    for k in s['picks']:
        mine[(plain(k['player']), k['pos'])] = mine.get((plain(k['player']), k['pos']), 0) + 1

juco = re.compile(r'\b(CC|JC|Junior|Community|Comm\.|Military Junior)\b|College \(SF\)|^(Butte|Blinn|Snow|El Camino|Navarro|Mt\. San|Pearl River|Georgia Military|Cerritos|Bakersfield|Fresno City|Long Beach City|Ricks|Kilgore|Grossmont|West Los Angeles|Palomar|College of the|Northeast Oklahoma$|Arizona Western|Eastern Arizona|Chaffey|Chabot|Diablo|De Anza|American River|Pierce|Sacramento City|Santa Monica|Orange Coast|College of DuPage|Dixie|Middle Georgia)')
stats, nums = dict(tuple(S.groupby('player_id'))), dict(tuple(R.dropna(subset=['jersey_number']).groupby('gsis_id')))
pool = []
for p in P.itertuples():
    if not isinstance(p.college_name, str) or p.gsis_id not in stats or not p.last_season >= 2004 or not p.rookie_season >= 1993:
        continue
    if p.display_name in SKIP: continue
    st, pos = stats[p.gsis_id], p.position
    if pos == 'FB': pos = 'RB'
    d = D.loc[p.gsis_id] if p.gsis_id in D.index else None
    if d is not None and getattr(d, 'ndim', 1) == 2: d = d.iloc[0]
    num = lambda k: 0 if d is None or pd.isna(d[k]) else float(d[k])
    bowls, pick = num('probowls'), num('pick') or 300
    if pos in STARTERS:
        good = int((st['rank'] <= STARTERS[pos]).sum())
        if not good and p.rookie_season < NOW - 1: continue      # no blocking backs or special teamers
        best = int((st['rank'] <= STARTERS[pos] / 3).sum())
        fame = good + best * .7 + min(mine.get((plain(p.display_name), pos), 0), 8) * .45 + bowls * .5
        if p.rookie_season >= NOW - 1 and pick <= 40: fame += 2.4          # this year's and last year's big rookies
        elif pick <= 5: fame += 1.5
        elif pick <= 32: fame += .6
    else:
        pos = POS.get(pos)
        if not pos: continue
        fame = bowls * 1.05 + num('allpro') * .9 + (1 if pick <= 5 else 0) - 1.2
    need = next(n for y, n in ERAS if p.last_season <= y)
    if fame < need: continue
    by = st.groupby('team').games.sum()
    seen = list(dict.fromkeys(st.sort_values('season').team))
    main = p.latest_team if p.last_season >= NOW - 1 and team(p.latest_team) in by.index else by.idxmax()
    main = team(main)
    no = nums.get(p.gsis_id)
    no = no[no.team == main].jersey_number if no is not None else []
    all_ = list(dict.fromkeys([school(x) for x in p.college_name.split(';')] + EXTRA.get(p.display_name, [])))
    if juco.search(all_[0]): continue
    pool.append(dict(i=p.gsis_id[3:], n=p.display_name, p=pos, t=main, a=[t for t in seen if t != main][:3], y=[int(p.rookie_season), int(p.last_season)],
                     no=int(no.mode().iloc[-1]) if len(no) else None, s=all_, f=round(fame - need, 2)))

# three levels, a third each: how far past the bar he is (a defender is never an easy one: this is a fantasy league)
pool.sort(key=lambda x: (-x['f'] if x['p'] in STARTERS else 4 - x['f'] / 2))
for k, x in enumerate(pool): x['d'] = max(1 + (3 * k) // len(pool), 1 if x['p'] in STARTERS else 2)

# the schools you can type: every one with 8+ players, plus any a player in the game went to; most NFL players first
C = P[P.last_season >= FIRST][['college_name', 'college_conference']].dropna(subset=['college_name'])
count, conf = {}, {}
for c, f in C.itertuples(index=False):
    L = [school(x) for x in c.split(';')]
    for x in L: count[x] = count.get(x, 0) + 1
    if isinstance(f, str): conf.setdefault(L[0], []).append(f)
need = {s for x in pool for s in x['s']}
main = {x['s'][0] for x in pool}
names = sorted((s for s in set(count) | need if s in need or (count[s] >= 8 and not juco.search(s))), key=lambda s: (-count.get(s, 0), s))
idx = {s: k for k, s in enumerate(names)}
top = lambda s: max(set(conf[s]), key=conf[s].count) if s in conf else ''
confs = sorted({top(s) for s in names})
schools = [[s, confs.index(top(s)), ALSO.get(s, ''), 0 if juco.search(s) else 1] for s in names]
for x in pool: x['s'] = [idx[s] for s in x['s']]

# the weekly lists: 3 easy, 4 in the middle, 3 hard, in that order; nobody twice
old = json.load(open(OUT)) if os.path.exists(OUT) else {}
weekly, have = old.get('weekly', []), {x['i'] for x in pool}
for x in old.get('players', []):        # someone in a week's list stays, even if he'd miss the cut now
    if x['i'] not in have and any(x['i'] in w for w in weekly):
        x['s'] = [idx[old['schools'][s][0]] for s in x['s'] if old['schools'][s][0] in idx]
        if x['s']: pool.append(x)
used, rnd = {i for w in weekly for i in w}, random.Random(440 + len(weekly))
left = {d: [x for x in pool if x['d'] == d and x['i'] not in used] for d in (1, 2, 3)}
for d in left: left[d].sort(key=lambda x: x['i']); rnd.shuffle(left[d])
while len(weekly) < WEEKS and all(len(left[d]) >= 4 for d in left):
    w = []
    for d, n in ((1, 3), (2, 4), (3, 3)):
        for _ in range(n):              # never the same school twice in a week
            taken = {next(p for p in pool if p['i'] == i)['s'][0] for i in w}
            k = next((k for k, x in enumerate(left[d]) if x['s'][0] not in taken), 0)
            w.append(left[d].pop(k)['i'])
    weekly.append(w)

for x in pool:
    x.pop('f', None)
    if not x['a']: x.pop('a', None)
pool.sort(key=lambda x: x['n'])
with open(OUT, 'w') as f:
    f.write('{"teams":' + json.dumps(TEAMS) + ',\n"schools":' + json.dumps(schools, ensure_ascii=False, separators=(',', ':')) + ',\n"weekly":' + json.dumps(weekly, separators=(',', ':'))
            + ',\n"players":[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in pool) + '\n]}\n')
print(len(pool), 'players,', len(schools), 'schools,', len(weekly), 'weeks')
