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

    # Rich lifelike East-Asian heroic portrait skin tones (warm sculptural tone, never chalky under ACES!)
    if female and not dark_army:
        base_r, base_g, base_b = 204.0, 154.0, 122.0
    elif female and dark_army:
        base_r, base_g, base_b = 194.0, 146.0, 118.0
    elif not female and not dark_army:
        base_r, base_g, base_b = 186.0, 134.0, 102.0
    else:
        base_r, base_g, base_b = 166.0, 118.0, 92.0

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

            # Sculpted almond Chinese eyes (expressive & crisp even at tabletop distance!)
            ex = (adu - 0.070) / 0.046
            tilt = (adu - 0.070) * (-0.22 if female else -0.12)
            ey = (v - (0.502 + tilt)) / (0.0235 if female else 0.0195)
            # Soft tear-duct & outer-corner warm shading + almond eye aperture
            if abs(ex) < 1.18 and abs(ey) < 1.75:
                lid_curve = max(0.0, 1.0 - ex * ex)
                # Upper crease (double eyelid fold)
                crease_y = -0.96 * lid_curve - 0.44
                crease = math.exp(-(((ey - crease_y) / 0.24) ** 2)) * max(0.0, 1.0 - (ex * 0.88) ** 2)
                r *= (1.0 - crease * 0.28)
                g *= (1.0 - crease * 0.32)
                b *= (1.0 - crease * 0.30)

                # Inside eye aperture
                if abs(ey) < lid_curve * 0.84:
                    # Realistic sclera with soft upper-lid shadow and warm corner AO
                    sclera_sh = smoothstep(-0.84, 0.30, ey)
                    corner_ao = smoothstep(0.95, 0.50, abs(ex))
                    sr = lerp(164.0, 232.0, sclera_sh * 0.72 + corner_ao * 0.28)
                    sg = lerp(152.0, 224.0, sclera_sh * 0.72 + corner_ao * 0.28)
                    sb = lerp(148.0, 220.0, sclera_sh * 0.72 + corner_ao * 0.28)
                    # Subtle inner tear-duct warmth
                    if ex < -0.68:
                        td = smoothstep(-0.68, -0.96, ex)
                        sr = lerp(sr, 192.0, td * 0.45)
                        sg = lerp(sg, 130.0, td * 0.45)
                        sb = lerp(sb, 122.0, td * 0.45)
                    # Dark expressive East-Asian iris with rich limbal ring
                    ir_d = math.hypot(ex * 1.48, (ey + 0.04) * 0.90)
                    if ir_d < 0.78:
                        ir_t = smoothstep(0.60, 0.78, ir_d)
                        ir_r, ir_g, ir_b = (44.0, 26.0, 18.0) if not dark_army else (36.0, 20.0, 16.0)
                        if ir_d > 0.54:
                            ir_r *= 0.48
                            ir_g *= 0.48
                            ir_b *= 0.48
                        elif ir_d < 0.32:
                            ir_r, ir_g, ir_b = 10.0, 8.0, 8.0
                        sr = lerp(ir_r, sr, ir_t)
                        sg = lerp(ir_g, sg, ir_t)
                        sb = lerp(ir_b, sb, ir_t)
                        # Crisp catchlight sparkle
                        glint = math.hypot(ex - 0.16, ey + 0.24)
                        if glint < 0.20:
                            gf = (1.0 - glint / 0.20) ** 1.4
                            sr = lerp(sr, 254.0, gf * 0.94)
                            sg = lerp(sg, 250.0, gf * 0.94)
                            sb = lerp(sb, 246.0, gf * 0.94)
                    r, g, b = sr, sg, sb
                    rough = 0.08
                    hval = 0.42
                else:
                    # Upper lash line (crisp winged eyeliner / dark lashes!)
                    upper_dist = abs(ey + lid_curve * 0.86)
                    lash_w = 0.34 if female else 0.26
                    if upper_dist < lash_w and abs(ex) < 1.12:
                        lf = (1.0 - upper_dist / lash_w) * smoothstep(1.12, 0.82, abs(ex))
                        r = lerp(r, 16.0, lf * 0.94)
                        g = lerp(g, 12.0, lf * 0.94)
                        b = lerp(b, 12.0, lf * 0.94)
                        hval += lf * 0.09
                    # Subtle lower lash rim
                    lower_dist = abs(ey - lid_curve * 0.80)
                    if lower_dist < 0.20 and abs(ex) < 0.95:
                        lf = (1.0 - lower_dist / 0.20) * 0.46
                        r = lerp(r, 64.0, lf)
                        g = lerp(g, 44.0, lf)
                        b = lerp(b, 40.0, lf)

            # Expressive Chinese eyebrows: arched phoenix brows (female) / bold sword brows (male)
            bx = (adu - 0.072) / 0.060
            if abs(bx) < 1.0:
                if female:
                    brow_y = 0.436 - 0.016 * math.sin((bx + 1.0) * math.pi * 0.62) - 0.010 * bx
                    brow_th = 0.0105 * (1.0 - 0.45 * max(0.0, bx))
                else:
                    brow_y = 0.442 - 0.020 * bx - 0.007 * (1.0 - bx * bx)
                    brow_th = 0.0165 * (1.0 - 0.32 * abs(bx))
                bdy = abs(v - brow_y) / max(0.002, brow_th)
                if bdy < 1.0:
                    bf = (1.0 - bdy * bdy) * smoothstep(1.0, 0.70, abs(bx))
                    r = lerp(r, 20.0, bf * 0.92)
                    g = lerp(g, 16.0, bf * 0.92)
                    b = lerp(b, 15.0, bf * 0.92)
                    hval += bf * 0.10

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
# 2. Chinese Mountain-Pattern Lamellar Armor (山文甲 / 鱼鳞明光铠) — High-Relief Sculpted Scales!
# ---------------------------------------------------------------------------
def gen_lamellar_armor(out_dir: Path, name: str, dark: bool, size: int = 512):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 3101 if not dark else 3202

    # Authentic overlapping Chinese Tang/Ming fish-scale & 山文甲 plates (10x11 crisp scales, ZERO flat bricks!)
    cols = 10
    rows = 11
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
            micro = (vnoise(u * 64, v * 64, 64, seed) - 0.5) * 10.0
            patina = (fbm(u, v, 6, seed + 17, 3) - 0.5) * 14.0

            # Curved shield-petal / Mountain-scale silhouette (pointed arched bottom overlap!)
            dx = abs(sx - 0.5) * 2.0  # 0 at center, 1 at side seam
            arch_bot = 0.96 - 0.24 * (dx * dx)
            top_shadow = smoothstep(0.0, 0.22, sy)  # soft cast shadow from upper overlapping row!
            inside_y = smoothstep(0.02, 0.09, sy) * smoothstep(arch_bot, arch_bot - 0.09, sy)
            inside_x = smoothstep(0.98, 0.86, dx)
            plate = inside_x * inside_y

            # Sculpted dome curvature + central 山-ridge & diagonal twin flanges
            dome = max(0.0, 1.0 - dx * dx * 0.65) * (0.40 + 0.60 * top_shadow)
            center_rib = math.exp(-((dx / 0.14) ** 2)) * smoothstep(0.14, 0.30, sy) * smoothstep(0.88, 0.68, sy)
            arm_dist = abs((sy - 0.44) - dx * 0.36)
            mountain_arms = math.exp(-((arm_dist / 0.10) ** 2)) * smoothstep(0.14, 0.28, dx) * smoothstep(0.82, 0.66, dx)
            emboss = max(center_rib, mountain_arms * 0.85) * plate

            # Gilded/silver embossed scale edge & top fastening stud
            rim = smoothstep(0.76, 0.88, dx) * plate + smoothstep(arch_bot - 0.15, arch_bot - 0.05, sy) * plate
            rivet = math.exp(-((dx / 0.11) ** 2) - (((sy - 0.26) / 0.09) ** 2)) * plate

            hval = 0.08 + plate * (0.36 + dome * 0.26) + emboss * 0.22 + rivet * 0.14 + micro * 0.002

            if not dark:
                # Burnished Champagne-Gold & Antique Warm-Bronze Engraved Armor (contrasts richly against ivory silk!)
                gold_mix = clamp01(emboss * 0.78 + rim * 0.82 + rivet * 0.96)
                shade = 0.62 + 0.38 * dome
                sr = (196.0 * shade) + micro * 0.5 + patina * 0.45
                sg = (168.0 * shade) + micro * 0.5 + patina * 0.40
                sb = (118.0 * shade) + micro * 0.4 + patina * 0.30
                gr = (242.0 * (0.76 + 0.24 * dome)) + micro * 0.4
                gg = (198.0 * (0.76 + 0.24 * dome)) + micro * 0.4
                gb = (102.0 * (0.76 + 0.24 * dome)) + micro * 0.3
                pr = lerp(sr, gr, gold_mix)
                pg = lerp(sg, gg, gold_mix)
                pb = lerp(sb, gb, gold_mix)
                # Deep dark antique-bronze crevice AO so every sculpted scale pops with museum relief!
                r = lerp(46.0, pr, plate)
                g = lerp(34.0, pg, plate)
                b = lerp(20.0, pb, plate)
                rough = lerp(0.62, lerp(0.24, 0.15, gold_mix), plate)
                metal = lerp(0.35, lerp(0.84, 0.96, gold_mix), plate)
            else:
                # Gleaming Jet-Black Burnished Obsidian Steel with Crisp Moonlight-Silver Filigree Trim!
                silver_mix = clamp01(rivet * 0.92 + rim * 0.58 + emboss * 0.38)
                shade = 0.52 + 0.48 * dome
                sr = (18.0 * shade + emboss * 16.0) + micro * 0.25 + patina * 0.2
                sg = (20.0 * shade + emboss * 18.0) + micro * 0.25 + patina * 0.2
                sb = (26.0 * shade + emboss * 22.0) + micro * 0.30 + patina * 0.25
                sl_r = 152.0 * (0.72 + 0.28 * dome)
                sl_g = 158.0 * (0.72 + 0.28 * dome)
                sl_b = 172.0 * (0.72 + 0.28 * dome)
                pr = lerp(sr, sl_r, silver_mix)
                pg = lerp(sg, sl_g, silver_mix)
                pb = lerp(sb, sl_b, silver_mix)
                # Ultra-dark charcoal iron crevice shadows (never washed-out muddy red!)
                r = lerp(10.0, pr, plate)
                g = lerp(9.0, pg, plate)
                b = lerp(12.0, pb, plate)
                rough = lerp(0.65, lerp(0.22, 0.14, emboss + silver_mix * 0.5), plate)
                metal = lerp(0.30, lerp(0.92, 0.97, silver_mix), plate)

            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = clamp_byte((0.52 + 0.48 * plate) * 255.0)
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval

    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=3.4, wrap=True)


# ---------------------------------------------------------------------------
# 3. Burnished 24K Cast Imperial Gold & Antique Bronze (Smooth Metallic — NO straw/zebra weave!)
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
            # Subtle brushed cast-metal luster + fine delicate relief scroll (kept gentle so metal looks real!)
            patina = fbm(u, v, 6, seed, 4)
            brush = math.sin(v * 220.0 + patina * 3.0) * 3.5
            fine_scroll = smoothstep(0.55, 0.85, abs(math.sin(u * TAU * 3.0 + math.sin(v * TAU * 3.0) * 0.9) * math.cos(v * TAU * 3.0)))
            hval = 0.46 + fine_scroll * 0.22 + (patina - 0.5) * 0.12 + brush * 0.004
            if not dark:
                # Gleaming 24K Imperial Cast Gold with Rich Antique Depth
                r = 218.0 + fine_scroll * 26.0 + (patina - 0.5) * 20.0 + brush * 0.5
                g = 174.0 + fine_scroll * 22.0 + (patina - 0.5) * 16.0 + brush * 0.4
                b = 78.0 + fine_scroll * 16.0 + (patina - 0.5) * 12.0 + brush * 0.2
                rough = lerp(0.22, 0.13, fine_scroll) + (patina - 0.5) * 0.04
                metal = 0.96
            else:
                # Burnished Dark Gunmetal-Silver & Antique War-Bronze Trim (razor-sharp dark speculars like preview.jpg!)
                r = 128.0 + fine_scroll * 38.0 + (patina - 0.5) * 18.0 + brush * 0.4
                g = 120.0 + fine_scroll * 36.0 + (patina - 0.5) * 16.0 + brush * 0.35
                b = 114.0 + fine_scroll * 36.0 + (patina - 0.5) * 14.0 + brush * 0.35
                rough = lerp(0.24, 0.14, fine_scroll) + (patina - 0.5) * 0.04
                metal = 0.95
            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = clamp_byte((0.86 + 0.14 * fine_scroll) * 255.0)
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=1.6, wrap=True)


# ---------------------------------------------------------------------------
# 4. Refined Royal Chinese Silk Damask (暗纹祥云织锦 — subtle silk folds & gold thread, NO polka-dots!)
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
            # Fine diagonal silk twill + subtle draped cloth micro-fold variation
            twill = math.sin((x + y) * 1.45) * 0.5 + math.sin((x - y) * 0.95) * 0.5
            drape = fbm(u, v, 4, seed + 31, 3)
            # Subtle flowing Chinese cloud-scroll damask (云气暗纹) + delicate embroidered border stripe near v edges
            w1 = math.sin(u * TAU * 4.0 + math.sin(v * TAU * 4.0) * 1.6)
            w2 = math.cos(v * TAU * 4.0 + math.cos(u * TAU * 4.0) * 1.6)
            cloud = smoothstep(0.62, 0.90, abs(w1 * w2))
            # Subtle imperial key-fret (回纹) gold hem band near bottom/top of UV!
            border_m = smoothstep(0.90, 0.93, v) * smoothstep(0.99, 0.96, v)
            fret = 1.0 if ((int(u * 24) + int(v * 24)) % 2 == 0) else 0.5
            gold_trim = clamp01(border_m * fret * 0.85)
            emb = clamp01(cloud * 0.28)
            n = (vnoise(u * 32, v * 32, 32, seed) - 0.5) * 8.0

            # Tonal silk sheen (slightly lighter/warmer woven damask) + refined gold trim
            tone_r = br * (0.90 + drape * 0.20) + twill * 5.0 + n
            tone_g = bg * (0.90 + drape * 0.20) + twill * 5.0 + n
            tone_b = bb * (0.90 + drape * 0.20) + twill * 5.0 + n
            r = lerp(tone_r, gr, max(emb * 0.55, gold_trim))
            g = lerp(tone_g, gg, max(emb * 0.55, gold_trim))
            b = lerp(tone_b, gb, max(emb * 0.55, gold_trim))
            rough = lerp(0.72, 0.34, max(emb, gold_trim))
            metal = lerp(0.04, 0.62, max(emb * 0.5, gold_trim))
            hval = 0.48 + twill * 0.025 + emb * 0.14 + gold_trim * 0.22
            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 240
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=1.5, wrap=True)


# ---------------------------------------------------------------------------
# 5b. Dedicated Ornate Chinese Fortress Tower Shield Texture (镇关饕餮重盾 — for Rook!)
# ---------------------------------------------------------------------------
def gen_tower_shield_texture(out_dir: Path, name: str, dark: bool, size: int = 384):
    alb = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    hf = [0.5] * (size * size)
    seed = 5501 if not dark else 5602
    for y in range(size):
        v = y / (size - 1)
        row = y * size
        for x in range(size):
            u = x / (size - 1)
            du = (u - 0.5) * 2.0  # -1..1
            dv = (v - 0.5) * 2.0  # -1..1
            au, av = abs(du), abs(dv)
            edge_d = max(au, av)
            rad = math.hypot(du * 1.15, dv * 0.85)
            ang = math.atan2(dv * 0.85, du * 1.15)
            n = fbm(u, v, 8, seed, 4)

            # Heavy double gilded fortress border frame + corner cloud brackets + perimeter studs
            outer_frame = smoothstep(0.84, 0.89, edge_d)
            inner_frame = smoothstep(0.032, 0.012, abs(edge_d - 0.76))
            # Recessed dark groove beside frame
            groove = smoothstep(0.025, 0.008, abs(edge_d - 0.81))

            # Central carved Chinese Taotie / Imperial Dragon Crest Medallion (饕餮兽面盾徽!)
            med_ring = smoothstep(0.055, 0.022, abs(rad - 0.44))
            med_fill = smoothstep(0.44, 0.36, rad)
            # Stylized symmetrical Taotie eyes, horns & scrolled fangs inside medallion
            taotie_horn = math.exp(-(((abs(du) - 0.16) / 0.06) ** 2) - (((dv + 0.22 - abs(du) * 0.55) / 0.045) ** 2))
            taotie_eye = math.exp(-(((abs(du) - 0.13) / 0.045) ** 2) - (((dv + 0.05) / 0.040) ** 2))
            taotie_brow = math.exp(-(((abs(du) - 0.14) / 0.09) ** 2) - (((dv + 0.12) / 0.025) ** 2))
            taotie_snout = math.exp(-((au / 0.075) ** 2) - (((dv - 0.08) / 0.09) ** 2))
            taotie_jaw = math.exp(-(((abs(du) - 0.15) / 0.08) ** 2) - (((dv - 0.19) / 0.032) ** 2))
            taotie = clamp01(max(taotie_horn, taotie_brow, taotie_snout, taotie_jaw) * med_fill)

            # Diagonal embossed reinforcement ribs & bronze perimeter rivets
            diag = smoothstep(0.040, 0.014, abs(au - av * 0.92)) * smoothstep(0.46, 0.52, rad) * smoothstep(0.84, 0.78, edge_d)
            rivet = 0.0
            if edge_d > 0.84:
                su = ((u * 8.0) % 1.0) - 0.5
                sv = ((v * 10.0) % 1.0) - 0.5
                rivet = smoothstep(0.24, 0.10, math.hypot(su, sv))

            # Subtle vertical brushed iron/lacquer planks
            plank = math.sin(u * 42.0) * 6.0

            if not dark:
                # Imperial Emerald-Jade & Ivory Lacquer Fortress Shield with 24K Gold Taotie Relief!
                gold = clamp01(max(outer_frame, inner_frame, med_ring, taotie * 0.95, diag * 0.82, rivet))
                bg_r = 210.0 + (n - 0.5) * 20.0 + plank * 0.5
                bg_g = 200.0 + (n - 0.5) * 18.0 + plank * 0.5
                bg_b = 176.0 + (n - 0.5) * 16.0 + plank * 0.4
                # Subtle emerald-jade medallion background behind golden Taotie relief!
                bg_r = lerp(bg_r, 34.0, med_fill * 0.78)
                bg_g = lerp(bg_g, 96.0, med_fill * 0.78)
                bg_b = lerp(bg_b, 72.0, med_fill * 0.78)
                r = lerp(bg_r, 232.0 + (n - 0.5) * 16.0, gold) * (1.0 - groove * 0.45)
                g = lerp(bg_g, 184.0 + (n - 0.5) * 14.0, gold) * (1.0 - groove * 0.45)
                b = lerp(bg_b, 80.0 + (n - 0.5) * 10.0, gold) * (1.0 - groove * 0.45)
                # Luminous jade Taotie eyes
                r = lerp(r, 72.0, taotie_eye * 0.85)
                g = lerp(g, 232.0, taotie_eye * 0.85)
                b = lerp(b, 168.0, taotie_eye * 0.85)
                rough = lerp(0.32, 0.18, gold)
                metal = lerp(0.28, 0.92, gold)
                hval = 0.40 + gold * 0.42 + rivet * 0.15 - groove * 0.22 + (n - 0.5) * 0.06
            else:
                # Burnished Obsidian Iron Fortress Shield with Antique Bronze Taotie & Glowing Ember Eyes/Cracks!
                bronze = clamp01(max(outer_frame, inner_frame, med_ring, taotie * 0.92, diag * 0.78, rivet))
                ember_vein = smoothstep(0.05, 0.012, abs(math.sin(ang * 4.0 + (n - 0.5) * 1.4))) * smoothstep(0.45, 0.56, rad) * smoothstep(0.82, 0.72, edge_d)
                ember = clamp01(max(taotie_eye, ember_vein * 0.75))
                bg_r = 32.0 + n * 18.0 + plank * 0.3
                bg_g = 33.0 + n * 18.0 + plank * 0.3
                bg_b = 38.0 + n * 20.0 + plank * 0.35
                r = lerp(bg_r, 162.0 + (n - 0.5) * 16.0, bronze) * (1.0 - groove * 0.45)
                g = lerp(bg_g, 102.0 + (n - 0.5) * 12.0, bronze) * (1.0 - groove * 0.45)
                b = lerp(bg_b, 52.0 + (n - 0.5) * 8.0, bronze) * (1.0 - groove * 0.45)
                r = lerp(r, 255.0, ember)
                g = lerp(g, 74.0, ember)
                b = lerp(b, 26.0, ember)
                rough = lerp(0.28, 0.18, bronze + ember * 0.5)
                metal = lerp(0.88, 0.18, ember)
                hval = 0.44 + bronze * 0.38 + rivet * 0.15 - groove * 0.22 - ember_vein * 0.25 + (n - 0.5) * 0.08

            i = (row + x) * 3
            alb[i] = clamp_byte(r)
            alb[i + 1] = clamp_byte(g)
            alb[i + 2] = clamp_byte(b)
            mr[i] = 238
            mr[i + 1] = clamp_byte(clamp01(rough) * 255.0)
            mr[i + 2] = clamp_byte(clamp01(metal) * 255.0)
            hf[row + x] = hval
    save_pbr(out_dir, name, size, size, alb, mr, hf, nrm_strength=3.2, wrap=False)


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
                # Rich Burnished Champagne-Gold & Warm Antique-Bronze Plate Armor (contrasts boldly vs pure white silk like preview.jpg!)
                r = 192.0 + (hammer - 0.5) * 24.0 + fine * 0.5 + brush * 0.45
                g = 158.0 + (hammer - 0.5) * 20.0 + fine * 0.5 + brush * 0.40
                b = 102.0 + (hammer - 0.5) * 16.0 + fine * 0.4 + brush * 0.30
                rough = 0.17 + (hammer - 0.5) * 0.05
                metal = 0.88
            else:
                # Deep Jet-Black Mirror-Burnished Obsidian Plate Steel (matches preview.jpg Black Queen!)
                base = 16.0 + hammer * 14.0 + fine * 0.35 + brush * 0.4
                r = base
                g = base + 2.0
                b = base + 7.0
                rough = 0.18 + (hammer - 0.5) * 0.06
                metal = 0.95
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
                # Deep forged Damascus obsidian steel with razor-sharp fiery molten-crimson cutting edge & glowing runes!
                edge = smoothstep(0.76, 0.96, u)
                rune_wave = math.sin(v * 26.0 + math.sin(u * 14.0) * 1.4)
                rune = math.exp(-(((u - 0.52) / 0.055) ** 2)) * smoothstep(0.35, 0.85, rune_wave)
                glow = clamp01(max(edge, rune * 0.88))
                r = lerp(r * 0.65, 248.0, glow)
                g = lerp(g * 0.65, 62.0, glow)
                b = lerp(b * 0.72, 24.0, glow)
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

    # Naturalistic Reeves's Pheasant Tail Plumes (雉鸡翎 — angled feather barbs + organic golden-umber markings!)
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
                # Angled barbs streaming outward from central feather quill
                barb = math.sin((dx * 22.0 - v * 92.0) * 1.3) * 14.0
                quill = math.exp(-((dx / 0.08) ** 2))
                # Soft organic pheasant eye-bars (not harsh barber-pole stripes!)
                spot = smoothstep(0.15, 0.72, math.sin(v * TAU * 6.0 - dx * 2.2) * 0.5 + 0.5)
                if not dark:
                    # Golden-buff & warm chestnut Reeves pheasant tail feather (like preview.jpg White Marshal!)
                    r = lerp(88.0, 218.0, spot) + barb * 0.65 + quill * 22.0
                    g = lerp(58.0, 174.0, spot) + barb * 0.5 + quill * 18.0
                    b = lerp(34.0, 114.0, spot) + barb * 0.35 + quill * 12.0
                else:
                    # Deep smoldering crimson-gold & charcoal ember war plume
                    r = lerp(42.0, 206.0, spot) + barb * 0.55 + quill * 18.0
                    g = lerp(24.0, 68.0, spot) + barb * 0.3 + quill * 10.0
                    b = lerp(22.0, 32.0, spot) + barb * 0.2 + quill * 6.0
                i = (row + x) * 3
                alb[i] = clamp_byte(r)
                alb[i + 1] = clamp_byte(g)
                alb[i + 2] = clamp_byte(b)
                mr[i] = 240
                mr[i + 1] = clamp_byte(0.46 * 255.0)
                mr[i + 2] = clamp_byte(0.16 * 255.0)
                hf[row + x] = 0.5 + barb * 0.015 + quill * 0.16
        save_pbr(out_dir, pname, size, size, alb, mr, hf, nrm_strength=1.9, wrap=True)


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

    gen_silk_brocade(out_dir, "robe_w", (242.0, 236.0, 224.0), (224.0, 182.0, 92.0), 401, size=256)
    gen_silk_brocade(out_dir, "robe_b", (18.0, 14.0, 22.0), (146.0, 32.0, 28.0), 402, size=256)
    gen_silk_brocade(out_dir, "accent_w", (18.0, 74.0, 54.0), (232.0, 188.0, 92.0), 403, size=256)
    gen_silk_brocade(out_dir, "accent_b", (102.0, 14.0, 18.0), (196.0, 152.0, 96.0), 404, size=256)

    gen_shield_texture(out_dir, "shield_w", dark=False, size=384)
    gen_shield_texture(out_dir, "shield_b", dark=True, size=384)
    gen_tower_shield_texture(out_dir, "shield_tower_w", dark=False, size=384)
    gen_tower_shield_texture(out_dir, "shield_tower_b", dark=True, size=384)

    gen_blade(out_dir, "blade_steel", (218.0, 226.0, 236.0), False, size=256)
    gen_blade(out_dir, "blade_gold", (248.0, 224.0, 142.0), False, size=256)
    gen_blade(out_dir, "blade_crimson", (58.0, 62.0, 74.0), True, size=256)

    gen_horse_coat(out_dir, "horse_w", dark=False, size=256)
    gen_horse_coat(out_dir, "horse_b", dark=True, size=256)

    gen_hair_and_plumes(out_dir, size=256)
    gen_wood_leather_terracotta(out_dir, size=256)
    print("[Textures] Done! All PBR texture sets written.")


if __name__ == "__main__":
    dest = Path(__file__).resolve().parent.parent / "assets" / "textures"
    generate_all_textures(dest)
