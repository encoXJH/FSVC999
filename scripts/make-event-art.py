# -*- coding: utf-8 -*-
"""用 Pillow 画事件插画（assets/game/img/{key}.webp，1280×720，WebP 质量 82）。

没有生图模型，本机也没有矢量渲染库，所以用代码画扁平场景插画。
构图按 docs/game/07-ASSETS.md 第 1、3 节：16:9，主体放在左三分线，右侧 1/3 留安静区域
（事件弹窗的文字会盖在右边）；画面里不出现文字、水印、校名、校徽、血迹和伤者。

用法：python scripts/make-event-art.py [key ...]      不带参数就画全部 25 张
"""
import math
import random
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

W, H = 1280, 720
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'game' / 'img'
GOLD = (243, 200, 115)
NAVY = (13, 27, 42)


# ───────── 基础画法 ─────────
def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def canvas(top, bottom, horizon=0.55, clouds=5, hills=True, seed=3):
    """天空：渐变 + 云层 + 远处的山影。horizon 是地平线在画面高度的比例。
    clouds 是云团数（0 就是阴天或夜景，不画）；hills=False 时不画山。"""
    img = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(img)
    hy = int(H * horizon)
    for y in range(hy):
        d.line([(0, y), (W, y)], fill=mix(top, bottom, y / max(1, hy)))
    rng = random.Random(seed)
    light = mix(bottom, (255, 255, 255), 0.35)
    dark = mix(top, bottom, 0.5)
    for _ in range(clouds):
        cx = rng.randint(-80, W + 80)
        cy = rng.randint(int(hy * 0.08), int(hy * 0.7))
        for k in range(rng.randint(4, 7)):          # 一朵云由几团椭圆叠成
            ox = cx + rng.randint(-120, 120)
            oy = cy + rng.randint(-14, 14)
            rw = rng.randint(70, 170)
            rh = rng.randint(16, 34)
            d.ellipse([ox - rw, oy - rh, ox + rw, oy + rh], fill=mix(dark, light, rng.uniform(0.35, 0.9)))
    if hills:
        hill = mix(bottom, top, 0.45)
        pts = [(0, hy)]
        x = 0
        while x <= W:
            pts.append((x, hy - rng.randint(10, 46)))
            x += rng.randint(60, 140)
        pts.append((W, hy))
        d.polygon(pts, fill=hill)
        pts2 = [(0, hy)]
        x = 0
        while x <= W:
            pts2.append((x, hy - rng.randint(4, 22)))
            x += rng.randint(40, 90)
        pts2.append((W, hy))
        d.polygon(pts2, fill=mix(hill, bottom, 0.4))
    return img, d, hy


def ground(d, hy, near, far, rng=None, texture=True, seed=5):
    """地面：近深远浅的渐变 + 车辙 + 碎石。texture=False 时只画渐变（室内地板、水面）。"""
    for y in range(hy, H):
        d.line([(0, y), (W, y)], fill=mix(far, near, (y - hy) / max(1, H - hy)))
    if not texture:
        return
    rng = rng or random.Random(seed)
    rut = mix(near, (0, 0, 0), 0.22)
    ridge = mix(near, (255, 255, 255), 0.12)
    for i in range(6):                               # 几道由远及近的车辙
        y = hy + 14 + i * (H - hy) / 6 + rng.randint(-6, 6)
        w = 2 + i
        pts = [(0, y + rng.randint(-8, 8))]
        x = 0
        while x < W:
            x += rng.randint(160, 320)
            pts.append((x, y + rng.randint(-10, 10)))
        d.line(pts, fill=rut, width=w)
        d.line([(px, py + w) for px, py in pts], fill=ridge, width=max(1, w - 1))
    for _ in range(90):                              # 碎石
        x = rng.randint(0, W)
        y = rng.randint(hy + 6, H)
        r = 1 + int((y - hy) / max(1, H - hy) * 4)
        c = mix(far, near, (y - hy) / max(1, H - hy))
        d.ellipse([x, y, x + r * 2, y + r], fill=mix(c, (0, 0, 0), 0.3))
        d.ellipse([x + r, y - 1, x + r * 2, y + r - 1], fill=mix(c, (255, 255, 255), 0.25))


def glow(img, cx, cy, r, color, strength=1.0):
    """柔光：径向渐变叠加。"""
    layer = Image.new('RGB', (W, H), (0, 0, 0))
    ld = ImageDraw.Draw(layer)
    steps = 26
    for i in range(steps, 0, -1):
        t = i / steps
        rr = r * t
        ld.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=tuple(int(c * strength * (1 - t) ** 1.6) for c in color))
    return Image.blend(img, Image.new('RGB', (W, H), (0, 0, 0)), 0).point(lambda v: v) if False else _screen(img, layer)


def _screen(base, add):
    """滤色叠加：比逐像素相加更柔和，不会过曝。"""
    b = base.load()
    a = add.load()
    out = Image.new('RGB', (W, H))
    o = out.load()
    for y in range(H):
        for x in range(W):
            br, bg, bb = b[x, y]
            ar, ag, ab = a[x, y]
            o[x, y] = (255 - (255 - br) * (255 - ar) // 255, 255 - (255 - bg) * (255 - ag) // 255, 255 - (255 - bb) * (255 - ab) // 255)
    return out


def haze(img, color, amount, y0=0, y1=H):
    """整体蒙一层雾：越靠下越浓。"""
    layer = Image.new('L', (W, H), 0)
    ld = ImageDraw.Draw(layer)
    for y in range(max(0, y0), min(H, y1)):
        ld.line([(0, y), (W, y)], fill=int(255 * amount * (y - y0) / max(1, y1 - y0)))
    return Image.composite(Image.new('RGB', (W, H), color), img, layer)


def grain(img, amount=6, seed=7):
    """一点颗粒，让平涂不那么"塑料"。"""
    rng = random.Random(seed)
    noise = Image.new('L', (W // 2, H // 2))
    noise.putdata([128 + rng.randint(-amount, amount) for _ in range((W // 2) * (H // 2))])
    noise = noise.resize((W, H), Image.BILINEAR)
    out = Image.blend(img, Image.merge('RGB', (noise, noise, noise)), 0.05)
    # 暗角：四角压暗一点，视线往画面中间收
    vig = Image.new('L', (W, H), 0)
    vd = ImageDraw.Draw(vig)
    for i in range(36):
        t = i / 36
        inset = int(min(W, H) * 0.5 * t * 0.9)
        vd.rectangle([inset, inset, W - inset, H - inset], outline=int(110 * (1 - t)), width=max(2, H // 36))
    vig = vig.filter(ImageFilter.GaussianBlur(H * 0.09))
    return Image.composite(Image.new('RGB', (W, H), (6, 8, 12)), out, vig.point(lambda v: min(255, int(v * 0.45))))


def P(d, pts, fill):
    d.polygon(pts, fill=fill)


def E(d, box, fill):
    d.ellipse(box, fill=fill)


def R(d, box, fill, r=0):
    if r:
        d.rounded_rectangle(box, radius=r, fill=fill)
    else:
        d.rectangle(box, fill=fill)


def L(d, pts, fill, width=2):
    d.line(pts, fill=fill, width=width, joint='curve')


# ───────── 工地元素 ─────────
def crane(d, x, base_y, h, jib=150, color=(214, 160, 60), flip=False, lit=False):
    """塔吊：塔身 + 驾驶室 + 大臂 + 平衡臂 + 吊钩。"""
    dark = mix(color, (40, 30, 20), 0.35)
    w = max(5, h // 22)
    L(d, [(x - w, base_y), (x - w, base_y - h)], dark, 3)
    L(d, [(x + w, base_y), (x + w, base_y - h)], dark, 3)
    step = h / 9
    for i in range(9):
        y0 = base_y - i * step
        y1 = y0 - step
        L(d, [(x - w, y0), (x + w, y1)], dark, 2)
        L(d, [(x + w, y0), (x - w, y1)], dark, 2)
    top = base_y - h
    dirn = -1 if flip else 1
    L(d, [(x - dirn * jib * 0.35, top + 6), (x + dirn * jib, top + 6)], color, 4)
    L(d, [(x, top - h * 0.09), (x + dirn * jib * 0.7, top + 6)], dark, 2)
    L(d, [(x, top - h * 0.09), (x - dirn * jib * 0.35, top + 6)], dark, 2)
    L(d, [(x, top - h * 0.09), (x, top + 6)], dark, 3)
    R(d, (x - w * 1.6, top + 8, x + w * 1.6, top + 8 + h * 0.045), (70, 80, 96))
    R(d, (x + dirn * jib * 0.55 - 3, top + 8, x + dirn * jib * 0.55 + 3, top + 8 + h * 0.16), dark)
    L(d, [(x + dirn * jib * 0.55, top + 8 + h * 0.16), (x + dirn * jib * 0.55 - 5, top + 8 + h * 0.19)], dark, 2)
    if lit:
        E(d, (x - 4, top - h * 0.09 - 4, x + 4, top - h * 0.09 + 4), (255, 90, 70))


def excavator(d, x, y, s=1.0, color=(236, 178, 50)):
    """挖掘机：履带 + 车身 + 大臂 + 铲斗。"""
    dark = mix(color, (50, 36, 16), 0.4)
    R(d, (x - 46 * s, y - 14 * s, x + 46 * s, y), (50, 52, 58), int(7 * s))
    for i in range(5):
        E(d, (x - 40 * s + i * 18 * s, y - 12 * s, x - 28 * s + i * 18 * s, y - 2 * s), (90, 92, 98))
    R(d, (x - 34 * s, y - 44 * s, x + 22 * s, y - 14 * s), color, int(5 * s))
    R(d, (x - 30 * s, y - 66 * s, x - 4 * s, y - 44 * s), (60, 76, 96), int(4 * s))   # 驾驶室
    R(d, (x - 27 * s, y - 62 * s, x - 8 * s, y - 48 * s), (150, 180, 200))
    L(d, [(x + 14 * s, y - 40 * s), (x + 56 * s, y - 84 * s), (x + 92 * s, y - 40 * s)], dark, max(3, int(9 * s)))
    L(d, [(x + 92 * s, y - 40 * s), (x + 100 * s, y - 18 * s)], dark, max(3, int(7 * s)))
    P(d, [(x + 84 * s, y - 22 * s), (x + 116 * s, y - 22 * s), (x + 106 * s, y - 2 * s), (x + 90 * s, y - 4 * s)], (70, 72, 78))


def building(d, x, y, w, h, floors, color=(196, 188, 172), scaffold=False, windows=True, top_out=False):
    """一栋楼：楼体、背光侧、女儿墙、楼层线、带窗框和反光的窗、底层门洞、壁柱、墙脚。y 是地面。"""
    shade = mix(color, (40, 44, 52), 0.28)
    P(d, [(x, y), (x, y - h), (x + w, y - h), (x + w, y)], color)
    P(d, [(x + w * 0.62, y), (x + w * 0.62, y - h), (x + w, y - h), (x + w, y)], shade)
    R(d, (x - 3, y - h - 7, x + w + 3, y - h), mix(color, (255, 255, 255), 0.18))     # 女儿墙
    L(d, [(x - 3, y - h - 7), (x + w + 3, y - h - 7)], mix(color, (0, 0, 0), 0.25), 2)
    fh = h / floors
    for i in range(1, floors):
        L(d, [(x, y - i * fh), (x + w, y - i * fh)], shade, 2)
    cols = max(3, int(w / 34))
    bay = (w - 24) / cols
    for j in range(0, cols + 1, max(1, cols // 4)):                                   # 壁柱
        xx = x + 12 + j * bay - 3
        L(d, [(xx, y), (xx, y - h)], mix(color, (0, 0, 0), 0.12), 2)
    if windows:
        for i in range(floors):
            for j in range(cols):
                wx = x + 12 + j * bay
                wy0 = y - (i + 1) * fh + fh * 0.28
                wy1 = y - i * fh - fh * 0.14
                glass = (40, 50, 64) if wx + bay * 0.55 > x + w * 0.62 else (56, 68, 84)   # 背光侧的窗更暗
                R(d, (wx, wy0, wx + bay * 0.55, wy1), glass)
                d.rectangle((wx, wy0, wx + bay * 0.55, wy1), outline=mix(color, (255, 255, 255), 0.3), width=1)
                L(d, [(wx + 2, wy0 + 2), (wx + bay * 0.3, wy0 + 2)], mix(glass, (255, 255, 255), 0.45), 1)   # 玻璃反光
                L(d, [(wx + bay * 0.275, wy0), (wx + bay * 0.275, wy1)], mix(color, (0, 0, 0), 0.2), 1)       # 窗棂
        R(d, (x + w * 0.44, y - fh * 0.8, x + w * 0.56, y), (46, 52, 62))             # 底层门洞
    R(d, (x - 2, y - 4, x + w + 2, y), mix(color, (0, 0, 0), 0.35))                    # 墙脚
    if scaffold:
        sc = (120, 138, 150)
        for j in range(0, int(w) + 1, max(18, int(w / 12))):
            L(d, [(x + j, y), (x + j, y - h - 14)], sc, 1)
        for i in range(0, floors + 1):
            L(d, [(x - 4, y - i * fh), (x + w + 4, y - i * fh)], sc, 1)
        L(d, [(x - 4, y - h - 14), (x + w + 4, y - h - 14)], sc, 1)
    if top_out:
        L(d, [(x + w * 0.2, y - h - 30), (x + w * 0.2, y - h)], (120, 60, 50), 2)
        P(d, [(x + w * 0.2, y - h - 30), (x + w * 0.2 + 70, y - h - 18), (x + w * 0.2, y - h - 6)], (206, 50, 46))


def worker(d, x, y, h=92, hat=(246, 200, 60), shirt=(70, 96, 140), vest=None, skin=(214, 170, 134), facing=1, arm=None, squat=False):
    """一个工人：安全帽、脸、脖子、身体、手臂、手、腿、鞋，脚下一道影子。y 是脚底。"""
    if squat:
        h = h * 0.66
    head_r = h * 0.13
    top = y - h
    leg = mix(shirt, (30, 30, 36), 0.5)
    shoe = (40, 38, 40)
    E(d, (x - h * 0.24, y - h * 0.025, x + h * 0.24, y + h * 0.03), mix(leg, (0, 0, 0), 0.55))   # 影子
    if squat:
        R(d, (x - h * 0.16, y - h * 0.34, x + h * 0.16, y - h * 0.08), leg, int(h * 0.05))
        R(d, (x - h * 0.2, y - h * 0.12, x + h * 0.2, y), leg, int(h * 0.05))
        R(d, (x - h * 0.22, y - h * 0.05, x + h * 0.22, y), shoe, int(h * 0.02))
    else:
        R(d, (x - h * 0.11, y - h * 0.46, x - h * 0.01, y - h * 0.03), leg)
        R(d, (x + h * 0.01, y - h * 0.46, x + h * 0.11, y - h * 0.03), leg)
        R(d, (x - h * 0.13, y - h * 0.05, x, y), shoe, int(h * 0.02))
        R(d, (x, y - h * 0.05, x + h * 0.13, y), shoe, int(h * 0.02))
    body_top = top + head_r * 2 + h * 0.03
    body_bottom = y - h * 0.42
    R(d, (x - h * 0.17, body_top, x + h * 0.17, body_bottom), shirt, int(h * 0.05))
    R(d, (x + h * 0.05, body_top + h * 0.02, x + h * 0.17, body_bottom), mix(shirt, (0, 0, 0), 0.22), int(h * 0.05))   # 背光侧
    if vest:
        R(d, (x - h * 0.17, body_top, x - h * 0.07, body_bottom), vest)
        R(d, (x + h * 0.07, body_top, x + h * 0.17, body_bottom), mix(vest, (0, 0, 0), 0.15))
        R(d, (x - h * 0.17, y - h * 0.62, x + h * 0.17, y - h * 0.57), (236, 236, 220))
    P(d, [(x - h * 0.06, body_top), (x + h * 0.06, body_top), (x, body_top + h * 0.06)], mix(shirt, (255, 255, 255), 0.25))   # 领口
    if arm == 'up':
        end = (x + facing * h * 0.3, body_top - h * 0.16)
        L(d, [(x + facing * h * 0.14, body_top + h * 0.06), end], shirt, max(3, int(h * 0.07)))
    elif arm == 'forward':
        end = (x + facing * h * 0.34, body_top + h * 0.14)
        L(d, [(x + facing * h * 0.12, body_top + h * 0.1), end], shirt, max(3, int(h * 0.07)))
    else:
        end = (x + facing * h * 0.18, body_top + h * 0.3)
        L(d, [(x + facing * h * 0.15, body_top + h * 0.05), end], shirt, max(3, int(h * 0.07)))
    E(d, (end[0] - h * 0.035, end[1] - h * 0.035, end[0] + h * 0.035, end[1] + h * 0.035), skin)   # 手
    R(d, (x - head_r * 0.4, top + head_r * 2.2, x + head_r * 0.4, body_top + h * 0.03), mix(skin, (0, 0, 0), 0.15))   # 脖子   # 脖子
    E(d, (x - head_r, top + head_r * 0.9, x + head_r, top + head_r * 2.9), skin)
    ex = x + facing * head_r * 0.35
    E(d, (ex - head_r * 0.16, top + head_r * 1.75, ex + head_r * 0.16, top + head_r * 2.07), (40, 32, 28))   # 眼睛
    if hat:
        E(d, (x - head_r * 1.15, top, x + head_r * 1.15, top + head_r * 1.9), hat)
        R(d, (x - head_r * 1.35, top + head_r * 1.45, x + head_r * 1.35 + facing * head_r * 0.5, top + head_r * 1.85), mix(hat, (40, 30, 20), 0.25))
        L(d, [(x - head_r * 0.7, top + head_r * 0.5), (x - head_r * 0.1, top + head_r * 0.2)], mix(hat, (255, 255, 255), 0.4), max(1, int(h * 0.02)))   # 帽顶高光
    else:
        E(d, (x - head_r * 1.05, top + head_r * 0.3, x + head_r * 1.05, top + head_r * 1.9), (52, 46, 44))
        R(d, (x - head_r * 1.0, top + head_r * 1.2, x + head_r * 1.0, top + head_r * 1.7), skin)
        E(d, (ex - head_r * 0.16, top + head_r * 1.75, ex + head_r * 0.16, top + head_r * 2.07), (40, 32, 28))


def person(d, x, y, h=100, coat=(60, 70, 92), skin=(226, 190, 160), hair=(50, 46, 46), facing=1, arm=None, hat=None):
    """不戴安全帽的人（甲方、家长、学生）：影子、腿、鞋、外套、手、脖子、头发、眼睛。"""
    head_r = h * 0.12
    top = y - h
    leg = mix(coat, (20, 20, 26), 0.6)
    shoe = (36, 34, 36)
    E(d, (x - h * 0.22, y - h * 0.025, x + h * 0.22, y + h * 0.03), mix(leg, (0, 0, 0), 0.55))
    R(d, (x - h * 0.1, y - h * 0.48, x - h * 0.01, y - h * 0.03), leg)
    R(d, (x + h * 0.01, y - h * 0.48, x + h * 0.1, y - h * 0.03), leg)
    R(d, (x - h * 0.12, y - h * 0.05, x, y), shoe, int(h * 0.02))
    R(d, (x, y - h * 0.05, x + h * 0.12, y), shoe, int(h * 0.02))
    body_top = top + head_r * 2 + h * 0.03
    body_bottom = y - h * 0.44
    R(d, (x - h * 0.16, body_top, x + h * 0.16, body_bottom), coat, int(h * 0.06))
    R(d, (x + h * 0.05, body_top + h * 0.02, x + h * 0.16, body_bottom), mix(coat, (0, 0, 0), 0.22), int(h * 0.06))
    P(d, [(x - h * 0.07, body_top), (x + h * 0.07, body_top), (x, body_top + h * 0.09)], mix(coat, (255, 255, 255), 0.35))
    if arm == 'forward':
        end = (x + facing * h * 0.36, body_top + h * 0.16)
        L(d, [(x + facing * h * 0.12, body_top + h * 0.1), end], coat, max(3, int(h * 0.07)))
    elif arm == 'up':
        end = (x + facing * h * 0.26, body_top - h * 0.2)
        L(d, [(x + facing * h * 0.13, body_top + h * 0.06), end], coat, max(3, int(h * 0.07)))
    else:
        end = (x + facing * h * 0.17, body_top + h * 0.3)
        L(d, [(x + facing * h * 0.14, body_top + h * 0.05), end], coat, max(3, int(h * 0.07)))
    E(d, (end[0] - h * 0.035, end[1] - h * 0.035, end[0] + h * 0.035, end[1] + h * 0.035), skin)
    R(d, (x - head_r * 0.4, top + head_r * 2.2, x + head_r * 0.4, body_top + h * 0.03), mix(skin, (0, 0, 0), 0.15))   # 脖子
    E(d, (x - head_r, top + head_r * 0.9, x + head_r, top + head_r * 2.9), skin)
    ex = x + facing * head_r * 0.35
    if hat:
        E(d, (x - head_r * 1.15, top, x + head_r * 1.15, top + head_r * 1.9), hat)
    else:
        E(d, (x - head_r * 1.08, top + head_r * 0.15, x + head_r * 1.08, top + head_r * 1.95), hair)
        R(d, (x - head_r * 1.0, top + head_r * 1.15, x + head_r * 1.0, top + head_r * 1.75), skin)
    E(d, (ex - head_r * 0.16, top + head_r * 1.75, ex + head_r * 0.16, top + head_r * 2.07), (40, 32, 28))


def fence(d, y, color=(70, 110, 160), h=46):
    R(d, (0, y - h, W, y), color)
    for x in range(0, W, 56):
        L(d, [(x, y - h), (x, y)], mix(color, (20, 30, 50), 0.35), 2)
    L(d, [(0, y - h + 8), (W, y - h + 8)], (236, 236, 230), 3)


def rain(img, d, n=260, seed=3, color=(200, 214, 230), length=26):
    rng = random.Random(seed)
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for _ in range(n):
        x = rng.randint(-40, W)
        y = rng.randint(-40, H)
        ld.line([(x, y), (x - length * 0.28, y + length)], fill=color + (rng.randint(60, 150),), width=1)
    return Image.alpha_composite(img.convert('RGBA'), layer).convert('RGB')


def mist(img, color, amount, y0, y1, seed=5):
    rng = random.Random(seed)
    layer = Image.new('L', (W, H), 0)
    ld = ImageDraw.Draw(layer)
    for _ in range(16):
        cx = rng.randint(-100, W + 100)
        cy = rng.randint(y0, y1)
        rw = rng.randint(260, 560)
        rh = rng.randint(30, 80)
        ld.ellipse([cx - rw, cy - rh, cx + rw, cy + rh], fill=int(255 * amount * rng.uniform(0.5, 1)))
    layer = layer.filter(ImageFilter.GaussianBlur(34))
    return Image.composite(Image.new('RGB', (W, H), color), img, layer)


def rebar(d, x, y, w, h, n=7, color=(128, 76, 60)):
    """成捆的螺纹钢。"""
    for i in range(n):
        yy = y - h + i * (h / n)
        L(d, [(x, yy), (x + w, yy)], mix(color, (30, 20, 16), 0.25 * (i % 2)), 3)
    for j in range(3):
        xx = x + w * (0.15 + j * 0.35)
        L(d, [(xx, y - h - 3), (xx, y + 3)], (60, 62, 68), 3)


def truck(d, x, y, s=1.0, color=(200, 70, 60)):
    R(d, (x - 70 * s, y - 34 * s, x + 40 * s, y - 8 * s), (96, 100, 108), int(4 * s))
    R(d, (x + 40 * s, y - 52 * s, x + 78 * s, y - 8 * s), color, int(6 * s))
    R(d, (x + 50 * s, y - 46 * s, x + 72 * s, y - 28 * s), (150, 180, 200))
    for wx in (x - 46 * s, x - 6 * s, x + 58 * s):
        E(d, (wx - 11 * s, y - 20 * s, wx + 11 * s, y + 2 * s), (40, 42, 48))


# ───────── 25 个场景 ─────────
def groundbreaking():
    img, d, hy = canvas((96, 108, 124), (236, 196, 150), 0.5)
    ground(d, hy, (112, 92, 72), (150, 130, 108))
    # 远处几台挖掘机
    for x, s in ((300, 0.5), (470, 0.42), (640, 0.36)):
        excavator(d, x, hy + 6, s, mix((236, 178, 50), (150, 130, 110), 0.45))
    # 泥泞的车辙
    for i in range(7):
        y = hy + 40 + i * 34
        L(d, [(0, y + 20), (300, y), (700, y + 26), (W, y + 10)], mix((86, 70, 54), (120, 100, 80), i / 7), 3 + i)
    img = mist(img, (226, 214, 200), 0.5, hy - 120, hy + 40, seed=11)
    d = ImageDraw.Draw(img)
    # 中年男人把图纸递向镜头
    person(d, 380, 706, 330, coat=(54, 66, 90), arm='forward', facing=-1)
    R(d, (150, 430, 300, 462), (232, 232, 224), 14)   # 图纸卷
    E(d, (150, 430, 174, 462), (206, 206, 198))
    R(d, (214, 426, 226, 466), (190, 60, 50))
    return grain(glow(img, 980, 250, 300, (255, 200, 130), 0.5))


def blueprint():
    img, d, hy = canvas((46, 52, 62), (30, 34, 42), 0.2, clouds=0, hills=False)
    # 集装箱办公室内壁
    for x in range(0, W, 64):
        L(d, [(x, 0), (x, H)], (58, 66, 78), 2)
    R(d, (0, 0, W, 70), (38, 44, 54))
    # 桌子
    P(d, [(120, 380), (1020, 380), (1160, 720), (40, 720)], (140, 104, 70))
    P(d, [(120, 380), (1020, 380), (1040, 404), (100, 404)], (170, 130, 90))
    # 校园总图
    P(d, [(200, 420), (880, 420), (960, 680), (120, 680)], (236, 232, 216))
    ink = (60, 84, 120)
    R(d, (300, 470, 470, 560), None) if False else None
    d.rectangle((300, 470, 470, 560), outline=ink, width=3)       # 教学楼
    d.rectangle((340, 440, 430, 470), outline=ink, width=3)
    d.rectangle((560, 480, 640, 540), outline=ink, width=3)       # 宿舍
    d.rectangle((700, 500, 760, 550), outline=ink, width=3)
    d.rectangle((640, 600, 820, 640), outline=ink, width=3)       # 操场
    for i in range(4):
        L(d, [(470, 500 + i * 16), (560, 500 + i * 16)], ink, 2)
    L(d, [(470, 520), (560, 520)], (190, 70, 60), 4)              # 手指划过的线
    # 粗糙的手指
    P(d, [(560, 560), (640, 520), (700, 470), (724, 492), (660, 548), (590, 600)], (206, 160, 126))
    P(d, [(700, 470), (724, 492), (744, 480), (724, 462)], (228, 200, 180))
    # 台灯
    L(d, [(900, 380), (900, 250), (820, 210)], (60, 62, 70), 6)
    P(d, [(770, 200), (850, 180), (866, 232), (790, 250)], (70, 74, 84))
    img = glow(img, 810, 300, 330, (255, 214, 150), 0.75)
    d = ImageDraw.Draw(img)
    # 保温杯和安全帽
    R(d, (930, 330, 968, 392), (190, 60, 56), 6)
    R(d, (930, 322, 968, 334), (60, 60, 66), 4)
    E(d, (160, 330, 250, 392), (246, 200, 60))
    R(d, (150, 368, 262, 382), (206, 160, 40), 6)
    return grain(img)


def old_well():
    img, d, hy = canvas((150, 176, 196), (214, 210, 196), 0.42)
    ground(d, hy, (120, 100, 78), (150, 130, 104))
    # 基坑：坑壁 + 坑底
    P(d, [(120, hy + 40), (980, hy + 40), (1120, H), (0, H)], (98, 82, 64))
    P(d, [(120, hy + 40), (980, hy + 40), (960, hy + 62), (140, hy + 62)], (132, 112, 88))
    P(d, [(180, 470), (900, 470), (1010, 700), (60, 700)], (84, 70, 56))
    # 挖掘机铲斗停在半空
    L(d, [(760, 120), (620, 260), (560, 330)], (196, 146, 40), 20)
    P(d, [(520, 320), (610, 310), (600, 380), (540, 388)], (70, 72, 78))
    # 青石井栏（带青苔）
    cx, cy = 470, 560
    E(d, (cx - 110, cy - 40, cx + 110, cy + 56), (128, 136, 130))
    E(d, (cx - 96, cy - 30, cx + 96, cy + 42), (150, 158, 150))
    E(d, (cx - 76, cy - 20, cx + 76, cy + 28), (86, 110, 124))    # 井水映着天
    E(d, (cx - 60, cy - 14, cx + 20, cy + 4), (150, 176, 190))
    for i, (mx, my) in enumerate(((cx - 96, cy + 10), (cx + 70, cy - 20), (cx - 30, cy + 46), (cx + 100, cy + 26), (cx + 30, cy - 34))):
        E(d, (mx - 18, my - 8, mx + 18, my + 8), (86, 122, 78))
    # 老木匠蹲在坑边
    worker(d, 300, 470, 190, hat=(70, 110, 168), shirt=(86, 96, 108), skin=(176, 128, 96), squat=True, facing=1)
    return grain(img)


def typhoon():
    img, d, hy = canvas((46, 52, 62), (96, 104, 112), 0.56, clouds=0, hills=False)
    # 乌云压顶
    rng = random.Random(4)
    for _ in range(26):
        cx = rng.randint(-100, W + 100)
        cy = rng.randint(-40, 260)
        rw = rng.randint(160, 360)
        rh = rng.randint(40, 90)
        E(d, (cx - rw, cy - rh, cx + rw, cy + rh), mix((40, 46, 56), (70, 78, 88), rng.random()))
    ground(d, hy, (92, 90, 84), (120, 118, 110))
    # 十几台塔吊，吊臂全部转向同一个方向
    for i in range(11):
        x = 120 + i * 104 + rng.randint(-14, 14)
        h = rng.randint(190, 300)
        crane(d, x, hy + 30 + i % 3 * 6, h, jib=120, color=mix((214, 160, 60), (70, 74, 80), 0.35 + 0.05 * (i % 3)), flip=False)
    # 拉紧缆风绳的工人
    for x in (220, 330, 520, 640):
        worker(d, x, 660, 96, shirt=(70, 96, 140), vest=(238, 120, 40), arm='up', facing=1)
        L(d, [(x + 22, 580), (x + 120, 430)], (200, 200, 190), 2)
    # 被风掀起的防尘网
    P(d, [(700, 640), (900, 560), (1010, 600), (980, 700), (720, 706)], (90, 140, 110))
    P(d, [(900, 560), (1040, 470), (1090, 520), (1010, 600)], (104, 156, 124))
    img = rain(img, d, 220, seed=9, color=(190, 200, 214), length=34)
    return grain(img, seed=3)


def heat():
    img, d, hy = canvas((250, 236, 190), (255, 244, 214), 0.5)
    E(d, (820, 60, 1000, 240), (255, 252, 236))
    ground(d, hy, (206, 180, 130), (232, 212, 168))
    # 钢筋堆反着白光
    rebar(d, 180, 600, 320, 80, 8, (150, 110, 96))
    P(d, [(200, 520), (480, 520), (460, 540), (220, 540)], (255, 255, 246))
    # 脚手架下的树荫
    R(d, (600, 380, 640, 640), (120, 88, 60))
    E(d, (520, 240, 760, 440), (96, 130, 80))
    E(d, (600, 200, 800, 380), (110, 146, 90))
    for x in range(640, 900, 44):
        L(d, [(x, 640), (x, 420)], (130, 140, 150), 2)
    for y in range(440, 640, 44):
        L(d, [(640, y), (900, y)], (130, 140, 150), 2)
    # 抬着绿豆汤的阿芳
    worker(d, 470, 650, 150, hat=(246, 246, 240), shirt=(226, 222, 212), skin=(236, 200, 170), arm='forward', facing=1)
    R(d, (440, 540, 480, 566), (236, 232, 220))
    R(d, (500, 548, 560, 580), (150, 44, 48))
    # 围过来的工人
    for x in (700, 770, 840):
        worker(d, x, 640, 110, shirt=(70, 96, 140), skin=(176, 128, 96), facing=-1)
    img = glow(img, 910, 150, 420, (255, 240, 190), 0.6)
    return grain(img)


def envelope():
    img, d, hy = canvas((60, 50, 70), (150, 96, 80), 0.5, clouds=3, hills=False)
    ground(d, hy, (40, 38, 44), (66, 60, 66), texture=False)
    # 车窗外塔吊的剪影
    for x, h in ((700, 260), (860, 320), (1040, 240)):
        crane(d, x, hy + 6, h, jib=130, color=(36, 32, 44), flip=(x % 2 == 0))
    # 围挡
    R(d, (0, hy - 30, W, hy + 30), (44, 50, 66))
    # 黑色轿车的车内
    P(d, [(0, 250), (W, 250), (W, 720), (0, 720)], (24, 24, 30))
    R(d, (0, 230, W, 262), (34, 34, 42))
    P(d, [(120, 262), (1120, 262), (1060, 430), (180, 430)], (58, 60, 74))   # 车窗
    P(d, [(180, 430), (1060, 430), (1040, 448), (200, 448)], (20, 20, 26))
    # 副驾驶座
    P(d, [(160, 470), (620, 450), (700, 720), (80, 720)], (46, 44, 54))
    R(d, (220, 380, 560, 470), (52, 50, 60), 30)
    # 鼓鼓的牛皮纸袋
    P(d, [(330, 480), (560, 470), (590, 650), (310, 664)], (196, 150, 96))
    P(d, [(330, 480), (560, 470), (566, 500), (326, 510)], (214, 170, 116))
    P(d, [(440, 478), (470, 476), (476, 520), (444, 522)], (170, 126, 78))
    E(d, (330, 600, 600, 690), (176, 132, 82))
    img = glow(img, 700, 380, 380, (255, 150, 90), 0.35)
    return grain(img, seed=5)


def flooded_pit():
    img, d, hy = canvas((84, 92, 104), (130, 138, 148), 0.44, clouds=0, hills=False)
    ground(d, hy, (86, 80, 72), (110, 102, 92), texture=False)
    P(d, [(100, hy + 50), (1000, hy + 50), (1130, H), (0, H)], (92, 80, 66))
    P(d, [(160, 480), (920, 480), (1040, 700), (50, 700)], (118, 104, 82))      # 坑里的浑水
    for i in range(5):
        L(d, [(200 + i * 40, 520 + i * 34), (860 - i * 30, 520 + i * 34)], (140, 126, 102), 2)
    # 掉土的边坡
    for x in range(140, 300, 22):
        E(d, (x, 470 + (x % 3) * 8, x + 8, 478 + (x % 3) * 8), (96, 82, 66))
    # 打黑伞的人站在坑边
    person(d, 360, 470, 170, coat=(50, 56, 70), hat=None)
    P(d, [(280, 320), (440, 320), (410, 280), (310, 280)], (30, 30, 36))
    L(d, [(360, 320), (360, 380)], (30, 30, 36), 3)
    img = glow(img, 820, 420, 260, (255, 220, 160), 0.35)
    img = rain(img, ImageDraw.Draw(img), 320, seed=6, color=(206, 216, 230), length=30)
    return grain(img)


def spring_festival():
    img, d, hy = canvas((236, 206, 170), (250, 232, 204), 0.52)
    ground(d, hy, (176, 160, 140), (206, 192, 170))
    # 还没封顶的楼
    building(d, 760, hy + 4, 260, 210, 6, scaffold=True)
    # 食堂门口
    R(d, (80, 250, 640, hy + 30), (206, 198, 184))
    R(d, (80, 230, 640, 256), (150, 60, 50))
    R(d, (300, 330, 440, hy + 30), (70, 52, 44))
    # 红纸和春联（不写字，只画红纸）
    R(d, (250, 300, 290, 470), (196, 44, 40))
    R(d, (450, 300, 490, 470), (196, 44, 40))
    R(d, (300, 280, 440, 306), (196, 44, 40))
    # 两个红灯笼
    for x in (200, 540):
        L(d, [(x, 256), (x, 286)], (60, 40, 30), 2)
        E(d, (x - 30, 286, x + 30, 350), (214, 50, 44))
        R(d, (x - 14, 280, x + 14, 290), (236, 190, 80))
        R(d, (x - 14, 346, x + 14, 356), (236, 190, 80))
        L(d, [(x, 356), (x, 384)], (236, 190, 80), 3)
    # 拖着行李箱和编织袋的工人
    for i, x in enumerate((150, 250, 520, 610)):
        worker(d, x, 640 + (i % 2) * 20, 150, shirt=(70, 96, 140) if i % 2 else (120, 90, 70), skin=(176, 128, 96), facing=1)
    R(d, (190, 560, 250, 660), (60, 90, 150), 8)       # 行李箱
    L(d, [(220, 560), (220, 530)], (60, 60, 66), 4)
    P(d, [(560, 580), (660, 580), (680, 660), (540, 660)], (190, 60, 60))   # 编织袋
    for y in range(596, 660, 20):
        L(d, [(552, y), (672, y)], (236, 236, 230), 3)
    img = glow(img, 1000, 200, 380, (255, 226, 170), 0.5)
    return grain(img)


def wage_protest():
    img, d, hy = canvas((176, 184, 196), (226, 222, 214), 0.5, clouds=4, hills=True)
    ground(d, hy, (150, 146, 140), (186, 182, 174))
    # 项目部板房
    R(d, (120, 230, 900, hy + 20), (214, 210, 200))
    R(d, (120, 210, 900, 236), (70, 110, 160))
    for x in range(160, 880, 120):
        R(d, (x, 290, x + 70, 380), (120, 140, 160))
    R(d, (470, 330, 560, hy + 20), (70, 80, 96))
    # 三十多个工人沉默地站着（排成几排，远处的小、近处的大）
    for row, (n, y, h, shade) in enumerate(((11, 470, 70, 0.35), (10, 540, 92, 0.2), (9, 640, 124, 0.0))):
        for i in range(n):
            x = 200 + i * (560 / n) + (row % 2) * 18
            worker(d, x, y, h, shirt=mix((70, 96, 140), (150, 150, 150), shade), skin=mix((176, 128, 96), (190, 170, 150), shade), hat=mix((246, 200, 60), (200, 190, 160), shade), facing=1)
    # 系围裙的女人挤在人群前面
    worker(d, 420, 690, 150, hat=(246, 246, 240), shirt=(226, 222, 212), skin=(236, 200, 170), facing=1)
    R(d, (392, 600, 448, 680), (150, 44, 48))
    return grain(img, seed=9)


def steel_price():
    img, d, hy = canvas((170, 186, 204), (220, 220, 210), 0.5)
    ground(d, hy, (150, 144, 134), (186, 180, 168))
    for x, h in ((240, 200), (980, 260)):
        crane(d, x, hy + 4, h, jib=120, color=(190, 170, 130))
    # 成捆的螺纹钢
    rebar(d, 120, 520, 420, 150, 12)
    rebar(d, 300, 640, 480, 150, 12, (112, 68, 54))
    # 报价单和计算器
    P(d, [(380, 500), (760, 470), (840, 700), (420, 720)], (244, 242, 232))
    for i in range(6):
        L(d, [(430, 540 + i * 24), (740, 516 + i * 24)], (150, 156, 166), 3)
    L(d, [(430, 540), (560, 530)], (190, 60, 50), 4)
    R(d, (760, 560, 900, 690), (60, 64, 72), 10)
    R(d, (776, 576, 884, 614), (150, 170, 150), 4)
    for i in range(3):
        for j in range(3):
            R(d, (780 + i * 36, 626 + j * 20, 808 + i * 36, 642 + j * 20), (190, 192, 198), 3)
    # 按住纸的手指
    P(d, [(300, 620), (400, 560), (440, 580), (350, 660)], (206, 160, 126))
    img = img.filter(ImageFilter.GaussianBlur(0))
    return grain(img)


def change_order():
    img, d, hy = canvas((204, 214, 224), (232, 232, 226), 0.3, clouds=3, hills=False)
    # 窗外正在长高的教学楼
    R(d, (700, 80, 1180, 380), (196, 214, 226))
    building(d, 760, 380, 360, 230, 6, scaffold=True, color=(206, 198, 182))
    R(d, (690, 70, 1190, 88), (90, 96, 110))
    R(d, (690, 70, 706, 392), (90, 96, 110))
    L(d, [(940, 88), (940, 380)], (90, 96, 110), 4)
    R(d, (0, 0, W, 80), (230, 226, 216))
    # 会议桌
    P(d, [(60, 400), (1220, 400), (1280, 720), (0, 720)], (120, 86, 60))
    # 变更单（盖红章）
    P(d, [(220, 440), (620, 430), (660, 690), (240, 700)], (246, 244, 236))
    for i in range(7):
        L(d, [(270, 480 + i * 26), (580, 470 + i * 26)], (150, 156, 166), 3)
    E(d, (500, 590, 580, 670), (206, 56, 48))
    E(d, (514, 604, 566, 656), (246, 244, 236))
    # 修改过的图纸
    P(d, [(660, 470), (1040, 460), (1090, 700), (690, 706)], (226, 232, 240))
    d.rectangle((720, 510, 900, 620), outline=(60, 84, 120), width=3)
    d.rectangle((920, 540, 1010, 640), outline=(60, 84, 120), width=3)
    E(d, (690, 490, 780, 560), None) if False else None
    d.ellipse((690, 490, 790, 570), outline=(206, 56, 48), width=5)
    L(d, [(760, 600), (840, 660)], (206, 56, 48), 5)
    # 拿红笔的手
    P(d, [(880, 700), (960, 640), (1000, 660), (930, 720)], (214, 170, 134))
    L(d, [(930, 640), (860, 590)], (206, 56, 48), 8)
    return grain(img)


def inspection():
    img, d, hy = canvas((176, 188, 200), (214, 220, 224), 0.36, clouds=2, hills=True)
    ground(d, hy, (150, 152, 154), (190, 192, 194))
    # 混凝土柱
    R(d, (420, 60, 560, 640), (176, 178, 180))
    R(d, (500, 60, 560, 640), (150, 152, 156))
    # 钻芯机
    R(d, (300, 470, 420, 500), (70, 110, 168), 6)
    R(d, (330, 380, 392, 470), (60, 64, 72), 6)
    R(d, (350, 250, 372, 380), (120, 124, 130))
    L(d, [(361, 250), (361, 300)], (206, 60, 50), 10)
    # 回弹仪和记录本
    R(d, (600, 600, 700, 618), (60, 64, 72), 6)
    R(d, (720, 580, 840, 640), (236, 232, 216), 4)
    # 围着的几个人
    for x, hat, shirt in ((220, (238, 238, 232), (38, 58, 92)), (640, (246, 200, 60), (70, 96, 140)), (780, (238, 238, 232), (170, 204, 232)), (900, (214, 62, 54), (60, 72, 96))):
        worker(d, x, 660, 170, hat=hat, shirt=shirt, skin=(206, 164, 130), facing=1 if x < 500 else -1)
    return grain(img)


def night_noise():
    img, d, hy = canvas((16, 20, 36), (40, 46, 70), 0.5, clouds=0, hills=False)
    ground(d, hy, (20, 22, 30), (30, 32, 44), texture=False)
    # 工地塔吊亮着刺眼的灯
    for x, h in ((620, 300), (860, 360), (1060, 280)):
        crane(d, x, hy + 10, h, jib=150, color=(70, 76, 96), lit=True)
    img = glow(img, 660, 250, 240, (255, 244, 200), 0.9)
    img = glow(img, 900, 190, 260, (255, 244, 200), 0.9)
    d = ImageDraw.Draw(img)
    # 近景：居民楼的一扇窗
    R(d, (0, 0, 560, H), (28, 30, 40))
    R(d, (70, 130, 500, 540), (52, 58, 74))
    d.rectangle((70, 130, 500, 540), outline=(150, 140, 120), width=8)
    L(d, [(285, 130), (285, 540)], (150, 140, 120), 5)
    # 窗帘拉开一角（只占窗左侧一小块）
    P(d, [(70, 130), (170, 130), (120, 540), (70, 540)], (150, 60, 60))
    P(d, [(430, 130), (500, 130), (500, 540), (470, 540)], (132, 52, 52))
    # 窗里举着手机在拍的人
    person(d, 300, 720, 330, coat=(70, 80, 110), arm='up', facing=1)
    R(d, (352, 392, 396, 478), (20, 20, 24), 6)
    R(d, (358, 400, 390, 460), (150, 190, 220), 3)
    return grain(img, seed=2)


def accident():
    """只画物件：摔裂的黄色安全帽、警示带、远处救护车灯光。不出现任何人物。"""
    img, d, hy = canvas((70, 78, 90), (120, 128, 138), 0.46, clouds=0, hills=False)
    ground(d, hy, (150, 150, 148), (176, 176, 172))
    # 远处的救护车灯光（虚化）
    img = glow(img, 980, 300, 150, (255, 80, 70), 0.8)
    img = glow(img, 1040, 300, 150, (90, 140, 255), 0.8)
    d = ImageDraw.Draw(img)
    R(d, (940, 300, 1080, 350), (226, 228, 230), 8)
    # 红白警示带
    for i in range(12):
        x0 = -40 + i * 120
        P(d, [(x0, 250), (x0 + 60, 250), (x0 + 40, 290), (x0 - 20, 290)], (206, 50, 46) if i % 2 else (240, 240, 236))
    L(d, [(0, 270), (W, 270)], (206, 50, 46), 2)
    # 摔裂的黄色安全帽
    E(d, (360, 430, 640, 600), (246, 200, 60))
    R(d, (330, 540, 690, 584), (206, 160, 40), 16)
    P(d, [(470, 432), (500, 500), (476, 540), (520, 596)], (120, 96, 40))
    P(d, [(500, 500), (560, 520), (520, 596)], (70, 66, 60))
    L(d, [(500, 500), (560, 520), (600, 500)], (120, 96, 40), 4)
    E(d, (330, 596, 690, 640), (120, 120, 116))
    return grain(img, seed=4)


def checklist():
    img, d, hy = canvas((30, 30, 38), (20, 20, 26), 0.2, clouds=0, hills=False)
    R(d, (0, 0, W, 200), (40, 40, 48))
    # 桌子
    P(d, [(80, 330), (1200, 330), (1280, 720), (0, 720)], (112, 84, 60))
    # 台灯
    L(d, [(1040, 330), (1040, 170), (930, 130)], (60, 62, 70), 7)
    P(d, [(860, 120), (960, 96), (980, 160), (884, 180)], (70, 74, 84))
    img = glow(img, 900, 300, 420, (255, 216, 150), 0.85)
    d = ImageDraw.Draw(img)
    # 一摞检查表
    for i in range(5):
        P(d, [(250 + i * 6, 400 - i * 8), (640 + i * 6, 390 - i * 8), (680 + i * 6, 660 - i * 6), (270 + i * 6, 672 - i * 6)], (240 - i * 4, 238 - i * 4, 228 - i * 4))
    for i in range(8):
        L(d, [(310, 440 + i * 26), (600, 430 + i * 26)], (150, 156, 166), 3)
    d.ellipse((340, 500, 430, 560), outline=(206, 56, 48), width=5)
    d.ellipse((480, 600, 580, 660), outline=(206, 56, 48), width=5)
    # 没盖笔帽的笔
    L(d, [(700, 600), (860, 520)], (206, 56, 48), 9)
    L(d, [(700, 600), (684, 608)], (40, 40, 46), 5)
    # 画满小勾的笔记本
    P(d, [(760, 420), (1060, 410), (1110, 660), (790, 672)], (236, 226, 196))
    for i in range(7):
        for j in range(6):
            x = 800 + j * 40
            y = 450 + i * 28
            L(d, [(x, y), (x + 6, y + 8), (x + 16, y - 6)], (70, 110, 80), 3)
    return grain(img, seed=6)


def gaokao():
    img, d, hy = canvas((170, 196, 220), (228, 226, 214), 0.56)
    ground(d, hy, (170, 160, 144), (204, 196, 178))
    crane(d, 300, hy + 40, 460, jib=260, color=(214, 160, 60))
    R(d, (250, 120, 350, 180), (70, 80, 96), 6)   # 塔吊驾驶室
    # 板房
    R(d, (620, 300, 1180, hy + 30), (214, 210, 200))
    R(d, (620, 280, 1180, 306), (70, 110, 160))
    R(d, (860, 360, 960, hy + 30), (70, 80, 96))
    # 晒黑的中年男人搓着手站在门口
    worker(d, 760, 690, 250, hat=None, shirt=(70, 86, 110), vest=(238, 120, 40), skin=(176, 128, 96), facing=1, arm='forward')
    E(d, (724, 486, 796, 548), (176, 128, 96))
    E(d, (716, 462, 804, 536), (52, 44, 40))
    # 亮着的手机：女儿穿校服的照片
    R(d, (800, 560, 872, 660), (30, 30, 36), 8)
    R(d, (806, 568, 866, 652), (190, 214, 236), 4)
    E(d, (822, 584, 850, 612), (236, 200, 170))
    P(d, [(812, 652), (818, 620), (854, 620), (860, 652)], (58, 104, 176))
    img = glow(img, 836, 610, 110, (200, 226, 255), 0.6)
    return grain(img)


def truss():
    img, d, hy = canvas((250, 176, 110), (252, 216, 150), 0.62)
    ground(d, hy, (120, 104, 88), (160, 140, 116))
    # 体育馆主体
    R(d, (140, 380, 1100, hy + 20), (190, 184, 172))
    for x in range(180, 1080, 90):
        R(d, (x, 420, x + 50, hy + 10), (86, 96, 110))
    # 被吊起的钢网架：上层弦杆、近处下层弦杆、两者之间的斜腹杆（近大远小，有厚度）
    top = 190
    n = 12
    step = 62
    x0 = 230
    for i in range(n + 1):
        x = x0 + i * step
        L(d, [(x, top), (x + step * 0.55, top + 76)], (96, 102, 114), 3)          # 斜腹杆（朝右）
        L(d, [(x + step * 0.55, top + 76), (x + step, top)], (84, 90, 102), 3)
        L(d, [(x, top), (x, top + 76)], (76, 82, 96), 2)                           # 竖杆
    L(d, [(x0, top), (x0 + n * step, top)], (64, 70, 86), 6)                       # 上弦杆
    L(d, [(x0, top + 76), (x0 + n * step + step * 0.55, top + 76)], (64, 70, 86), 6)  # 下弦杆
    for i in range(n + 1):                                                         # 上层网格（远，浅色）
        x = x0 + i * step
        L(d, [(x, top), (x + step * 0.5, top - 22)], (150, 140, 130), 2)
        L(d, [(x + step * 0.5, top - 22), (x + step, top)], (150, 140, 130), 2)
    L(d, [(x0, top - 22), (x0 + n * step + step * 0.5, top - 22)], (140, 130, 122), 3)
    # 吊索
    for x in (300, 480, 660, 840, 980):
        L(d, [(x, top - 22), (640, 60)], (60, 60, 66), 2)
    # 起重机
    crane(d, 640, hy + 40, 560, jib=300, color=(214, 160, 60))
    crane(d, 140, hy + 30, 380, jib=200, color=(190, 150, 70), flip=True)
    # 夕阳穿过网格的影子
    for i in range(13):
        x = 240 + i * 64
        P(d, [(x, 420), (x + 40, 420), (x + 100, hy + 10), (x + 60, hy + 10)], (150, 140, 124))
    img = glow(img, 1100, 300, 520, (255, 190, 110), 0.7)
    return grain(img)


def apprentice():
    img, d, hy = canvas((70, 60, 48), (110, 92, 66), 0.3, clouds=0, hills=False)
    # 木工棚：木柱和顶
    for x in range(0, W, 150):
        R(d, (x, 0, x + 22, H), (86, 64, 44))
    P(d, [(0, 0), (W, 0), (W, 110), (0, 150)], (58, 46, 36))
    ground(d, 560, (120, 96, 68), (140, 114, 82), 0)
    # 光从棚顶缝隙漏下来
    for x, w in ((360, 40), (620, 60), (900, 36)):
        P(d, [(x, 110), (x + w, 110), (x + w + 120, 720), (x - 40, 720)], (236, 206, 150))
    img = img.filter(ImageFilter.GaussianBlur(0))
    d = ImageDraw.Draw(img)
    # 老师傅在刨木头
    R(d, (300, 560, 760, 600), (176, 134, 90))        # 木料
    R(d, (320, 600, 740, 612), (140, 104, 68))
    worker(d, 380, 660, 210, hat=(70, 110, 168), shirt=(86, 96, 108), skin=(176, 128, 96), facing=1, arm='forward')
    R(d, (470, 520, 560, 548), (120, 88, 60), 6)      # 刨子
    # 卷起的木花
    for i, (x, y) in enumerate(((600, 640), (650, 660), (700, 640), (560, 670), (740, 668))):
        d.arc((x, y, x + 40, y + 30), 20, 300, fill=(232, 206, 160), width=5)
    # 瘦高的少年蹲着看
    worker(d, 860, 680, 220, hat=(240, 196, 60), shirt=(92, 104, 118), skin=(176, 128, 96), facing=-1, squat=True)
    return grain(img)


def topping_out():
    img, d, hy = canvas((246, 170, 104), (252, 214, 150), 0.6)
    # 远处合拢的网架
    for i in range(9):
        x = 760 + i * 46
        L(d, [(x, 380), (x + 46, 420)], (110, 100, 100), 2)
        L(d, [(x + 46, 380), (x, 420)], (110, 100, 100), 2)
    L(d, [(760, 380), (1174, 380)], (90, 84, 88), 4)
    # 楼顶最高处
    R(d, (0, 470, W, H), (176, 172, 164))
    L(d, [(0, 470), (W, 470)], (130, 126, 120), 4)
    for x in range(60, W, 180):
        R(d, (x, 470, x + 16, 560), (150, 146, 140))
    # 红绸
    L(d, [(420, 200), (420, 470)], (120, 60, 50), 4)
    P(d, [(420, 200), (560, 226), (600, 300), (470, 280), (420, 330)], (206, 50, 46))
    P(d, [(420, 200), (330, 240), (300, 310), (380, 290), (420, 330)], (176, 40, 40))
    # 抬头仰望的工人
    for i, x in enumerate((180, 280, 560, 660, 760)):
        worker(d, x, 700, 200, shirt=(70, 96, 140) if i % 2 else (120, 90, 70), skin=(176, 128, 96), arm='up', facing=1)
    # 鞭炮的烟
    img = mist(img, (240, 220, 200), 0.55, 380, 620, seed=21)
    d = ImageDraw.Draw(img)
    L(d, [(820, 300), (820, 430)], (150, 40, 40), 6)
    for i in range(9):
        E(d, (806 + (i % 2) * 14, 420 + i * 12, 826 + (i % 2) * 14, 440 + i * 12), (214, 60, 50))
    img = glow(img, 1100, 380, 480, (255, 180, 100), 0.6)
    return grain(img)


def yard_clear():
    img, d, hy = canvas((236, 190, 140), (248, 222, 176), 0.5)
    ground(d, hy, (176, 150, 116), (206, 184, 150))
    # 隐约露出跑道轮廓
    for i in range(3):
        d.arc((120 + i * 26, hy + 40 + i * 16, 1100 - i * 26, H + 220), 180, 360, fill=(216, 200, 170), width=4)
    # 钢筋、模板、砂石
    rebar(d, 180, 560, 300, 70, 8)
    for i in range(4):
        R(d, (520 + i * 8, 520 - i * 12, 760 + i * 8, 548 - i * 12), (170, 128, 86), 2)
    P(d, [(820, 600), (960, 520), (1100, 600)], (196, 176, 140))
    P(d, [(860, 600), (960, 544), (1060, 600)], (214, 196, 160))
    # 装载机
    for x in (340, 700):
        R(d, (x - 60, 520, x + 50, 580), (236, 178, 50), 8)
        R(d, (x - 20, 470, x + 40, 524), (60, 76, 96), 6)
        E(d, (x - 56, 560, x - 20, 596), (40, 42, 48))
        E(d, (x + 14, 560, x + 50, 596), (40, 42, 48))
        P(d, [(x + 50, 540), (x + 130, 520), (x + 130, 590), (x + 50, 580)], (70, 72, 78))
    img = glow(img, 1040, 220, 460, (255, 200, 130), 0.55)
    return grain(img)


def first_students():
    img, d, hy = canvas((150, 196, 236), (226, 236, 240), 0.56)
    ground(d, hy, (186, 186, 180), (214, 214, 206))
    # 远处的城堡式教学楼
    building(d, 700, hy + 6, 420, 260, 6, color=(222, 210, 186))
    for x in (700, 820, 940, 1060):
        P(d, [(x, hy - 254), (x + 30, hy - 300), (x + 60, hy - 254)], (170, 90, 76))
    # 崭新的宿舍楼
    building(d, 120, hy + 40, 380, 330, 7, color=(232, 228, 216))
    R(d, (250, 400, 370, hy + 40), (70, 90, 120))
    # 排队的新生和家长（拖着行李箱）
    for i, x in enumerate(range(420, 820, 70)):
        person(d, x, 690 - (i % 2) * 16, 190, coat=[(60, 90, 150), (190, 90, 80), (80, 130, 100), (150, 120, 170)][i % 4], arm=None, facing=-1)
        R(d, (x - 52, 610, x - 14, 690), [(60, 60, 70), (180, 60, 60), (50, 90, 130), (90, 90, 90)][i % 4], 8)
        L(d, [(x - 33, 610), (x - 33, 580)], (60, 60, 66), 4)
    # 站在门口迎接的中年男人
    person(d, 330, 700, 210, coat=(170, 204, 232), arm='up', facing=1)
    img = glow(img, 1080, 150, 480, (255, 240, 200), 0.5)
    return grain(img)


def humid_wall():
    img, d, hy = canvas((190, 196, 200), (214, 218, 218), 0.2, clouds=0, hills=False)
    # 窗外灰蒙蒙的湿雾
    R(d, (700, 90, 1180, 420), (200, 206, 208))
    d.rectangle((700, 90, 1180, 420), outline=(150, 156, 160), width=8)
    L(d, [(940, 90), (940, 420)], (150, 156, 160), 5)
    img = mist(img, (214, 218, 218), 0.5, 120, 420, seed=31)
    d = ImageDraw.Draw(img)
    # 刚刷好的白墙
    R(d, (0, 0, W, H), (238, 238, 234))
    R(d, (700, 90, 1180, 420), (206, 212, 214))
    d.rectangle((700, 90, 1180, 420), outline=(150, 156, 160), width=8)
    L(d, [(940, 90), (940, 420)], (150, 156, 160), 5)
    # 细密的水珠
    rng = random.Random(12)
    for _ in range(1500):
        x = rng.randint(0, 690)
        y = rng.randint(0, H)
        r = rng.choice((3, 4, 4, 5, 6))
        E(d, (x, y, x + r, y + r + 2), (196, 206, 214))
        E(d, (x + 1, y + 1, x + 3, y + 3), (252, 252, 252))
    for _ in range(40):   # 往下淌的水痕
        x = rng.randint(0, 680)
        y = rng.randint(0, H - 80)
        L(d, [(x, y), (x + rng.randint(-2, 2), y + rng.randint(30, 90))], (206, 214, 220), 2)
    # 手指抹过留下的一道水痕
    P(d, [(120, 470), (600, 330), (620, 372), (140, 520)], (214, 220, 224))
    L(d, [(120, 470), (600, 330)], (190, 198, 204), 3)
    # 粗糙的手指
    P(d, [(600, 330), (760, 250), (800, 300), (640, 384)], (206, 160, 126))
    P(d, [(760, 250), (800, 300), (830, 286), (792, 240)], (228, 200, 180))
    return grain(img, seed=8)


def cold():
    img, d, hy = canvas((16, 24, 44), (44, 58, 90), 0.5, clouds=0, hills=False)
    ground(d, hy, (40, 46, 60), (60, 68, 86))
    for x, h in ((980, 240), (1130, 200)):
        crane(d, x, hy + 6, h, jib=120, color=(60, 70, 96), lit=True)
    # 刚浇筑的楼面盖着草帘和塑料膜
    P(d, [(120, 520), (1060, 500), (1180, 720), (40, 720)], (150, 128, 84))
    for i in range(16):
        L(d, [(120 + i * 62, 520 - i * 1.2), (160 + i * 62, 720)], (124, 104, 66), 2)
    P(d, [(360, 516), (700, 508), (760, 720), (330, 720)], (190, 206, 220))
    P(d, [(700, 508), (900, 504), (1010, 720), (760, 720)], (170, 188, 206))
    # 几盏暖黄的灯
    for x in (240, 620, 900):
        L(d, [(x, 520), (x, 430)], (60, 62, 70), 4)
        E(d, (x - 16, 410, x + 16, 440), (255, 206, 120))
    img = glow(img, 240, 430, 220, (255, 190, 110), 0.7)
    img = glow(img, 620, 420, 240, (255, 190, 110), 0.7)
    img = glow(img, 900, 420, 220, (255, 190, 110), 0.7)
    d = ImageDraw.Draw(img)
    # 工人呼出的白气
    for x in (300, 520, 760):
        worker(d, x, 700, 190, hat=(246, 200, 60), shirt=(70, 96, 140), vest=(238, 120, 40), skin=(176, 128, 96), facing=1)
        E(d, (x + 30, 540, x + 70, 570), (210, 220, 232))
        E(d, (x + 50, 524, x + 86, 552), (196, 206, 222))
    return grain(img, seed=3)


def urging():
    img, d, hy = canvas((214, 208, 196), (196, 190, 178), 0.2, clouds=0, hills=False)
    R(d, (0, 0, W, H), (216, 210, 198))
    for x in range(0, W, 90):
        L(d, [(x, 0), (x, H)], (204, 198, 186), 2)
    # 墙上钉着的进度表
    R(d, (330, 110, 900, 520), (246, 244, 236))
    for i in range(7):
        L(d, [(360, 160 + i * 50), (870, 160 + i * 50)], (190, 194, 200), 2)
    for j in range(9):
        L(d, [(380 + j * 58, 140), (380 + j * 58, 500)], (206, 210, 214), 2)
    bars = [(30, 80), (60, 140), (90, 150), (140, 200), (180, 210), (240, 300), (300, 330), (360, 400)]
    for i, (a, b) in enumerate(bars):
        R(d, (380 + i * 58, 500 - b * 0.8, 380 + i * 58 + 34, 500), (120, 160, 200) if i < 6 else (206, 120, 90))
    # 红笔画的大圈
    d.ellipse((520, 190, 800, 380), outline=(206, 56, 48), width=10)
    # 穿夹克的背影
    person(d, 520, 720, 430, coat=(44, 52, 68), skin=(226, 190, 160), hair=(50, 46, 46), facing=1)
    # 桌上凉了的茶
    R(d, (860, 560, 1060, 720), (140, 104, 70))
    R(d, (900, 500, 960, 560), (226, 232, 236), 8)
    E(d, (900, 496, 960, 516), (150, 120, 80))
    return grain(img)


def final_inspection():
    img, d, hy = canvas((130, 190, 240), (226, 238, 244), 0.56)
    ground(d, hy, (190, 190, 184), (220, 220, 212))
    # 落成的城堡式教学楼
    building(d, 160, hy + 30, 620, 340, 6, color=(232, 220, 196))
    for x in (160, 310, 460, 610):
        P(d, [(x, hy - 310), (x + 40, hy - 372), (x + 80, hy - 310)], (176, 92, 78))
    R(d, (420, 420, 520, hy + 30), (90, 70, 60))
    for x in range(200, 760, 76):
        E(d, (x, 330, x + 44, 374), (120, 150, 180))
    # 拿着图纸查看的人
    for i, (x, coat) in enumerate(((300, (238, 238, 232)), (420, (170, 204, 232)), (560, (60, 72, 96)), (680, (206, 180, 120)))):
        worker(d, x, 700, 200, hat=(238, 238, 232) if i < 3 else (246, 200, 60), shirt=coat, skin=(206, 164, 130), facing=1 if i < 2 else -1, arm='forward')
    R(d, (250, 560, 380, 620), (236, 232, 216), 4)    # 图纸
    # 穿干净白衬衫的老工程师
    worker(d, 840, 700, 210, hat=None, shirt=(246, 246, 242), skin=(214, 170, 134), facing=-1)
    E(d, (806, 532, 874, 592), (196, 196, 196))
    img = glow(img, 1100, 140, 500, (255, 244, 206), 0.55)
    return grain(img)


SCENES = {
    'groundbreaking': groundbreaking, 'blueprint': blueprint, 'old_well': old_well, 'typhoon': typhoon, 'heat': heat,
    'envelope': envelope, 'flooded_pit': flooded_pit, 'spring_festival': spring_festival, 'wage_protest': wage_protest,
    'steel_price': steel_price, 'change_order': change_order, 'inspection': inspection, 'night_noise': night_noise,
    'accident': accident, 'checklist': checklist, 'gaokao': gaokao, 'truss': truss, 'apprentice': apprentice,
    'topping_out': topping_out, 'yard_clear': yard_clear, 'first_students': first_students, 'humid_wall': humid_wall,
    'cold': cold, 'urging': urging, 'final_inspection': final_inspection,
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    keys = sys.argv[1:] or list(SCENES)
    for key in keys:
        img = SCENES[key]()
        path = OUT / f'{key}.webp'
        img.save(path, 'WEBP', quality=82, method=6)
        print(f'{path.name}  {path.stat().st_size / 1024:.1f} KB')


if __name__ == '__main__':
    main()
