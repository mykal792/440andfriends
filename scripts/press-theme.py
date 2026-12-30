"""The press conference's own music: public/press/open.mp3 (theme, then cameras) and close.mp3 (cameras, then the theme again).
Written as notes and worked out here, so nothing is licensed. Needs numpy + ffmpeg.   python3 scripts/press-theme.py
Prints each file's length and when its cameras go off: those numbers live in PRESS.frame (src/data/league.js)."""
import json, pathlib, subprocess
import numpy as np
SR = 44100; BEAT = 60 / 132; BAR = 4 * BEAT; OUT = pathlib.Path(__file__).parent.parent / 'public/press'
rng = np.random.default_rng(440)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def low(x, cut):                                   # smooth low-pass in one go
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (f / cut) ** 6), len(x))
def high(x, cut): return x - low(x, cut)
class Mix:
    def __init__(s, sec): s.d = np.zeros((2, int(sec * SR))); s.w = np.zeros((2, int(sec * SR)))
    def add(s, x, t, g=1, pan=0, wet=.3):
        i = int(t * SR); n = min(len(x), s.d.shape[1] - i)
        if n <= 0: return
        for c, k in enumerate((np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4))): s.d[c, i:i + n] += x[:n] * g * k; s.w[c, i:i + n] += x[:n] * g * k * wet
def env(n, a, r):
    t = np.arange(n) / SR; T = n / SR; return np.minimum(1, t / a) * np.clip((T - t) / r, 0, 1) ** 1.5
def brass(m, dur, bright=1.0):                     # three detuned horns: harmonics open up as the note speaks
    n = int((dur + .12) * SR); t = np.arange(n) / SR; f = hz(m); x = np.zeros(n)
    blow = (1 - np.exp(-t / .035)) * (.72 + .28 * np.exp(-t / .22))
    for d in (-6, 0, 5):
        vib = 1 + .0022 * np.sin(2 * np.pi * 5.3 * t + d) * np.clip((t - .25) / .3, 0, 1); ph = 2 * np.pi * np.cumsum(f * 2 ** (d / 1200) * vib) / SR
        for k in range(1, 19):
            if f * k > 11000: break
            x += np.sin(k * ph + rng.random() * .6) / k ** .95 * np.exp(-(f * k) / (2600 * bright * (.35 + .65 * blow))) * blow
    return x * env(n, .012, .12) / 3
def strings(m, dur):
    n = int((dur + .25) * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for d in (-11, -4, 3, 9):
        ph = 2 * np.pi * hz(m) * 2 ** (d / 1200) * t + rng.random() * 6
        for k in range(1, 12): x += np.sin(k * ph) / k ** 1.25
    return low(x, 3600) * env(n, .09, .25) / 4
def pluck(m, g=1):                                 # the busy newsroom pulse (marimba-ish)
    t = np.arange(int(.22 * SR)) / SR; f = hz(m); return (np.sin(2 * np.pi * f * t) * np.exp(-t / .07) + .35 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t / .018)) * np.minimum(1, t / .001)
def timp(m):
    t = np.arange(int(1.5 * SR)) / SR; f = hz(m); ph = 2 * np.pi * np.cumsum(f * (1 + .09 * np.exp(-t / .03))) / SR
    return (np.sin(ph) + .5 * np.sin(1.5 * ph) * np.exp(-t / .25) + .28 * np.sin(1.99 * ph) * np.exp(-t / .18)) * np.exp(-t / .42) + low(rng.normal(size=len(t)), 900) * np.exp(-t / .02) * 1.2
def snare(g=1):
    t = np.arange(int(.2 * SR)) / SR; return (high(rng.normal(size=len(t)), 1500) * np.exp(-t / .055) * .5 + np.sin(2 * np.pi * 190 * t) * np.exp(-t / .04) * .5) * g
def cymbal(dur=2.4):
    t = np.arange(int(dur * SR)) / SR; return high(low(rng.normal(size=len(t)), 12000), 4200) * np.exp(-t / (dur / 3.6)) * np.minimum(1, t / .002)
def camera():                                      # mirror up, shutter, and the motor winding on
    n = int(.24 * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for at, g, c in ((0, 1, 2300), (.052, .8, 3300)):
        k = np.clip(t - at, 0, None); x += (t >= at) * g * (high(low(rng.normal(size=n), c * 2.4), 900) * np.exp(-k / .009) + .5 * np.sin(2 * np.pi * c * .5 * k) * np.exp(-k / .006))
    k = np.clip(t - .085, 0, None); x += (t >= .085) * .16 * high(rng.normal(size=n), 2500) * (.6 + .4 * np.sign(np.sin(2 * np.pi * 95 * k))) * np.clip((.23 - t) / .05, 0, 1)
    return x
def room(m, dur=1.7):                              # a hall around it
    n = int(dur * SR); t = np.arange(n) / SR; L = m.d.shape[1] + n; out = m.d.copy()
    for c in range(2):
        ir = low(rng.normal(size=n), 5200) * np.exp(-t / .38) * np.minimum(1, t / .012); ir /= np.sqrt((ir ** 2).sum()); out[c] += np.fft.irfft(np.fft.rfft(m.w[c], L) * np.fft.rfft(ir, L), L)[:m.d.shape[1]]
    return out
# D minor, brightening to D major on the last hit. (chord, beats) and (note, beats)
BARS = [([(50, 57, 62, 65), 4], ), ([(46, 53, 58, 62), 2], [(48, 55, 60, 64), 2]), ([(45, 52, 57, 62), 2], [(45, 52, 57, 61), 2])]
TUNE = [[(62, 1.5), (69, .5), (74, 2)], [(77, 1.5), (74, .5), (79, 1), (76, 1)], [(81, 1.5), (79, .5), (76, .5), (73, .5), (76, 1)]]
def theme(m, t0, bars):
    t = t0
    for b in bars:
        s = t
        for chord, beats in BARS[b]:
            d = beats * BEAT
            for i, n in enumerate(chord): m.add(strings(n + 12, d), s, .085, (-.7, .5, -.3, .7)[i], .5)
            m.add(brass(chord[0] - 12, d * .92, .6), s, .3, 0, .25); m.add(timp(chord[0] - (12 if chord[0] > 47 else 0)), s, .34, .1, .35)
            for n in chord[1:]: m.add(brass(n, BEAT * .4, .8), s, .13, -.25, .4)
            s += d
        s = t
        for i, (n, beats) in enumerate(TUNE[b]):
            last = beats * BEAT * .94; m.add(brass(n, last, 1.25), s, .30, .12, .45); m.add(brass(n - 12, last, 1.0), s, .17, -.15, .4); s += beats * BEAT
        for i in range(16):
            c = [c for c, k in BARS[b] for _ in range(int(k * 4))][i]; m.add(pluck((c[1], c[3], c[2], c[3])[i % 4] + 24), t + i * BEAT / 4, .15 if i % 4 else .24, .45 if i % 2 else -.45, .25)
        if b == bars[-1]:
            for i in range(16): m.add(snare(.10 + .30 * (i / 15) ** 1.6), t + i * BEAT / 4, .5, .2, .3)
        else: m.add(snare(), t + BEAT, .16, .2, .4); m.add(snare(), t + 3 * BEAT, .2, .2, .4)
        t += BAR
    # the hit
    for i, n in enumerate((62, 66, 69, 74, 78, 81)): m.add(brass(n, .95, 1.4), t, .17, (-.5, .4, -.2, .2, -.3, .3)[i], .6)
    for n in (62, 69, 74, 78): m.add(strings(n, 1.25), t, .1, .3 if n % 2 else -.3, .6)
    m.add(brass(38, 1.0, .7), t, .34, 0, .3); m.add(timp(38), t, .55, 0, .4); m.add(cymbal(), t, .16, -.2, .3); m.add(cymbal(1.2), t0, .07, .2, .3)
    return t
def cameras(m, times, g=.5):
    for i, t in enumerate(times): m.add(camera(), t, g * (.6 + .4 * rng.random()), rng.uniform(-.8, .8), .22)
def save(name, m, fade, rms=.085):
    x = room(m); n = int(fade * SR); x[:, -n:] *= np.linspace(1, 0, n) ** 1.6
    x *= rms / np.sqrt((x[:, :int(5 * SR)] ** 2).mean()); x = np.tanh(x * 1.15) / 1.15; x *= min(1, .89 / np.abs(x).max())
    raw = (x.T * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '160k', str(OUT / f'{name}.mp3')], input=raw, check=True)
    return round(x.shape[1] / SR, 2), round(float(np.sqrt((x ** 2).mean())), 3)
if __name__ == '__main__':
    a = Mix(3 * BAR + 2.6); hit = theme(a, 0, [0, 1, 2]); ca = [hit + d for d in (.62, .84, 1.24, 1.5, 1.94)]; cameras(a, ca)
    b = Mix(1.35 + 2 * BAR + 2.5); cb = [.05, .3, .46, .8, 1.05]; hb = theme(b, 1.35, [1, 2]); cameras(b, cb, .6)
    print(json.dumps({'open': [save('open', a, .5), round(hit, 2), [round(t, 2) for t in ca]], 'close': [save('close', b, 1.2), round(hb, 2), cb]}))
