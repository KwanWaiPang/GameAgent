#!/usr/bin/env python3
"""
High-resolution procedural PBR texture generator for Living Chess (Ancient Chinese Military Edition).
Outputs Albedo (_albedo.png), MetallicRoughness (_mr.png), and Normal (_normal.png) textures
into games/living-chess_chinese_style/assets/textures/.
100% original pure-Python stdlib implementation (MIT License).
"""
from __future__ import annotations
import math
import struct
import zlib
from pathlib import Path

TAU = math.pi * 2.0


class LCG:
    def __init__(self, seed: int = 2027):
        self.s = seed & 0xFFFFFFFF

    def next(self) -> float:
        self.s = (1664525 * self.s + 1013904223) & 0xFFFFFFFF
        return self.s / 4294967296.0


def clamp01(v: float) -> float:
    return 0.0 if v <= 0.0 else (1.0 if v >= 1.0 else v)


def clamp_byte(v: float) -> int:
    return 0 if v <= 0 else (255 if v >= 255 else int(v))


def smoothstep(e0: float, e1: float, x: float) -> float:
    t = clamp01((x - e0) / (e1 - e0)) if e1 != e0 else 0.0
    return t * t * (3.0 - 2.0 * t)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def encode_png_rgb(width: int, height: int, rgb: bytearray | bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)
        s = y * stride
        raw.extend(rgb[s : s + stride])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), 7)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def hash2(ix: int, iy: int, seed: int) -> float:
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def vnoise(x: float, y: float, period: int, seed: int) -> float:
    ix = int(math.floor(x))
    iy = int(math.floor(y))
    fx = x - ix
    fy = y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    x0 = ix % period
    y0 = iy % period
    x1 = (x0 + 1) % period
    y1 = (y0 + 1) % period
    a = hash2(x0, y0, seed)
    b = hash2(x1, y0, seed)
    c = hash2(x0, y1, seed)
    d = hash2(x1, y1, seed)
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy)


def fbm(u: float, v: float, base_freq: int, seed: int, octaves: int = 3) -> float:
    val = 0.0
    amp = 0.5
    norm = 0.0
    freq = base_freq
    for o in range(octaves):
        val += amp * vnoise(u * freq, v * freq, freq, seed + o * 97)
        norm += amp
        amp *= 0.5
        freq *= 2
    return val / norm


def build_normal_from_height(w: int, h: int, hf: list[float], strength: float, wrap: bool = True) -> bytearray:
    out = bytearray(w * h * 3)
    for y in range(h):
        ym = (y - 1) % h if wrap else max(0, y - 1)
        yp = (y + 1) % h if wrap else min(h - 1, y + 1)
        row = y * w
        row_m = ym * w
        row_p = yp * w
        for x in range(w):
            xm = (x - 1) % w if wrap else max(0, x - 1)
            xp = (x + 1) % w if wrap else min(w - 1, x + 1)
            dx = (hf[row + xp] - hf[row + xm]) * strength
            dy = (hf[row_p + x] - hf[row_m + x]) * strength
            inv = 1.0 / math.sqrt(dx * dx + dy * dy + 1.0)
            i = (row + x) * 3
            out[i] = clamp_byte((-dx * inv * 0.5 + 0.5) * 255.0)
            out[i + 1] = clamp_byte((-dy * inv * 0.5 + 0.5) * 255.0)
            out[i + 2] = clamp_byte((inv * 0.5 + 0.5) * 255.0)
    return out


def save_pbr(out_dir: Path, name: str, w: int, h: int, alb: bytearray, mr: bytearray, hf: list[float], nrm_strength: float = 2.2, wrap: bool = True):
    nrm = build_normal_from_height(w, h, hf, nrm_strength, wrap=wrap)
    (out_dir / f"{name}_albedo.png").write_bytes(encode_png_rgb(w, h, alb))
    (out_dir / f"{name}_mr.png").write_bytes(encode_png_rgb(w, h, mr))
    (out_dir / f"{name}_normal.png").write_bytes(encode_png_rgb(w, h, nrm))


# ---------------------------------------------------------------------------
# 1. Realistic Painted Chinese Warrior Face Texture (UV-matched to sculpt_head!)
#    UV convention in sculpt_head:
#      u in [0..1]: azimuth around head; u = 0.5 is exact FRONT (+Z face center!)
#      u < 0.5 is character's RIGHT side (-X), u > 0.5 is character's LEFT side (+X)
#      v in [0..1]: 0.0 = top of crown, 1.0 = bottom of neck/chin! (standard PNG top-down!)
#      Exact sculpted landmarks in (u, v):
#        Eyes center:   u = 0.5 +/- 0.072, v = 0.50
#        Eyebrows:      u = 0.5 +/- 0.076, v = 0.435
#        Nose tip:      u = 0.5,           v = 0.60
#        Nostrils:      u = 0.5 +/- 0.025, v = 0.618
#        Lips center:   u = 0.5,           v = 0.695
#        Chin:          u = 0.5,           v = 0.78
#        Hairline:      v < 0.34 in front, dipping down on sides & back (|u - 0.5| > 0.24)
# ---------------------------------------------------------------------------
def gen_face_texture(out_dir: Path, name: str, female: bool, dark_army: bool, size: int = 512):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 7101 if (not female and not dark_army) else (7202 if (female and not dark_army) else (7303 if not female else 7404))

    # Rich lifelike East-Asian skin tones (balanced for ACES Filmic tone mapping)
    if female and not dark_army:
        base_r, base_g, base_b = 208.0, 162.0, 134.0
    elif female and dark_army:
        base_r, base_g, base_b = 194.0, 150.0, 126.0
    elif not female and not dark_army:
        base_r, base_g, base_b = 188.0, 140.0, 110.0
    else:
        base_r, base_g, base_b = 166.0, 122.0, 96.0

    for y in range(size):
        v = y / (size - 1)
        row = y * size
        for x in range(size):
            u = x / (size - 1)
            du = u - 0.5
            adu = abs(du)

            # Fine organic skin pores + subtle tonal warmth variation
            pore = (vnoise(u * 48, v * 48, 48, seed) - 0.5) * 6.0
            mottle = (fbm(u, v, 8, seed + 13, 2) - 0.5) * 10.0

            r = base_r + pore + mottle
            g = base_g + pore * 0.8 + mottle * 0.75
            b = base_b + pore * 0.65 + mottle * 0.6
            rough = 0.54 if female else 0.60
            metal = 0.0
            hval = 0.5 + pore * 0.008

            # Subtle natural subsurface warmth on cheekbones, nose tip, jawline contour & temple depth
            cheek_d = math.hypot((adu - 0.115) / 0.068, (v - 0.582) / 0.058)
            cheek = max(0.0, 1.0 - cheek_d)
            blush_str = 20.0 if female else 10.0
            r += cheek * blush_str
            g -= cheek * (blush_str * 0.24)
            b -= cheek * (blush_str * 0.14)
            # Subtle sculptural contour shading along temples & lower jaw edges (adds real 3D portrait depth!)
            temple_sh = smoothstep(0.14, 0.23, adu) * smoothstep(0.32, 0.52, v) * smoothstep(0.84, 0.65, v)
            r *= (1.0 - temple_sh * 0.14)
            g *= (1.0 - temple_sh * 0.16)
            b *= (1.0 - temple_sh * 0.15)
            # Subtle heroic nasolabial & brow-center definition
            glabella = math.exp(-((adu / 0.018) ** 2) - (((v - 0.458) / 0.024) ** 2))
            r *= (1.0 - glabella * (0.04 if female else 0.11))
            g *= (1.0 - glabella * (0.05 if female else 0.12))
            b *= (1.0 - glabella * (0.05 if female else 0.12))

            # Soft ambient occlusion in eye sockets (orbital hollow)
            sock_d = math.hypot((adu - 0.072) / 0.048, (v - 0.492) / 0.038)
            sock = max(0.0, 1.0 - sock_d) ** 1.4
            ao_str = 0.13 if female else 0.20
            r *= (1.0 - sock * ao_str)
            g *= (1.0 - sock * (ao_str + 0.04))
            b *= (1.0 - sock * (ao_str + 0.03))

            # Subtle nose bridge specular highlight & side-of-nose shading
            nose_hi = math.exp(-((adu / 0.015) ** 2) - (((v - 0.56) / 0.055) ** 2))
            r += nose_hi * 12.0
            g += nose_hi * 10.0
            b += nose_hi * 8.0
            rough -= nose_hi * 0.08
            nose_side = math.exp(-(((adu - 0.028) / 0.016) ** 2) - (((v - 0.565) / 0.048) ** 2))
            r *= (1.0 - nose_side * 0.12)
            g *= (1.0 - nose_side * 0.14)
            b *= (1.0 - nose_side * 0.14)

            # Nostrils subtle shadow
            nost_d = math.hypot((adu - 0.020) / 0.011, (v - 0.618) / 0.008)
            if nost_d < 1.0:
                nf = (1.0 - nost_d) ** 1.3
                r = lerp(r, 78.0, nf * 0.72)
                g = lerp(g, 48.0, nf * 0.76)
                b = lerp(b, 42.0, nf * 0.76)
                hval -= nf * 0.18

            # Under-lower-lip & chin cleft shadow + under-jaw neck shadow
            under_lip = math.exp(-((adu / 0.038) ** 2) - (((v - 0.722) / 0.016) ** 2))
            r *= (1.0 - under_lip * 0.18)
            g *= (1.0 - under_lip * 0.21)
            b *= (1.0 - under_lip * 0.20)
            neck_sh = smoothstep(0.79, 0.88, v) * (1.0 - smoothstep(0.92, 0.99, v) * 0.25)
            r *= (1.0 - neck_sh * 0.18)
            g *= (1.0 - neck_sh * 0.20)
            b *= (1.0 - neck_sh * 0.18)

            # Sculpted almond Chinese eyes (larger & expressive with dark lashes & rich iris)
            ex = (adu - 0.072) / 0.041
            tilt = (adu - 0.072) * (-0.18 if female else -0.10)
            ey = (v - (0.502 + tilt)) / (0.0195 if female else 0.0165)
            # Soft tear-duct & outer-corner warm shading + almond eye aperture
            if abs(ex) < 1.15 and abs(ey) < 1.65:
                lid_curve = max(0.0, 1.0 - ex * ex)
                # Upper crease (double eyelid fold)
                crease_y = -0.98 * lid_curve - 0.42
                crease = math.exp(-(((ey - crease_y) / 0.24) ** 2)) * max(0.0, 1.0 - (ex * 0.88) ** 2)
                r *= (1.0 - crease * 0.24)
                g *= (1.0 - crease * 0.28)
                b *= (1.0 - crease * 0.27)

                # Inside eye aperture
                if abs(ey) < lid_curve * 0.82:
                    # Realistic sclera with soft upper-lid shadow and warm corner AO
                    sclera_sh = smoothstep(-0.82, 0.35, ey)
                    corner_ao = smoothstep(0.95, 0.55, abs(ex))
                    sr = lerp(155.0, 214.0, sclera_sh * 0.72 + corner_ao * 0.28)
                    sg = lerp(142.0, 206.0, sclera_sh * 0.72 + corner_ao * 0.28)
                    sb = lerp(138.0, 202.0, sclera_sh * 0.72 + corner_ao * 0.28)
                    # Subtle inner tear-duct warmth
                    if ex < -0.68:
                        td = smoothstep(-0.68, -0.96, ex)
                        sr = lerp(sr, 185.0, td * 0.45)
                        sg = lerp(sg, 128.0, td * 0.45)
                        sb = lerp(sb, 120.0, td * 0.45)
                    # Dark expressive East-Asian iris with rich limbal ring
                    ir_d = math.hypot(ex * 1.55, (ey + 0.04) * 0.92)
                    if ir_d < 0.74:
                        ir_t = smoothstep(0.58, 0.74, ir_d)
                        ir_r, ir_g, ir_b = (48.0, 31.0, 23.0) if not dark_army else (40.0, 24.0, 20.0)
                        if ir_d > 0.52:
                            ir_r *= 0.55
                            ir_g *= 0.55
                            ir_b *= 0.55
                        elif ir_d < 0.30:
                            ir_r, ir_g, ir_b = 12.0, 9.0, 9.0
                        sr = lerp(ir_r, sr, ir_t)
                        sg = lerp(ir_g, sg, ir_t)
                        sb = lerp(ir_b, sb, ir_t)
                        # Crisp catchlight sparkle
                        glint = math.hypot(ex - 0.14, ey + 0.22)
                        if glint < 0.17:
                            gf = (1.0 - glint / 0.17) ** 1.5
                            sr = lerp(sr, 250.0, gf * 0.88)
                            sg = lerp(sg, 246.0, gf * 0.88)
                            sb = lerp(sb, 242.0, gf * 0.88)
                    r, g, b = sr, sg, sb
                    rough = 0.10
                    hval = 0.42
                else:
                    # Upper lash line (crisp eyeliner / dark lashes)
                    upper_dist = abs(ey + lid_curve * 0.84)
                    lash_w = 0.28 if female else 0.21
                    if upper_dist < lash_w and abs(ex) < 1.08:
                        lf = (1.0 - upper_dist / lash_w) * smoothstep(1.08, 0.82, abs(ex))
                        r = lerp(r, 22.0, lf * 0.90)
                        g = lerp(g, 16.0, lf * 0.90)
                        b = lerp(b, 16.0, lf * 0.90)
                        hval += lf * 0.08
                    # Subtle lower lash rim
                    lower_dist = abs(ey - lid_curve * 0.78)
                    if lower_dist < 0.18 and abs(ex) < 0.95:
                        lf = (1.0 - lower_dist / 0.18) * 0.38
                        r = lerp(r, 72.0, lf)
                        g = lerp(g, 50.0, lf)
                        b = lerp(b, 46.0, lf)

            # Expressive Chinese eyebrows: arched phoenix brows (female) / bold sword brows (male)
            bx = (adu - 0.075) / 0.056
            if abs(bx) < 1.0:
                if female:
                    brow_y = 0.442 - 0.014 * math.sin((bx + 1.0) * math.pi * 0.62) - 0.008 * bx
                    brow_th = 0.0085 * (1.0 - 0.48 * max(0.0, bx))
                else:
                    brow_y = 0.448 - 0.018 * bx - 0.006 * (1.0 - bx * bx)
                    brow_th = 0.0135 * (1.0 - 0.35 * abs(bx))
                bdy = abs(v - brow_y) / max(0.002, brow_th)
                if bdy < 1.0:
                    bf = (1.0 - bdy * bdy) * smoothstep(1.0, 0.72, abs(bx))
                    r = lerp(r, 26.0, bf * 0.86)
                    g = lerp(g, 21.0, bf * 0.86)
                    b = lerp(b, 20.0, bf * 0.86)
                    hval += bf * 0.08

            # Sculpted Lips with Cupid's bow & natural lip crease
            lx = adu / (0.044 if female else 0.048)
            if lx < 1.0:
                cupid = 0.004 * math.cos(lx * math.pi * 2.0) * (1.0 - lx)
                top_lip_y = 0.684 + cupid + 0.007 * lx * lx
                mid_lip_y = 0.695 + 0.002 * lx * lx
                bot_lip_y = 0.710 - 0.007 * lx * lx
                if top_lip_y <= v <= bot_lip_y:
                    lip_m = smoothstep(1.0, 0.78, lx)
                    if female:
                        # Refined imperial cinnabar-rose lipstick
                        lr = 186.0 if not dark_army else 156.0
                        lg = 84.0 if not dark_army else 54.0
                        lb = 78.0 if not dark_army else 56.0
                    else:
                        lr, lg, lb = base_r * 0.82, base_g * 0.68, base_b * 0.66
                    # Darker upper lip, highlighted lower lip, crisp mouth parting line
                    if v < mid_lip_y:
                        lr *= 0.88
                        lg *= 0.86
                        lb *= 0.86
                    else:
                        lr *= 1.05
                        lg *= 1.02
                        lb *= 1.02
                        rough = 0.34 if female else 0.44
                    part = math.exp(-(((v - mid_lip_y) / 0.0032) ** 2))
                    lr *= (1.0 - part * 0.55)
                    lg *= (1.0 - part * 0.58)
                    lb *= (1.0 - part * 0.58)
                    r = lerp(r, lr, lip_m * 0.88)
                    g = lerp(g, lg, lip_m * 0.88)
                    b = lerp(b, lb, lip_m * 0.88)
                    hval += lip_m * (0.08 - part * 0.16)

            # Subtle dark warrior eyeliner/kohl & forehead crimson war-mark for Black Marshal / royal cinnabar flower mark (花钿) for White Marshal
            if female:
                hd_d = math.hypot(adu / 0.011, (v - 0.415) / 0.015)
                if hd_d < 1.0:
                    hf_m = (1.0 - hd_d) ** 1.3
                    if not dark_army:
                        # Delicate golden-crimson imperial forehead huadian (花钿)
                        r = lerp(r, 208.0, hf_m * 0.82)
                        g = lerp(g, 52.0, hf_m * 0.82)
                        b = lerp(b, 42.0, hf_m * 0.82)
                    else:
                        # Fierce dark crimson flame mark
                        r = lerp(r, 145.0, hf_m * 0.80)
                        g = lerp(g, 24.0, hf_m * 0.80)
                        b = lerp(b, 26.0, hf_m * 0.80)

            # Smooth natural curved hairline transition on forehead, temples, and back of head
            forehead_arch = 0.305 - 0.025 * math.cos(min(1.0, adu / 0.18) * math.pi)
            hair_edge = lerp(forehead_arch, 0.76, smoothstep(0.16, 0.33, adu))
            if v < hair_edge + 0.035:
                wisp = (vnoise(u * 96, v * 24, 96, seed + 51) - 0.5) * 0.014
                hm = smoothstep(hair_edge + 0.024 + wisp, hair_edge - 0.014 + wisp, v)
                if hm > 0.001:
                    h_sh = 24.0 + (vnoise(u * 128, v * 16, 128, seed + 77) - 0.5) * 14.0
                    r = lerp(r, h_sh + 3.0, hm)
                    g = lerp(g, h_sh + 1.5, hm)
                    b = lerp(b, h_sh, hm)
                    rough = lerp(rough, 0.46, hm)
                    hval = lerp(hval, 0.58, hm)

            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 240
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval

    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=1.4, wrap=False)


# ---------------------------------------------------------------------------
# 2. Chinese Mountain-Pattern Lamellar Armor (山文甲) & Obsidian Dragon-Scale Armor
# ---------------------------------------------------------------------------
def gen_lamellar_armor(out_dir: Path, name: str, dark: bool, size: int = 384):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 3101 if not dark else 3202

    # Repeat 12x12 interlocking mountain-character scales across texture
    cols = 12
    rows = 12
    cw = size / cols
    ch = size / rows

    for y in range(size):
        v = y / size
        row_idx = int(y / ch)
        sy = (y % ch) / ch
        row = y * size
        for x in range(size):
            u = x / size
            ox = (x + (cw * 0.5 if row_idx % 2 else 0.0)) % size
            sx = (ox % cw) / cw
            micro = (vnoise(u * 48, v * 48, 48, seed) - 0.5) * 14.0
            scratch = math.sin(u * 140.0 + v * 25.0) * 4.0

            # Tight interlocking Chinese 山-character lamellar scales (zero big gaps!)
            dx = abs(sx - 0.5) * 2.0  # 0 at center, 1 at side seam
            top_cut = dx * 0.16
            inside_y = smoothstep(top_cut, top_cut + 0.06, sy) * smoothstep(1.0, 0.92, sy)
            inside_x = smoothstep(1.0, 0.90, dx)
            plate = inside_x * inside_y

            # Raised central vertical ridge + twin diagonal mountain arms (山)
            center_rib = math.exp(-((dx / 0.16) ** 2)) * smoothstep(0.10, 0.25, sy) * smoothstep(0.95, 0.78, sy)
            arm_dist = abs((sy - 0.42) - dx * 0.44)
            mountain_arms = math.exp(-((arm_dist / 0.11) ** 2)) * smoothstep(0.15, 0.30, dx) * smoothstep(0.88, 0.72, dx)
            emboss = max(center_rib, mountain_arms * 0.85) * plate

            # Gilded rim edge / rivet stud
            rim = smoothstep(0.70, 0.85, dx) * plate + smoothstep(0.80, 0.92, sy) * plate
            rivet = math.exp(-(((dx) / 0.13) ** 2) - (((sy - 0.24) / 0.11) ** 2))

            hval = 0.18 + plate * 0.46 + emboss * 0.26 + rivet * 0.12 + micro * 0.002

            if not dark:
                # White-Jade & Rich Imperial 24K Gold Mountain-Pattern Armor (白玉山文金甲)
                gold_mix = clamp01(emboss * 0.82 + rim * 0.72 + rivet * 0.95)
                pr = lerp(224.0, 218.0, gold_mix) + micro + scratch
                pg = lerp(212.0, 166.0, gold_mix) + micro * 0.9 + scratch
                pb = lerp(186.0, 68.0, gold_mix) + micro * 0.7 + scratch * 0.5
                r = lerp(66.0, pr, plate)
                g = lerp(48.0, pg, plate)
                b = lerp(28.0, pb, plate)
                rough = lerp(0.55, lerp(0.28, 0.18, gold_mix), plate)
                metal = lerp(0.28, lerp(0.65, 0.92, gold_mix), plate)
            else:
                # Deep Jet-Black Burnished Obsidian Scale Armor with subtle antique bronze studs (玄铁重甲)
                bronze_mix = clamp01(rivet * 0.90 + rim * 0.16)
                pr = lerp(30.0 + emboss * 22.0, 164.0, bronze_mix) + micro * 0.5 + scratch
                pg = lerp(32.0 + emboss * 24.0, 114.0, bronze_mix) + micro * 0.5 + scratch
                pb = lerp(38.0 + emboss * 28.0, 58.0, bronze_mix) + micro * 0.6 + scratch
                r = lerp(36.0, pr, plate)
                g = lerp(11.0, pg, plate)
                b = lerp(13.0, pb, plate)
                rough = lerp(0.62, lerp(0.28, 0.20, emboss + bronze_mix * 0.5), plate)
                metal = lerp(0.25, lerp(0.88, 0.94, emboss), plate)

            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = clamp_byte((0.55 + 0.45 * plate) * 255.0)
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval

    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=3.6, wrap=True)


# ---------------------------------------------------------------------------
# 3. Engraved Gold / Antique Bronze Relief (祥云饕餮鎏金)
# ---------------------------------------------------------------------------
def gen_engraved_metal(out_dir: Path, name: str, dark: bool, size: int = 256):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 4101 if not dark else 4202
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            # Flowing Chinese auspicious cloud scroll (祥云纹) relief
            ang1 = math.sin(u * TAU * 4.0 + math.cos(v * TAU * 4.0) * 1.4)
            ang2 = math.cos(v * TAU * 4.0 - math.sin(u * TAU * 4.0) * 1.4)
            scroll = smoothstep(0.15, 0.65, abs(ang1 * ang2))
            patina = fbm(u, v, 8, seed, 3)
            hval = 0.35 + scroll * 0.45 + (patina - 0.5) * 0.14
            if not dark:
                r = lerp(152.0, 226.0, scroll) + (patina - 0.5) * 18.0
                g = lerp(108.0, 178.0, scroll) + (patina - 0.5) * 14.0
                b = lerp(38.0, 74.0, scroll) + (patina - 0.5) * 10.0
                rough = lerp(0.34, 0.16, scroll)
                metal = lerp(0.80, 0.95, scroll)
            else:
                r = lerp(68.0, 172.0, scroll) + (patina - 0.5) * 16.0
                g = lerp(44.0, 114.0, scroll) + (patina - 0.5) * 12.0
                b = lerp(28.0, 56.0, scroll) + (patina - 0.5) * 8.0
                rough = lerp(0.42, 0.22, scroll)
                metal = lerp(0.72, 0.92, scroll)
            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = clamp_byte((0.68 + 0.32 * scroll) * 255.0)
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=2.8, wrap=True)


# ---------------------------------------------------------------------------
# 4. Embroidered Imperial Silk Brocade (云龙织锦)
# ---------------------------------------------------------------------------
def gen_silk_brocade(out_dir: Path, name: str, base_rgb: tuple[float, float, float], gold_rgb: tuple[float, float, float], seed: int, size: int = 256):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    br, bg, bb = base_rgb
    gr, gg, gb = gold_rgb
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            twill = math.sin((x + y) * 1.15) * 0.5 + math.sin((x - y) * 0.65) * 0.5
            # Repeating imperial dragon-cloud medallion motif
            cu = ((u * 4.0) % 1.0) - 0.5
            cv = ((v * 4.0) % 1.0) - 0.5
            rad = math.hypot(cu, cv)
            ang = math.atan2(cv, cu)
            ring = math.exp(-(((rad - 0.34) / 0.045) ** 2))
            petals = math.exp(-(((rad - (0.18 + 0.06 * math.cos(ang * 6.0))) / 0.038) ** 2))
            cloud = smoothstep(0.68, 0.85, math.sin(u * TAU * 8.0 + math.cos(v * TAU * 4.0)) * 0.5 + 0.5)
            emb = clamp01(max(ring, petals) * 0.9 + cloud * 0.35)
            n = (vnoise(u * 24, v * 24, 24, seed) - 0.5) * 12.0
            r = lerp(br + twill * 7.0 + n, gr, emb * 0.85)
            g = lerp(bg + twill * 7.0 + n, gg, emb * 0.85)
            b = lerp(bb + twill * 7.0 + n, gb, emb * 0.85)
            rough = lerp(0.74, 0.36, emb)
            metal = lerp(0.05, 0.58, emb)
            hval = 0.48 + twill * 0.03 + emb * 0.24
            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 240
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=1.8, wrap=True)


# ---------------------------------------------------------------------------
# 5. Sculpted Shield Textures (Sun-Cloud Bronze Shield / Molten-Ember Obsidian Shield)
# ---------------------------------------------------------------------------
def gen_shield_texture(out_dir: Path, name: str, dark: bool, size: int = 384):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 5101 if not dark else 5202
    for y in range(size):
        v = y / (size - 1)
        row = y * size
        for x in range(size):
            u = x / (size - 1)
            dx = (u - 0.5) * 2.0
            dy = (v - 0.5) * 2.0
            rad = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            n = fbm(u, v, 8, seed, 3)

            if not dark:
                # White Army: Crisp Ornate Sun-Ray & Golden Cloud Bronze/Ivory Shield (金云团牌)
                rattan_rings = math.sin(rad * 68.0) * 0.5 + 0.5
                rays = smoothstep(0.55, 0.68, math.cos(ang * 12.0)) * smoothstep(0.24, 0.28, rad) * smoothstep(0.86, 0.82, rad)
                outer_ring = smoothstep(0.065, 0.032, abs(rad - 0.89))
                inner_ring = smoothstep(0.042, 0.020, abs(rad - 0.28))
                boss = smoothstep(0.20, 0.12, rad)
                bevel_line = (
                    smoothstep(0.022, 0.008, abs(rad - 0.82))
                    + smoothstep(0.018, 0.006, abs(rad - 0.32))
                )
                gold = clamp01(max(rays * 0.92, outer_ring, inner_ring, boss))
                bg_r = 216.0 + (n - 0.5) * 20.0 - rattan_rings * 14.0
                bg_g = 202.0 + (n - 0.5) * 18.0 - rattan_rings * 14.0
                bg_b = 172.0 + (n - 0.5) * 16.0 - rattan_rings * 14.0
                r = lerp(bg_r, 236.0 + (n - 0.5) * 18.0, gold) * (1.0 - min(0.45, bevel_line * 0.38))
                g = lerp(bg_g, 188.0 + (n - 0.5) * 14.0, gold) * (1.0 - min(0.45, bevel_line * 0.38))
                b = lerp(bg_b, 86.0 + (n - 0.5) * 10.0, gold) * (1.0 - min(0.45, bevel_line * 0.38))
                rough = lerp(0.44, 0.20, gold)
                metal = lerp(0.18, 0.92, gold)
                hval = 0.38 + rattan_rings * 0.06 + gold * 0.46 - bevel_line * 0.18 + (n - 0.5) * 0.06
            else:
                # Black Army: Burnished Obsidian Iron Shield with Molten Crimson Rune Cracks (赤焰玄铁盾)
                # 7 radial jagged molten fissures + concentric runes
                wob = (fbm(u, v, 6, seed + 19, 3) - 0.5) * 0.48
                spoke = abs(((ang / TAU * 7.0 + wob) % 1.0) - 0.5) * 2.0
                crack = smoothstep(0.13, 0.02, spoke) * smoothstep(0.14, 0.26, rad) * smoothstep(0.88, 0.68, rad)
                ring_c = math.exp(-(((rad - 0.88) / 0.05) ** 2))
                boss = smoothstep(0.22, 0.02, rad)
                r = 38.0 + n * 28.0 + ring_c * 65.0 + boss * 45.0
                g = 38.0 + n * 26.0 + ring_c * 45.0 + boss * 30.0
                b = 44.0 + n * 28.0 + ring_c * 24.0 + boss * 20.0
                # Fiery crimson-orange glowing cracks
                r = lerp(r, 255.0, crack)
                g = lerp(g, 84.0, crack)
                b = lerp(b, 32.0, crack)
                rough = lerp(0.34, 0.15, crack + ring_c * 0.4)
                metal = lerp(0.86, 0.15, crack)
                hval = 0.55 - crack * 0.35 + ring_c * 0.32 + boss * 0.25 + (n - 0.5) * 0.12

            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 235
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=3.2, wrap=False)


# ---------------------------------------------------------------------------
# 6. Forged Damascus Blade Steel, Horse Coats, Hair, Plumes, Wood, Leather, Terracotta
# ---------------------------------------------------------------------------
def gen_forged_plate(out_dir: Path, name: str, dark: bool, size: int = 256):
    """Smooth burnished forged steel / enameled ivory plate with fine hammered micro-patina (no zebra stripes!)."""
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 4501 if not dark else 4602
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            hammer = fbm(u, v, 8, seed, 4)
            fine = (vnoise(u * 48, v * 48, 48, seed + 17) - 0.5) * 8.0
            # Subtle brushed steel micro-grain
            brush = math.sin(v * 180.0 + hammer * 4.0) * 3.0
            if not dark:
                # Lustrous Pearl-Ivory Enameled Imperial Plate with warm subtle antique-gold patina
                r = 224.0 + (hammer - 0.5) * 16.0 + fine * 0.5 + brush * 0.4
                g = 214.0 + (hammer - 0.5) * 16.0 + fine * 0.5 + brush * 0.4
                b = 192.0 + (hammer - 0.5) * 14.0 + fine * 0.4 + brush * 0.3
                rough = 0.22 + (hammer - 0.5) * 0.06
                metal = 0.58
            else:
                # Deep Jet-Black Burnished Obsidian Steel with subtle cold gunmetal sheen
                base = 22.0 + hammer * 16.0 + fine * 0.4 + brush * 0.4
                r = base
                g = base + 2.0
                b = base + 6.0
                rough = 0.22 + (hammer - 0.5) * 0.08
                metal = 0.92
            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 244
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = 0.50 + (hammer - 0.5) * 0.14 + brush * 0.005
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=1.4, wrap=True)


def gen_blade(out_dir: Path, name: str, tint: tuple[float, float, float], crimson_edge: bool = False, size: int = 256):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    tr, tg, tb = tint
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            wave = math.sin(v * 52.0 + math.sin(u * 24.0) * 2.2) * 10.0
            bevel = abs(u - 0.5) * 2.0
            fuller = math.exp(-(((u - 0.5) / 0.10) ** 2))
            val = 1.0 + bevel * 0.14 - fuller * 0.22 + wave * 0.005
            r, g, b = tr * val, tg * val, tb * val
            if crimson_edge:
                # Dark forged obsidian-steel blade with fiery crimson-gold cutting edge (like preview.jpg!)
                edge = smoothstep(0.58, 0.92, u)
                rune = math.exp(-(((u - 0.45) / 0.05) ** 2)) * (math.sin(v * 28.0) * 0.5 + 0.5)
                glow = max(edge, rune * 0.75)
                r = lerp(r, 232.0, glow)
                g = lerp(g, 62.0, glow)
                b = lerp(b, 32.0, glow)
            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 248
            mr[i + 1] = clamp_byte((0.14 + fuller * 0.10) * 255.0)
            mr[i + 2] = clamp_byte(0.95 * 255.0)
            hf[row + x] = 0.55 + bevel * 0.22 - fuller * 0.25 + wave * 0.005
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=1.6, wrap=True)


def gen_horse_coat(out_dir: Path, name: str, dark: bool, size: int = 256):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 6101 if not dark else 6202
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            hair = (vnoise(u * 64, v * 16, 64, seed) - 0.5) * 14.0
            dapple = fbm(u, v, 6, seed + 29, 3)
            if not dark:
                # Snow-jade dappled imperial steed (照夜玉狮子)
                r = 228.0 + (dapple - 0.5) * 24.0 + hair * 0.6
                g = 223.0 + (dapple - 0.5) * 22.0 + hair * 0.6
                b = 212.0 + (dapple - 0.5) * 20.0 + hair * 0.5
                rough = 0.48
            else:
                # Glossy obsidian-black Ferghana warhorse (乌骓)
                r = 34.0 + dapple * 22.0 + hair * 0.45
                g = 33.0 + dapple * 21.0 + hair * 0.45
                b = 38.0 + dapple * 24.0 + hair * 0.5
                rough = 0.40
            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 240
            mr[i + 1] = clamp_byte(rough * 255.0)
            mr[i + 2] = 18
            hf[row + x] = 0.5 + hair * 0.015
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=1.2, wrap=True)


def gen_hair_and_plumes(out_dir: Path, size: int = 256):
    # Lustrous jet-black hair strands (deep ink-black, subtle sheen!)
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            s1 = math.sin(u * 210.0 + math.sin(v * 18.0) * 1.4)
            s2 = math.sin(u * 95.0 - v * 8.0)
            val = 17.0 + s1 * 5.0 + s2 * 3.5
            i = (row + x) * 3
            alb[i] = clamp_byte(val + 2.0)
            alb[i + 1] = clamp_byte(val + 1.0)
            alb[i + 2] = clamp_byte(val + 1.5)
            mr[i] = 235
            mr[i + 1] = clamp_byte((0.36 - s1 * 0.05) * 255.0)
            mr[i + 2] = 28
            hf[row + x] = 0.5 + s1 * 0.16 + s2 * 0.08
    save_pbr(out_dir, "hair", size, size, alb, mr, hf, nrm_strength=2.0, wrap=True)

    # White Army & Black Army Pheasant Plumes (双雉翎)
    for pname, dark in (("plume_w", False), ("plume_b", True)):
        alb = bytearray(size * size * 3)
        mr = bytearray(size * size * 3)
        hf = [0.5] * (size * size)
        for y in range(size):
            v = y / size
            row = y * size
            for x in range(size):
                u = x / size
                dx = abs(u - 0.5) * 2.0
                barb = math.sin((dx * 32.0 + v * 120.0)) * 12.0
                band = math.sin(v * TAU * 9.0)
                if not dark:
                    if band > 0.35:
                        r, g, b = 236.0 + barb, 212.0 + barb * 0.8, 146.0 + barb * 0.5
                    elif band > -0.35:
                        r, g, b = 204.0 + barb, 56.0 + barb * 0.4, 40.0
                    else:
                        r, g, b = 78.0 + barb * 0.5, 52.0, 32.0
                else:
                    if band > 0.2:
                        r, g, b = 216.0 + barb, 48.0 + barb * 0.35, 32.0
                    elif band > -0.35:
                        r, g, b = 228.0 + barb, 152.0 + barb * 0.5, 58.0
                    else:
                        r, g, b = 34.0 + barb * 0.4, 24.0, 24.0
                i = (row + x) * 3
                alb[i] = clamp_byte(r)
                alb[i + 1] = clamp_byte(g)
                alb[i + 2] = clamp_byte(b)
                mr[i] = 240
                mr[i + 1] = clamp_byte(0.48 * 255.0)
                mr[i + 2] = clamp_byte(0.18 * 255.0)
                hf[row + x] = 0.5 + barb * 0.015 + band * 0.06
        save_pbr(out_dir, pname, size, size, alb, mr, hf, nrm_strength=1.8, wrap=True)


def gen_wood_leather_terracotta(out_dir: Path, size: int = 256):
    # Cinnabar-lacquered hardwood shaft
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            gr = math.sin(u * 48.0 + math.sin(v * 14.0) * 2.5) * 12.0 + (vnoise(u * 32, v * 8, 32, 81) - 0.5) * 14.0
            i = (row + x) * 3
            alb[i] = clamp_byte(92.0 + gr)
            alb[i + 1] = clamp_byte(38.0 + gr * 0.45)
            alb[i + 2] = clamp_byte(24.0 + gr * 0.25)
            mr[i] = 240
            mr[i + 1] = clamp_byte(0.42 * 255.0)
            mr[i + 2] = 22
            hf[row + x] = 0.5 + gr * 0.012
    save_pbr(out_dir, "wood", size, size, alb, mr, hf, nrm_strength=1.5, wrap=True)

    # Oiled stitched dark war-leather
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            pebble = (vnoise(u * 40, v * 40, 40, 92) - 0.5) * 18.0
            i = (row + x) * 3
            alb[i] = clamp_byte(56.0 + pebble)
            alb[i + 1] = clamp_byte(40.0 + pebble * 0.75)
            alb[i + 2] = clamp_byte(30.0 + pebble * 0.6)
            mr[i] = 235
            mr[i + 1] = clamp_byte(0.64 * 255.0)
            mr[i + 2] = 18
            hf[row + x] = 0.5 + pebble * 0.018
    save_pbr(out_dir, "leather", size, size, alb, mr, hf, nrm_strength=1.8, wrap=True)

    # Ancient Weathered Qin Terracotta Warrior Clay (for petrification & Fallen Statues!)
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    for y in range(size):
        v = y / size
        row = y * size
        for x in range(size):
            u = x / size
            clay = fbm(u, v, 8, 991, 4)
            grain = (vnoise(u * 64, v * 64, 64, 997) - 0.5) * 24.0
            # Hairline antiquity cracks
            c1 = abs(fbm(u, v, 5, 955, 3) - 0.5)
            crack = smoothstep(0.022, 0.004, c1)
            val = (132.0 + (clay - 0.5) * 48.0 + grain) * (1.0 - crack * 0.58)
            i = (row + x) * 3
            alb[i] = clamp_byte(val + 10.0)
            alb[i + 1] = clamp_byte(val + 2.0)
            alb[i + 2] = clamp_byte(val - 12.0)
            mr[i] = clamp_byte((1.0 - crack * 0.65) * 255.0)
            mr[i + 1] = clamp_byte(0.92 * 255.0)
            mr[i + 2] = 12
            hf[row + x] = 0.55 + (clay - 0.5) * 0.35 + grain * 0.004 - crack * 0.45
    save_pbr(out_dir, "terracotta", size, size, alb, mr, hf, nrm_strength=3.2, wrap=True)


def generate_all_textures(out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    print(f"[Textures] Generating high-res PBR textures into {out_dir} ...")
    gen_face_texture(out_dir, "face_m_w", female=False, dark_army=False, size=512)
    gen_face_texture(out_dir, "face_f_w", female=True, dark_army=False, size=512)
    gen_face_texture(out_dir, "face_m_b", female=False, dark_army=True, size=512)
    gen_face_texture(out_dir, "face_f_b", female=True, dark_army=True, size=512)

    gen_lamellar_armor(out_dir, "armor_w", dark=False, size=512)
    gen_lamellar_armor(out_dir, "armor_b", dark=True, size=512)
    gen_forged_plate(out_dir, "ivory_plate", dark=False, size=256)
    gen_forged_plate(out_dir, "obsidian_plate", dark=True, size=256)

    gen_engraved_metal(out_dir, "gold_w", dark=False, size=256)
    gen_engraved_metal(out_dir, "gold_b", dark=True, size=256)

    gen_silk_brocade(out_dir, "robe_w", (236.0, 228.0, 210.0), (218.0, 174.0, 82.0), 401, size=256)
    gen_silk_brocade(out_dir, "robe_b", (22.0, 18.0, 24.0), (124.0, 28.0, 24.0), 402, size=256)
    gen_silk_brocade(out_dir, "accent_w", (20.0, 78.0, 56.0), (226.0, 182.0, 86.0), 403, size=256)
    gen_silk_brocade(out_dir, "accent_b", (112.0, 18.0, 18.0), (206.0, 148.0, 62.0), 404, size=256)

    gen_shield_texture(out_dir, "shield_w", dark=False, size=384)
    gen_shield_texture(out_dir, "shield_b", dark=True, size=384)

    gen_blade(out_dir, "blade_steel", (218.0, 226.0, 236.0), False, size=256)
    gen_blade(out_dir, "blade_gold", (248.0, 224.0, 142.0), False, size=256)
    gen_blade(out_dir, "blade_crimson", (82.0, 88.0, 98.0), True, size=256)

    gen_horse_coat(out_dir, "horse_w", dark=False, size=256)
    gen_horse_coat(out_dir, "horse_b", dark=True, size=256)

    gen_hair_and_plumes(out_dir, size=256)
    gen_wood_leather_terracotta(out_dir, size=256)
    print("[Textures] Done! All PBR texture sets written.")


if __name__ == "__main__":
    dest = Path(__file__).resolve().parent.parent / "assets" / "textures"
    generate_all_textures(dest)
