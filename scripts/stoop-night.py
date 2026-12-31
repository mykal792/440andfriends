#!/usr/bin/env python3
# The Stoop after dark (owner, Dec 2026: "night mode when it's after sunset"; he had string lights taken out: the glow of the windows + the dark sky do it). Takes the day picture
# (src/components/stoop-art/house.webp, from stoop-house.cjs) and writes house-night.webp.
# Everything is relit: a blue moonlit night, then warm light from the lit windows, on the walls and out over the lawn.
# Run it again after stoop-house.cjs:  python3 scripts/stoop-night.py      (needs Pillow + numpy)
import math, os, random
import numpy as np
from PIL import Image
A = os.path.join(os.path.dirname(__file__), '..', 'src/components/stoop-art/')
day = np.asarray(Image.open(A + 'house.webp').convert('RGB')).astype(np.float32) / 255
H, W = day.shape[:2]
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
R, G, B = day[..., 0], day[..., 1], day[..., 2]
rnd = random.Random(440)
soft = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)

# ---- the light
amb = np.stack([np.full_like(X, .33), np.full_like(X, .40), np.full_like(X, .62)], -1)
light = np.zeros_like(day)
WIN = [(480, 484, 640, 584), (762, 338, 908, 432), (1008, 452, 1066, 510), (1246, 452, 1304, 510)]        # the lit ones; upstairs is asleep
SIGN = (1384, 460, 1571, 556)
for x0, y0, x1, y1 in WIN + [SIGN]:
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    dx, dy = np.maximum(0, abs(X - cx) - (x1 - x0) / 2), np.maximum(0, abs(Y - cy) - (y1 - y0) / 2)
    light += (.34 / (1 + (dx ** 2 + dy ** 2) / 34 ** 2))[..., None] * np.array([1, .74, .38])
    light += (.20 * np.exp(-((X - cx) / ((x1 - x0) * .55 + 70)) ** 2) * soft(Y, 585, 670) * (1 - .8 * soft(Y, 700, 880)))[..., None] * np.array([1, .80, .44])      # what falls out on the lawn
light = 1 - np.exp(-light * 1.15)
out = day * (amb + light)

# ---- sky: deep blue, stars, a moon; the clouds only just show
sky = soft(B, .84, .95) * soft(B - R, .22, .40) * (Y < 440)
for x0, y0, x1, y1 in [(470, 300, 1600, 600), (1640, 420, 1800, 560)]: sky[y0:y1, x0:x1] = 0
t = np.clip(Y / 420, 0, 1)[..., None]
night = (np.array([13, 22, 56]) * (1 - t) + np.array([38, 62, 122]) * t) / 255
mx, my, mr = 822, 84, 30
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

img = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
img.save(A + 'house-night.webp', quality=88, method=6)
print(os.path.getsize(A + 'house-night.webp') // 1024, 'KB')
