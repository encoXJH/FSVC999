# -*- coding: utf-8 -*-
"""用 Pillow 画角色头像（assets/game/portraits/{id}.webp，512×512，WebP 质量 82）。

没有生图模型，本机也没有矢量渲染库，所以这里用代码画扁平插画：纯色深蓝灰底、胸像、3/4 侧脸。
人物特征取自 docs/game/07-ASSETS.md 第 2 节（帽子颜色是最好的区分：李工白、老陈黄、小周红、黄师傅蓝）。
画面里不出现文字、水印、校名或校徽。
用法：python scripts/make-portraits.py
"""
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

SIZE = 512
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'game' / 'portraits'
BG = (27, 36, 48)          # #1b2430
GOLD = (243, 200, 115)     # #f3c873

# 肤色：浅 / 中 / 黑
SKIN = {'light': (236, 200, 170), 'mid': (214, 170, 134), 'tan': (176, 128, 96), 'dark': (150, 108, 84)}
SKIN_SHADE = {'light': (212, 172, 142), 'mid': (188, 144, 110), 'tan': (150, 106, 78), 'dark': (124, 88, 68)}


def mix(a, b, t):
    """两种颜色按比例混合。"""
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def scaled(value):
    """按 512 基准缩放：坐标和粗细都写成 512 下的像素。"""
    return value * SIZE / 512


def bg(draw, top, bottom, seed=1):
    """背景：渐变 + 远处工地的模糊剪影（塔吊、楼）。"""
    for y in range(SIZE):
        t = y / (SIZE - 1)
        draw.line([(0, y), (SIZE, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    rng = random.Random(seed)
    sil = mix(top, (0, 0, 0), 0.42)
    for x in (rng.randint(20, 130), rng.randint(380, 470)):
        h = rng.randint(170, 250)
        line(draw, [(x, 430), (x, 430 - h)], sil, 3)
        line(draw, [(x - 46, 430 - h + 8), (x + 70, 430 - h + 8)], sil, 3)
        line(draw, [(x, 430 - h - 22), (x + 56, 430 - h + 8)], sil, 2)
        for k in range(6):
            y0 = 430 - k * (h / 6)
            line(draw, [(x - 6, y0), (x + 6, y0 - h / 6)], sil, 2)
    for x in (rng.randint(150, 230), rng.randint(270, 350)):
        w = rng.randint(50, 90)
        h = rng.randint(70, 140)
        poly(draw, [(x, 430), (x, 430 - h), (x + w, 430 - h), (x + w, 430)], sil)
    poly(draw, [(0, 430), (SIZE, 430), (SIZE, SIZE), (0, SIZE)], mix(bottom, (0, 0, 0), 0.3))


def soft_light(img, cx, cy, radius, color, strength):
    """侧光 + 暗角 + 细颗粒：让平涂有空气感，不是塑料。"""
    layer = Image.new('RGB', img.size, (0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=tuple(int(c * strength) for c in color))
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.45))
    out = Image.composite(Image.new('RGB', img.size, color), img, layer.convert('L').point(lambda v: min(255, int(v * 0.9))))
    vig = Image.new('L', img.size, 0)
    vd = ImageDraw.Draw(vig)
    for i in range(40):
        t = i / 40
        inset = int(SIZE * 0.5 * t * 0.9)
        vd.rectangle([inset, inset, SIZE - inset, SIZE - inset], outline=int(96 * (1 - t)), width=max(2, SIZE // 40))
    vig = vig.filter(ImageFilter.GaussianBlur(SIZE * 0.09))
    out = Image.composite(Image.new('RGB', img.size, (8, 10, 14)), out, vig.point(lambda v: min(255, int(v * 0.4))))
    rng = random.Random(3)
    noise = Image.new('L', (SIZE // 2, SIZE // 2))
    noise.putdata([128 + rng.randint(-7, 7) for _ in range((SIZE // 2) * (SIZE // 2))])
    noise = noise.resize(img.size, Image.BILINEAR)
    return Image.blend(out, Image.merge('RGB', (noise, noise, noise)), 0.05)


def ellipse(draw, box, fill, outline=None, width=0):
    draw.ellipse([scaled(box[0]), scaled(box[1]), scaled(box[2]), scaled(box[3])], fill=fill, outline=outline, width=int(scaled(width)) if width else 0)


def poly(draw, pts, fill):
    draw.polygon([(scaled(x), scaled(y)) for x, y in pts], fill=fill)


def line(draw, pts, fill, width):
    draw.line([(scaled(x), scaled(y)) for x, y in pts], fill=fill, width=max(1, int(scaled(width))), joint='curve')


def rounded(draw, box, radius, fill):
    draw.rounded_rectangle([scaled(box[0]), scaled(box[1]), scaled(box[2]), scaled(box[3])], radius=scaled(radius), fill=fill)


def body(draw, color, shade, collar=None, vest=None, apron=None):
    """肩膀和上身：胸像，肩膀略斜（3/4 侧身）。"""
    poly(draw, [(60, 512), (96, 400), (176, 352), (256, 340), (336, 352), (416, 400), (452, 512)], color)
    poly(draw, [(256, 340), (336, 352), (416, 400), (452, 512), (300, 512)], shade)
    if vest:   # 反光背心：两条背带 + 胸前横带
        poly(draw, [(150, 372), (196, 350), (214, 512), (140, 512)], vest)
        poly(draw, [(316, 350), (362, 372), (372, 512), (298, 512)], vest)
        poly(draw, [(150, 438), (362, 438), (366, 462), (146, 462)], (236, 236, 220))
        poly(draw, [(196, 350), (214, 512), (200, 512), (184, 356)], (236, 236, 220))
        poly(draw, [(316, 350), (298, 512), (312, 512), (328, 356)], (236, 236, 220))
    if apron:  # 围裙
        poly(draw, [(196, 372), (316, 372), (330, 512), (182, 512)], apron)
        poly(draw, [(196, 372), (216, 372), (214, 512), (182, 512)], tuple(max(0, c - 22) for c in apron))
        poly(draw, [(206, 366), (216, 366), (214, 400), (204, 400)], apron)
        poly(draw, [(296, 366), (306, 366), (308, 400), (298, 400)], apron)
    if collar:
        poly(draw, [(214, 340), (256, 384), (298, 340), (286, 330), (256, 362), (226, 330)], collar)
        line(draw, [(214, 340), (256, 384), (298, 340)], mix(collar, (0, 0, 0), 0.3), 3)
    line(draw, [(96, 400), (176, 352), (240, 342)], mix(color, (255, 255, 255), 0.22), 4)
    line(draw, [(120, 512), (150, 430)], mix(color, (0, 0, 0), 0.22), 3)
    line(draw, [(392, 512), (366, 436)], mix(color, (0, 0, 0), 0.28), 3)
    line(draw, [(256, 384), (256, 512)], mix(color, (0, 0, 0), 0.18), 2)


def neck(draw, skin, shade):
    poly(draw, [(222, 300), (290, 300), (296, 356), (256, 372), (216, 356)], skin)
    poly(draw, [(222, 300), (290, 300), (292, 322), (220, 322)], shade)


def face_layer(img, cx, cy, rx, top, ry, jaw, skin, shade):
    """脸形（椭圆 + 下颌）画成一张蒙版；背光侧用同一张蒙版、模糊后叠上去，没有硬边。"""
    face = Image.new('L', img.size, 0)
    fd = ImageDraw.Draw(face)
    fd.ellipse([scaled(cx - rx), scaled(cy - top), scaled(cx + rx), scaled(cy + ry * 0.82)], fill=255)
    fd.polygon([(scaled(cx - rx * 0.9 * jaw), scaled(cy + ry * 0.28)), (scaled(cx + rx * 0.9 * jaw), scaled(cy + ry * 0.28)),
                (scaled(cx + rx * 0.52 * jaw), scaled(cy + ry * 0.9)), (scaled(cx), scaled(cy + ry)), (scaled(cx - rx * 0.52 * jaw), scaled(cy + ry * 0.9))], fill=255)
    lit = Image.new('L', img.size, 0)
    ImageDraw.Draw(lit).polygon([(scaled(cx - 80), 0), (scaled(cx + 12), 0), (scaled(cx + 34), scaled(cy + 28)),
                                 (scaled(cx + 30), scaled(cy + 64)), (scaled(cx + 52), SIZE), (scaled(cx - 80), SIZE)], fill=255)
    lit = lit.filter(ImageFilter.GaussianBlur(scaled(18)))
    img.paste(Image.composite(Image.new('RGB', img.size, shade), Image.new('RGB', img.size, skin), lit), (0, 0), face)


def head(img, skin, shade, turn=14, jaw=1.0):
    """脸。turn 是朝镜头一侧偏的像素（3/4 侧脸）。"""
    cx, cy = 256 + turn, 222
    face_layer(img, cx, cy, 86, 104, 112, jaw, skin, shade)
    return cx, cy


def widen(img, cx, cy, rx, top, ry, skin, shade):
    """把脸加宽（圆脸、微胖）：再叠一个更宽的脸形，明暗同样柔和。"""
    face_layer(img, cx, cy, rx, top, ry, 1.0, skin, shade)


def ear(draw, cx, cy, skin, shade, side):
    x = cx + side * 88
    ellipse(draw, (x - 15, cy - 12, x + 15, cy + 32), shade if side > 0 else skin)
    ellipse(draw, (x - 8, cy - 4, x + 8, cy + 24), skin if side > 0 else shade)
    line(draw, [(x - side * 4, cy - 4), (x + side * 5, cy + 6), (x - side * 2, cy + 18)], mix(shade, (60, 40, 34), 0.4), 2)


def cheek(img, cx, cy, color, amount=0.3, side=-1):
    """颧骨上的一团红晕：模糊后叠上去。"""
    layer = Image.new('L', img.size, 0)
    ImageDraw.Draw(layer).ellipse([scaled(cx + side * 50 - 30), scaled(cy + 8), scaled(cx + side * 50 + 30), scaled(cy + 44)], fill=int(255 * amount))
    img.paste(Image.new('RGB', img.size, color), (0, 0), layer.filter(ImageFilter.GaussianBlur(scaled(16))))


def eyes(draw, cx, cy, color=(40, 32, 28), glasses=None, squint=False, bags=False):
    """眼睛：眼白、虹膜、瞳孔、高光、上眼睑、睫毛。squint 是笑眯眯的一条弧。"""
    for side in (-1, 1):
        ex = cx + side * 36
        ey = cy - 8
        if squint:
            line(draw, [(ex - 18, ey + 3), (ex - 8, ey - 6), (ex + 8, ey - 6), (ex + 18, ey + 3)], color, 5)
            line(draw, [(ex - 20, ey + 8), (ex - 6, ey + 12), (ex + 8, ey + 12), (ex + 20, ey + 8)], SKIN_SHADE['tan'], 2)
        else:
            poly(draw, [(ex - 19, ey + 1), (ex - 10, ey - 8), (ex + 4, ey - 10), (ex + 17, ey - 4), (ex + 19, ey + 2), (ex + 8, ey + 8), (ex - 8, ey + 8)], (250, 247, 240))
            ellipse(draw, (ex - 8, ey - 9, ex + 8, ey + 7), color)
            ellipse(draw, (ex - 4, ey - 5, ex + 4, ey + 3), (18, 14, 14))
            ellipse(draw, (ex + 1, ey - 7, ex + 5, ey - 3), (255, 255, 255))
            ellipse(draw, (ex - 5, ey + 2, ex - 3, ey + 4), (190, 170, 150))
            line(draw, [(ex - 21, ey + 1), (ex - 11, ey - 9), (ex + 4, ey - 11), (ex + 18, ey - 5), (ex + 21, ey + 2)], mix(color, (20, 14, 12), 0.4), 4)
            line(draw, [(ex + side * 18, ey - 4), (ex + side * 25, ey - 9)], mix(color, (20, 14, 12), 0.4), 3)
            line(draw, [(ex - 16, ey + 8), (ex, ey + 11), (ex + 16, ey + 7)], SKIN_SHADE['mid'], 2)
        if bags:
            line(draw, [(ex - 18, ey + 15), (ex - 6, ey + 21), (ex + 8, ey + 21), (ex + 18, ey + 14)], SKIN_SHADE['tan'], 3)
            line(draw, [(ex - 14, ey + 20), (ex, ey + 25), (ex + 14, ey + 19)], SKIN_SHADE['tan'], 2)
        if glasses == 'thin':
            draw.rounded_rectangle([scaled(ex - 27), scaled(ey - 21), scaled(ex + 27), scaled(ey + 19)], radius=scaled(11), outline=(52, 48, 46), width=max(1, int(scaled(3))))
            line(draw, [(ex - 20, ey - 14), (ex - 6, ey - 17)], (255, 255, 255), 2)
        elif glasses == 'gold':
            draw.rounded_rectangle([scaled(ex - 29), scaled(ey - 21), scaled(ex + 29), scaled(ey + 19)], radius=scaled(13), outline=(208, 172, 94), width=max(1, int(scaled(4))))
            line(draw, [(ex - 20, ey - 14), (ex - 6, ey - 17)], (255, 250, 230), 2)
    if glasses:
        line(draw, [(cx - 10, cy - 12), (cx + 10, cy - 12)], (52, 48, 46) if glasses == 'thin' else (208, 172, 94), 3)


def brows(draw, cx, cy, color, tilt=0, thick=7):
    for side in (-1, 1):
        ex = cx + side * 36
        line(draw, [(ex - 20, cy - 30 - tilt * side), (ex + 20, cy - 30 + tilt * side)], color, thick)


def nose(draw, cx, cy, shade):
    """鼻子：鼻梁的受光面、鼻底的阴影、两个鼻孔。"""
    poly(draw, [(cx - 3, cy - 12), (cx + 5, cy - 12), (cx + 13, cy + 26), (cx + 2, cy + 32)], tuple(min(255, c + 16) for c in shade))
    line(draw, [(cx + 5, cy - 12), (cx + 14, cy + 24), (cx + 10, cy + 34)], shade, 4)
    line(draw, [(cx - 8, cy + 34), (cx + 2, cy + 38), (cx + 14, cy + 33)], mix(shade, (60, 40, 34), 0.35), 4)
    ellipse(draw, (cx - 9, cy + 30, cx - 1, cy + 37), mix(shade, (50, 32, 28), 0.5))
    ellipse(draw, (cx + 5, cy + 30, cx + 13, cy + 37), mix(shade, (50, 32, 28), 0.5))


def mouth(draw, cx, cy, color=(150, 84, 72), smile=0, width=44):
    """嘴：上唇、唇线、下唇和下唇的高光。smile>0 上扬，<0 下撇。"""
    y = cy + 62
    half = width / 2
    lift = smile * 5
    upper = mix(color, (90, 40, 40), 0.25)
    lower = mix(color, (255, 220, 210), 0.18)
    poly(draw, [(cx - half, y - lift), (cx - half * 0.4, y - 7), (cx, y - 4), (cx + half * 0.4, y - 7), (cx + half, y - lift), (cx, y + 1)], upper)
    poly(draw, [(cx - half * 0.9, y - lift + 1), (cx, y + 1), (cx + half * 0.9, y - lift + 1), (cx + half * 0.5, y + 9 + abs(smile)), (cx - half * 0.5, y + 9 + abs(smile))], lower)
    if smile > 0:
        line(draw, [(cx - half - 2, y - lift - 1), (cx - half * 0.4, y + 1), (cx + half * 0.4, y + 1), (cx + half + 2, y - lift - 1)], mix(color, (40, 20, 20), 0.5), 3)
    elif smile < 0:
        line(draw, [(cx - half, y - lift + 4), (cx, y + 2), (cx + half, y - lift + 4)], mix(color, (40, 20, 20), 0.5), 3)
    else:
        line(draw, [(cx - half, y), (cx, y + 1), (cx + half, y)], mix(color, (40, 20, 20), 0.5), 3)
    line(draw, [(cx - half * 0.35, y + 5), (cx + half * 0.35, y + 5)], mix(lower, (255, 255, 255), 0.45), 2)
    line(draw, [(cx - half * 0.5, y + 12 + abs(smile)), (cx + half * 0.5, y + 12 + abs(smile))], SKIN_SHADE['mid'], 2)
    for side in (-1, 1):
        ellipse(draw, (cx + side * half - 3, y - lift - 3, cx + side * half + 3, y - lift + 3), mix(color, (40, 20, 20), 0.55))


def wrinkles(draw, cx, cy, shade, count=3, strong=False):
    w = 4 if strong else 3
    for i in range(count):   # 眼角纹
        y = cy - 14 + i * 9
        line(draw, [(cx - 62, y), (cx - 76, y - 5 + i * 3)], shade, w)
        line(draw, [(cx + 62, y), (cx + 76, y - 5 + i * 3)], shade, w)
    line(draw, [(cx - 26, cy - 44), (cx + 26, cy - 44)], shade, w)          # 抬头纹
    line(draw, [(cx - 22, cy - 54), (cx + 22, cy - 54)], shade, w)
    for side in (-1, 1):   # 法令纹
        line(draw, [(cx + side * 26, cy + 28), (cx + side * 34, cy + 58)], shade, w)


def stubble(draw, cx, cy, color=(150, 150, 150), jaw=1.0):
    """胡茬：只画在下巴和上唇周围、脸形之内。jaw 是下巴收窄系数（瘦脸更窄）。"""
    rng = random.Random(9)
    half = 62 * jaw
    for _ in range(170):
        x = cx + rng.uniform(-half, half)
        y = cy + rng.uniform(40, 104)
        # 脸形：下巴往下收窄；嘴唇周围留空
        depth = (y - (cy + 40)) / 64
        if abs(x - cx) > half * (1 - 0.45 * depth):
            continue
        if abs(x - cx) < 24 and cy + 54 < y < cy + 78:
            continue
        r = rng.choice((2, 2, 3))
        draw.ellipse([scaled(x), scaled(y), scaled(x + r), scaled(y + r)], fill=tuple(int(c * rng.uniform(0.85, 1.1)) for c in color))
    # 上唇的一小片
    for _ in range(26):
        x = cx + rng.uniform(-20, 20)
        y = cy + rng.uniform(44, 52)
        draw.ellipse([scaled(x), scaled(y), scaled(x + 2), scaled(y + 2)], fill=color)


def hard_hat(draw, cx, top, color, shade, brim=True, tilt=0, stripe=None):
    """安全帽：帽顶半圆 + 帽檐。top 是帽顶的 y。"""
    ellipse(draw, (cx - 98, top, cx + 98, top + 150), color)
    poly(draw, [(cx - 96, top + 70), (cx + 96, top + 70), (cx + 92, top + 96), (cx - 92, top + 96)], color)
    poly(draw, [(cx + 20, top + 6), (cx + 96, top + 60), (cx + 96, top + 96), (cx + 30, top + 96)], shade)
    poly(draw, [(cx - 16, top + 4), (cx + 16, top + 4), (cx + 20, top + 96), (cx - 20, top + 96)], tuple(min(255, c + 18) for c in color))   # 帽脊
    if stripe:
        poly(draw, [(cx - 94, top + 76), (cx + 94, top + 76), (cx + 93, top + 90), (cx - 93, top + 90)], stripe)
    if brim:
        poly(draw, [(cx - 112, top + 92), (cx + 112, top + 92), (cx + 124 + tilt, top + 112), (cx - 100 + tilt, top + 112)], shade)
        poly(draw, [(cx - 112, top + 92), (cx + 112, top + 92), (cx + 116, top + 100), (cx - 108, top + 100)], color)
        poly(draw, [(cx - 80, top + 112), (cx + 84, top + 112), (cx + 78, top + 128), (cx - 74, top + 128)], (0, 0, 0))
    line(draw, [(cx - 60, top + 34), (cx - 34, top + 16), (cx - 6, top + 10)], tuple(min(255, c + 40) for c in color), 4)


def hair(draw, cx, cy, color, sides='short', fringe=True):
    """头发：圆顶盖在额头上，两鬓落在耳前。戴安全帽的角色，帽子会盖住上半部分。"""
    dark = tuple(max(0, c - 22) for c in color)
    if sides in ('short', 'grey'):
        poly(draw, [(cx - 90, cy - 24), (cx - 94, cy - 78), (cx - 72, cy - 118), (cx - 24, cy - 136), (cx + 28, cy - 134), (cx + 74, cy - 114), (cx + 94, cy - 76), (cx + 90, cy - 24), (cx + 78, cy - 60), (cx + 44, cy - 76), (cx - 40, cy - 78), (cx - 78, cy - 60)], color)
    elif sides == 'bob':   # 齐耳短发
        poly(draw, [(cx - 96, cy + 46), (cx - 98, cy - 60), (cx - 76, cy - 116), (cx - 24, cy - 136), (cx + 28, cy - 134), (cx + 76, cy - 114), (cx + 98, cy - 58), (cx + 96, cy + 46), (cx + 72, cy + 40), (cx + 78, cy - 58), (cx + 40, cy - 74), (cx - 40, cy - 76), (cx - 78, cy - 58), (cx - 72, cy + 40)], color)
    elif sides == 'bun':   # 盘发
        ellipse(draw, (cx - 34, cy - 158, cx + 34, cy - 100), color)
        poly(draw, [(cx - 90, cy - 30), (cx - 94, cy - 78), (cx - 72, cy - 118), (cx - 24, cy - 134), (cx + 28, cy - 132), (cx + 74, cy - 114), (cx + 94, cy - 76), (cx + 90, cy - 30), (cx + 76, cy - 64), (cx + 40, cy - 82), (cx - 40, cy - 82), (cx - 76, cy - 64)], color)
    elif sides == 'slick':   # 背头
        poly(draw, [(cx - 90, cy - 26), (cx - 94, cy - 80), (cx - 70, cy - 122), (cx - 20, cy - 140), (cx + 34, cy - 136), (cx + 76, cy - 114), (cx + 94, cy - 76), (cx + 90, cy - 26), (cx + 78, cy - 66), (cx + 40, cy - 88), (cx - 40, cy - 88), (cx - 78, cy - 66)], color)
        line(draw, [(cx - 56, cy - 104), (cx - 10, cy - 118), (cx + 40, cy - 110)], tuple(min(255, c + 46) for c in color), 5)
    elif sides == 'ponytail':   # 马尾
        poly(draw, [(cx + 70, cy - 80), (cx + 128, cy - 56), (cx + 140, cy + 10), (cx + 126, cy + 74), (cx + 104, cy + 40), (cx + 98, cy - 20)], color)
        poly(draw, [(cx - 90, cy - 30), (cx - 94, cy - 80), (cx - 72, cy - 118), (cx - 24, cy - 136), (cx + 28, cy - 134), (cx + 74, cy - 114), (cx + 94, cy - 76), (cx + 90, cy - 30), (cx + 76, cy - 62), (cx + 36, cy - 72), (cx - 14, cy - 62), (cx - 56, cy - 72), (cx - 78, cy - 58)], color)
    if fringe:
        line(draw, [(cx - 46, cy - 80), (cx - 12, cy - 72), (cx + 30, cy - 82)], dark, 5)
    light = tuple(min(255, c + 34) for c in color)
    for i in range(-4, 5):
        x = cx + i * 17
        line(draw, [(x, cy - 122 + abs(i) * 5), (x + i * 2, cy - 92 + abs(i) * 4)], light if i % 2 else dark, 2)


def li():
    """李卫东，58 岁总工程师：清瘦，花白短发，白色安全帽，老花镜推在额头，深蓝旧工装。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (34, 46, 60), (22, 30, 40))
    body(d, (38, 58, 92), (30, 46, 74), collar=(52, 76, 116))
    neck(d, SKIN['mid'], SKIN_SHADE['mid'])
    cx, cy = head(img, SKIN['mid'], SKIN_SHADE['mid'], turn=10, jaw=0.92)
    ear(d, cx, cy, SKIN['mid'], SKIN_SHADE['mid'], -1)
    ear(d, cx, cy, SKIN['mid'], SKIN_SHADE['mid'], 1)
    hair(d, cx, cy, (196, 196, 196), 'grey')
    wrinkles(d, cx, cy, SKIN_SHADE['mid'], 3)
    brows(d, cx, cy, (170, 170, 170), tilt=-3, thick=8)
    eyes(d, cx, cy, bags=True)
    nose(d, cx, cy, SKIN_SHADE['mid'])
    mouth(d, cx, cy, smile=0, width=40)
    hard_hat(d, cx, 46, (238, 238, 232), (200, 200, 194), stripe=(243, 200, 115))
    # 老花镜推在额头
    for side in (-1, 1):
        d.rounded_rectangle([scaled(cx + side * 36 - 26), scaled(150), scaled(cx + side * 36 + 26), scaled(180)], radius=scaled(8), outline=(70, 62, 56), width=max(1, int(scaled(4))))
    line(d, [(cx - 10, 164), (cx + 10, 164)], (70, 62, 56), 4)
    # 胸前口袋插着笔
    rounded(d, (300, 430, 352, 486), 6, (30, 46, 74))
    line(d, [(318, 412), (318, 440)], (200, 200, 200), 5)
    line(d, [(332, 416), (332, 440)], (243, 200, 115), 5)
    return soft_light(img, 90, 120, 190, (255, 226, 170), 0.20)


def chen():
    """陈水生，46 岁塔吊班长：晒得黝黑，笑起来眼角很多皱纹，黄色安全帽，橙色反光背心。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (40, 48, 56), (24, 30, 38))
    body(d, (70, 86, 110), (56, 70, 92), vest=(238, 120, 40))
    neck(d, SKIN['tan'], SKIN_SHADE['tan'])
    cx, cy = head(img, SKIN['tan'], SKIN_SHADE['tan'], turn=12)
    ear(d, cx, cy, SKIN['tan'], SKIN_SHADE['tan'], -1)
    ear(d, cx, cy, SKIN['tan'], SKIN_SHADE['tan'], 1)
    hair(d, cx, cy, (52, 44, 40), 'short')
    wrinkles(d, cx, cy, SKIN_SHADE['tan'], 4, strong=True)
    brows(d, cx, cy, (52, 44, 40), tilt=2, thick=9)
    eyes(d, cx, cy, squint=True)
    nose(d, cx, cy, SKIN_SHADE['tan'])
    mouth(d, cx, cy, color=(130, 70, 60), smile=2, width=58)
    poly(d, [(cx - 22, cy + 58), (cx + 22, cy + 58), (cx + 16, cy + 66), (cx - 16, cy + 66)], (246, 244, 238))   # 笑出来的牙：贴着唇线
    line(d, [(cx - 22, cy + 58), (cx + 22, cy + 58)], (120, 60, 50), 2)
    for k in (-11, 0, 11):
        line(d, [(cx + k, cy + 59), (cx + k, cy + 65)], (214, 210, 200), 1)
    hard_hat(d, cx, 44, (246, 200, 60), (206, 160, 40))
    # 脖子上挂着对讲机
    line(d, [(212, 352), (256, 430), (300, 352)], (40, 40, 44), 5)
    rounded(d, (238, 424, 276, 482), 6, (40, 40, 44))
    line(d, [(256, 410), (256, 426)], (40, 40, 44), 6)
    return soft_light(img, 80, 110, 200, (255, 214, 150), 0.22)


def fang():
    """王秀芳，41 岁食堂与后勤：圆脸，头发盘起戴白色厨师帽，深红色围裙，袖子挽到手肘。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (44, 44, 52), (26, 28, 36))
    body(d, (226, 222, 212), (200, 196, 186), apron=(150, 44, 48))
    neck(d, SKIN['light'], SKIN_SHADE['light'])
    cx, cy = head(img, SKIN['light'], SKIN_SHADE['light'], turn=10)
    widen(img, cx, cy, 96, 60, 96, SKIN['light'], SKIN_SHADE['light'])   # 圆脸
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], -1)
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], 1)
    hair(d, cx, cy, (58, 46, 40), 'bun', fringe=False)
    ellipse(d, (cx - 26, cy - 92, cx + 26, cy - 60), (246, 236, 232))   # 腮红
    ellipse(d, (cx - 78, cy + 18, cx - 46, cy + 42), (246, 206, 196))
    ellipse(d, (cx + 46, cy + 18, cx + 78, cy + 42), (246, 206, 196))
    brows(d, cx, cy, (58, 46, 40), tilt=3, thick=6)
    eyes(d, cx, cy)
    nose(d, cx, cy, SKIN_SHADE['light'])
    mouth(d, cx, cy, color=(176, 76, 76), smile=2, width=52)
    # 白色厨师帽
    ellipse(d, (cx - 92, 40, cx + 92, 150), (246, 246, 240))
    poly(d, [(cx - 84, 104), (cx + 84, 104), (cx + 78, 150), (cx - 78, 150)], (246, 246, 240))
    poly(d, [(cx + 24, 52), (cx + 92, 96), (cx + 84, 150), (cx + 36, 150)], (214, 214, 208))
    poly(d, [(cx - 90, 128), (cx + 90, 128), (cx + 88, 150), (cx - 88, 150)], (226, 226, 220))
    return soft_light(img, 90, 110, 200, (255, 222, 170), 0.20)


def huang():
    """黄德水，62 岁木工老师傅：瘦削，满脸风霜皱纹，灰白胡茬，旧蓝色安全帽，耳朵上夹一支木工铅笔。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (36, 44, 54), (22, 28, 36))
    body(d, (86, 96, 108), (68, 78, 90), collar=(110, 120, 132))
    neck(d, SKIN['tan'], SKIN_SHADE['tan'])
    cx, cy = head(img, SKIN['tan'], SKIN_SHADE['tan'], turn=8, jaw=0.86)
    ear(d, cx, cy, SKIN['tan'], SKIN_SHADE['tan'], -1)
    ear(d, cx, cy, SKIN['tan'], SKIN_SHADE['tan'], 1)
    hair(d, cx, cy, (190, 190, 188), 'grey')
    wrinkles(d, cx, cy, SKIN_SHADE['tan'], 5, strong=True)
    stubble(d, cx, cy)
    brows(d, cx, cy, (176, 176, 174), tilt=-5, thick=9)
    eyes(d, cx, cy, bags=True)
    nose(d, cx, cy, SKIN_SHADE['tan'])
    mouth(d, cx, cy, color=(120, 76, 66), smile=-1, width=40)
    hard_hat(d, cx, 48, (70, 110, 168), (52, 86, 136), tilt=-6)
    # 耳朵上夹的木工铅笔
    line(d, [(cx + 90, cy - 26), (cx + 132, cy - 44)], (206, 60, 50), 9)
    line(d, [(cx + 132, cy - 44), (cx + 140, cy - 47)], (230, 200, 150), 9)
    # 手艺人的卷尺
    rounded(d, (316, 446, 366, 496), 12, (230, 186, 60))
    ellipse(d, (330, 460, 352, 482), (60, 60, 64))
    return soft_light(img, 84, 120, 190, (255, 220, 160), 0.18)


def zhou():
    """周晓晴，26 岁安全员：齐耳短发，红色安全帽，细框眼镜，荧光黄反光背心，抱着夹板。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (38, 46, 58), (24, 30, 40))
    body(d, (60, 72, 96), (48, 58, 78), vest=(214, 232, 60))
    neck(d, SKIN['light'], SKIN_SHADE['light'])
    hair(d, 256, 222, (40, 36, 40), 'bob', fringe=False)
    cx, cy = head(img, SKIN['light'], SKIN_SHADE['light'], turn=8, jaw=0.9)
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], -1)
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], 1)
    poly(d, [(cx - 90, cy - 50), (cx - 70, cy - 100), (cx + 70, cy - 100), (cx + 90, cy - 50), (cx + 86, cy + 30), (cx + 70, cy - 56), (cx - 70, cy - 56), (cx - 86, cy + 30)], (40, 36, 40))
    brows(d, cx, cy, (40, 36, 40), tilt=-2, thick=5)
    eyes(d, cx, cy, glasses='thin')
    nose(d, cx, cy, SKIN_SHADE['light'])
    mouth(d, cx, cy, color=(170, 86, 86), smile=0, width=34)
    hard_hat(d, cx, 46, (214, 62, 54), (170, 44, 40), stripe=(246, 246, 240))
    # 怀里的夹板和检查表
    poly(d, [(150, 430), (300, 408), (318, 512), (160, 512)], (150, 112, 70))
    poly(d, [(162, 440), (292, 422), (306, 512), (170, 512)], (246, 244, 236))
    poly(d, [(228, 414), (268, 408), (270, 428), (230, 434)], (120, 124, 130))
    for i in range(4):
        line(d, [(180, 456 + i * 14), (280, 444 + i * 14)], (170, 176, 186), 3)
    return soft_light(img, 90, 110, 200, (255, 226, 180), 0.20)


def zheng():
    """郑立群，52 岁基建处处长：微胖，短发两鬓斑白，浅蓝衬衫外套深色夹克。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (36, 46, 60), (22, 30, 42))
    # 深色夹克 + 浅蓝衬衫
    poly(d, [(48, 512), (84, 396), (168, 348), (256, 338), (344, 348), (428, 396), (464, 512)], (44, 52, 68))
    poly(d, [(256, 338), (344, 348), (428, 396), (464, 512), (300, 512)], (34, 42, 56))
    poly(d, [(214, 340), (256, 420), (298, 340), (288, 330), (256, 392), (224, 330)], (170, 204, 232))
    poly(d, [(232, 348), (256, 392), (280, 348), (256, 360)], (236, 240, 244))
    line(d, [(256, 392), (256, 512)], (150, 186, 216), 4)
    neck(d, SKIN['light'], SKIN_SHADE['light'])
    cx, cy = head(img, SKIN['light'], SKIN_SHADE['light'], turn=8)
    widen(img, cx, cy, 98, 40, 110, SKIN['light'], SKIN_SHADE['light'])   # 微胖
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], -1)
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], 1)
    # 短发，两鬓斑白
    hair(d, cx, cy, (56, 52, 52), 'short', fringe=False)
    poly(d, [(cx - 94, cy - 70), (cx - 90, cy - 22), (cx - 78, cy - 58)], (206, 206, 206))
    poly(d, [(cx + 94, cy - 70), (cx + 90, cy - 22), (cx + 78, cy - 58)], (206, 206, 206))
    wrinkles(d, cx, cy, SKIN_SHADE['light'], 2)
    brows(d, cx, cy, (56, 52, 52), tilt=-4, thick=8)
    eyes(d, cx, cy, bags=True)
    nose(d, cx, cy, SKIN_SHADE['light'])
    mouth(d, cx, cy, color=(150, 88, 80), smile=-1, width=42)
    return soft_light(img, 90, 110, 200, (255, 226, 180), 0.18)


def qian():
    """钱有福，钢材供应商：发福，油亮背头，金丝眼镜，深色 polo 衫。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (44, 42, 44), (26, 24, 28))
    poly(d, [(40, 512), (78, 392), (164, 346), (256, 336), (348, 346), (434, 392), (472, 512)], (52, 44, 60))
    poly(d, [(256, 336), (348, 346), (434, 392), (472, 512), (300, 512)], (40, 34, 48))
    poly(d, [(218, 340), (256, 372), (294, 340), (286, 330), (256, 352), (226, 330)], (70, 60, 80))
    neck(d, SKIN['light'], SKIN_SHADE['light'])
    cx, cy = head(img, SKIN['light'], SKIN_SHADE['light'], turn=8)
    widen(img, cx, cy, 104, 30, 118, SKIN['light'], SKIN_SHADE['light'])   # 发福
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], -1)
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], 1)
    hair(d, cx, cy, (30, 26, 26), 'slick', fringe=False)
    brows(d, cx, cy, (30, 26, 26), tilt=4, thick=8)
    eyes(d, cx, cy, glasses='gold')
    nose(d, cx, cy, SKIN_SHADE['light'])
    mouth(d, cx, cy, color=(160, 84, 78), smile=2, width=54)
    return soft_light(img, 96, 110, 190, (255, 214, 150), 0.16)


def xiaolu():
    """陆小川，19 岁木工学徒：瘦高，晒黑的脸，略显腼腆的笑，安全帽有点歪，旧 T 恤外套工作服。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (40, 48, 54), (24, 30, 36))
    body(d, (92, 104, 118), (74, 86, 100), collar=(120, 132, 146))
    poly(d, [(214, 340), (256, 372), (298, 340), (288, 332), (256, 356), (224, 332)], (226, 222, 210))   # 旧 T 恤领口
    neck(d, SKIN['tan'], SKIN_SHADE['tan'])
    cx, cy = head(img, SKIN['tan'], SKIN_SHADE['tan'], turn=10, jaw=0.84)
    ear(d, cx, cy, SKIN['tan'], SKIN_SHADE['tan'], -1)
    ear(d, cx, cy, SKIN['tan'], SKIN_SHADE['tan'], 1)
    hair(d, cx, cy, (44, 38, 34), 'short')
    brows(d, cx, cy, (44, 38, 34), tilt=3, thick=7)
    eyes(d, cx, cy)
    nose(d, cx, cy, SKIN_SHADE['tan'])
    mouth(d, cx, cy, color=(140, 82, 70), smile=1, width=36)
    hard_hat(d, cx + 10, 50, (240, 196, 60), (200, 156, 40), tilt=8)
    return soft_light(img, 90, 110, 200, (255, 222, 160), 0.20)


def xiaoyu():
    """陈小雨，18 岁考生：马尾辫，蓝白校服，背着书包。"""
    img = Image.new('RGB', (SIZE, SIZE), BG)
    d = ImageDraw.Draw(img)
    bg(d, (40, 50, 66), (24, 32, 46))
    # 蓝白校服
    poly(d, [(70, 512), (104, 404), (180, 356), (256, 344), (332, 356), (408, 404), (442, 512)], (240, 242, 246))
    poly(d, [(256, 344), (332, 356), (408, 404), (442, 512), (300, 512)], (214, 220, 230))
    poly(d, [(150, 372), (200, 350), (256, 420), (312, 350), (362, 372), (256, 470)], (58, 104, 176))
    poly(d, [(214, 344), (256, 384), (298, 344), (290, 334), (256, 366), (222, 334)], (240, 242, 246))
    # 书包带
    poly(d, [(168, 356), (196, 346), (214, 512), (180, 512)], (60, 60, 70))
    poly(d, [(316, 346), (344, 356), (332, 512), (298, 512)], (60, 60, 70))
    neck(d, SKIN['light'], SKIN_SHADE['light'])
    hair(d, 256, 222, (44, 36, 34), 'ponytail', fringe=False)
    cx, cy = head(img, SKIN['light'], SKIN_SHADE['light'], turn=8, jaw=0.88)
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], -1)
    ear(d, cx, cy, SKIN['light'], SKIN_SHADE['light'], 1)
    poly(d, [(cx - 92, cy - 44), (cx - 90, cy - 84), (cx - 60, cy - 116), (cx - 10, cy - 126), (cx + 46, cy - 118), (cx + 84, cy - 92), (cx + 92, cy - 44), (cx + 74, cy - 70), (cx + 30, cy - 80), (cx - 24, cy - 66), (cx - 64, cy - 60)], (44, 36, 34))
    brows(d, cx, cy, (44, 36, 34), tilt=2, thick=5)
    eyes(d, cx, cy)
    nose(d, cx, cy, SKIN_SHADE['light'])
    mouth(d, cx, cy, color=(176, 92, 92), smile=1, width=30)
    return soft_light(img, 90, 110, 200, (255, 228, 190), 0.22)


PORTRAITS = {'li': li, 'chen': chen, 'fang': fang, 'huang': huang, 'zhou': zhou, 'zheng': zheng, 'qian': qian, 'xiaolu': xiaolu, 'xiaoyu': xiaoyu}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for pid, draw_fn in PORTRAITS.items():
        img = draw_fn()
        path = OUT / f'{pid}.webp'
        img.save(path, 'WEBP', quality=82, method=6)
        # 缩到 64×64 看一眼还认不认得出（规范要求）
        small = img.resize((64, 64), Image.LANCZOS)
        small.save(ROOT / 'tmp' / f'portrait-{pid}-64.png')
        print(f'{path.name}  {path.stat().st_size / 1024:.1f} KB')


if __name__ == '__main__':
    main()
