#!/usr/bin/env python3
# The Stoop after dark (owner, Dec 2026: "night mode when it's after sunset", string lights "lighting the yard up"). Takes the day picture
# (src/components/stoop-art/house.webp, from stoop-house.cjs) and writes house-night.webp + bulbs.json (the few bulbs that flicker, drawn live by the page).
# Everything is relit: a blue night, then warm light from every bulb, the lit windows and the moon in the sky.
# Run it again after stoop-house.cjs:  python3 scripts/stoop-night.py      (needs Pillow + numpy)
import json, math, os, random
import numpy as np
from PIL import Image, ImageDraw
A = os.path.join(os.path.dirname(__file__), '..', 'src/components/stoop-art/')
day = np.asarray(Image.open(A + 'house.webp').convert('RGB')).astype(np.float32) / 255
H, W = day.shape[:2]
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
R, G, B = day[..., 0], day[..., 1], day[..., 2]
rnd = random.Random(440)
soft = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)

# ---- the strings: [from, to, sag, bulbs]. Tree to gable to gable to tree up high; the lower one runs along the gutters, a little crooked, and ends up on the basketball hoop
STR = [((92, 178), (557, 226), 120, 13), ((557, 226), (1157, 92), 150, 17), ((1157, 92), (1552, 236), 105, 11), ((1552, 236), (2028, 172), 95, 13),
       ((250, 338), (455, 420), 34, 6), ((455, 420), (735, 436), 58, 8), ((735, 436), (906, 392), 42, 5), ((1345, 420), (1648, 404), 20, 9), ((1648, 408), (1742, 372), 26, 3)]
COL = [(255, 208, 110), (237, 64, 46), (255, 208, 110), (46, 181, 123), (244, 134, 44), (255, 208, 110), (60, 160, 235)]
OUT, FLICK = {9, 27, 45, 63}, {4, 14, 22, 31, 38, 50, 58, 70, 78}      # burnt out / flickering
wires, bulbs = [], []
def hang(a, b, sag, n):
    at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t))
    wires.append([at(i / 40) for i in range(41)])
    for i in range(n): bulbs.append((*at((i + .5) / n), rnd.uniform(-14, 14)))
for s in STR: hang(*s)
# round and round the tall bush, like a Christmas tree
def wrap(cx, top, bot, half, turns):
    for k in range(turns):
        y = top + (bot - top) * (k + .6) / turns; w = half * min(1, .42 + .68 * (k + .6) / turns)
        a, b = (cx - w, y - 7), (cx + w, y + 13)
        hang(a, b, 13, 3 if k < 2 else 4)
wrap(902, 392, 610, 50, 6)
C = [COL[i % len(COL)] for i in range(len(bulbs))]
on = [i for i in range(len(bulbs)) if i not in OUT]

# ---- the light
amb = np.stack([np.full_like(X, .19), np.full_like(X, .245), np.full_like(X, .47)], -1)
light = np.zeros_like(day)
for i in on:
    x, y, _ = bulbs[i]; c = np.array(C[i], np.float32) / 255; c = c * .45 + np.array([1, .80, .50]) * .55      # colored bulbs, a mostly warm yard
    d2 = (X - x) ** 2 + ((Y - y) * .9) ** 2
    light += (.17 / (1 + d2 / 46 ** 2) ** 1.05)[..., None] * c
    light += (.0135 * np.exp(-((X - x) / 230) ** 2) * soft(Y, 560, 690) * (1 - .55 * soft(Y, 720, 900)))[..., None] * np.array([1, .86, .56])      # what reaches the lawn
WIN = [(480, 484, 640, 584), (762, 338, 908, 432), (1008, 452, 1066, 510), (1246, 452, 1304, 510)]        # the lit ones; upstairs is asleep
SIGN = (1384, 460, 1571, 556)
for x0, y0, x1, y1 in WIN + [SIGN]:
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    dx, dy = np.maximum(0, abs(X - cx) - (x1 - x0) / 2), np.maximum(0, abs(Y - cy) - (y1 - y0) / 2)
    light += (.34 / (1 + (dx ** 2 + dy ** 2) / 26 ** 2))[..., None] * np.array([1, .74, .38])
light = 1 - np.exp(-light * 1.15)
out = day * (amb + light)

# ---- sky: deep blue, stars, a moon; the clouds only just show
sky = soft(B, .84, .95) * soft(B - R, .22, .40) * (Y < 440)
for x0, y0, x1, y1 in [(470, 300, 1600, 600), (1640, 420, 1800, 560)]: sky[y0:y1, x0:x1] = 0
t = np.clip(Y / 420, 0, 1)[..., None]
night = (np.array([13, 22, 56]) * (1 - t) + np.array([38, 62, 122]) * t) / 255
mx, my, mr = 742, 92, 30
clear = np.ones_like(X)
star = np.zeros_like(X)
for _ in range(150):
    x, y, r = rnd.uniform(0, W), rnd.uniform(0, 330), rnd.choice([.8, 1, 1.3, 1.9])
    if math.hypot(x - mx, y - my) > 70: star = np.maximum(star, np.clip(r + .6 - np.hypot(X - x, Y - y), 0, 1) * rnd.uniform(.45, 1))
dm = np.hypot(X - mx, Y - my)
night = night + (.30 * np.exp(-(np.maximum(dm - mr, 0) / 46) ** 1.2))[..., None] * np.array([.62, .72, 1])
night = night * (1 - star[..., None]) + star[..., None] * np.array([1, .97, .86])
disc = np.clip(mr + .5 - dm, 0, 1)[..., None]
face = np.array([1, .95, .80]) * np.ones_like(day)
for x, y, r in [(-9, -8, 8), (10, 6, 6), (-4, 13, 4.500), (12, -12, 4)]: face = np.where((np.hypot(X - mx - x, Y - my - y) < r)[..., None], np.array([.90, .83, .66]), face)
night = night * (1 - disc) + face * disc
out = out * (1 - sky[..., None]) + night * sky[..., None]
cloud = soft(R, .90, .97) * soft(G, .85, .93) * (Y < 290)
cloud[:, 220:1560] = 0; cloud[30:125, 470:745] = (soft(R, .90, .97) * soft(G, .85, .93))[30:125, 470:745]
out = out * (1 - cloud[..., None]) + np.array([74, 84, 128]) / 255 * cloud[..., None]

# ---- the windows
warm = lambda y0, y1: np.array([255, 178, 66]) / 255 * (1 - (k := np.clip((Y - y0) / (y1 - y0), 0, 1)[..., None])) + np.array([255, 222, 138]) / 255 * k
for x0, y0, x1, y1 in WIN:
    m = np.zeros_like(X); m[y0:y1, x0:x1] = (soft(B - R, .14, .34) * soft(B, .36, .46))[y0:y1, x0:x1]
    w = warm(y0, y1) * (.86 + .22 * soft(G, .38, .75))[..., None]
    out = out * (1 - m[..., None]) + np.clip(w, 0, 1) * m[..., None]
# the bedsheet, lit from inside: cream cloth, dark marker, a warm room where it doesn't reach
x0, y0, x1, y1 = SIGN
sh, ink = np.array([213, 219, 224]) / 255, np.array([47, 85, 164]) / 255
v = ink - sh; k = np.clip(((day - sh) @ v) / (v @ v), 0, 1); off = np.linalg.norm(day - (sh + k[..., None] * v), axis=-1)
cloth = np.array([250, 226, 172]) / 255 * (1 - k[..., None]) + np.array([30, 44, 92]) / 255 * k[..., None]
glass = (1 - soft(G, .50, .62)) * (1 - soft(B - G, .17, .25)) * soft(B - R, .1, .25)
new = cloth * (1 - glass[..., None]) + warm(y0, y1) * glass[..., None]
m = np.zeros_like(X)      # only the glass itself: GLASS in stoop-house.cjs, less the bars
for px in (1388, 1452, 1516):
    for ax, bx in ((px + 1, px + 22), (px + 30, px + 50)):
        for ay, by in ((463, 506), (515, 553)): m[ay:by, ax:bx] = 1
m *= soft(day.max(-1), .10, .30)
out = out * (1 - m[..., None]) + new * m[..., None]

# ---- halos, the wire, the bulbs
halo = np.zeros_like(day)
for i in on:
    x, y, _ = bulbs[i]; d = np.hypot(X - x, Y - y - 6)
    halo += (.62 * np.exp(-(d / 13) ** 1.5) + .16 * np.exp(-(d / 34) ** 1.6))[..., None] * np.array(C[i], np.float32) / 255
out = 1 - (1 - np.clip(out, 0, 1)) * (1 - np.clip(halo, 0, .92))
S = 4; img = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
lay = Image.new('RGBA', (W * S, 660 * S)); d = ImageDraw.Draw(lay)
for w in wires: d.line([(x * S, y * S) for x, y in w], fill=(8, 12, 20, 255), width=int(3.2 * S), joint='curve')
def bulb(x, y, a, c, lit):
    s, cs = math.sin(math.radians(a)), math.cos(math.radians(a)); p = lambda u, v: ((x + u * cs - v * s) * S, (y + u * s + v * cs) * S)
    egg = lambda g: [p((5.6 + g) * math.cos(q) * (1 - .22 * math.sin(q)), 11 + (8 + g) * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 40)]
    d.polygon(egg(1.9), fill=(8, 10, 14, 255)); d.polygon([p(-4, -2), p(4, -2), p(4, 5), p(-4, 5)], fill=(8, 10, 14, 255))
    d.polygon(egg(0), fill=(*(int(v + (255 - v) * .22) for v in c), 255) if lit else (62, 66, 74, 255))
    if lit: q = p(-.6, 11.5); d.ellipse([q[0] - 2.7 * S, q[1] - 4.2 * S, q[0] + 2.7 * S, q[1] + 4.2 * S], fill=(*(int(v + (255 - v) * .72) for v in c), 255))
for i, (x, y, a) in enumerate(bulbs): bulb(x, y, a, C[i], i not in OUT)
img.paste(lay.resize((W, 660), Image.LANCZOS), (0, 0), lay.resize((W, 660), Image.LANCZOS))
img.save(A + 'house-night.webp', quality=88, method=6)
json.dump([[round(bulbs[i][0]), round(bulbs[i][1] + 10), '#%02x%02x%02x' % C[i]] for i in sorted(FLICK) if i < len(bulbs)], open(A + 'bulbs.json', 'w'))
print(len(bulbs), 'bulbs', os.path.getsize(A + 'house-night.webp') // 1024, 'KB')
