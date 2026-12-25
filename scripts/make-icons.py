# Generates launcher icons + splash images into native/res (run manually: python3 scripts/make-icons.py). Needs Pillow.
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import os, math
OUT = os.path.join(os.path.dirname(__file__), '..', 'native', 'res')
P = [(-0.27,0.1),(0.27,0.1),(0.29,0.3),(0.23,0.46),(0.2,0.6),(0.12,0.74),(0.05,0.88),(0.0,1.0),(-0.06,1.03),(-0.13,0.98),(-0.28,0.88),(-0.42,0.74),(-0.47,0.64),(-0.43,0.57),(-0.31,0.6),(-0.2,0.52),(-0.15,0.4),(-0.22,0.28)]
def chaikin(pts, n=4):
    for _ in range(n):
        q = []
        for i in range(len(pts)):
            a, b = pts[i], pts[(i+1) % len(pts)]
            q += [(0.75*a[0]+0.25*b[0], 0.75*a[1]+0.25*b[1]), (0.25*a[0]+0.75*b[0], 0.25*a[1]+0.75*b[1])]
        pts = q
    return pts
HEAD = chaikin(P)
def knight_mask(size, scale, cx=0.5, cy=0.52):
    m = Image.new('L', (size, size), 0); d = ImageDraw.Draw(m); s = size*scale
    def T(p): return (size*cx + p[0]*s, size*cy + s*0.5 - p[1]*s)
    d.polygon([T(p) for p in HEAD], fill=255)
    base = [(-0.36,0.0),(0.36,0.0),(0.34,0.07),(0.28,0.12),(-0.28,0.12),(-0.34,0.07)]
    d.polygon([T(p) for p in base], fill=255)
    d.rounded_rectangle([T((-0.3,0.15))[0], T((0,0.15))[1], T((0.3,0.15))[0], T((0,0.09))[1]], radius=int(s*0.02), fill=255)
    return m
def gold_gradient(size):
    g = Image.new('RGB', (size, size)); px = g.load()
    for y in range(size):
        t = y/size
        c = (int(255*(1-t*0.35)), int(226*(1-t*0.55)), int(140*(1-t*0.75)))
        for x in range(size): px[x, y] = c
    return g
def knight_layer(size, scale=0.62, glow=True):
    m = knight_mask(size, scale)
    layer = Image.new('RGBA', (size, size), (0,0,0,0))
    if glow:
        gl = m.filter(ImageFilter.GaussianBlur(size*0.035)); glow_im = Image.new('RGBA', (size, size), (255,190,70,0)); glow_im.putalpha(gl.point(lambda v: int(v*0.55))); layer = Image.alpha_composite(layer, glow_im)
    fill = gold_gradient(size).convert('RGBA'); fill.putalpha(m); layer = Image.alpha_composite(layer, fill)
    # eye + highlight
    d = ImageDraw.Draw(layer); s = size*scale
    ex, ey = size*0.5 + (-0.19)*s, size*0.52 + s*0.5 - 0.86*s
    d.ellipse([ex-s*0.028, ey-s*0.028, ex+s*0.028, ey+s*0.028], fill=(40,20,60,255))
    edge = m.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(1)); rim = Image.new('RGBA', (size,size), (255,250,220,0)); rim.putalpha(edge.point(lambda v: int(v*0.5))); layer = Image.alpha_composite(layer, rim)
    return layer
def background(size, round_=False):
    bg = Image.new('RGB', (size, size)); px = bg.load(); cx = cy = size/2
    for y in range(size):
        for x in range(size):
            r = math.hypot(x-cx, y-cy)/(size*0.75); t = min(1, r)
            px[x, y] = (int(62*(1-t)+16*t), int(38*(1-t)+10*t), int(112*(1-t)+34*t))
    d = ImageDraw.Draw(bg, 'RGBA'); sq = size/8
    for i in range(8):
        for j in range(8):
            if (i+j) % 2 == 0 and j >= 6: d.rectangle([i*sq, j*sq, (i+1)*sq, (j+1)*sq], fill=(217,169,74,40))
    return bg
def save(img, rel):
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True); img.save(p, optimize=True)
dens = {'mdpi':1, 'hdpi':1.5, 'xhdpi':2, 'xxhdpi':3, 'xxxhdpi':4}
master = 1024
full = background(master).convert('RGBA'); full = Image.alpha_composite(full, knight_layer(master, 0.64))
fg = knight_layer(master, 0.5)  # adaptive foreground: knight inside the 66% safe zone
for k, f in dens.items():
    s = int(48*f); icon = full.resize((s, s), Image.LANCZOS); save(icon, f'mipmap-{k}/ic_launcher.png')
    mask = Image.new('L', (s*4, s*4), 0); ImageDraw.Draw(mask).ellipse([0, 0, s*4-1, s*4-1], fill=255); mask = mask.resize((s, s), Image.LANCZOS)
    rnd = Image.new('RGBA', (s, s), (0,0,0,0)); rnd.paste(icon, (0, 0), mask); save(rnd, f'mipmap-{k}/ic_launcher_round.png')
    fs = int(108*f); save(fg.resize((fs, fs), Image.LANCZOS), f'mipmap-{k}/ic_launcher_foreground.png')
def splash(w, h):
    im = Image.new('RGB', (w, h)); px = im.load(); cx, cy = w/2, h*0.45
    for y in range(h):
        for x in range(w):
            r = min(1, math.hypot((x-cx)/(w*0.7), (y-cy)/(h*0.7))); px[x, y] = (int(44*(1-r)+11*r), int(27*(1-r)+7*r), int(80*(1-r)+20*r))
    s = int(min(w, h)*0.46); k = knight_layer(512, 0.62).resize((s, s), Image.LANCZOS); im.paste(k, (int(cx-s/2), int(cy-s/2)), k)
    return im
for k, (pw, ph) in {'mdpi':(320,480), 'hdpi':(480,800), 'xhdpi':(720,1280), 'xxhdpi':(960,1600), 'xxxhdpi':(1280,1920)}.items():
    save(splash(pw//2, ph//2).resize((pw, ph), Image.LANCZOS), f'drawable-port-{k}/splash.png'); save(splash(ph//2, pw//2).resize((ph, pw), Image.LANCZOS), f'drawable-land-{k}/splash.png')
save(splash(240, 160).resize((480, 320), Image.LANCZOS), 'drawable/splash.png')
os.makedirs(os.path.join(OUT, 'values'), exist_ok=True)
open(os.path.join(OUT, 'values/ic_launcher_background.xml'), 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#2a1b50</color>\n</resources>\n')
os.makedirs(os.path.join(OUT, 'values-fa'), exist_ok=True)
open(os.path.join(OUT, 'values-fa/strings.xml'), 'w', encoding='utf-8').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name">قلمرو شطرنج</string>\n    <string name="title_activity_main">قلمرو شطرنج</string>\n</resources>\n')
full.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, '..', 'icon-512.png'))
print('icons written')
