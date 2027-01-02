"""Step 2 of scripts/coloring-pages.cjs (that one runs this): a color drawing -> a coloring page; a sticker -> cut out with a white edge."""
import sys, os, json
import numpy as np
from multiprocessing import Pool
from PIL import Image
from scipy import ndimage as nd
from skimage import color, morphology as mo

T, OUT = sys.argv[1], sys.argv[2]
er = lambda m, r: nd.distance_transform_edt(m) > r       # shrink / grow a shape by r pixels
di = lambda m, r: nd.distance_transform_edt(~m) <= r


def biggest(m):
    lb, n = nd.label(m)
    return lb == 1 + np.argmax(np.bincount(lb.ravel())[1:])


def page(it, edge=17, small=900):
    w = it.get('w', 3.6)
    im = np.asarray(Image.open(f"{T}/color/{it['id']}.png").convert('RGBA')).astype(float)
    im = np.pad(im, ((30, 30), (30, 30), (0, 0)))
    solid = im[..., 3] > 200                             # the drop shadows are see-through, so they go
    if it.get('low'): solid = biggest(solid)
    rgb = np.where(solid[..., None], im[..., :3] / 255, 1.0)
    lab = color.rgb2lab(rgb)
    dark = (lab[..., 0] < 24) & (np.hypot(lab[..., 1], lab[..., 2]) < 14) & solid
    # black all over (hair, a jersey) = paper with a line round it; any other black is an outline and stays
    R = it['r']
    thick = mo.remove_small_objects(di(er(dark, R), R + .5) & dark, max_size=int(7 * R * R))
    ink = mo.remove_small_objects(dark & ~di(thick, 1.5), max_size=small // 3) | (thick & ~er(thick, it['b']))
    # where two colors meet with no outline between them: a thin line (the color under an outline = the one beside it)
    soft = np.stack([nd.median_filter(lab[::2, ::2, i], size=7) for i in range(3)], -1).repeat(2, 0).repeat(2, 1)[:lab.shape[0], :lab.shape[1]]
    idx = nd.distance_transform_edt(di(dark & ~thick, 4) & ~thick, return_distances=False, return_indices=True)
    f = soft[idx[0], idx[1]]; f[..., 0] *= .6
    g = np.sqrt(sum((nd.maximum_filter(f[..., i], 5) - nd.minimum_filter(f[..., i], 5)) ** 2 for i in range(3)))
    line = mo.remove_small_objects(mo.skeletonize(g > edge), max_size=45, connectivity=2)
    out = di(line, w) | ink | di(solid ^ er(solid, 2), w)
    out = ~mo.remove_small_objects(~out, max_size=it.get('p', 2000 if it['g'] == 'guys' else small))   # paper too small to color goes black
    out = mo.remove_small_objects(out, max_size=small)
    if it.get('s'): out = nd.gaussian_filter(out.astype(float), it['s']) > .5
    o = np.clip((nd.gaussian_filter(out.astype(float), 1.1) - .25) * 2, 0, 1)
    ys, xs = np.where(o > .1)
    m = Image.fromarray((255 * (1 - o[ys.min():ys.max() + 1, xs.min():xs.max() + 1])).astype('uint8'))
    k = min(1120 / min(m.size), 1380 / max(m.size), 1)     # fits a 1500 x 1200 page either way up
    k = min(k, 1120 / m.size[1]) if m.size[1] > m.size[0] * 1.02 else k
    m = m.resize((round(m.size[0] * k), round(m.size[1] * k)), Image.LANCZOS).quantize(16).convert('L')
    m.save(f"{OUT}/public/playroom/color/{it['id']}.webp", lossless=True, method=6)
    return dict(id=it['id'], g=it['g'], name=it['name'], w=m.size[0], h=m.size[1])


def sticker(it, rim=9):
    im = np.pad(np.asarray(Image.open(f"{T}/stickers/{it['id']}.png").convert('RGBA')).astype(float), ((20, 20), (20, 20), (0, 0)))
    a = np.clip((im[..., 3] - 150) / 90, 0, 1)
    keep = di(biggest(a > .5), 3) if it.get('low') else di(mo.remove_small_objects(a > .5, max_size=60), 3)
    a = a * keep; d = nd.distance_transform_edt(a < .5)
    edge = np.clip(rim + .5 - d, 0, 1)
    rgb = im[..., :3] * a[..., None] + 255 * (1 - a[..., None]); al = np.maximum(edge, a)
    ys, xs = np.where(al > .02); box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    m = Image.fromarray(np.dstack([rgb, al * 255])[box].astype('uint8')); m.thumbnail((360, 360), Image.LANCZOS)
    m.save(f"{OUT}/public/playroom/stickers/{it['id']}.webp", quality=88, method=6)
    return dict(id=it['id'], w=m.size[0], h=m.size[1])


if __name__ == '__main__':
    L = json.load(open(f'{T}/list.json'))
    for d in ('color', 'stickers'): os.makedirs(f'{OUT}/public/playroom/{d}', exist_ok=True)
    with Pool() as q:
        p, s = q.map_async(page, L['pages'], chunksize=1), q.map_async(sticker, L['stickers'], chunksize=1)
        p, s = p.get(), s.get()
    open(f'{OUT}/src/data/playroom-draw.json', 'w').write('{\n"pages": [\n' + ',\n'.join(json.dumps(x) for x in p) + '\n],\n"stickers": [\n' + ',\n'.join(json.dumps(x) for x in s) + '\n]\n}\n')
    print(len(p), 'pages,', len(s), 'stickers')
