#!/usr/bin/env python3
"""RPO, the run or pass game (/rpo/): turns real NFL play-by-play into the files the page plays.

Run by hand, only when a game is added (needs pandas):
    python3 scripts/run-or-pass-games.py [game_id ...]      # no ids = every game in run-or-pass-games.json

In:  scripts/run-or-pass-games.json (weekly = the Games of the Week in order, free = the Free Play list; ids are nflverse game ids)
     nflverse play-by-play (github.com/nflverse/nflverse-data, CC-BY 4.0), kept in the RP_CACHE folder (default /tmp/pbp)
Out: public/run-or-pass/<id>.json       one game: teams, score, every play in order, the five drives picked for Drives
     src/data/run-or-pass-games.json    the list the page is built from (names, no scores)
     public/run-or-pass/key.json        the answer key every score is worked out from (src/lib/run-or-pass-score.js)

Perfect 10 (one 10-play touchdown drive on its own), run by hand to add more of them:
    python3 scripts/run-or-pass-games.py drives [how many in all]
Out: public/run-or-pass/drives/<game id>_<drive>.json + drives.json (names + answer key). Drives already there are kept, since people
have played them. They come from games that aren't in run-or-pass-games.json, so a drive never gives away a Game of the Week.

What's a call: every run or pass, two-point tries included. Sacks and scrambles are passes (the play that was called).
Penalties that wipe the play out, kneel-downs, spikes, kicks, bad snaps and fakes are shown but not called.
"""
import json, os, random, re, sys, urllib.request
from concurrent.futures import ProcessPoolExecutor
from itertools import combinations
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
CACHE = os.environ.get('RP_CACHE', '/tmp/pbp')
OUT = os.path.join(ROOT, 'public', 'run-or-pass'); INDEX = os.path.join(ROOT, 'src', 'data', 'run-or-pass-games.json')
URL = 'https://github.com/nflverse/nflverse-data/releases/download/'

# name, end zone color, second color (used when the two teams would look alike). White letters sit on them.
TEAMS = {
    'ARI': ('Cardinals', '#97233f', '#333333'), 'ATL': ('Falcons', '#a71930', '#333333'), 'BAL': ('Ravens', '#3b2a7a', '#333333'),
    'BUF': ('Bills', '#00338d', '#c60c30'), 'CAR': ('Panthers', '#0077b0', '#333333'), 'CHI': ('Bears', '#16284a', '#c83803'),
    'CIN': ('Bengals', '#d9440f', '#333333'), 'CLE': ('Browns', '#5b2f0e', '#d9440f'), 'DAL': ('Cowboys', '#0b2c5c', '#6b7f8f'),
    'DEN': ('Broncos', '#d9501e', '#0a2343'), 'DET': ('Lions', '#0076b6', '#6f6f6c'), 'GB': ('Packers', '#22463b', '#8a6a00'),
    'HOU': ('Texans', '#0b2436', '#a71930'), 'IND': ('Colts', '#003a80', '#6f7f8f'), 'JAX': ('Jaguars', '#006778', '#8a6d1f'),
    'KC': ('Chiefs', '#d3172e', '#9a6b00'), 'LA': ('Rams', '#1d4fa3', '#8a6a00'), 'LAC': ('Chargers', '#0077b8', '#8a6a00'),
    'LV': ('Raiders', '#333333', '#6f6f6c'), 'MIA': ('Dolphins', '#007f88', '#d9501e'), 'MIN': ('Vikings', '#4f2683', '#8a6a00'),
    'NE': ('Patriots', '#0f2f5f', '#c60c30'), 'NO': ('Saints', '#8c7440', '#333333'), 'NYG': ('Giants', '#1b3f94', '#a71930'),
    'NYJ': ('Jets', '#125740', '#333333'), 'PHI': ('Eagles', '#00606a', '#333333'), 'PIT': ('Steelers', '#262626', '#8a6a00'),
    'SEA': ('Seahawks', '#1d3f6e', '#4a8a1c'), 'SF': ('49ers', '#aa1111', '#8a6a3a'), 'TB': ('Buccaneers', '#b8141a', '#4d433c'),
    'TEN': ('Titans', '#2f74b5', '#0c2340'), 'WAS': ('Commanders', '#5a1414', '#8a6a00'),
}
ROUND = {'WC': 'Wild card', 'DIV': 'Divisional playoff', 'CON': '{} championship'}


def fetch(path, name):
    f = os.path.join(CACHE, name)
    if not os.path.exists(f):
        os.makedirs(CACHE, exist_ok=True); urllib.request.urlretrieve(URL + path, f + '.part'); os.replace(f + '.part', f)
    return f


def rgb(h): return [int(h[i:i + 2], 16) for i in (1, 3, 5)]
def apart(a, b): return sum((x - y) ** 2 for x, y in zip(rgb(a), rgb(b))) ** .5
def nn(s): return re.sub(r'^([A-Za-z]+)\.\s*', r'\1. ', s) if isinstance(s, str) else None


def plays(d, A, H):
    """Every play in order. Away drives right, home drives left; x runs 0-120 with both end zones."""
    fx = lambda t, y: (110 - y) if t == A else (10 + y)
    rows = d.to_dict('records'); its = []; a = h = 0; q = 1

    def nxt(i):
        for r in rows[i + 1:]:
            if r['posteam'] in (A, H) and r['yardline_100'] == r['yardline_100'] and r['play_type'] in ('pass', 'run', 'punt', 'field_goal', 'no_play', 'qb_kneel', 'qb_spike'): return r
            if r['play_type'] == 'kickoff': return None
        return None

    for i, r in enumerate(rows):
        pt = r['play_type']; de = r['desc'] if isinstance(r['desc'], str) else ''
        if r['qtr'] != q: its.append({'k': 'qtr', 'q': int(q)}); q = r['qtr']
        na, nh = int(r['total_away_score'] or 0), int(r['total_home_score'] or 0)
        t = r['posteam']; o = 0 if t == A else 1
        b = {'q': int(r['qtr']), 't': re.sub(r'^0(\d)', r'\1', str(r['time'])), 'o': o, 's': [a, h], 'e': [na, nh], 'v': int(r['fixed_drive']) if r['fixed_drive'] == r['fixed_drive'] else -1}
        n = nxt(i); nx = fx(n['posteam'], n['yardline_100']) if n else None
        if isinstance(pt, str) and t in (A, H):
            yl = r['yardline_100']; x = fx(t, yl) if yl == yl else None
            td = r['td_team'] if r['touchdown'] == 1 else None
            call = 'P' if r['pass'] == 1 else 'R' if r['rush'] == 1 else None
            two = r['two_point_attempt'] == 1
            fake = re.search(r'\((Punt|Field Goal|Kick) formation\)', de)
            if pt in ('pass', 'run') and call and r['aborted_play'] != 1 and not fake:
                b.update(k='call', x=x, d=0 if two else int(r['down']), g=int(r['ydstogo']), gl=int(r['goal_to_go']), c=call, p=None if r['xpass'] != r['xpass'] else round(r['xpass'], 2), y=int(r['yards_gained'] or 0),
                         lo={'left': 1, 'right': -1}.get(r['pass_location'] if call == 'P' and r['qb_scramble'] != 1 else r['run_location'], 0))
                w = 'two' if two else 'sack' if r['sack'] == 1 else 'scr' if r['qb_scramble'] == 1 else 'int' if r['interception'] == 1 else 'inc' if r['incomplete_pass'] == 1 else 'cmp' if call == 'P' else 'run'
                if two: b['ok'] = int(r['two_point_conv_result'] == 'success')
                b['w'] = w; b['qb'] = nn(r['passer_player_name']) or nn(r['rusher_player_name']); b['by'] = nn(r['rusher_player_name']) if w in ('run', 'scr') else nn(r['receiver_player_name'])
                if w == 'int': b['by'] = nn(r['interception_player_name']); b['air'] = int(r['air_yards']) if r['air_yards'] == r['air_yards'] else 5
                if td: b['td'] = 1 if td == t else -1
                if r['fumble_lost'] == 1 and w != 'int': b['fl'] = 1
                if nx is not None: b['nx'] = nx
                its.append(b)
            elif pt in ('punt', 'field_goal', 'extra_point', 'kickoff', 'qb_kneel', 'qb_spike') or call and pt in ('pass', 'run') or (pt == 'no_play' and 'PENALTY' in de):
                k = {'punt': 'punt', 'field_goal': 'fg', 'extra_point': 'xp', 'kickoff': 'ko', 'qb_kneel': 'kneel', 'qb_spike': 'spike', 'no_play': 'flag'}.get(pt, 'odd')
                b.update(k=k, x=x)
                if k == 'ko': b['x'] = 45 if r['defteam'] == A else 75
                if k in ('fg', 'xp'): b['ok'] = int((r['field_goal_result'] if k == 'fg' else r['extra_point_result']) in ('made', 'good')); b['yd'] = int(yl + 18) if k == 'fg' else 0
                if k == 'xp': b['x'] = fx(t, 15)
                if k == 'flag': b['on'] = 0 if r['penalty_team'] == A else 1; b['pn'] = r['penalty_type'] if isinstance(r['penalty_type'], str) else 'Penalty'; b['pc'] = call
                if td: b['td'] = 0 if td == A else 1
                if nx is not None: b['nx'] = nx
                its.append(b)
        a, h = na, nh
    assert (a, h) == (int(rows[-1]['away_score']), int(rows[-1]['home_score'])), (rows[-1]['game_id'], a, h)
    return its, rows, [a, h]


def drives(cs, rows):
    """Five drives, about 30 calls: the ones that moved the game most, always the last real one. Kept to a fair mix (62% passes at
    most, both teams, both halves, one or two touchdowns, two or more that came up empty) so calling pass every time doesn't pay."""
    N, W, P, half, team = {}, {}, {}, {}, {}
    for c in cs:
        v = c['v']; N[v] = N.get(v, 0) + 1; P[v] = P.get(v, 0) + (c['c'] == 'P'); half[v] = c['q'] <= 2; team[v] = c['o']
    res = {}
    for r in rows:
        v = r['fixed_drive']
        if v != v: continue
        res[int(v)] = r['fixed_drive_result']
        if int(v) in N and r['wpa'] == r['wpa']: W[int(v)] = W.get(int(v), 0) + abs(r['wpa'])
    ok = [v for v in N if 3 <= N[v] <= 14]; last = max(v for v in ok if W.get(v, 0) > .05)
    for k, lo, hi, share, short in ((5, 27, 34, .62, 1), (5, 24, 38, .64, 2), (5, 22, 42, .68, 3)):
        best = (-1,)
        for o in combinations([v for v in ok if v != last], k - 1):
            p = o + (last,); n = sum(N[v] for v in p); tds = sum(res[v] == 'Touchdown' for v in p); dry = sum(res[v] not in ('Touchdown', 'Field goal') for v in p)
            if lo <= n <= hi and sum(P[v] for v in p) / n <= share and any(half[v] for v in p) and {team[v] for v in p} == {0, 1} and 1 <= tds <= 2 + (short > 2) and dry >= 3 - max(1, short - 1) and sum(N[v] < 4 for v in p) <= short:
                best = max(best, (sum(W.get(v, 0) for v in p), p))
        if len(best) > 1:
            pick = sorted(best[1]); return pick, [str(res[v]) for v in pick]
    raise SystemExit('no five drives fit')


def one(gid):
    d = pd.read_csv(fetch(f'pbp/play_by_play_{gid[:4]}.csv.gz', f'p{gid[:4]}.csv.gz'), low_memory=False)
    d = d[d.game_id == gid].sort_values('order_sequence').reset_index(drop=True)
    A, H = d.away_team[0], d.home_team[0]
    its, rows, final = plays(d, A, H); cs = [i for i in its if i['k'] == 'call']
    try: dr, dw = drives(cs, rows)
    except SystemExit as e: raise RuntimeError(f'{gid}: {e}')
    ca, ch = colors(A, H)
    return gid, {'id': gid, 'tm': [{'a': A, 'n': TEAMS[A][0], 'c': ca}, {'a': H, 'n': TEAMS[H][0], 'c': ch}], 'f': final, 'dr': dr, 'dw': dw, 'its': its}


def titles(gid, r, A, H):
    """What a game is called on the page: Super Bowls by number, the rest by teams and week."""
    kind, year = r['game_type'], int(gid[:4])
    if kind == 'SB': return f'Super Bowl {year - 1965}', f"{A['n']} vs {H['n']}, {year} season"
    conf = 'AFC' if A['a'] in 'BAL BUF CIN CLE DEN HOU IND JAX KC LAC LV MIA NE NYJ PIT TEN'.split() else 'NFC'
    return f"{A['n']} at {H['n']}", (ROUND[kind].format(conf) if kind in ROUND else f"Week {int(r['week'])}") + f', {year} season'


def colors(A, H):
    ca, ch = TEAMS[A][1], TEAMS[H][1]
    return (max(TEAMS[A][1:], key=lambda c: apart(c, ch)) if apart(ca, ch) < 75 else ca), ch


def letters(cs):
    """The answer key, one letter per call: c the play, m what the computer says, d the down (0 = two-point try), s a surprise."""
    p = [.74 if c['p'] is None else c['p'] for c in cs]
    return {'c': ''.join(c['c'] for c in cs), 'm': ''.join('P' if x > .5 else 'R' for x in p), 'd': ''.join(str(c['d'] if c['d'] < 4 else 0) for c in cs),
            's': ''.join('1' if (x if c['c'] == 'P' else 1 - x) < 1 / 3 else '0' for x, c in zip(p, cs))}


# ---------- Perfect 10 ----------
DRIVES = os.path.join(OUT, 'drives'); SEASONS = range(2001, 2026)      # pass odds start in 2001


def ten(its):
    """A drive of exactly 10 calls where the 10th is the offense's touchdown, cut off right there; None if it isn't one. A drive with a
    kneel-down, spike or busted play is out."""
    cs = [i for i in its if i['k'] == 'call' and i['d']]
    if len(cs) != 10 or cs[-1].get('td') != 1 or not cs[-1]['by'] or cs[-1].get('fl') or len({c['o'] for c in cs}) > 1: return None
    its = its[:its.index(cs[-1]) + 1]
    return None if {i['k'] for i in its} & {'odd', 'kneel', 'spike', 'punt', 'fg'} else its


def fair(its):
    """Playable: 3 runs and 3 passes at least, so one button never gets there, and two surprises at most, so knowing football can."""
    cs = [i for i in its if i['k'] == 'call']; runs = sum(c['c'] == 'R' for c in cs)
    return 3 <= runs <= 7 and all(c['p'] is not None for c in cs) and letters(cs)['s'].count('1') <= 2 and sum(i['k'] == 'flag' for i in its) <= 2


def scorers(its, x, rnd):
    """Four names for "who scores?": the scorer and three teammates from that game, two runners and two receivers whatever the play was, so
    the list doesn't give the call away. Returns the names and which one it was (A-D); None when the team didn't use enough players."""
    last = its[-1]; team = x.away_team[0] if last['o'] == 0 else x.home_team[0]; mine = x[x.posteam == team]
    run = mine[(mine.rush == 1) & (mine.qb_scramble != 1)].rusher_player_name.map(nn).value_counts(); rec = mine[mine['pass'] == 1].receiver_player_name.map(nn).value_counts()
    kind = {n: 'R' if run.get(n, 0) > rec.get(n, 0) else 'P' for n in {*run.index, *rec.index}}; kind.setdefault(last['by'], last['c']); got = [last['by']]
    for k, pool in (('R', run), ('P', rec)):
        names = [n for n in pool.index if kind[n] == k and n != last['by']][:4]; want = 2 - (kind[last['by']] == k)
        if len(names) < want: return None
        while want: got.append(names.pop(rnd.choices(range(len(names)), [pool[n] for n in names])[0])); want -= 1      # busier players come up more
    rnd.shuffle(got); return got, 'ABCD'[got.index(last['by'])]


def season_drives(year, want, skip):
    """How many 10-play touchdown drives a season had, and `want` of them to play, one a game, from games that stayed close."""
    d = pd.read_csv(fetch(f'pbp/play_by_play_{year}.csv.gz', f'p{year}.csv.gz'), low_memory=False)
    calls = d[((d['pass'] == 1) | (d.rush == 1)) & (d.play_type.isin(['pass', 'run']))].groupby(['game_id', 'fixed_drive']).size()
    near = {g for g, _ in calls[calls.between(10, 12)].index}; games = {g: x for g, x in d.groupby('game_id') if g in near}      # the only games worth walking through
    ids = sorted(games); random.Random(year).shuffle(ids); out = []; n = 0
    for gid in ids:
        x = games[gid].sort_values('order_sequence').reset_index(drop=True); A, H = x.away_team[0], x.home_team[0]; by = {}
        for i in plays(x, A, H)[0]:
            if i['k'] not in ('ko', 'qtr') and i['v'] >= 0: by.setdefault(i['v'], []).append(i)
        tens = {v: t for v in sorted(by) if (t := ten(by[v]))}; n += len(tens)
        ok = [v for v in tens if fair(tens[v])]
        if len(out) == want or gid in skip or not ok or 'NE' in (A, H) or abs(x.away_score[0] - x.home_score[0]) > 10: continue      # the owner: anything but the Patriots
        rnd = random.Random(gid); v = rnd.choice(ok); who = scorers(tens[v], x, rnd)
        if not who: continue
        ca, ch = colors(A, H)
        out.append(({'id': f'{gid}_{v}', 'tm': [{'a': A, 'n': TEAMS[A][0], 'c': ca}, {'a': H, 'n': TEAMS[H][0], 'c': ch}], 'who': who[0], 'its': tens[v]}, who[1]))
    return n, out


def save(path, g):
    s = json.dumps(g, separators=(',', ':'), default=lambda v: float(v)); assert 'NaN' not in s, path
    open(path, 'w').write(re.sub(r'(\d)\.0(?=[,}\]])', r'\1', s))


def add_drives(total):
    lists = json.load(open(os.path.join(HERE, 'run-or-pass-games.json'))); os.makedirs(DRIVES, exist_ok=True); at = os.path.join(OUT, 'drives.json')
    have = json.load(open(at)) if os.path.exists(at) else {}
    sched = pd.read_csv(fetch('schedules/games.csv', 'games.csv'), low_memory=False).set_index('game_id')
    skip = set(lists['weekly'] + lists['free']) | {i.rsplit('_', 1)[0] for i in have}; need = max(0, total - len(have)); each = -(-need // len(SEASONS))
    with ProcessPoolExecutor() as ex: got = list(ex.map(season_drives, SEASONS, [each] * len(SEASONS), [skip] * len(SEASONS)))
    for g, t in [d for _, ds in got for d in ds][:need]:
        gid = g['id'].rsplit('_', 1)[0]; save(os.path.join(DRIVES, g['id'] + '.json'), g); g = json.load(open(os.path.join(DRIVES, g['id'] + '.json')))
        name, sub = titles(gid, sched.loc[gid], *g['tm']); have[g['id']] = {'name': name, 'sub': sub, 'day': sched.loc[gid]['gameday'], **letters([i for i in g['its'] if i['k'] == 'call']), 't': t}
    json.dump(have, open(at, 'w'), separators=(',', ':')); c = ''.join(k['c'] for k in have.values()); m = ''.join(k['m'] for k in have.values())
    print(f"{len(have)} drives of the {sum(n for n, _ in got)} 10-play touchdown drives since {SEASONS[0]}. {100 * c.count('P') // len(c)}% pass, last play {100 * sum(k['c'][-1] == 'P' for k in have.values()) // len(have)}% pass, "
          f"going by the odds gets {100 * sum(a == b for a, b in zip(c, m)) // len(c)}% right and {sum(k['c'] == k['m'] for k in have.values())} perfect")


def main(only):
    lists = json.load(open(os.path.join(HERE, 'run-or-pass-games.json')))
    sched = pd.read_csv(fetch('schedules/games.csv', 'games.csv'), low_memory=False).set_index('game_id')
    ids = lists['weekly'] + lists['free']; os.makedirs(OUT, exist_ok=True)
    todo = [i for i in ids if not only or i in only]
    with ProcessPoolExecutor() as ex:
        for gid, g in ex.map(one, todo):
            save(os.path.join(OUT, gid + '.json'), g)
    index, key = [], {}
    for gid in ids:
        g = json.load(open(os.path.join(OUT, gid + '.json'))); r = sched.loc[gid]; kind = r['game_type']
        cs = [i for i in g['its'] if i['k'] == 'call']; A, H = g['tm']
        name, sub = titles(gid, r, A, H)
        index.append({'id': gid, 'name': name, 'sub': sub, 'day': r['gameday'], 'kind': 'sb' if kind == 'SB' else 'po' if kind in ROUND else 'reg', 'tm': [[t['n'], t['c']] for t in g['tm']],
                      'n': len(cs), 'nd': sum(c['v'] in g['dr'] for c in cs)})
        # letters() + v which picked drive
        late = lambda c: c['q'] > 4 or c['q'] == 4 and int(c['t'].split(':')[0]) < 5
        key[gid] = {**letters(cs), 'v': ''.join(str(g['dr'].index(c['v'])) if c['v'] in g['dr'] else '.' for c in cs),
                    'h': next((i for i, c in enumerate(cs) if c['q'] >= 3), len(cs)), 'l': next((i for i, c in enumerate(cs) if late(c)), len(cs)),
                    'w': ''.join({'Touchdown': 'T', 'Field goal': 'F'}.get(w, 'N') for w in g['dw']),
                    'g': ''.join('T' if (c['x'] - 10 if c['o'] else 110 - c['x']) < 45 else 'N' for c in (next(c for c in cs if c['v'] == v) for v in g['dr']))}
        dn = [c for c in cs if c['v'] in g['dr']]
        print(f"{gid:16} {name[:26]:26} {len(dn):3} calls {100 * sum(c['c'] == 'P' for c in dn) // len(dn)}% pass  {key[gid]['w']}  all {len(cs)}, last5 {len(cs) - key[gid]['l']}, no odds {sum(c['p'] is None for c in cs)}")
    json.dump({'weekly': lists['weekly'], 'games': index}, open(INDEX, 'w'), separators=(',', ':')); json.dump(key, open(os.path.join(OUT, 'key.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__':
    if sys.argv[1:2] == ['drives']: add_drives(int(sys.argv[2]) if len(sys.argv) > 2 else 500)
    else: main(sys.argv[1:])
