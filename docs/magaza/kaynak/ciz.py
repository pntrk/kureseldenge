# Uygulama simgesi: ortasında dünya olan terazi. Karalar oyunun kendi haritasından gelir (public/dunya_kara.webp).
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
KOK = sys.argv[1]; N = 1296  # 108 dp x 12
kara = np.asarray(Image.open(f'{KOK}/public/dunya_kara.webp').convert('L')).astype(float) / 255
def karisim(a, b, t): return np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]
def kure(cap, lon0=28, lat0=24, cizgi=True):
    s = cap * 2 + 4; y, x = np.mgrid[0:s, 0:s]; X = (x + .5 - s / 2) / cap; Y = -(y + .5 - s / 2) / cap; r2 = X * X + Y * Y; Z = np.sqrt(np.clip(1 - r2, 0, 1))
    f = np.radians(lat0); yy = Y * np.cos(f) + Z * np.sin(f); zz = Z * np.cos(f) - Y * np.sin(f)
    lat = np.arcsin(np.clip(yy, -1, 1)); lon = np.arctan2(X, zz) + np.radians(lon0)
    u = ((np.degrees(lon) + 180) / 360) % 1; m = (1 - np.arcsinh(np.tan(np.clip(lat, -1.45, 1.45))) / np.pi) / 2; v = (m - 2 / 16) / (10 / 16)
    h, w = kara.shape; k = kara[np.clip((v * h).astype(int), 0, h - 1), np.clip((u * w).astype(int), 0, w - 1)]; k = np.where((v < 0) | (v > 1), 1. * (v > 1), k)
    k = np.asarray(Image.fromarray((k * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(cap / 60))).astype(float) / 255; k = np.clip((k - .5) * 7 + .5, 0, 1)
    isik = np.clip(-X * .45 + Y * .55 + Z * .7, 0, 1)
    deniz = karisim((10, 58, 84), (38, 140, 160), isik); toprak = karisim((150, 140, 104), (250, 243, 220), isik)
    if cizgi:
        L, B = np.degrees(lat), np.degrees(lon); sol = np.clip((62 - np.abs(L)) / 6, 0, 1)
        for d in (np.abs((L + 15) % 30 - 15), np.abs((B + 15) % 30 - 15) * np.cos(lat)):
            deniz = deniz + (np.array((150, 225, 222)) - deniz) * (np.clip(1.5 - d / 1.0, 0, 1) * .3 * sol)[..., None]
    c = deniz * (1 - k[..., None]) + toprak * k[..., None]; a = np.clip((1 - np.sqrt(r2)) * cap + .5, 0, 1)
    return Image.fromarray(np.dstack([np.clip(c, 0, 255), a * 255]).astype('uint8'), 'RGBA')
ALT, KOYU = (247, 201, 78), (196, 142, 36)
def zemin():
    y, x = np.mgrid[0:N, 0:N] / N; t = np.clip(np.hypot(x - .5, y - .42) / .72, 0, 1); return Image.fromarray(karisim((22, 78, 100), (4, 20, 30), t).astype('uint8')).convert('RGBA')
def cizgiler(ciz):
    k = Image.new('RGBA', (N, N)); ciz(ImageDraw.Draw(k)); return k
def golge(k, dy=10, b=12, g=.5): a = k.getchannel('A').point(lambda v: int(v * g)); s = Image.new('RGBA', (N, N), (2, 12, 18, 0)); s.putalpha(a); s = s.filter(ImageFilter.GaussianBlur(b)); o = Image.new('RGBA', (N, N)); o.paste(s, (0, dy)); return o
def kefe(d, x, ust, w, renk, ip=150):
    y = ust + ip; d.line([(x, ust), (x - w, y)], fill=ALT, width=13); d.line([(x, ust), (x + w, y)], fill=ALT, width=13); d.pieslice([x - w - 12, y - w * .82, x + w + 12, y + w * .82], 0, 180, fill=renk); d.rounded_rectangle([x - w - 16, y - 9, x + w + 16, y + 9], 9, fill=ALT)
C = N // 2
MAVI, KIZIL = ((92, 160, 255), (40, 98, 214)), ((244, 92, 74), (190, 40, 30))
def gecis(maske, ust, alt, y0, y1):
    y = np.clip((np.arange(N) - y0) / (y1 - y0), 0, 1)[:, None] * np.ones((1, N)); o = Image.fromarray(karisim(ust, alt, y).astype('uint8')).convert('RGBA'); o.putalpha(maske); return o
def yap(R=268):
    """Dengede duran dünya: kolun solunda mavi, sağında kırmızı güç."""
    k = Image.new('RGBA', (N, N)); cy = C - 76; ty = cy + R + 12; B = 4
    def maske(f): m = Image.new('L', (N * B, N * B)); f(ImageDraw.Draw(m), B); return m.resize((N, N), Image.LANCZOS)
    kol = gecis(maske(lambda d, b: d.rounded_rectangle([(C - 338) * b, (ty - 19) * b, (C + 338) * b, (ty + 19) * b], 19 * b, fill=255)), (255, 221, 120), (226, 168, 48), ty - 19, ty + 19)
    aya = gecis(maske(lambda d, b: (d.polygon([(C * b, (ty + 6) * b), ((C - 122) * b, (ty + 150) * b), ((C + 122) * b, (ty + 150) * b)], fill=255), d.rounded_rectangle([(C - 136) * b, (ty + 134) * b, (C + 136) * b, (ty + 166) * b], 14 * b, fill=255))), (240, 186, 66), (190, 134, 32), ty, ty + 166)
    guc = [gecis(maske(lambda d, b, s=s: d.rounded_rectangle([(C + s * 262 - 46) * b, (ty - 105) * b, (C + s * 262 + 46) * b, (ty - 15) * b], 16 * b, fill=255)), *r, ty - 105, ty - 15) for s, r in ((-1, MAVI), (1, KIZIL))]
    g = kure(R, 30, 26); y = Image.new('RGBA', (N, N)); y.paste(g, (C - g.width // 2, cy - g.height // 2))
    for p in (aya, *guc, y, kol): k.alpha_composite(golge(p, 9, 12, .45)); k.alpha_composite(p)
    return k
def zemin():
    y, x = np.mgrid[0:N, 0:N] / N; t = np.clip(np.hypot(x - .5, y - .40) / .62, 0, 1); return Image.fromarray(karisim((30, 98, 122), (5, 24, 36), t).astype('uint8')).convert('RGBA')
def kirp(o, b, yuv):
    """Görünen 72 dp'lik pencere, istenen köşe yuvarlaklığıyla."""
    q = o.crop((N // 6, N // 6, N - N // 6, N - N // 6)).resize((b, b), Image.LANCZOS)
    if yuv: m = Image.new('L', (b * 4, b * 4)); ImageDraw.Draw(m).rounded_rectangle([0, 0, b * 4 - 1, b * 4 - 1], b * 4 * yuv, fill=255); q.putalpha(m.resize((b, b), Image.LANCZOS))
    return q
if __name__ == '__main__':
    o = yap(); z = zemin(); z.alpha_composite(o); o.save('simge/on.png'); z.save('simge/tam.png')
    P = Image.new('RGB', (900, 460), (235, 238, 240)); ImageDraw.Draw(P).rectangle([600, 0, 900, 460], fill=(24, 26, 30))
    for b, x, yy, yuv in ((420, 20, 20, .24), (96, 470, 20, .5), (72, 480, 140, .5), (48, 490, 240, .5), (32, 500, 310, .24), (96, 640, 20, .24), (48, 660, 150, .24), (24, 670, 230, .24)):
        q = kirp(z, b, yuv); P.paste(q, (x, yy), q)
    q = o.resize((200, 200), Image.LANCZOS); P.paste(q, (690, 240), q); P.save('simge/aday.png')
