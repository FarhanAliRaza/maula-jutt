"""Painter's pass over a render: light Kuwahara filter, bloom, grade. Usage: python post.py in.png out.jpg [brush] [bloom] [sat] [warm]"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

def kuwahara(img, r):
    """each pixel takes the mean of whichever of its four corner windows is calmest: detail flattens into dabs, edges stay sharp"""
    lum = img @ np.array([.299, .587, .114], dtype=np.float32); k = r + 1
    mean = nd.uniform_filter(img, size=(k, k, 1), mode='nearest'); m1 = nd.uniform_filter(lum, size=k, mode='nearest'); m2 = nd.uniform_filter(lum * lum, size=k, mode='nearest'); var = m2 - m1 * m1
    h = k // 2; best = None; out = np.zeros_like(img); p = k; var = np.pad(var, p, mode='edge'); mean = np.pad(mean, ((p, p), (p, p), (0, 0)), mode='edge')      # padded, so the shifts below cannot wrap one edge of the picture onto the other
    for dy in (-h, r - h):
        for dx in (-h, r - h):
            v = np.roll(var, (dy, dx), (0, 1)); m = np.roll(mean, (dy, dx), (0, 1))
            if best is None: best = v.copy(); out = m.copy()
            else: sel = v < best; best[sel] = v[sel]; out[sel] = m[sel]
    return out[p:-p, p:-p]
def post(src, dst, brush=2, bloom=.22, sat=1.12, warm=.0, vig=.16, th=.78):
    a = np.asarray(Image.open(src).convert('RGB'), dtype=np.float32) / 255.; H, W, _ = a.shape; sc = W / 1920.
    r = max(1, int(round(brush * sc)))
    if brush > 0: k = kuwahara(a, r); a = a * .25 + k * .75 + np.maximum(a - k - .1, 0) * .7      # small bright points (stars, lamps) survive the brush
    lum = a @ np.array([.299, .587, .114], dtype=np.float32); bright = a * np.clip((lum - th) / (1 - th), 0, 1)[..., None]
    glow = sum(nd.gaussian_filter(bright, sigma=(s * sc, s * sc, 0)) * w for s, w in ((6, .5), (22, .3), (70, .2)))
    a = 1 - (1 - a) * (1 - np.clip(glow * bloom * 3.2, 0, 1))
    a = a + (a * a * (3 - 2 * a) - a) * .22                                   # gentle S-curve
    lum = (a @ np.array([.299, .587, .114], dtype=np.float32))[..., None]; a = lum + (a - lum) * sat
    if warm: a = a * (1 + np.array([warm, warm * .35, -warm]) * lum)
    yy, xx = np.mgrid[0:H, 0:W]; d = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)); a = a * (1 - vig * np.clip(d - .55, 0, 1)[..., None] ** 1.5 * 2)
    img = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if dst.lower().endswith('.jpg'): img.save(dst, quality=90, subsampling=0, optimize=True)
    else: img.save(dst)
def front(src, dst, blur=3.2, sat=1.1):
    """the near crop, cut out on a clear background: soften it and keep its edge"""
    a = np.asarray(Image.open(src).convert('RGBA'), dtype=np.float32) / 255.; sc = a.shape[1] / 1920.; al = a[..., 3:4]; pm = a[..., :3] * al
    pm = nd.gaussian_filter(pm, sigma=(blur * sc, blur * sc, 0)); al = nd.gaussian_filter(al, sigma=(blur * sc, blur * sc, 0)); rgb = pm / np.maximum(al, 1e-4)
    lum = (rgb @ np.array([.299, .587, .114], dtype=np.float32))[..., None]; rgb = lum + (rgb - lum) * sat
    Image.fromarray((np.clip(np.concatenate([rgb, al], -1), 0, 1) * 255 + .5).astype(np.uint8)).save(dst, optimize=True)
if __name__ == '__main__' and sys.argv[1] == 'front': front(sys.argv[2], sys.argv[3]); sys.exit(0)
if __name__ == '__main__':
    v = [float(x) for x in sys.argv[3:]]; post(sys.argv[1], sys.argv[2], *v)
