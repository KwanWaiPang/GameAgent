#!/usr/bin/env python3
"""
Deterministic glTF 2.0 (.glb) Skinned Character & Animation Compiler for Hulao Gate.
Generates 100% original, MIT-licensed Three Kingdoms rigged 3D characters:
  - guanyu.glb  (Guan Yu / 关羽 · 云长)
  - lubu.glb    (Lu Bu / 飞将 · 吕布)
  - soldier.glb (Xiliang Vanguard / 西凉军前锋)
  - elite.glb   (Xiliang Heavy Ironclad / 西凉铁甲精锐)

Coordinate convention matches Hulao Gate's controller natively:
  +Y = Up (feet at Y = 0), -Z = Forward, +X = Character's Right, -X = Character's Left.
"""
from __future__ import annotations
import json
import math
import os
import struct
import zlib
from pathlib import Path

TAU = math.pi * 2.0


# ---------------------------------------------------------------------------
# Minimal deterministic RNG & PNG encoder (pure Python stdlib)
# ---------------------------------------------------------------------------
class LCG:
    def __init__(self, seed: int = 1337):
        self.s = seed & 0xFFFFFFFF

    def next(self) -> float:
        self.s = (1664525 * self.s + 1013904223) & 0xFFFFFFFF
        return self.s / 4294967296.0

    def uniform(self, a: float, b: float) -> float:
        return a + (b - a) * self.next()


def encode_png_rgb(width: int, height: int, rgb_bytes: bytearray | bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)  # filter type 0
        row_start = y * stride
        raw.extend(rgb_bytes[row_start : row_start + stride])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), 9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def clamp_byte(v: float) -> int:
    return 0 if v <= 0 else (255 if v >= 255 else int(v))


# ---------------------------------------------------------------------------
# 16-Tile (4x4) PBR Material Atlas (Albedo + MetallicRoughness + Normal)
# ---------------------------------------------------------------------------
# Tile indices (col, row) in 4x4 grid:
TILES = {
    "green_brocade": (0, 0),   # Guan Yu emerald dragon-cloud silk robe
    "crimson_silk": (1, 0),    # Lu Bu crimson war cloak / sash
    "gold_armor": (2, 0),      # Gilded mountain-scale armor (山文金甲)
    "dark_iron": (3, 0),       # Obsidian dark-iron lamellar (玄铁重甲)
    "blade_steel": (0, 1),     # Honed Damascus blade steel
    "jujube_skin": (1, 1),     # Guan Yu iconic jujube-red heroic face
    "warrior_skin": (2, 1),    # Weathered bronze-tan warrior skin
    "lacquer_wood": (3, 1),    # Dark crimson-ebony polearm shaft
    "black_hair": (0, 2),      # Lustrous jet-black beard & hair
    "pheasant_plume": (1, 2),  # Banded crimson-gold pheasant tail plume
    "ochre_cloth": (2, 2),     # Xiliang desert ochre / grey-brown tunic
    "dark_leather": (3, 2),    # Oiled dark leather boots, belts, bracers
    "bronze_gold": (0, 3),     # Engraved bronze-gold dragon & crown trim
    "steel_armor": (1, 3),     # Polished steel lamellar scales
    "obsidian_ink": (2, 3),    # Glossy dark iris / brow / black lacquer
    "ivory_jade": (3, 3),      # Eye sclera / jade / horn highlight
}


def build_pbr_atlases(size: int = 256) -> tuple[bytes, bytes, bytes]:
    """Build 256x256 Albedo PNG, MetallicRoughness PNG, and Normal PNG."""
    albedo = bytearray(size * size * 3)
    mr = bytearray(size * size * 3)
    height_field = [0.5] * (size * size)
    tile_w = size // 4
    rng = LCG(20261231)

    def set_px(x: int, y: int, r: float, g: float, b: float, rough: float, metal: float, h: float):
        idx = (y * size + x) * 3
        albedo[idx] = clamp_byte(r)
        albedo[idx + 1] = clamp_byte(g)
        albedo[idx + 2] = clamp_byte(b)
        # glTF metallicRoughness: G = roughness, B = metalness, R = occlusion (255)
        mr[idx] = clamp_byte(215 + h * 40)
        mr[idx + 1] = clamp_byte(rough * 255.0)
        mr[idx + 2] = clamp_byte(metal * 255.0)
        height_field[y * size + x] = h

    for name, (tc, tr) in TILES.items():
        x0, y0 = tc * tile_w, tr * tile_w
        for ly in range(tile_w):
            for lx in range(tile_w):
                u = lx / tile_w
                v = ly / tile_w
                n = (rng.next() - 0.5)
                if name == "green_brocade":
                    twill = math.sin((lx + ly) * 0.9) * 5.0
                    medallion = math.sin(u * TAU * 3) * math.cos(v * TAU * 3)
                    gold_thread = 1.0 if medallion > 0.72 else 0.0
                    r = 28 + twill + gold_thread * 115 + n * 6
                    g = 88 + twill * 1.2 + gold_thread * 72 + n * 7
                    b = 62 + twill * 0.8 + gold_thread * 18 + n * 5
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.76 - gold_thread * 0.28, 0.05 + gold_thread * 0.45, 0.5 + twill * 0.02 + gold_thread * 0.16)
                elif name == "crimson_silk":
                    twill = math.sin((lx - ly) * 0.85) * 6.0
                    floral = math.sin(u * TAU * 4) * math.sin(v * TAU * 4)
                    emb = 1.0 if floral > 0.74 else 0.0
                    r = 142 + twill + emb * 72 + n * 8
                    g = 28 + twill * 0.4 + emb * 98 + n * 5
                    b = 26 + twill * 0.3 + emb * 28 + n * 5
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.74 - emb * 0.24, 0.06 + emb * 0.4, 0.5 + twill * 0.02 + emb * 0.15)
                elif name == "gold_armor":
                    # Interlocking mountain-scale pattern
                    row = int(ly / 8)
                    sx = (lx + (4 if row % 2 else 0)) % 8
                    sy = ly % 8
                    arch = 1.0 - math.hypot((sx - 3.5) / 4.2, (sy - 4.0) / 4.5)
                    edge = 1.0 if (sy == 7 or sx == 0) else 0.0
                    shade = max(0.0, arch) * 38.0 - edge * 55.0
                    r = 198 + shade + n * 8
                    g = 156 + shade * 0.85 + n * 7
                    b = 76 + shade * 0.45 + n * 5
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.28 + edge * 0.25, 0.88 - edge * 0.2, 0.45 + max(0.0, arch) * 0.4 - edge * 0.25)
                elif name == "dark_iron":
                    row = int(ly / 9)
                    sx = (lx + (5 if row % 2 else 0)) % 10
                    sy = ly % 9
                    plate = 0.0 if (sy == 8 or sx == 0) else 1.0
                    rivet = 1.0 if (sx in (4, 5) and sy in (2, 3)) else 0.0
                    scratch = math.sin(lx * 0.6 + ly * 0.15) * 6.0
                    base = 64 * plate + 26 * (1 - plate) + scratch + rivet * 85 + n * 6
                    r = base + rivet * 35
                    g = base + 3 + rivet * 18
                    b = base + 8
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.36 + (1 - plate) * 0.35, 0.82 * plate + 0.2, 0.3 + plate * 0.45 + rivet * 0.2)
                elif name == "blade_steel":
                    bevel = abs(u - 0.5) * 2.0
                    fuller = 1.0 if 0.28 < u < 0.42 else 0.0
                    grain = math.sin(ly * 1.4 + math.sin(lx * 0.5) * 2.0) * 5.0
                    val = 195 + bevel * 48 - fuller * 38 + grain + n * 4
                    set_px(x0 + lx, y0 + ly, val, val + 4, val + 9, 0.19 + fuller * 0.12, 0.93, 0.55 + bevel * 0.25 - fuller * 0.2)
                elif name == "jujube_skin":
                    warm = math.sin(u * math.pi) * 10.0
                    r = 158 + warm + n * 5
                    g = 76 + warm * 0.45 + n * 4
                    b = 58 + warm * 0.3 + n * 4
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.56, 0.0, 0.5 + n * 0.03)
                elif name == "warrior_skin":
                    warm = math.sin(u * math.pi) * 8.0
                    r = 178 + warm + n * 6
                    g = 132 + warm * 0.6 + n * 5
                    b = 98 + warm * 0.4 + n * 4
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.58, 0.0, 0.5 + n * 0.03)
                elif name == "lacquer_wood":
                    grain = math.sin(lx * 0.95 + math.sin(ly * 0.12) * 3.0) * 9.0
                    r = 86 + grain + n * 4
                    g = 34 + grain * 0.45 + n * 3
                    b = 24 + grain * 0.25 + n * 3
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.44, 0.08, 0.5 + grain * 0.015)
                elif name == "black_hair":
                    strand = math.sin(lx * 2.1 + math.sin(ly * 0.25) * 1.5) * 8.0
                    val = 24 + strand + n * 3
                    set_px(x0 + lx, y0 + ly, val + 2, val + 1, val, 0.64, 0.06, 0.5 + strand * 0.03)
                elif name == "pheasant_plume":
                    band = math.sin(ly * 0.72)
                    barb = math.sin((lx - 32) * 0.9 + ly * 0.35) * 10.0
                    if band > 0.2:
                        r, g, b = 186 + barb, 44 + barb * 0.4, 30
                    elif band > -0.35:
                        r, g, b = 212 + barb, 158 + barb * 0.6, 62
                    else:
                        r, g, b = 38 + barb * 0.5, 28, 26
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.54, 0.16, 0.5 + band * 0.15 + barb * 0.01)
                elif name == "ochre_cloth":
                    weave = ((lx % 3 == 0) ^ (ly % 3 == 0)) * 7.0
                    r = 114 + weave + n * 8
                    g = 94 + weave * 0.8 + n * 7
                    b = 72 + weave * 0.6 + n * 6
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.89, 0.02, 0.48 + weave * 0.02)
                elif name == "dark_leather":
                    grain = math.sin(lx * 0.7) * math.cos(ly * 0.7) * 6.0
                    stitch = 1.0 if (lx in (4, tile_w - 5) and (ly // 4) % 2 == 0) else 0.0
                    r = 54 + grain + stitch * 95 + n * 5
                    g = 38 + grain * 0.7 + stitch * 74 + n * 4
                    b = 28 + grain * 0.5 + stitch * 42 + n * 4
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.68, 0.07, 0.5 + grain * 0.02 + stitch * 0.15)
                elif name == "bronze_gold":
                    scroll = math.sin(u * TAU * 3 + math.cos(v * TAU * 2) * 1.6) * 22.0
                    r = 188 + scroll + n * 6
                    g = 144 + scroll * 0.8 + n * 5
                    b = 74 + scroll * 0.4 + n * 4
                    set_px(x0 + lx, y0 + ly, r, g, b, 0.30, 0.86, 0.52 + scroll * 0.012)
                elif name == "steel_armor":
                    row = int(ly / 8)
                    sx = (lx + (4 if row % 2 else 0)) % 8
                    sy = ly % 8
                    scale = 0.0 if (sy == 7 or sx == 0) else 1.0
                    val = 142 * scale + 52 * (1 - scale) + math.sin(sx * 0.8) * 14 + n * 6
                    set_px(x0 + lx, y0 + ly, val, val + 5, val + 10, 0.32 + (1 - scale) * 0.35, 0.85 * scale + 0.15, 0.32 + scale * 0.48)
                elif name == "obsidian_ink":
                    set_px(x0 + lx, y0 + ly, 20 + n * 2, 18 + n * 2, 20 + n * 2, 0.22, 0.12, 0.5)
                elif name == "ivory_jade":
                    set_px(x0 + lx, y0 + ly, 232 + n * 4, 226 + n * 4, 208 + n * 4, 0.34, 0.04, 0.55)

    # Tangent-space normal map from height_field (respecting tile borders)
    normal = bytearray(size * size * 3)
    strength = 2.4
    for y in range(size):
        ty0 = (y // tile_w) * tile_w
        ty1 = ty0 + tile_w - 1
        ym = max(ty0, y - 1)
        yp = min(ty1, y + 1)
        for x in range(size):
            tx0 = (x // tile_w) * tile_w
            tx1 = tx0 + tile_w - 1
            xm = max(tx0, x - 1)
            xp = min(tx1, x + 1)
            dx = (height_field[y * size + xp] - height_field[y * size + xm]) * strength
            dy = (height_field[yp * size + x] - height_field[ym * size + x]) * strength
            inv = 1.0 / math.sqrt(dx * dx + dy * dy + 1.0)
            idx = (y * size + x) * 3
            normal[idx] = clamp_byte((-dx * inv * 0.5 + 0.5) * 255.0)
            normal[idx + 1] = clamp_byte((-dy * inv * 0.5 + 0.5) * 255.0)
            normal[idx + 2] = clamp_byte((inv * 0.5 + 0.5) * 255.0)

    return (
        encode_png_rgb(size, size, albedo),
        encode_png_rgb(size, size, mr),
        encode_png_rgb(size, size, normal),
    )


def tile_uv(tile_name: str, u: float, v: float) -> tuple[float, float]:
    tc, tr = TILES[tile_name]
    pad = 0.08
    uu = (tc + pad + (u % 1.0) * (1.0 - 2.0 * pad)) * 0.25
    vv = (tr + pad + (v % 1.0) * (1.0 - 2.0 * pad)) * 0.25
    return (uu, vv)


# ---------------------------------------------------------------------------
# Vector / Quaternion / Skinned Mesh Builder
# ---------------------------------------------------------------------------
def v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_norm(a):
    l = math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-9 else (0.0, 1.0, 0.0)


def euler_xyz_to_quat(rx: float, ry: float, rz: float) -> tuple[float, float, float, float]:
    cx, sx = math.cos(rx * 0.5), math.sin(rx * 0.5)
    cy, sy = math.cos(ry * 0.5), math.sin(ry * 0.5)
    cz, sz = math.cos(rz * 0.5), math.sin(rz * 0.5)
    # Intrinsic XYZ (matches Three.js Euler default 'XYZ')
    x = sx * cy * cz + cx * sy * sz
    y = cx * sy * cz - sx * cy * sz
    z = cx * cy * sz + sx * sy * cz
    w = cx * cy * cz - sx * sy * sz
    return (round(x, 6), round(y, 6), round(z, 6), round(w, 6))


class MeshBuilder:
    def __init__(self):
        self.positions: list[tuple[float, float, float]] = []
        self.normals: list[tuple[float, float, float]] = []
        self.uvs: list[tuple[float, float]] = []
        self.joints: list[tuple[int, int, int, int]] = []
        self.weights: list[tuple[float, float, float, float]] = []
        self.indices: list[int] = []

    def add_vertex(self, pos, normal, uv, j4=(0, 0, 0, 0), w4=(1.0, 0.0, 0.0, 0.0)) -> int:
        idx = len(self.positions)
        self.positions.append(pos)
        self.normals.append(v_norm(normal))
        self.uvs.append(uv)
        self.joints.append(j4)
        s = w4[0] + w4[1] + w4[2] + w4[3]
        if s <= 1e-6:
            w4 = (1.0, 0.0, 0.0, 0.0)
        else:
            w4 = (w4[0] / s, w4[1] / s, w4[2] / s, w4[3] / s)
        self.weights.append(w4)
        return idx

    def add_tri(self, i0: int, i1: int, i2: int):
        p0, p1, p2 = self.positions[i0], self.positions[i1], self.positions[i2]
        fn = v_cross(v_sub(p1, p0), v_sub(p2, p0))
        avg_n = v_add(v_add(self.normals[i0], self.normals[i1]), self.normals[i2])
        if v_dot(fn, avg_n) < 0:
            self.indices.extend((i0, i2, i1))
        else:
            self.indices.extend((i0, i1, i2))

    def add_quad(self, i0: int, i1: int, i2: int, i3: int):
        self.add_tri(i0, i1, i2)
        self.add_tri(i0, i2, i3)

    def add_lofted_tube(
        self,
        rings: list[tuple[float, float, float, float, float]],
        tile: str,
        segs: int,
        skin_fn,
        cap_bottom: bool = True,
        cap_top: bool = True,
        angle_offset: float = 0.0,
    ):
        """
        rings: list of (cx, cy, cz, rx, rz) ordered from bottom to top (or start to end along Y).
        skin_fn(y, t) -> (j4, w4) where t in [0..1] along ring index.
        """
        n_rings = len(rings)
        grid: list[list[int]] = []
        for ri, (cx, cy, cz, rx, rz) in enumerate(rings):
            t = ri / max(1, n_rings - 1)
            j4, w4 = skin_fn(cy, t)
            prev_r = rings[max(0, ri - 1)]
            next_r = rings[min(n_rings - 1, ri + 1)]
            dy = next_r[1] - prev_r[1]
            dr = ((next_r[3] - prev_r[3]) + (next_r[4] - prev_r[4])) * 0.5
            ny_slope = -dr if abs(dy) > 1e-5 else 0.0
            row = []
            for si in range(segs):
                u = si / segs
                a = u * TAU + angle_offset
                ca, sa = math.cos(a), math.sin(a)
                px = cx + sa * rx
                pz = cz + ca * rz
                nx = sa / max(0.005, rx)
                nz = ca / max(0.005, rz)
                nrm = v_norm((nx, ny_slope, nz))
                row.append(self.add_vertex((px, cy, pz), nrm, tile_uv(tile, u, t), j4, w4))
            grid.append(row)

        for ri in range(n_rings - 1):
            r0, r1 = grid[ri], grid[ri + 1]
            for si in range(segs):
                ns = (si + 1) % segs
                self.add_quad(r0[si], r0[ns], r1[ns], r1[si])

        if cap_bottom and rings[0][3] > 0.002:
            cx, cy, cz, _, _ = rings[0]
            j4, w4 = skin_fn(cy, 0.0)
            c_idx = self.add_vertex((cx, cy, cz), (0.0, -1.0, 0.0), tile_uv(tile, 0.5, 0.5), j4, w4)
            for si in range(segs):
                self.add_tri(c_idx, grid[0][(si + 1) % segs], grid[0][si])

        if cap_top and rings[-1][3] > 0.002:
            cx, cy, cz, _, _ = rings[-1]
            j4, w4 = skin_fn(cy, 1.0)
            c_idx = self.add_vertex((cx, cy, cz), (0.0, 1.0, 0.0), tile_uv(tile, 0.5, 0.5), j4, w4)
            for si in range(segs):
                self.add_tri(c_idx, grid[-1][si], grid[-1][(si + 1) % segs])

    def add_box(self, center, half_extents, tile: str, j4, w4=(1.0, 0.0, 0.0, 0.0), rot_y: float = 0.0, rot_x: float = 0.0, rot_z: float = 0.0):
        cx, cy, cz = center
        hx, hy, hz = half_extents
        cy_r, sy_r = math.cos(rot_y), math.sin(rot_y)
        cx_r, sx_r = math.cos(rot_x), math.sin(rot_x)
        cz_r, sz_r = math.cos(rot_z), math.sin(rot_z)

        def xform(vx, vy, vz, is_pos=True):
            # Z -> X -> Y
            x1, y1 = vx * cz_r - vy * sz_r, vx * sz_r + vy * cz_r
            y2, z2 = y1 * cx_r - vz * sx_r, y1 * sx_r + vz * cx_r
            x3, z3 = x1 * cy_r + z2 * sy_r, -x1 * sy_r + z2 * cy_r
            return (cx + x3, cy + y2, cz + z3) if is_pos else (x3, y2, z3)

        faces = [
            ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
            ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
            ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ]
        uvs = [(0.05, 0.05), (0.95, 0.05), (0.95, 0.95), (0.05, 0.95)]
        for nrm, corners in faces:
            wn = xform(*nrm, is_pos=False)
            idxs = [
                self.add_vertex(xform(*c, is_pos=True), wn, tile_uv(tile, uvs[k][0], uvs[k][1]), j4, w4)
                for k, c in enumerate(corners)
            ]
            self.add_quad(*idxs)

    def add_extruded_polygon(self, poly2d: list[tuple[float, float]], z_center: float, thickness: float, tile: str, j4, w4=(1.0, 0.0, 0.0, 0.0), offset=(0.0, 0.0), ridge_scale: float = 0.35):
        """
        Extrudes a 2D polygon in XY plane (with optional sharp bevelled edge when ridge_scale < 1)
        centered at z_center, offset by (ox, oy).
        """
        ox, oy = offset
        hz = thickness * 0.5
        n = len(poly2d)
        xs = [p[0] for p in poly2d]
        ys = [p[1] for p in poly2d]
        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        span_x = max(0.01, max_x - min_x)
        span_y = max(0.01, max_y - min_y)

        # Centroid for subtle facet normal outwardness
        cx = sum(xs) / n
        cy = sum(ys) / n

        front_ids = []
        back_ids = []
        for x, y in poly2d:
            u = (x - min_x) / span_x
            v = (y - min_y) / span_y
            front_ids.append(self.add_vertex((ox + x, oy + y, z_center + hz), (0.0, 0.0, 1.0), tile_uv(tile, u, v), j4, w4))
            back_ids.append(self.add_vertex((ox + x, oy + y, z_center - hz), (0.0, 0.0, -1.0), tile_uv(tile, u, v), j4, w4))

        # Fan triangulation from centroid vertex (works cleanly for star-convex blade profiles)
        cu = (cx - min_x) / span_x
        cv = (cy - min_y) / span_y
        cf = self.add_vertex((ox + cx, oy + cy, z_center + hz / max(0.25, ridge_scale)), (0.0, 0.0, 1.0), tile_uv(tile, cu, cv), j4, w4)
        cb = self.add_vertex((ox + cx, oy + cy, z_center - hz / max(0.25, ridge_scale)), (0.0, 0.0, -1.0), tile_uv(tile, cu, cv), j4, w4)
        for i in range(n):
            ni = (i + 1) % n
            self.add_tri(cf, front_ids[i], front_ids[ni])
            self.add_tri(cb, back_ids[ni], back_ids[i])

        # Perimeter bevel strip
        for i in range(n):
            ni = (i + 1) % n
            x0, y0 = poly2d[i]
            x1, y1 = poly2d[ni]
            edx, edy = x1 - x0, y1 - y0
            en = v_norm((edy, -edx, 0.0))
            if (x0 - cx) * en[0] + (y0 - cy) * en[1] < 0:
                en = (-en[0], -en[1], 0.0)
            a0 = self.add_vertex((ox + x0, oy + y0, z_center + hz), en, tile_uv(tile, 0.1, 0.2), j4, w4)
            a1 = self.add_vertex((ox + x1, oy + y1, z_center + hz), en, tile_uv(tile, 0.9, 0.2), j4, w4)
            b1 = self.add_vertex((ox + x1, oy + y1, z_center - hz), en, tile_uv(tile, 0.9, 0.8), j4, w4)
            b0 = self.add_vertex((ox + x0, oy + y0, z_center - hz), en, tile_uv(tile, 0.1, 0.8), j4, w4)
            self.add_quad(a0, a1, b1, b0)

    def add_ribbon_grid(self, rows_pts: list[list[tuple[float, float, float]]], tile: str, row_skin_fn, thickness: float = 0.018):
        """Double-sided thick cloth/plume/beard sheet so normals & shadows read solidly from both sides."""
        nr = len(rows_pts)
        nc = len(rows_pts[0])
        front = []
        back = []
        for r in range(nr):
            t = r / max(1, nr - 1)
            j4, w4 = row_skin_fn(t)
            f_row, b_row = [], []
            for c in range(nc):
                u = c / max(1, nc - 1)
                p = rows_pts[r][c]
                p_prev = rows_pts[max(0, r - 1)][c]
                p_next = rows_pts[min(nr - 1, r + 1)][c]
                p_l = rows_pts[r][max(0, c - 1)]
                p_r = rows_pts[r][min(nc - 1, c + 1)]
                nrm = v_norm(v_cross(v_sub(p_r, p_l), v_sub(p_prev, p_next)))
                if nrm[2] < 0:
                    nrm = (-nrm[0], -nrm[1], -nrm[2])
                off = thickness * 0.5
                f_row.append(self.add_vertex((p[0] + nrm[0] * off, p[1] + nrm[1] * off, p[2] + nrm[2] * off), nrm, tile_uv(tile, u, t), j4, w4))
                b_row.append(self.add_vertex((p[0] - nrm[0] * off, p[1] - nrm[1] * off, p[2] - nrm[2] * off), (-nrm[0], -nrm[1], -nrm[2]), tile_uv(tile, u, t), j4, w4))
            front.append(f_row)
            back.append(b_row)
        for r in range(nr - 1):
            for c in range(nc - 1):
                self.add_quad(front[r][c], front[r][c + 1], front[r + 1][c + 1], front[r + 1][c])
                self.add_quad(back[r][c + 1], back[r][c], back[r + 1][c], back[r + 1][c + 1])


# ---------------------------------------------------------------------------
# Skeleton Definition (26 Skinning Joints + WeaponTip socket node)
# ---------------------------------------------------------------------------
JOINT_NAMES = [
    "Root",        # 0
    "Hips",        # 1
    "Spine",       # 2
    "Chest",       # 3
    "Neck",        # 4
    "Head",        # 5
    "AccL1",       # 6 (Beard1 / PlumeL1 / Crest1)
    "AccL2",       # 7 (Beard2 / PlumeL2 / Crest2)
    "AccR1",       # 8 (Ribbon1 / PlumeR1)
    "AccR2",       # 9 (Ribbon2 / PlumeR2)
    "Cape1",       # 10
    "Cape2",       # 11
    "ShoulderL",   # 12
    "ForearmL",    # 13
    "HandL",       # 14
    "ShoulderR",   # 15
    "ForearmR",    # 16
    "HandR",       # 17
    "Weapon",      # 18
    "WeaponTip",   # 19 (Socket joint at weapon blade tip for 3D trails & glints!)
    "ThighL",      # 20
    "ShinL",       # 21
    "FootL",       # 22
    "ThighR",      # 23
    "ShinR",       # 24
    "FootR",       # 25
]
J = {name: i for i, name in enumerate(JOINT_NAMES)}


def make_skeleton(kind: str):
    hero = kind == "hero"
    boss = kind == "boss"
    elite = kind == "elite"
    scale = 1.04 if hero else (1.12 if boss else (1.02 if elite else 0.98))

    hip_y = 1.02 * scale
    spine_y = 1.24 * scale
    chest_y = 1.48 * scale
    neck_y = 1.72 * scale
    head_y = 1.84 * scale
    sh_x = (0.255 if (hero or boss) else (0.235 if elite else 0.22)) * scale
    sh_y = 1.62 * scale
    elb_y = 1.31 * scale
    hand_y = 1.03 * scale
    hip_x = 0.115 * scale
    thigh_y = 0.98 * scale
    knee_y = 0.53 * scale
    foot_y = 0.10 * scale

    if hero:
        acc_l1 = (0.0, head_y + 0.06, -0.10 * scale)
        acc_l2 = (0.0, head_y - 0.18, -0.12 * scale)
        acc_r1 = (0.0, head_y + 0.22, 0.10 * scale)
        acc_r2 = (0.0, head_y - 0.08, 0.18 * scale)
        wpn_tip = (0.0, hand_y + 2.15, -0.08)
    elif boss:
        acc_l1 = (-0.07 * scale, head_y + 0.30 * scale, 0.04 * scale)
        acc_l2 = (-0.22 * scale, head_y + 0.58 * scale, 0.52 * scale)
        acc_r1 = (0.07 * scale, head_y + 0.30 * scale, 0.04 * scale)
        acc_r2 = (0.22 * scale, head_y + 0.58 * scale, 0.52 * scale)
        wpn_tip = (0.0, hand_y + 2.28, -0.05)
    else:
        acc_l1 = (0.0, head_y + 0.30 * scale, 0.02 * scale)
        acc_l2 = (0.0, head_y + 0.38 * scale, 0.18 * scale)
        acc_r1 = (0.0, head_y + 0.16 * scale, 0.10 * scale)
        acc_r2 = (0.0, head_y - 0.04 * scale, 0.16 * scale)
        wpn_tip = (0.0, hand_y + (2.05 if elite else 1.98), -0.04)

    world_pos = {
        "Root": (0.0, 0.0, 0.0),
        "Hips": (0.0, hip_y, 0.0),
        "Spine": (0.0, spine_y, 0.0),
        "Chest": (0.0, chest_y, 0.0),
        "Neck": (0.0, neck_y, 0.0),
        "Head": (0.0, head_y, 0.0),
        "AccL1": acc_l1,
        "AccL2": acc_l2,
        "AccR1": acc_r1,
        "AccR2": acc_r2,
        "Cape1": (0.0, sh_y + 0.02, 0.13 * scale),
        "Cape2": (0.0, hip_y + 0.05, 0.22 * scale),
        "ShoulderL": (-sh_x, sh_y, 0.01),
        "ForearmL": (-sh_x - 0.02, elb_y, 0.01),
        "HandL": (-sh_x - 0.02, hand_y, -0.01),
        "ShoulderR": (sh_x, sh_y, 0.01),
        "ForearmR": (sh_x + 0.02, elb_y, 0.01),
        "HandR": (sh_x + 0.02, hand_y, -0.01),
        "Weapon": (sh_x + 0.02, hand_y - 0.02, -0.04),
        "WeaponTip": (sh_x + 0.02 + wpn_tip[0], wpn_tip[1], wpn_tip[2]),
        "ThighL": (-hip_x, thigh_y, 0.0),
        "ShinL": (-hip_x, knee_y, 0.01),
        "FootL": (-hip_x, foot_y, -0.01),
        "ThighR": (hip_x, thigh_y, 0.0),
        "ShinR": (hip_x, knee_y, 0.01),
        "FootR": (hip_x, foot_y, -0.01),
    }

    parents = {
        "Root": None,
        "Hips": "Root",
        "Spine": "Hips",
        "Chest": "Spine",
        "Neck": "Chest",
        "Head": "Neck",
        "AccL1": "Head",
        "AccL2": "AccL1",
        "AccR1": "Head",
        "AccR2": "AccR1",
        "Cape1": "Chest",
        "Cape2": "Cape1",
        "ShoulderL": "Chest",
        "ForearmL": "ShoulderL",
        "HandL": "ForearmL",
        "ShoulderR": "Chest",
        "ForearmR": "ShoulderR",
        "HandR": "ForearmR",
        "Weapon": "HandR",
        "WeaponTip": "Weapon",
        "ThighL": "Hips",
        "ShinL": "ThighL",
        "FootL": "ShinL",
        "ThighR": "Hips",
        "ShinR": "ThighR",
        "FootR": "ShinR",
    }
    return world_pos, parents, scale


# ---------------------------------------------------------------------------
# Character Geometry Sculpting
# ---------------------------------------------------------------------------
def build_character_mesh(kind: str, wp: dict[str, tuple[float, float, float]], s: float) -> MeshBuilder:
    mb = MeshBuilder()
    hero = kind == "hero"
    boss = kind == "boss"
    elite = kind == "elite"

    robe_tile = "green_brocade" if hero else ("crimson_silk" if boss else ("dark_iron" if elite else "ochre_cloth"))
    skirt_tile = "green_brocade" if hero else ("crimson_silk" if boss else ("crimson_silk" if elite else "dark_leather"))
    armor_tile = "gold_armor" if hero else ("dark_iron" if (boss or elite) else "steel_armor")
    trim_tile = "bronze_gold"
    skin_tile = "jujube_skin" if hero else "warrior_skin"

    hip_y = wp["Hips"][1]
    spine_y = wp["Spine"][1]
    chest_y = wp["Chest"][1]
    neck_y = wp["Neck"][1]
    head_y = wp["Head"][1]

    # 1. Heroic V-Tapered Torso (Pelvis -> Waist -> Ribcage -> Broad Shoulders)
    def torso_skin(y: float, _t: float):
        if y < spine_y - 0.05:
            return ((J["Hips"], J["Spine"], 0, 0), (0.8, 0.2, 0.0, 0.0))
        if y < chest_y - 0.06:
            w = (y - (spine_y - 0.05)) / max(0.05, (chest_y - spine_y))
            return ((J["Spine"], J["Chest"], 0, 0), (1.0 - w * 0.6, w * 0.6, 0.0, 0.0))
        return ((J["Chest"], J["Spine"], 0, 0), (0.9, 0.1, 0.0, 0.0))

    broad = 1.12 if (hero or boss) else (1.05 if elite else 0.96)
    torso_rings = [
        (0.0, hip_y - 0.08 * s, 0.0, 0.165 * s * broad, 0.125 * s),
        (0.0, hip_y + 0.04 * s, 0.0, 0.155 * s * broad, 0.120 * s),
        (0.0, spine_y - 0.02 * s, 0.0, 0.145 * s * broad, 0.112 * s),  # waist cinch
        (0.0, spine_y + 0.11 * s, 0.0, 0.178 * s * broad, 0.132 * s),
        (0.0, chest_y + 0.06 * s, -0.005, 0.215 * s * broad, 0.146 * s),  # heroic chest
        (0.0, neck_y - 0.03 * s, 0.0, 0.175 * s * broad, 0.120 * s),
        (0.0, neck_y + 0.02 * s, 0.0, 0.085 * s, 0.080 * s),
    ]
    mb.add_lofted_tube(torso_rings, robe_tile if hero else armor_tile, 16, torso_skin)

    # Armored Cuirass Breastplate & Backplate Shell + Heart Mirror (护心镜)
    cuirass_rings = [
        (0.0, spine_y + 0.02 * s, -0.004, 0.162 * s * broad, 0.126 * s),
        (0.0, chest_y - 0.02 * s, -0.008, 0.205 * s * broad, 0.152 * s),
        (0.0, chest_y + 0.10 * s, -0.006, 0.226 * s * broad, 0.158 * s),
        (0.0, neck_y - 0.05 * s, 0.0, 0.165 * s * broad, 0.126 * s),
    ]
    mb.add_lofted_tube(cuirass_rings, armor_tile, 14, lambda _y, _t: ((J["Chest"], J["Spine"], 0, 0), (0.88, 0.12, 0, 0)), cap_bottom=False, cap_top=False)

    # Guan Yu drapes green silk war-robe lapels over golden scale armor; Lu Bu & Elite wear prominent bronze/gold chest mirror
    if hero:
        for side in (-1.0, 1.0):
            mb.add_box(
                (side * 0.115 * s, chest_y + 0.01 * s, -0.115 * s),
                (0.068 * s, 0.19 * s, 0.042 * s),
                "green_brocade",
                (J["Chest"], J["Spine"], 0, 0),
                (0.85, 0.15, 0, 0),
                rot_z=side * -0.14,
            )
    if hero or boss or elite:
        # Gilded Heart Mirror (护心宝镜) & beast-buckle belt (兽面玉带扣)
        mb.add_box(
            (0.0, chest_y + 0.03 * s, -0.158 * s),
            (0.068 * s, 0.068 * s, 0.018 * s),
            trim_tile,
            (J["Chest"], 0, 0, 0),
            rot_z=math.pi * 0.25,
        )
    # Armored Waist Girdle & Buckle
    belt_rings = [
        (0.0, spine_y - 0.08 * s, 0.0, 0.172 * s * broad, 0.134 * s),
        (0.0, spine_y + 0.01 * s, 0.0, 0.168 * s * broad, 0.132 * s),
    ]
    mb.add_lofted_tube(belt_rings, "dark_leather", 14, lambda _y, _t: ((J["Spine"], J["Hips"], 0, 0), (0.65, 0.35, 0, 0)), cap_bottom=False, cap_top=False)
    mb.add_box((0.0, spine_y - 0.035 * s, -0.142 * s), (0.055 * s, 0.048 * s, 0.022 * s), trim_tile, (J["Spine"], J["Hips"], 0, 0), (0.7, 0.3, 0, 0))

    # Battle Skirt Tassets (左右腿甲裙 + 前后战裙摆) skinned smoothly to Thighs/Hips
    for side, t_joint in ((-1.0, J["ThighL"]), (1.0, J["ThighR"])):
        tasset_rows = []
        for r in range(4):
            tv = r / 3.0
            y = spine_y - 0.06 * s - tv * 0.46 * s
            flare = 1.0 + tv * 0.26
            row_pts = []
            for c in range(4):
                ang = (0.25 + (c / 3.0) * 1.25) * side
                rx = (0.165 + tv * 0.05) * s * broad * flare
                rz = (0.132 + tv * 0.04) * s * flare
                row_pts.append((math.sin(ang) * rx, y, -math.cos(ang) * rz))
            tasset_rows.append(row_pts)
        mb.add_ribbon_grid(
            tasset_rows,
            armor_tile if (boss or elite) else skirt_tile,
            lambda t, tj=t_joint: ((J["Hips"], tj, 0, 0), (1.0 - t * 0.78, t * 0.78, 0.0, 0.0)),
            thickness=0.022 * s,
        )

    # Front Apron Banner (战袍前摆)
    apron_rows = []
    for r in range(4):
        tv = r / 3.0
        y = hip_y + 0.05 * s - tv * (0.54 if (hero or boss) else 0.38) * s
        w = (0.085 + tv * 0.03) * s
        z = (-0.138 - tv * 0.03) * s
        apron_rows.append([(-w, y, z), (0.0, y, z - 0.012 * s), (w, y, z)])
    mb.add_ribbon_grid(
        apron_rows,
        robe_tile if hero else skirt_tile,
        lambda t: ((J["Hips"], J["ThighL"], J["ThighR"], 0), (1.0 - t * 0.6, t * 0.3, t * 0.3, 0.0)),
        thickness=0.018 * s,
    )

    # 2.Neck & Sculpted Head + Iconic Headgear
    neck_rings = [
        (0.0, neck_y - 0.02 * s, 0.0, 0.068 * s, 0.068 * s),
        (0.0, head_y + 0.03 * s, 0.0, 0.062 * s, 0.062 * s),
    ]
    mb.add_lofted_tube(neck_rings, skin_tile, 10, lambda _y, _t: ((J["Neck"], J["Head"], 0, 0), (0.6, 0.4, 0, 0)), cap_bottom=False, cap_top=False)

    head_rings = [
        (0.0, head_y + 0.01 * s, -0.008 * s, 0.066 * s, 0.074 * s),
        (0.0, head_y + 0.07 * s, -0.012 * s, 0.086 * s, 0.095 * s),
        (0.0, head_y + 0.15 * s, -0.010 * s, 0.094 * s, 0.102 * s),
        (0.0, head_y + 0.23 * s, -0.004 * s, 0.090 * s, 0.098 * s),
        (0.0, head_y + 0.29 * s, 0.004 * s, 0.068 * s, 0.074 * s),
        (0.0, head_y + 0.33 * s, 0.008 * s, 0.022 * s, 0.024 * s),
    ]
    mb.add_lofted_tube(head_rings, skin_tile, 14, lambda _y, _t: ((J["Head"], 0, 0, 0), (1, 0, 0, 0)))

    # Nose bridge, fierce brows (卧蚕眉 / 剑眉), eyes
    mb.add_box((0.0, head_y + 0.15 * s, -0.106 * s), (0.016 * s, 0.034 * s, 0.020 * s), skin_tile, (J["Head"], 0, 0, 0))
    for side in (-1.0, 1.0):
        mb.add_box((side * 0.038 * s, head_y + 0.175 * s, -0.098 * s), (0.018 * s, 0.009 * s, 0.010 * s), "ivory_jade", (J["Head"], 0, 0, 0), rot_z=side * -0.16)
        mb.add_box((side * 0.038 * s, head_y + 0.175 * s, -0.104 * s), (0.009 * s, 0.008 * s, 0.008 * s), "obsidian_ink", (J["Head"], 0, 0, 0))
        mb.add_box((side * 0.042 * s, head_y + 0.200 * s, -0.102 * s), (0.028 * s, 0.008 * s, 0.012 * s), "black_hair", (J["Head"], 0, 0, 0), rot_z=side * (-0.30 if (hero or boss) else -0.18))

    if hero:
        # Guan Yu's emerald brocade warrior headscarf + golden dragon clasp + flowing back ribbons
        wrap_rings = [
            (0.0, head_y + 0.21 * s, 0.002 * s, 0.100 * s, 0.106 * s),
            (0.0, head_y + 0.28 * s, 0.006 * s, 0.104 * s, 0.110 * s),
            (0.0, head_y + 0.36 * s, 0.014 * s, 0.072 * s, 0.082 * s),
            (0.0, head_y + 0.41 * s, 0.024 * s, 0.034 * s, 0.040 * s),
        ]
        mb.add_lofted_tube(wrap_rings, "green_brocade", 14, lambda _y, _t: ((J["Head"], 0, 0, 0), (1, 0, 0, 0)))
        mb.add_box((0.0, head_y + 0.24 * s, -0.106 * s), (0.034 * s, 0.024 * s, 0.014 * s), trim_tile, (J["Head"], 0, 0, 0))

        # Guan Yu's legendary Three-Strand Long Beard (美髯公五绺长髯, skinned across Head -> AccL1 -> AccL2)
        beard_rows = []
        for r in range(6):
            tv = r / 5.0
            by = head_y + 0.08 * s - tv * 0.56 * s
            bw = (0.068 * (1.0 - tv * 0.62) + 0.010) * s
            bz = (-0.095 - math.sin(tv * math.pi) * 0.035) * s
            beard_rows.append([(-bw, by, bz), (0.0, by, bz - 0.022 * s), (bw, by, bz)])
        mb.add_ribbon_grid(
            beard_rows,
            "black_hair",
            lambda t: ((J["Head"], J["AccL1"], J["AccL2"], 0), (max(0.0, 1.0 - t * 2.2), max(0.0, 1.0 - abs(t - 0.45) * 2.2), max(0.0, (t - 0.35) * 1.54), 0.0)),
            thickness=0.028 * s,
        )
        # Side mustache whiskers
        for side in (-1.0, 1.0):
            mb.add_box((side * 0.052 * s, head_y + 0.095 * s, -0.096 * s), (0.036 * s, 0.010 * s, 0.012 * s), "black_hair", (J["Head"], J["AccL1"], 0, 0), (0.6, 0.4, 0, 0), rot_z=side * -0.42)
        # Back headscarf streamers (AccR1 -> AccR2)
        rib_rows = []
        for r in range(4):
            tv = r / 3.0
            ry = head_y + 0.22 * s - tv * 0.48 * s
            rz = (0.10 + tv * 0.13) * s
            rw = (0.042 + tv * 0.015) * s
            rib_rows.append([(-rw, ry, rz), (rw, ry, rz)])
        mb.add_ribbon_grid(
            rib_rows,
            "green_brocade",
            lambda t: ((J["AccR1"], J["AccR2"], 0, 0), (1.0 - t, t, 0.0, 0.0)),
            thickness=0.012 * s,
        )
    elif boss:
        # Lu Bu's Purple-Gold Crown (束发紫金冠) + Twin Long Sweeping Pheasant Plumes (双翎雉尾)
        crown_rings = [
            (0.0, head_y + 0.20 * s, 0.0, 0.104 * s, 0.110 * s),
            (0.0, head_y + 0.27 * s, 0.005 * s, 0.110 * s, 0.114 * s),
            (0.0, head_y + 0.36 * s, 0.015 * s, 0.068 * s, 0.072 * s),
            (0.0, head_y + 0.45 * s, 0.025 * s, 0.042 * s, 0.045 * s),
        ]
        mb.add_lofted_tube(crown_rings, trim_tile, 12, lambda _y, _t: ((J["Head"], 0, 0, 0), (1, 0, 0, 0)))
        for side, j1, j2 in ((-1.0, J["AccL1"], J["AccL2"]), (1.0, J["AccR1"], J["AccR2"])):
            plume_rows = []
            for r in range(8):
                tv = r / 7.0
                px = side * (0.05 + tv * 0.32 + math.sin(tv * math.pi) * 0.06) * s
                py = head_y + (0.34 + math.sin(tv * math.pi * 0.78) * 0.46 - tv * tv * 0.24) * s
                pz = (0.03 + tv * 1.18) * s
                pw = (0.016 + math.sin(tv * math.pi) * 0.036) * s
                plume_rows.append([(px - pw * 0.5, py + pw * 0.6, pz), (px + pw * 0.5, py - pw * 0.6, pz)])
            mb.add_ribbon_grid(
                plume_rows,
                "pheasant_plume",
                lambda t, a=j1, b=j2: ((J["Head"], a, b, 0), (max(0.0, 1.0 - t * 2.5), max(0.0, 1.0 - abs(t - 0.45) * 2.1), max(0.0, (t - 0.3) * 1.43), 0.0)),
                thickness=0.014 * s,
            )
    else:
        # Xiliang Helmet (Iron kettle/conical helm + cheek guards + crimson horsehair plume)
        helm_rings = [
            (0.0, head_y + 0.14 * s, 0.0, 0.132 * s, 0.138 * s),  # flared brim
            (0.0, head_y + 0.17 * s, 0.0, 0.108 * s, 0.114 * s),
            (0.0, head_y + 0.27 * s, 0.005 * s, 0.096 * s, 0.102 * s),
            (0.0, head_y + 0.36 * s, 0.010 * s, 0.044 * s, 0.048 * s),
            (0.0, head_y + 0.43 * s, 0.012 * s, 0.010 * s, 0.010 * s),
        ]
        mb.add_lofted_tube(helm_rings, armor_tile, 12, lambda _y, _t: ((J["Head"], 0, 0, 0), (1, 0, 0, 0)))
        for side in (-1.0, 1.0):
            mb.add_box((side * 0.096 * s, head_y + 0.09 * s, -0.02 * s), (0.014 * s, 0.068 * s, 0.048 * s), armor_tile, (J["Head"], 0, 0, 0), rot_y=side * 0.35)
        if elite:
            # Elite bronze crest + half-visor nasal guard + fuller crimson plume
            mb.add_box((0.0, head_y + 0.16 * s, -0.115 * s), (0.024 * s, 0.045 * s, 0.014 * s), trim_tile, (J["Head"], 0, 0, 0))
        plume_rows = []
        plen = 0.44 if elite else 0.26
        for r in range(5):
            tv = r / 4.0
            py = head_y + (0.42 + math.sin(tv * 2.2) * 0.08 - tv * 0.18) * s
            pz = (0.01 + tv * plen) * s
            pw = (0.022 + math.sin(tv * math.pi) * (0.038 if elite else 0.022)) * s
            plume_rows.append([(-pw, py, pz), (pw, py, pz)])
        mb.add_ribbon_grid(
            plume_rows,
            "crimson_silk",
            lambda t: ((J["AccL1"], J["AccL2"], 0, 0), (1.0 - t, t, 0.0, 0.0)),
            thickness=0.018 * s,
        )

    # 3. Heroic Flowing Battle Cloak (Guan Yu, Lu Bu, and shorter mantle for Elite)
    if hero or boss or elite:
        cape_len = 1.04 if boss else (0.94 if hero else 0.58)
        cape_tile = "crimson_silk" if (boss or elite) else "green_brocade"
        cape_rows = []
        for r in range(6):
            tv = r / 5.0
            cy = wp["Cape1"][1] - tv * cape_len * s
            cz = wp["Cape1"][2] + (tv * 0.22 + tv * tv * 0.08) * s
            cw = (0.20 + tv * (0.22 if (hero or boss) else 0.12)) * s
            row_pts = []
            for c in range(5):
                u = (c / 4.0) * 2.0 - 1.0
                arch_z = (1.0 - u * u) * 0.045 * s
                row_pts.append((u * cw, cy, cz + arch_z))
            cape_rows.append(row_pts)
        mb.add_ribbon_grid(
            cape_rows,
            cape_tile,
            lambda t: ((J["Chest"], J["Cape1"], J["Cape2"], 0), (max(0.0, 0.5 - t * 1.5), max(0.0, 1.0 - abs(t - 0.45) * 1.8), max(0.0, (t - 0.25) * 1.33), 0.0)),
            thickness=0.016 * s,
        )

    # 4. Articulated Arms (Shoulder Pauldrons -> Upper Arm -> Elbow -> Armored Vambrace -> Hand)
    for side, j_sh, j_fa, j_hd in (
        (-1.0, J["ShoulderL"], J["ForearmL"], J["HandL"]),
        (1.0, J["ShoulderR"], J["ForearmR"], J["HandR"]),
    ):
        sx, sy, sz = wp["ShoulderR" if side > 0 else "ShoulderL"]
        ex, ey, ez = wp["ForearmR" if side > 0 else "ForearmL"]
        hx, hy, hz = wp["HandR" if side > 0 else "HandL"]

        # Layered Beast-Head Pauldron (吞兽肩甲)
        p_w = (0.125 if (hero or boss) else (0.108 if elite else 0.092)) * s
        mb.add_box(
            (sx + side * 0.045 * s, sy + 0.015 * s, sz),
            (p_w, 0.055 * s, 0.115 * s),
            armor_tile,
            (j_sh, J["Chest"], 0, 0),
            (0.75, 0.25, 0, 0),
            rot_z=side * -0.34,
        )
        if hero or boss or elite:
            mb.add_box(
                (sx + side * 0.075 * s, sy - 0.035 * s, sz),
                (p_w * 0.88, 0.032 * s, 0.102 * s),
                trim_tile if (hero or boss) else armor_tile,
                (j_sh, 0, 0, 0),
                rot_z=side * -0.45,
            )

        # Upper arm
        arm_rings = [
            (ex, ey - 0.02 * s, ez, 0.055 * s, 0.055 * s),
            ((sx + ex) * 0.5, (sy + ey) * 0.5, sz, 0.068 * s, 0.068 * s),
            (sx, sy + 0.01 * s, sz, 0.064 * s, 0.064 * s),
        ]
        mb.add_lofted_tube(
            arm_rings,
            robe_tile,
            10,
            lambda y, t, a=j_sh, b=j_fa: ((a, b, 0, 0), (0.25 + 0.75 * t, 0.75 * (1.0 - t), 0, 0)),
        )

        # Forearm & Armored Bracer (护腕甲)
        fa_rings = [
            (hx, hy + 0.02 * s, hz, 0.044 * s, 0.046 * s),
            ((ex + hx) * 0.5, (ey + hy) * 0.5, (ez + hz) * 0.5, 0.058 * s, 0.058 * s),
            (ex, ey + 0.01 * s, ez, 0.056 * s, 0.056 * s),
        ]
        mb.add_lofted_tube(
            fa_rings,
            armor_tile if (hero or boss or elite) else "dark_leather",
            10,
            lambda _y, t, a=j_fa, b=j_hd: ((a, b, 0, 0), (0.2 + 0.8 * t, 0.8 * (1.0 - t), 0, 0)),
        )

        # Fist / Gauntlet
        mb.add_box((hx, hy - 0.025 * s, hz - 0.01 * s), (0.036 * s, 0.044 * s, 0.038 * s), skin_tile, (j_hd, 0, 0, 0))

    # 5. Articulated Legs (Thigh -> Knee Guard -> Shin Greave -> Armored Boot)
    for _side, name_t, name_s, name_f in (
        (-1.0, "ThighL", "ShinL", "FootL"),
        (1.0, "ThighR", "ShinR", "FootR"),
    ):
        jt, js, jf = J[name_t], J[name_s], J[name_f]
        tx, ty, tz = wp[name_t]
        kx, ky, kz = wp[name_s]
        fx, fy, fz = wp[name_f]

        thigh_rings = [
            (kx, ky - 0.02 * s, kz, 0.070 * s, 0.072 * s),
            (tx, (ty + ky) * 0.5, (tz + kz) * 0.5, 0.088 * s, 0.090 * s),
            (tx, ty + 0.03 * s, tz, 0.096 * s, 0.096 * s),
        ]
        mb.add_lofted_tube(
            thigh_rings,
            robe_tile if hero else "ochre_cloth",
            10,
            lambda _y, t, a=jt, b=js: ((a, b, 0, 0), (0.2 + 0.8 * t, 0.8 * (1.0 - t), 0, 0)),
        )

        # Knee Guard Poleyn (护膝)
        mb.add_box((kx, ky + 0.01 * s, kz - 0.068 * s), (0.048 * s, 0.052 * s, 0.022 * s), trim_tile if (hero or boss) else armor_tile, (jt, js, 0, 0), (0.4, 0.6, 0, 0))

        # Shin & Armored Greave (胫甲)
        shin_rings = [
            (fx, fy + 0.02 * s, fz, 0.052 * s, 0.056 * s),
            (kx, (ky + fy) * 0.5, (kz + fz) * 0.5, 0.068 * s, 0.072 * s),
            (kx, ky + 0.01 * s, kz, 0.068 * s, 0.070 * s),
        ]
        mb.add_lofted_tube(
            shin_rings,
            armor_tile if (hero or boss or elite) else "dark_leather",
            10,
            lambda _y, t, a=js, b=jf: ((a, b, 0, 0), (0.15 + 0.85 * t, 0.85 * (1.0 - t), 0, 0)),
        )

        # Grounded Boot (feet aligned cleanly to Y = 0.0!)
        mb.add_box((fx, 0.052 * s, fz - 0.042 * s), (0.054 * s, 0.052 * s, 0.112 * s), "dark_leather", (jf, 0, 0, 0))

    # 6. Iconic Three Kingdoms Weapons (Skinned to J["Weapon"] in HandR!)
    wx, wy, wz = wp["Weapon"]
    jw = (J["Weapon"], 0, 0, 0)

    if hero:
        # 青龙偃月刀 (Green Dragon Crescent Blade)
        shaft_rings = [
            (wx, wy - 0.72, wz, 0.026, 0.026),
            (wx, wy + 0.35, wz, 0.027, 0.027),
            (wx, wy + 1.32, wz, 0.030, 0.030),
        ]
        mb.add_lofted_tube(shaft_rings, "lacquer_wood", 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Butt spike & golden rings
        mb.add_lofted_tube([(wx, wy - 0.86, wz, 0.004, 0.004), (wx, wy - 0.72, wz, 0.038, 0.038)], trim_tile, 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Golden Dragon-Mouth Blade Collar (金龙吞口)
        mb.add_box((wx, wy + 1.36, wz - 0.01), (0.052, 0.085, 0.068), trim_tile, jw)
        mb.add_box((wx, wy + 1.42, wz - 0.055), (0.036, 0.045, 0.048), trim_tile, jw)
        # Sweeping Broad Crescent Blade (facing -Z cutting edge!)
        # Blade lies in YZ plane! Wait: let's orient the cutting edge toward -Z (forward) so forward swings cleave edge-first!
        # Let's build the curved broad crescent blade in YZ plane (X thickness, Y height, Z curve)!
        blade_poly_yz = [
            (0.02, 1.36),   # spine base
            (-0.04, 1.38),  # throat
            (-0.16, 1.56),  # inner belly edge (-Z forward!)
            (-0.26, 1.84),  # wide crescent belly
            (-0.22, 2.12),  # upper sweep
            (-0.06, 2.30),  # sweeping crescent tip!
            (0.07, 2.08),   # hooked back peak
            (0.04, 1.96),   # serrated dragon notch
            (0.08, 1.76),   # dorsal spine barb
            (0.04, 1.52),   # lower spine
        ]
        # Build YZ extruded blade centered at X = wx
        n_bp = len(blade_poly_yz)
        cz_b = sum(p[0] for p in blade_poly_yz) / n_bp
        cy_b = sum(p[1] for p in blade_poly_yz) / n_bp
        r_ids, l_ids = [], []
        for pz_rel, py_rel in blade_poly_yz:
            is_edge = pz_rel < -0.05
            thick = 0.004 if is_edge else 0.016
            u = (pz_rel + 0.28) / 0.40
            v = (py_rel - 1.35) / 0.98
            r_ids.append(mb.add_vertex((wx + thick, wy + py_rel, wz + pz_rel), (1.0, 0.0, -0.2 if is_edge else 0.0), tile_uv("blade_steel", u, v), jw))
            l_ids.append(mb.add_vertex((wx - thick, wy + py_rel, wz + pz_rel), (-1.0, 0.0, -0.2 if is_edge else 0.0), tile_uv("blade_steel", u, v), jw))
        cr = mb.add_vertex((wx + 0.020, wy + cy_b, wz + cz_b), (1.0, 0.0, 0.0), tile_uv("gold_armor", 0.5, 0.5), jw)
        cl = mb.add_vertex((wx - 0.020, wy + cy_b, wz + cz_b), (-1.0, 0.0, 0.0), tile_uv("gold_armor", 0.5, 0.5), jw)
        for i in range(n_bp):
            ni = (i + 1) % n_bp
            mb.add_tri(cr, r_ids[i], r_ids[ni])
            mb.add_tri(cl, l_ids[ni], l_ids[i])
            mb.add_quad(r_ids[i], l_ids[i], l_ids[ni], r_ids[ni])
        # Crimson Horsehair Tassel under dragon collar
        mb.add_lofted_tube([(wx, wy + 1.12, wz + 0.07, 0.032, 0.032), (wx, wy + 1.33, wz + 0.04, 0.012, 0.012)], "crimson_silk", 6, lambda _y, _t: (jw, (1, 0, 0, 0)))

    elif boss:
        # 方天画戟 (Lu Bu's Sky Piercer Twin-Crescent Halberd)
        shaft_rings = [
            (wx, wy - 0.78, wz, 0.027, 0.027),
            (wx, wy + 0.45, wz, 0.028, 0.028),
            (wx, wy + 1.48, wz, 0.031, 0.031),
        ]
        mb.add_lofted_tube(shaft_rings, "lacquer_wood", 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
        mb.add_lofted_tube([(wx, wy - 0.94, wz, 0.005, 0.005), (wx, wy - 0.78, wz, 0.040, 0.040)], trim_tile, 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Gilded Halberd Collar
        mb.add_box((wx, wy + 1.52, wz), (0.048, 0.075, 0.052), trim_tile, jw)
        # Central Diamond Spearhead (up to wy + 2.34)
        mb.add_lofted_tube(
            [
                (wx, wy + 1.58, wz, 0.032, 0.055),
                (wx, wy + 1.82, wz, 0.022, 0.068),
                (wx, wy + 2.34, wz, 0.003, 0.004),
            ],
            "blade_steel",
            4,
            lambda _y, _t: (jw, (1, 0, 0, 0)),
        )
        # Twin Crescent Moon Side-Blades (双月牙画戟耳 in YZ plane: -Z and +Z!)
        for z_sign in (-1.0, 1.0):
            ear_yz = [
                (z_sign * 0.04, 1.54),
                (z_sign * 0.17, 1.58),
                (z_sign * 0.27, 1.38),
                (z_sign * 0.30, 1.66),
                (z_sign * 0.31, 1.92),
                (z_sign * 0.24, 2.10),
                (z_sign * 0.15, 1.94),
                (z_sign * 0.04, 1.86),
            ]
            # Convert YZ ear into thin X-thickness blade
            ne = len(ear_yz)
            cz_e = sum(p[0] for p in ear_yz) / ne
            cy_e = sum(p[1] for p in ear_yz) / ne
            r_ids = [mb.add_vertex((wx + 0.008, wy + py, wz + pz), (1.0, 0.0, z_sign * 0.2), tile_uv("blade_steel", 0.7, (py - 1.35) / 0.8), jw) for pz, py in ear_yz]
            l_ids = [mb.add_vertex((wx - 0.008, wy + py, wz + pz), (-1.0, 0.0, z_sign * 0.2), tile_uv("blade_steel", 0.7, (py - 1.35) / 0.8), jw) for pz, py in ear_yz]
            cr = mb.add_vertex((wx + 0.014, wy + cy_e, wz + cz_e), (1.0, 0.0, 0.0), tile_uv("blade_steel", 0.5, 0.5), jw)
            cl = mb.add_vertex((wx - 0.014, wy + cy_e, wz + cz_e), (-1.0, 0.0, 0.0), tile_uv("blade_steel", 0.5, 0.5), jw)
            for i in range(ne):
                ni = (i + 1) % ne
                mb.add_tri(cr, r_ids[i], r_ids[ni])
                mb.add_tri(cl, l_ids[ni], l_ids[i])
                mb.add_quad(r_ids[i], l_ids[i], l_ids[ni], r_ids[ni])
            # Golden cross-straps connecting crescent ear to collar
            mb.add_box((wx, wy + 1.56, wz + z_sign * 0.11), (0.018, 0.022, 0.09), trim_tile, jw)
            mb.add_box((wx, wy + 1.84, wz + z_sign * 0.11), (0.018, 0.022, 0.09), trim_tile, jw)
        # Crimson War Tassel
        mb.add_lofted_tube([(wx, wy + 1.20, wz + 0.06, 0.042, 0.042), (wx, wy + 1.48, wz + 0.02, 0.014, 0.014)], "crimson_silk", 6, lambda _y, _t: (jw, (1, 0, 0, 0)))

    elif elite:
        # 西凉重戟 / 长柄战斧 (Xiliang Heavy Battle Axe-Halberd)
        mb.add_lofted_tube([(wx, wy - 0.68, wz, 0.025, 0.025), (wx, wy + 1.48, wz, 0.027, 0.027)], "lacquer_wood", 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
        mb.add_box((wx, wy + 1.50, wz), (0.042, 0.065, 0.046), trim_tile, jw)
        # Spear spike
        mb.add_lofted_tube([(wx, wy + 1.56, wz, 0.026, 0.045), (wx, wy + 2.10, wz, 0.003, 0.004)], "blade_steel", 4, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Heavy forward battle-axe crescent (-Z) & rear armor-piercing fluke (+Z)
        axe_yz = [(-0.03, 1.42), (-0.22, 1.32), (-0.28, 1.56), (-0.24, 1.82), (-0.04, 1.72)]
        na = len(axe_yz)
        r_ids = [mb.add_vertex((wx + 0.009, wy + py, wz + pz), (1.0, 0.0, -0.2), tile_uv("blade_steel", 0.6, 0.5), jw) for pz, py in axe_yz]
        l_ids = [mb.add_vertex((wx - 0.009, wy + py, wz + pz), (-1.0, 0.0, -0.2), tile_uv("blade_steel", 0.6, 0.5), jw) for pz, py in axe_yz]
        cr = mb.add_vertex((wx + 0.016, wy + 1.57, wz - 0.14), (1.0, 0.0, 0.0), tile_uv("dark_iron", 0.5, 0.5), jw)
        cl = mb.add_vertex((wx - 0.016, wy + 1.57, wz - 0.14), (-1.0, 0.0, 0.0), tile_uv("dark_iron", 0.5, 0.5), jw)
        for i in range(na):
            ni = (i + 1) % na
            mb.add_tri(cr, r_ids[i], r_ids[ni])
            mb.add_tri(cl, l_ids[ni], l_ids[i])
            mb.add_quad(r_ids[i], l_ids[i], l_ids[ni], r_ids[ni])
        mb.add_box((wx, wy + 1.58, wz + 0.09), (0.014, 0.025, 0.08), "blade_steel", jw, rot_x=0.25)

    else:
        # 西凉长矛 (Xiliang Vanguard Long Spear with Red Horsehair Tuft)
        mb.add_lofted_tube([(wx, wy - 0.65, wz, 0.021, 0.021), (wx, wy + 1.56, wz, 0.022, 0.022)], "lacquer_wood", 7, lambda _y, _t: (jw, (1, 0, 0, 0)))
        mb.add_lofted_tube([(wx, wy + 1.38, wz, 0.042, 0.042), (wx, wy + 1.56, wz, 0.016, 0.016)], "crimson_silk", 6, lambda _y, _t: (jw, (1, 0, 0, 0)))
        mb.add_lofted_tube(
            [
                (wx, wy + 1.56, wz, 0.022, 0.042),
                (wx, wy + 1.70, wz, 0.018, 0.048),
                (wx, wy + 2.04, wz, 0.003, 0.003),
            ],
            "blade_steel",
            4,
            lambda _y, _t: (jw, (1, 0, 0, 0)),
        )

    return mb


# ---------------------------------------------------------------------------
# Authored Multi-Bone Keyframe Animations
# ---------------------------------------------------------------------------
# Reminder of verified Right-Hand Rule signs (facing -Z, +X right, +Y up):
#   rx > 0: Leg swings FORWARD (-Z), Forearm curls UP/FORWARD, Torso leans BACKWARD (+Z)
#   rx < 0: Leg swings BACKWARD (+Z), Knee bends BACKWARD (+Z), Torso leans FORWARD (-Z), Weapon pitches FORWARD (-Z)
#   ry > 0: Character turns LEFT (-X);  ry < 0: Character turns RIGHT (+X)
#   rz > 0: Right arm abducts OUTWARD (+X), Weapon tilts LEFT (-X)
#   rz < 0: Left arm abducts OUTWARD (-X), Weapon tilts RIGHT (+X)
def build_animations(kind: str, wp: dict[str, tuple[float, float, float]]) -> list[dict]:
    hero = kind == "hero"
    boss = kind == "boss"
    hip_y = wp["Hips"][1]

    def clip(name: str, duration: float, rot_tracks: dict[str, list[tuple[float, float, float, float]]], pos_tracks: dict[str, list[tuple[float, float, float, float]]] | None = None):
        return {
            "name": name,
            "duration": duration,
            "rot": rot_tracks,
            "pos": pos_tracks or {},
        }

    clips = []

    # 1. IDLE (Poised martial guard stance, two-handed/diagonal polearm carry, breathing & plume/beard sway)
    clips.append(clip(
        "Idle", 1.8,
        rot_tracks={
            "Hips": [(0.0, 0.0, -0.18, 0.0), (0.9, 0.0, -0.15, 0.0), (1.8, 0.0, -0.18, 0.0)],
            "Spine": [(0.0, -0.04, -0.06, 0.0), (0.9, -0.01, -0.04, 0.0), (1.8, -0.04, -0.06, 0.0)],
            "Chest": [(0.0, -0.03, -0.05, 0.0), (0.9, 0.02, -0.03, 0.0), (1.8, -0.03, -0.05, 0.0)],
            "Head": [(0.0, 0.03, 0.26, 0.0), (0.9, 0.0, 0.23, 0.0), (1.8, 0.03, 0.26, 0.0)],
            "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.9, 0.26, -0.15, 0.28), (1.8, 0.22, -0.15, 0.26)],
            "ForearmR": [(0.0, 0.62, 0.0, -0.14), (0.9, 0.66, 0.0, -0.14), (1.8, 0.62, 0.0, -0.14)],
            "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.9, -0.55, 0.08, 0.44), (1.8, -0.58, 0.08, 0.46)],
            "ShoulderL": [(0.0, 0.52, 0.28, 0.24), (0.9, 0.56, 0.28, 0.22), (1.8, 0.52, 0.28, 0.24)],
            "ForearmL": [(0.0, 0.68, 0.0, 0.28), (0.9, 0.72, 0.0, 0.28), (1.8, 0.68, 0.0, 0.28)],
            "ThighL": [(0.0, 0.16, 0.08, -0.05), (0.9, 0.19, 0.08, -0.05), (1.8, 0.16, 0.08, -0.05)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.9, -0.28, 0.0, 0.0), (1.8, -0.24, 0.0, 0.0)],
            "FootL": [(0.0, 0.08, 0.0, 0.0), (0.9, 0.10, 0.0, 0.0), (1.8, 0.08, 0.0, 0.0)],
            "ThighR": [(0.0, -0.12, -0.08, 0.05), (0.9, -0.14, -0.08, 0.05), (1.8, -0.12, -0.08, 0.05)],
            "ShinR": [(0.0, -0.14, 0.0, 0.0), (0.9, -0.17, 0.0, 0.0), (1.8, -0.14, 0.0, 0.0)],
            "FootR": [(0.0, 0.22, 0.0, 0.0), (0.9, 0.25, 0.0, 0.0), (1.8, 0.22, 0.0, 0.0)],
            "Cape1": [(0.0, 0.10, 0.0, 0.02), (0.9, 0.17, 0.0, -0.02), (1.8, 0.10, 0.0, 0.02)],
            "Cape2": [(0.0, 0.08, 0.0, -0.03), (0.9, 0.16, 0.0, 0.03), (1.8, 0.08, 0.0, -0.03)],
            "AccL1": [(0.0, 0.04, 0.0, -0.03), (0.9, 0.10, 0.0, 0.02), (1.8, 0.04, 0.0, -0.03)],
            "AccL2": [(0.0, 0.06, 0.0, 0.03), (0.9, 0.14, 0.0, -0.03), (1.8, 0.06, 0.0, 0.03)],
            "AccR1": [(0.0, 0.05, 0.0, 0.03), (0.9, 0.11, 0.0, -0.02), (1.8, 0.05, 0.0, 0.03)],
            "AccR2": [(0.0, 0.07, 0.0, -0.03), (0.9, 0.15, 0.0, 0.03), (1.8, 0.07, 0.0, -0.03)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.025, 0.0), (0.9, 0.0, hip_y - 0.042, 0.0), (1.8, 0.0, hip_y - 0.025, 0.0)],
        },
    ))

    # 2. WALK (0.84s grounded armoured stride with proper knee bend & counter-rotation)
    wt = [0.0, 0.21, 0.42, 0.63, 0.84]
    clips.append(clip(
        "Walk", 0.84,
        rot_tracks={
            "Hips": [(wt[0], 0.0, -0.08, -0.03), (wt[1], 0.0, 0.0, 0.0), (wt[2], 0.0, 0.08, 0.03), (wt[3], 0.0, 0.0, 0.0), (wt[4], 0.0, -0.08, -0.03)],
            "Spine": [(wt[0], -0.08, 0.06, 0.0), (wt[2], -0.08, -0.06, 0.0), (wt[4], -0.08, 0.06, 0.0)],
            "Chest": [(wt[0], -0.05, 0.08, 0.0), (wt[2], -0.05, -0.08, 0.0), (wt[4], -0.05, 0.08, 0.0)],
            "ThighL": [(wt[0], 0.46, 0.0, 0.0), (wt[1], 0.04, 0.0, 0.0), (wt[2], -0.36, 0.0, 0.0), (wt[3], 0.12, 0.0, 0.0), (wt[4], 0.46, 0.0, 0.0)],
            "ShinL": [(wt[0], -0.14, 0.0, 0.0), (wt[1], -0.18, 0.0, 0.0), (wt[2], -0.22, 0.0, 0.0), (wt[3], -0.68, 0.0, 0.0), (wt[4], -0.14, 0.0, 0.0)],
            "FootL": [(wt[0], -0.18, 0.0, 0.0), (wt[1], 0.12, 0.0, 0.0), (wt[2], 0.34, 0.0, 0.0), (wt[3], 0.22, 0.0, 0.0), (wt[4], -0.18, 0.0, 0.0)],
            "ThighR": [(wt[0], -0.36, 0.0, 0.0), (wt[1], 0.12, 0.0, 0.0), (wt[2], 0.46, 0.0, 0.0), (wt[3], 0.04, 0.0, 0.0), (wt[4], -0.36, 0.0, 0.0)],
            "ShinR": [(wt[0], -0.22, 0.0, 0.0), (wt[1], -0.68, 0.0, 0.0), (wt[2], -0.14, 0.0, 0.0), (wt[3], -0.18, 0.0, 0.0), (wt[4], -0.22, 0.0, 0.0)],
            "FootR": [(wt[0], 0.34, 0.0, 0.0), (wt[1], 0.22, 0.0, 0.0), (wt[2], -0.18, 0.0, 0.0), (wt[3], 0.12, 0.0, 0.0), (wt[4], 0.34, 0.0, 0.0)],
            "ShoulderR": [(wt[0], 0.12, -0.12, 0.24), (wt[2], 0.28, -0.12, 0.24), (wt[4], 0.12, -0.12, 0.24)],
            "ForearmR": [(wt[0], 0.56, 0.0, -0.10), (wt[2], 0.64, 0.0, -0.10), (wt[4], 0.56, 0.0, -0.10)],
            "Weapon": [(wt[0], -0.52, 0.05, 0.34), (wt[2], -0.44, 0.05, 0.30), (wt[4], -0.52, 0.05, 0.34)],
            "ShoulderL": [(wt[0], -0.22, 0.0, -0.14), (wt[2], 0.32, 0.0, -0.14), (wt[4], -0.22, 0.0, -0.14)],
            "ForearmL": [(wt[0], 0.38, 0.0, 0.0), (wt[2], 0.52, 0.0, 0.0), (wt[4], 0.38, 0.0, 0.0)],
            "Cape1": [(wt[0], 0.24, 0.0, 0.04), (wt[1], 0.30, 0.0, 0.0), (wt[2], 0.24, 0.0, -0.04), (wt[3], 0.30, 0.0, 0.0), (wt[4], 0.24, 0.0, 0.04)],
            "Cape2": [(wt[0], 0.18, 0.0, -0.05), (wt[2], 0.24, 0.0, 0.05), (wt[4], 0.18, 0.0, -0.05)],
            "AccL1": [(wt[0], 0.12, 0.0, 0.03), (wt[2], 0.18, 0.0, -0.03), (wt[4], 0.12, 0.0, 0.03)],
            "AccR1": [(wt[0], 0.12, 0.0, -0.03), (wt[2], 0.18, 0.0, 0.03), (wt[4], 0.12, 0.0, -0.03)],
        },
        pos_tracks={
            "Hips": [
                (wt[0], 0.0, hip_y - 0.045, 0.0),
                (wt[1], 0.0, hip_y - 0.005, 0.0),
                (wt[2], 0.0, hip_y - 0.045, 0.0),
                (wt[3], 0.0, hip_y - 0.005, 0.0),
                (wt[4], 0.0, hip_y - 0.045, 0.0),
            ],
        },
    ))

    # 3. RUN (0.56s dynamic battlefield sprint with forward lean & streaming cloak/plumes)
    rt = [0.0, 0.14, 0.28, 0.42, 0.56]
    clips.append(clip(
        "Run", 0.56,
        rot_tracks={
            "Hips": [(rt[0], -0.08, -0.14, -0.04), (rt[2], -0.08, 0.14, 0.04), (rt[4], -0.08, -0.14, -0.04)],
            "Spine": [(rt[0], -0.18, 0.12, 0.0), (rt[2], -0.18, -0.12, 0.0), (rt[4], -0.18, 0.12, 0.0)],
            "Chest": [(rt[0], -0.14, 0.14, 0.0), (rt[2], -0.14, -0.14, 0.0), (rt[4], -0.14, 0.14, 0.0)],
            "Head": [(rt[0], 0.24, 0.0, 0.0), (rt[2], 0.24, 0.0, 0.0), (rt[4], 0.24, 0.0, 0.0)],
            "ThighL": [(rt[0], 0.78, 0.0, 0.0), (rt[1], 0.05, 0.0, 0.0), (rt[2], -0.62, 0.0, 0.0), (rt[3], 0.24, 0.0, 0.0), (rt[4], 0.78, 0.0, 0.0)],
            "ShinL": [(rt[0], -0.25, 0.0, 0.0), (rt[1], -0.22, 0.0, 0.0), (rt[2], -0.35, 0.0, 0.0), (rt[3], -1.12, 0.0, 0.0), (rt[4], -0.25, 0.0, 0.0)],
            "FootL": [(rt[0], -0.20, 0.0, 0.0), (rt[2], 0.45, 0.0, 0.0), (rt[4], -0.20, 0.0, 0.0)],
            "ThighR": [(rt[0], -0.62, 0.0, 0.0), (rt[1], 0.24, 0.0, 0.0), (rt[2], 0.78, 0.0, 0.0), (rt[3], 0.05, 0.0, 0.0), (rt[4], -0.62, 0.0, 0.0)],
            "ShinR": [(rt[0], -0.35, 0.0, 0.0), (rt[1], -1.12, 0.0, 0.0), (rt[2], -0.25, 0.0, 0.0), (rt[3], -0.22, 0.0, 0.0), (rt[4], -0.35, 0.0, 0.0)],
            "FootR": [(rt[0], 0.45, 0.0, 0.0), (rt[2], -0.20, 0.0, 0.0), (rt[4], 0.45, 0.0, 0.0)],
            "ShoulderR": [(rt[0], -0.28, -0.18, 0.34), (rt[2], -0.12, -0.18, 0.34), (rt[4], -0.28, -0.18, 0.34)],
            "ForearmR": [(rt[0], 0.72, 0.0, 0.0), (rt[2], 0.82, 0.0, 0.0), (rt[4], 0.72, 0.0, 0.0)],
            "Weapon": [(rt[0], 0.88, 0.12, -0.24), (rt[2], 0.80, 0.12, -0.20), (rt[4], 0.88, 0.12, -0.24)],
            "ShoulderL": [(rt[0], -0.52, 0.0, -0.18), (rt[2], 0.65, 0.0, -0.18), (rt[4], -0.52, 0.0, -0.18)],
            "ForearmL": [(rt[0], 0.82, 0.0, 0.0), (rt[2], 0.95, 0.0, 0.0), (rt[4], 0.82, 0.0, 0.0)],
            "Cape1": [(rt[0], 0.56, 0.0, 0.06), (rt[1], 0.66, 0.0, 0.0), (rt[2], 0.56, 0.0, -0.06), (rt[3], 0.66, 0.0, 0.0), (rt[4], 0.56, 0.0, 0.06)],
            "Cape2": [(rt[0], 0.34, 0.0, -0.08), (rt[2], 0.42, 0.0, 0.08), (rt[4], 0.34, 0.0, -0.08)],
            "AccL1": [(rt[0], 0.32, 0.0, 0.05), (rt[2], 0.42, 0.0, -0.05), (rt[4], 0.32, 0.0, 0.05)],
            "AccL2": [(rt[0], 0.25, 0.0, -0.05), (rt[2], 0.35, 0.0, 0.05), (rt[4], 0.25, 0.0, -0.05)],
            "AccR1": [(rt[0], 0.32, 0.0, -0.05), (rt[2], 0.42, 0.0, 0.05), (rt[4], 0.32, 0.0, -0.05)],
            "AccR2": [(rt[0], 0.25, 0.0, 0.05), (rt[2], 0.35, 0.0, -0.05), (rt[4], 0.25, 0.0, 0.05)],
        },
        pos_tracks={
            "Hips": [
                (rt[0], 0.0, hip_y - 0.065, 0.0),
                (rt[1], 0.0, hip_y + 0.025, 0.0),
                (rt[2], 0.0, hip_y - 0.065, 0.0),
                (rt[3], 0.0, hip_y + 0.025, 0.0),
                (rt[4], 0.0, hip_y - 0.065, 0.0),
            ],
        },
    ))

    # 4. ATTACK1 (横江斩: High-right windup -> explosive diagonal cleave to low-left!)
    clips.append(clip(
        "Attack1", 0.46,
        rot_tracks={
            "Hips": [(0.0, 0.0, -0.18, 0.0), (0.12, 0.0, -0.52, 0.0), (0.25, 0.0, 0.48, 0.0), (0.36, 0.0, 0.56, 0.0), (0.46, 0.0, 0.22, 0.0)],
            "Spine": [(0.0, -0.05, -0.08, 0.0), (0.12, 0.06, -0.35, 0.0), (0.25, -0.18, 0.42, 0.0), (0.46, -0.08, 0.12, 0.0)],
            "Chest": [(0.0, 0.0, -0.06, 0.0), (0.12, 0.08, -0.38, -0.08), (0.25, -0.16, 0.48, 0.08), (0.46, -0.04, 0.14, 0.0)],
            "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.12, 0.72, -0.55, 0.92), (0.25, 0.45, 0.65, 0.25), (0.36, 0.35, 0.75, 0.15), (0.46, 0.28, 0.32, 0.22)],
            "ForearmR": [(0.0, 0.62, 0.0, -0.14), (0.12, 0.95, 0.0, -0.25), (0.25, 0.24, 0.0, 0.0), (0.46, 0.48, 0.0, -0.08)],
            "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.12, -0.35, -0.35, -0.82), (0.25, -1.32, 0.25, 0.88), (0.36, -1.18, 0.35, 1.15), (0.46, -0.85, 0.18, 0.78)],
            "ShoulderL": [(0.0, 0.52, 0.28, 0.24), (0.12, 0.65, -0.22, -0.35), (0.25, 0.25, 0.45, -0.45), (0.46, 0.40, 0.22, 0.10)],
            "ForearmL": [(0.0, 0.68, 0.0, 0.28), (0.12, 0.85, 0.0, 0.15), (0.25, 0.45, 0.0, 0.0), (0.46, 0.58, 0.0, 0.15)],
            "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.22, 0.52, 0.0, -0.08), (0.46, 0.32, 0.0, -0.05)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.22, -0.56, 0.0, 0.0), (0.46, -0.36, 0.0, 0.0)],
            "ThighR": [(0.0, -0.12, 0.0, 0.0), (0.22, -0.38, 0.0, 0.08), (0.46, -0.22, 0.0, 0.05)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.14, 0.25, 0.35, 0.15), (0.28, 0.55, -0.42, -0.22), (0.46, 0.24, -0.12, 0.0)],
            "AccL1": [(0.0, 0.05, 0.0, 0.0), (0.26, 0.38, -0.32, -0.18), (0.46, 0.12, 0.0, 0.0)],
            "AccR1": [(0.0, 0.05, 0.0, 0.0), (0.26, 0.38, -0.32, 0.18), (0.46, 0.12, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.03, 0.0), (0.24, 0.0, hip_y - 0.11, -0.08), (0.46, 0.0, hip_y - 0.06, -0.04)],
        },
    ))

    # 5. ATTACK2 (回风斩: Low-left coil -> rising reverse cross-slash to high-right!)
    clips.append(clip(
        "Attack2", 0.48,
        rot_tracks={
            "Hips": [(0.0, 0.0, 0.42, 0.0), (0.11, 0.0, 0.58, 0.0), (0.26, 0.0, -0.56, 0.0), (0.48, 0.0, -0.22, 0.0)],
            "Spine": [(0.0, -0.10, 0.25, 0.0), (0.11, -0.16, 0.42, 0.0), (0.26, -0.06, -0.46, 0.0), (0.48, -0.05, -0.15, 0.0)],
            "Chest": [(0.0, -0.06, 0.28, 0.0), (0.11, -0.14, 0.48, 0.08), (0.26, 0.08, -0.52, -0.10), (0.48, -0.02, -0.18, 0.0)],
            "ShoulderR": [(0.0, 0.32, 0.55, 0.18), (0.11, 0.25, 0.78, 0.10), (0.26, 0.86, -0.58, 0.88), (0.38, 0.74, -0.62, 0.78), (0.48, 0.35, -0.22, 0.32)],
            "ForearmR": [(0.0, 0.45, 0.0, 0.0), (0.11, 0.68, 0.0, 0.15), (0.26, 0.22, 0.0, -0.18), (0.48, 0.54, 0.0, -0.12)],
            "Weapon": [(0.0, -0.95, 0.25, 0.95), (0.11, -1.15, 0.38, 1.22), (0.26, -1.28, -0.32, -0.92), (0.38, -0.88, -0.28, -1.05), (0.48, -0.62, 0.0, 0.32)],
            "ShoulderL": [(0.0, 0.38, 0.22, 0.10), (0.26, 0.42, -0.35, -0.55), (0.48, 0.48, 0.18, 0.18)],
            "ThighR": [(0.0, -0.18, 0.0, 0.0), (0.24, 0.48, 0.0, 0.06), (0.48, 0.14, 0.0, 0.04)],
            "ShinR": [(0.0, -0.20, 0.0, 0.0), (0.24, -0.52, 0.0, 0.0), (0.48, -0.24, 0.0, 0.0)],
            "ThighL": [(0.0, 0.28, 0.0, 0.0), (0.24, -0.34, 0.0, -0.06), (0.48, -0.10, 0.0, -0.04)],
            "Cape1": [(0.0, 0.22, -0.15, 0.0), (0.26, 0.58, 0.45, 0.25), (0.48, 0.22, 0.10, 0.0)],
            "AccL1": [(0.0, 0.10, 0.0, 0.0), (0.26, 0.36, 0.34, 0.18), (0.48, 0.10, 0.0, 0.0)],
            "AccR1": [(0.0, 0.10, 0.0, 0.0), (0.26, 0.36, 0.34, -0.18), (0.48, 0.10, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.07, 0.0), (0.25, 0.0, hip_y - 0.09, -0.09), (0.48, 0.0, hip_y - 0.04, -0.03)],
        },
    ))

    # 6. ATTACK3 (青龙摆尾: 360° Full-rotation sweeping crescent finisher!)
    clips.append(clip(
        "Attack3", 0.58,
        rot_tracks={
            "Hips": [
                (0.0, 0.0, -0.35, 0.0),
                (0.14, 0.0, 1.45, 0.0),
                (0.29, 0.0, 3.14, 0.0),
                (0.44, 0.0, 4.95, 0.0),
                (0.58, 0.0, 6.10, 0.0),
            ],
            "Spine": [(0.0, -0.08, -0.20, 0.0), (0.29, -0.22, 0.25, 0.0), (0.58, -0.06, -0.10, 0.0)],
            "ShoulderR": [(0.0, 0.35, -0.35, 0.55), (0.22, 0.15, 0.15, 1.18), (0.44, 0.20, 0.25, 1.05), (0.58, 0.24, -0.15, 0.32)],
            "ForearmR": [(0.0, 0.55, 0.0, 0.0), (0.22, 0.12, 0.0, 0.0), (0.44, 0.18, 0.0, 0.0), (0.58, 0.58, 0.0, -0.12)],
            "Weapon": [(0.0, -0.75, 0.0, -0.45), (0.20, -1.42, 0.0, -0.15), (0.44, -1.38, 0.0, 0.25), (0.58, -0.62, 0.08, 0.44)],
            "ShoulderL": [(0.0, 0.45, 0.2, 0.1), (0.28, 0.15, -0.2, -0.95), (0.58, 0.50, 0.25, 0.22)],
            "ThighL": [(0.0, 0.22, 0.0, -0.08), (0.29, 0.42, 0.0, -0.14), (0.58, 0.18, 0.0, -0.05)],
            "ShinL": [(0.0, -0.30, 0.0, 0.0), (0.29, -0.52, 0.0, 0.0), (0.58, -0.25, 0.0, 0.0)],
            "ThighR": [(0.0, -0.16, 0.0, 0.08), (0.29, -0.28, 0.0, 0.14), (0.58, -0.12, 0.0, 0.05)],
            "Cape1": [(0.0, 0.20, 0.0, 0.0), (0.28, 0.88, -0.30, 0.0), (0.58, 0.24, 0.0, 0.0)],
            "Cape2": [(0.0, 0.15, 0.0, 0.0), (0.28, 0.52, -0.25, 0.0), (0.58, 0.16, 0.0, 0.0)],
            "AccL1": [(0.0, 0.10, 0.0, 0.0), (0.28, 0.65, -0.28, 0.0), (0.58, 0.12, 0.0, 0.0)],
            "AccR1": [(0.0, 0.10, 0.0, 0.0), (0.28, 0.65, -0.28, 0.0), (0.58, 0.12, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.05, 0.0), (0.26, 0.0, hip_y - 0.13, -0.06), (0.58, 0.0, hip_y - 0.03, 0.0)],
        },
    ))

    # 7. HEAVY (春秋破军斩: Two-handed skyward raise & hop -> crushing vertical earth-splitter!)
    clips.append(clip(
        "Heavy", 0.84,
        rot_tracks={
            "Hips": [(0.0, 0.0, -0.18, 0.0), (0.24, 0.08, -0.24, 0.0), (0.42, -0.16, 0.12, 0.0), (0.62, -0.18, 0.14, 0.0), (0.84, 0.0, -0.16, 0.0)],
            "Spine": [(0.0, -0.04, 0.0, 0.0), (0.24, 0.24, -0.12, 0.0), (0.42, -0.36, 0.08, 0.0), (0.62, -0.32, 0.08, 0.0), (0.84, -0.05, 0.0, 0.0)],
            "Chest": [(0.0, -0.02, 0.0, 0.0), (0.24, 0.26, -0.14, 0.0), (0.42, -0.32, 0.12, 0.0), (0.62, -0.28, 0.10, 0.0), (0.84, -0.03, 0.0, 0.0)],
            "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.24, 2.38, -0.12, 0.22), (0.42, 0.52, 0.08, 0.14), (0.62, 0.45, 0.08, 0.14), (0.84, 0.22, -0.15, 0.26)],
            "ForearmR": [(0.0, 0.62, 0.0, -0.14), (0.24, 0.52, 0.0, -0.18), (0.42, 0.18, 0.0, 0.0), (0.62, 0.22, 0.0, 0.0), (0.84, 0.60, 0.0, -0.14)],
            "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.24, 0.35, 0.0, 0.12), (0.42, -1.52, 0.0, 0.06), (0.62, -1.48, 0.0, 0.06), (0.84, -0.58, 0.08, 0.46)],
            "ShoulderL": [(0.0, 0.52, 0.28, 0.24), (0.24, 2.28, 0.18, 0.25), (0.42, 0.58, 0.25, 0.22), (0.62, 0.52, 0.25, 0.22), (0.84, 0.52, 0.28, 0.24)],
            "ForearmL": [(0.0, 0.68, 0.0, 0.28), (0.24, 0.54, 0.0, 0.22), (0.42, 0.25, 0.0, 0.18), (0.84, 0.68, 0.0, 0.28)],
            "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.24, 0.35, 0.0, 0.0), (0.42, 0.72, 0.0, -0.06), (0.62, 0.68, 0.0, -0.06), (0.84, 0.16, 0.0, 0.0)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.24, -0.48, 0.0, 0.0), (0.42, -0.82, 0.0, 0.0), (0.62, -0.76, 0.0, 0.0), (0.84, -0.24, 0.0, 0.0)],
            "ThighR": [(0.0, -0.12, 0.0, 0.0), (0.24, -0.22, 0.0, 0.0), (0.42, -0.48, 0.0, 0.06), (0.62, -0.44, 0.0, 0.06), (0.84, -0.12, 0.0, 0.0)],
            "ShinR": [(0.0, -0.14, 0.0, 0.0), (0.42, -0.32, 0.0, 0.0), (0.84, -0.14, 0.0, 0.0)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.24, 0.18, 0.0, 0.0), (0.44, 0.85, 0.0, 0.0), (0.84, 0.14, 0.0, 0.0)],
            "AccL1": [(0.0, 0.05, 0.0, 0.0), (0.24, -0.15, 0.0, 0.0), (0.45, 0.58, 0.0, 0.0), (0.84, 0.06, 0.0, 0.0)],
            "AccR1": [(0.0, 0.05, 0.0, 0.0), (0.24, -0.15, 0.0, 0.0), (0.45, 0.58, 0.0, 0.0), (0.84, 0.06, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [
                (0.0, 0.0, hip_y - 0.03, 0.0),
                (0.24, 0.0, hip_y + 0.16, 0.04),
                (0.42, 0.0, hip_y - 0.19, -0.14),
                (0.62, 0.0, hip_y - 0.18, -0.14),
                (0.84, 0.0, hip_y - 0.03, 0.0),
            ],
        },
    ))

    # 8. SKILL (青龙偃月 · 千军辟易: Double 720° hurricane sweep + final dragon sky-cleave!)
    clips.append(clip(
        "Skill", 1.08,
        rot_tracks={
            "Hips": [
                (0.0, 0.0, -0.5, 0.0),
                (0.20, 0.0, 2.1, 0.0),
                (0.40, 0.0, 4.7, 0.0),
                (0.60, 0.0, 7.3, 0.0),
                (0.80, 0.0, 10.2, 0.0),
                (0.94, 0.0, 12.3, 0.0),
                (1.08, 0.0, 12.4, 0.0),
            ],
            "Spine": [(0.0, 0.12, -0.25, 0.0), (0.20, -0.22, 0.2, 0.0), (0.78, -0.24, 0.2, 0.0), (0.94, 0.12, -0.15, 0.0), (1.08, -0.04, -0.06, 0.0)],
            "ShoulderR": [(0.0, 1.2, -0.4, 0.6), (0.18, 0.15, 0.2, 1.32), (0.78, 0.15, 0.2, 1.32), (0.92, 1.45, -0.3, 0.72), (1.08, 0.28, -0.15, 0.30)],
            "ForearmR": [(0.0, 0.65, 0.0, 0.0), (0.18, 0.08, 0.0, 0.0), (0.78, 0.08, 0.0, 0.0), (0.92, 0.32, 0.0, 0.0), (1.08, 0.62, 0.0, -0.14)],
            "Weapon": [(0.0, -0.3, 0.0, -0.5), (0.18, -1.48, 0.0, 0.0), (0.78, -1.48, 0.0, 0.0), (0.92, -0.45, -0.2, -0.35), (1.08, -0.58, 0.08, 0.46)],
            "ShoulderL": [(0.0, 0.8, 0.3, 0.2), (0.20, 0.15, -0.3, -1.15), (0.78, 0.15, -0.3, -1.15), (1.08, 0.52, 0.28, 0.24)],
            "ThighL": [(0.0, 0.28, 0.0, -0.10), (0.50, 0.48, 0.0, -0.18), (0.92, 0.35, 0.0, -0.10), (1.08, 0.16, 0.0, -0.05)],
            "ShinL": [(0.0, -0.38, 0.0, 0.0), (0.50, -0.62, 0.0, 0.0), (1.08, -0.24, 0.0, 0.0)],
            "ThighR": [(0.0, -0.22, 0.0, 0.10), (0.50, -0.35, 0.0, 0.18), (1.08, -0.12, 0.0, 0.05)],
            "Cape1": [(0.0, 0.25, 0.0, 0.0), (0.22, 1.05, -0.35, 0.0), (0.82, 1.08, -0.35, 0.0), (1.08, 0.22, 0.0, 0.0)],
            "Cape2": [(0.0, 0.18, 0.0, 0.0), (0.22, 0.62, -0.25, 0.0), (0.82, 0.62, -0.25, 0.0), (1.08, 0.16, 0.0, 0.0)],
            "AccL1": [(0.0, 0.15, 0.0, 0.0), (0.25, 0.82, -0.30, 0.0), (0.82, 0.82, -0.30, 0.0), (1.08, 0.12, 0.0, 0.0)],
            "AccR1": [(0.0, 0.15, 0.0, 0.0), (0.25, 0.82, -0.30, 0.0), (0.82, 0.82, -0.30, 0.0), (1.08, 0.12, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [
                (0.0, 0.0, hip_y - 0.08, 0.0),
                (0.50, 0.0, hip_y - 0.14, 0.0),
                (0.88, 0.0, hip_y + 0.18, -0.06),
                (1.08, 0.0, hip_y - 0.03, 0.0),
            ],
        },
    ))

    # 9. PARRY (横刀格挡: Crisp two-handed horizontal/diagonal blade block across chest!)
    clips.append(clip(
        "Parry", 0.36,
        rot_tracks={
            "Hips": [(0.0, 0.0, -0.18, 0.0), (0.07, 0.04, -0.32, 0.0), (0.24, 0.04, -0.30, 0.0), (0.36, 0.0, -0.18, 0.0)],
            "Spine": [(0.0, -0.04, 0.0, 0.0), (0.07, -0.12, 0.18, 0.0), (0.24, -0.10, 0.16, 0.0), (0.36, -0.04, 0.0, 0.0)],
            "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.07, 0.92, 0.25, 0.48), (0.24, 0.88, 0.22, 0.45), (0.36, 0.22, -0.15, 0.26)],
            "ForearmR": [(0.0, 0.62, 0.0, -0.14), (0.07, 0.95, 0.0, -0.35), (0.24, 0.92, 0.0, -0.32), (0.36, 0.62, 0.0, -0.14)],
            "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.07, -0.22, 0.25, 1.18), (0.24, -0.24, 0.25, 1.15), (0.36, -0.58, 0.08, 0.46)],
            "ShoulderL": [(0.0, 0.52, 0.28, 0.24), (0.07, 1.05, 0.32, 0.18), (0.24, 1.02, 0.30, 0.18), (0.36, 0.52, 0.28, 0.24)],
            "ForearmL": [(0.0, 0.68, 0.0, 0.28), (0.07, 0.88, 0.0, 0.35), (0.24, 0.85, 0.0, 0.35), (0.36, 0.68, 0.0, 0.28)],
            "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.08, 0.42, 0.0, -0.08), (0.24, 0.40, 0.0, -0.08), (0.36, 0.16, 0.0, 0.0)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.08, -0.52, 0.0, 0.0), (0.24, -0.50, 0.0, 0.0), (0.36, -0.24, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.03, 0.0), (0.08, 0.0, hip_y - 0.12, 0.03), (0.24, 0.0, hip_y - 0.11, 0.03), (0.36, 0.0, hip_y - 0.03, 0.0)],
        },
    ))

    # 10. DODGE (踏步闪避: Low athletic combat dash evade with trailing cape & polearm!)
    clips.append(clip(
        "Dodge", 0.46,
        rot_tracks={
            "Hips": [(0.0, 0.0, -0.18, 0.0), (0.14, -0.28, 0.22, -0.16), (0.32, -0.22, 0.14, -0.10), (0.46, 0.0, -0.18, 0.0)],
            "Spine": [(0.0, -0.04, 0.0, 0.0), (0.14, -0.36, -0.15, 0.0), (0.32, -0.28, -0.10, 0.0), (0.46, -0.04, 0.0, 0.0)],
            "Head": [(0.0, 0.0, 0.2, 0.0), (0.16, 0.42, 0.0, 0.0), (0.46, 0.0, 0.2, 0.0)],
            "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.14, 0.88, 0.0, -0.10), (0.32, 0.62, 0.0, -0.06), (0.46, 0.16, 0.0, 0.0)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.14, -1.05, 0.0, 0.0), (0.32, -0.78, 0.0, 0.0), (0.46, -0.24, 0.0, 0.0)],
            "ThighR": [(0.0, -0.12, 0.0, 0.0), (0.14, -0.45, 0.0, 0.10), (0.32, -0.25, 0.0, 0.06), (0.46, -0.12, 0.0, 0.0)],
            "ShinR": [(0.0, -0.14, 0.0, 0.0), (0.14, -0.68, 0.0, 0.0), (0.46, -0.14, 0.0, 0.0)],
            "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.16, -0.45, -0.25, 0.52), (0.46, 0.22, -0.15, 0.26)],
            "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.16, 0.95, 0.0, -0.35), (0.46, -0.58, 0.08, 0.46)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.18, 0.95, 0.0, 0.18), (0.46, 0.16, 0.0, 0.0)],
            "AccL1": [(0.0, 0.05, 0.0, 0.0), (0.18, 0.62, 0.0, 0.0), (0.46, 0.08, 0.0, 0.0)],
            "AccR1": [(0.0, 0.05, 0.0, 0.0), (0.18, 0.62, 0.0, 0.0), (0.46, 0.08, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.03, 0.0), (0.15, 0.0, hip_y - 0.28, -0.05), (0.32, 0.0, hip_y - 0.22, -0.03), (0.46, 0.0, hip_y - 0.03, 0.0)],
        },
    ))

    # 11. HIT (受击硬直: Sharp impact recoil & knee buckle)
    clips.append(clip(
        "Hit", 0.36,
        rot_tracks={
            "Hips": [(0.0, 0.0, 0.0, 0.0), (0.08, 0.16, 0.24, 0.08), (0.22, 0.10, 0.16, 0.04), (0.36, 0.0, -0.14, 0.0)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.08, 0.32, 0.18, 0.10), (0.22, 0.18, 0.10, 0.05), (0.36, -0.04, 0.0, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.09, 0.38, -0.22, 0.12), (0.36, 0.0, 0.18, 0.0)],
            "ShoulderR": [(0.0, 0.22, 0.0, 0.26), (0.09, -0.25, -0.3, 0.72), (0.36, 0.22, -0.15, 0.26)],
            "ShoulderL": [(0.0, 0.4, 0.2, 0.1), (0.09, -0.2, 0.3, -0.68), (0.36, 0.50, 0.25, 0.22)],
            "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.10, 0.42, 0.0, 0.0), (0.36, 0.16, 0.0, 0.0)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.10, -0.62, 0.0, 0.0), (0.36, -0.24, 0.0, 0.0)],
            "ThighR": [(0.0, -0.12, 0.0, 0.0), (0.10, 0.18, 0.0, 0.0), (0.36, -0.12, 0.0, 0.0)],
            "ShinR": [(0.0, -0.14, 0.0, 0.0), (0.10, -0.48, 0.0, 0.0), (0.36, -0.14, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.03, 0.0), (0.10, 0.0, hip_y - 0.14, 0.08), (0.36, 0.0, hip_y - 0.03, 0.0)],
        },
    ))

    # 12. DEATH (败亡倒地: Stagger, spin-twist, collapse to battlefield earth)
    clips.append(clip(
        "Death", 1.10,
        rot_tracks={
            "Hips": [
                (0.0, 0.0, 0.0, 0.0),
                (0.22, 0.28, 0.32, 0.12),
                (0.55, 0.95, 0.48, 0.22),
                (0.85, 1.48, 0.52, 0.18),
                (1.10, 1.50, 0.52, 0.18),
            ],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.25, 0.34, 0.15, 0.0), (0.75, 0.12, 0.08, 0.0), (1.10, 0.08, 0.08, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.30, 0.42, -0.25, 0.0), (0.85, 0.18, -0.35, 0.0), (1.10, 0.18, -0.35, 0.0)],
            "ShoulderR": [(0.0, 0.22, 0.0, 0.26), (0.35, -0.35, 0.0, 0.95), (0.85, -0.15, 0.0, 1.15), (1.10, -0.15, 0.0, 1.15)],
            "ForearmR": [(0.0, 0.60, 0.0, 0.0), (0.85, 0.22, 0.0, 0.0), (1.10, 0.22, 0.0, 0.0)],
            "Weapon": [(0.0, -0.55, 0.0, 0.4), (0.85, 0.12, 0.0, -0.25), (1.10, 0.12, 0.0, -0.25)],
            "ShoulderL": [(0.0, 0.45, 0.2, 0.1), (0.35, -0.28, 0.0, -0.88), (0.85, -0.12, 0.0, -1.08), (1.10, -0.12, 0.0, -1.08)],
            "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.40, 0.62, 0.0, -0.12), (0.85, 0.15, 0.0, -0.15), (1.10, 0.15, 0.0, -0.15)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.40, -0.88, 0.0, 0.0), (0.85, -0.22, 0.0, 0.0), (1.10, -0.22, 0.0, 0.0)],
            "ThighR": [(0.0, -0.12, 0.0, 0.0), (0.40, 0.35, 0.0, 0.12), (0.85, 0.05, 0.0, 0.18), (1.10, 0.05, 0.0, 0.18)],
            "ShinR": [(0.0, -0.14, 0.0, 0.0), (0.40, -0.65, 0.0, 0.0), (0.85, -0.15, 0.0, 0.0), (1.10, -0.15, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [
                (0.0, 0.0, hip_y - 0.03, 0.0),
                (0.28, 0.0, hip_y - 0.22, 0.14),
                (0.62, 0.0, 0.42, 0.38),
                (0.85, 0.0, 0.15, 0.52),
                (1.10, 0.0, 0.15, 0.52),
            ],
        },
    ))

    # 13. THRUST (飞将突刺 / 长矛突刺: Coiled rear draw -> explosive forward spear lunge!)
    clips.append(clip(
        "Thrust", 0.68,
        rot_tracks={
            "Hips": [(0.0, 0.0, -0.18, 0.0), (0.34, 0.06, -0.68, 0.0), (0.50, -0.14, 0.42, 0.0), (0.68, 0.0, -0.18, 0.0)],
            "Spine": [(0.0, -0.04, 0.0, 0.0), (0.34, 0.08, -0.35, 0.0), (0.50, -0.26, 0.32, 0.0), (0.68, -0.04, 0.0, 0.0)],
            "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.34, -0.62, -0.25, 0.42), (0.50, 1.38, 0.15, 0.08), (0.68, 0.22, -0.15, 0.26)],
            "ForearmR": [(0.0, 0.62, 0.0, -0.14), (0.34, 1.15, 0.0, 0.0), (0.50, 0.06, 0.0, 0.0), (0.68, 0.62, 0.0, -0.14)],
            "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.34, -0.95, 0.0, 0.08), (0.50, -2.72, 0.0, -0.05), (0.68, -0.58, 0.08, 0.46)],
            "ShoulderL": [(0.0, 0.52, 0.28, 0.24), (0.34, 0.72, 0.42, 0.15), (0.50, -0.35, -0.2, -0.45), (0.68, 0.52, 0.28, 0.24)],
            "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.34, -0.15, 0.0, 0.0), (0.50, 0.78, 0.0, -0.06), (0.68, 0.16, 0.0, 0.0)],
            "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.50, -0.85, 0.0, 0.0), (0.68, -0.24, 0.0, 0.0)],
            "ThighR": [(0.0, -0.12, 0.0, 0.0), (0.34, 0.32, 0.0, 0.0), (0.50, -0.52, 0.0, 0.06), (0.68, -0.12, 0.0, 0.0)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.34, 0.20, 0.25, 0.0), (0.52, 0.78, -0.2, 0.0), (0.68, 0.15, 0.0, 0.0)],
            "AccL1": [(0.0, 0.05, 0.0, 0.0), (0.52, 0.55, 0.0, 0.0), (0.68, 0.08, 0.0, 0.0)],
            "AccR1": [(0.0, 0.05, 0.0, 0.0), (0.52, 0.55, 0.0, 0.0), (0.68, 0.08, 0.0, 0.0)],
        },
        pos_tracks={
            "Hips": [(0.0, 0.0, hip_y - 0.03, 0.0), (0.34, 0.0, hip_y - 0.10, 0.08), (0.50, 0.0, hip_y - 0.18, -0.16), (0.68, 0.0, hip_y - 0.03, 0.0)],
        },
    ))

    # 14. CLEAVE & SHOCKWAVE & ROAR (For Boss Lu Bu & Elites)
    if boss or not hero:
        clips.append(clip(
            "Cleave", 0.82,
            rot_tracks={
                "Hips": [(0.0, 0.0, -0.18, 0.0), (0.44, 0.0, -0.88, 0.0), (0.62, 0.0, 0.85, 0.0), (0.82, 0.0, -0.18, 0.0)],
                "Spine": [(0.0, -0.04, 0.0, 0.0), (0.44, 0.10, -0.45, 0.0), (0.62, -0.22, 0.52, 0.0), (0.82, -0.04, 0.0, 0.0)],
                "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.44, 0.35, -0.72, 1.12), (0.62, 0.35, 0.82, 0.35), (0.82, 0.22, -0.15, 0.26)],
                "ForearmR": [(0.0, 0.62, 0.0, 0.0), (0.44, 0.82, 0.0, 0.0), (0.62, 0.16, 0.0, 0.0), (0.82, 0.62, 0.0, -0.14)],
                "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.44, -0.65, -0.45, -1.05), (0.62, -1.42, 0.35, 1.12), (0.82, -0.58, 0.08, 0.46)],
                "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.44, 0.32, 0.45, 0.0), (0.64, 0.88, -0.55, 0.0), (0.82, 0.16, 0.0, 0.0)],
                "AccL1": [(0.0, 0.05, 0.0, 0.0), (0.64, 0.62, -0.42, 0.0), (0.82, 0.08, 0.0, 0.0)],
                "AccR1": [(0.0, 0.05, 0.0, 0.0), (0.64, 0.62, -0.42, 0.0), (0.82, 0.08, 0.0, 0.0)],
            },
            pos_tracks={
                "Hips": [(0.0, 0.0, hip_y - 0.03, 0.0), (0.44, 0.0, hip_y - 0.12, 0.04), (0.62, 0.0, hip_y - 0.16, -0.10), (0.82, 0.0, hip_y - 0.03, 0.0)],
            },
        ))
        clips.append(clip(
            "Shockwave", 1.10,
            rot_tracks={
                "Hips": [(0.0, 0.0, -0.18, 0.0), (0.56, 0.14, 0.0, 0.0), (0.82, -0.24, 0.0, 0.0), (0.96, -0.22, 0.0, 0.0), (1.10, 0.0, -0.18, 0.0)],
                "Spine": [(0.0, -0.04, 0.0, 0.0), (0.56, 0.32, 0.0, 0.0), (0.82, -0.44, 0.0, 0.0), (1.10, -0.04, 0.0, 0.0)],
                "ShoulderR": [(0.0, 0.22, -0.15, 0.26), (0.56, 2.55, 0.0, 0.32), (0.82, 0.45, 0.0, 0.18), (1.10, 0.22, -0.15, 0.26)],
                "ShoulderL": [(0.0, 0.52, 0.28, 0.24), (0.56, 2.48, 0.0, -0.32), (0.82, 0.55, 0.25, 0.20), (1.10, 0.52, 0.28, 0.24)],
                "Weapon": [(0.0, -0.58, 0.08, 0.46), (0.56, 0.45, 0.0, 0.15), (0.82, -1.56, 0.0, 0.08), (1.10, -0.58, 0.08, 0.46)],
                "ThighL": [(0.0, 0.16, 0.0, 0.0), (0.56, 0.48, 0.0, -0.10), (0.82, 0.88, 0.0, -0.12), (1.10, 0.16, 0.0, 0.0)],
                "ShinL": [(0.0, -0.24, 0.0, 0.0), (0.56, -0.72, 0.0, 0.0), (0.82, -1.02, 0.0, 0.0), (1.10, -0.24, 0.0, 0.0)],
                "ThighR": [(0.0, -0.12, 0.0, 0.0), (0.56, 0.38, 0.0, 0.10), (0.82, -0.45, 0.0, 0.12), (1.10, -0.12, 0.0, 0.0)],
                "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.56, 0.35, 0.0, 0.0), (0.84, 1.05, 0.0, 0.0), (1.10, 0.16, 0.0, 0.0)],
                "AccL1": [(0.0, 0.05, 0.0, 0.0), (0.56, -0.25, 0.0, -0.15), (0.84, 0.78, 0.0, 0.15), (1.10, 0.08, 0.0, 0.0)],
                "AccR1": [(0.0, 0.05, 0.0, 0.0), (0.56, -0.25, 0.0, 0.15), (0.84, 0.78, 0.0, -0.15), (1.10, 0.08, 0.0, 0.0)],
            },
            pos_tracks={
                "Hips": [
                    (0.0, 0.0, hip_y - 0.03, 0.0),
                    (0.24, 0.0, hip_y - 0.18, 0.0),
                    (0.56, 0.0, hip_y + 0.52, 0.0),
                    (0.82, 0.0, hip_y - 0.26, -0.08),
                    (0.96, 0.0, hip_y - 0.24, -0.08),
                    (1.10, 0.0, hip_y - 0.03, 0.0),
                ],
            },
        ))
        clips.append(clip(
            "Roar", 0.95,
            rot_tracks={
                "Spine": [(0.0, -0.04, 0.0, 0.0), (0.28, 0.34, 0.0, 0.0), (0.72, 0.36, 0.0, 0.0), (0.95, -0.04, 0.0, 0.0)],
                "Head": [(0.0, 0.0, 0.0, 0.0), (0.28, 0.38, -0.15, 0.0), (0.52, 0.40, 0.15, 0.0), (0.72, 0.38, 0.0, 0.0), (0.95, 0.0, 0.2, 0.0)],
                "ShoulderR": [(0.0, 0.22, 0.0, 0.26), (0.28, 0.45, -0.4, 1.25), (0.72, 0.48, -0.4, 1.28), (0.95, 0.22, -0.15, 0.26)],
                "ShoulderL": [(0.0, 0.52, 0.28, 0.24), (0.28, 0.45, 0.4, -1.25), (0.72, 0.48, 0.4, -1.28), (0.95, 0.52, 0.28, 0.24)],
                "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.35, 0.85, 0.15, 0.0), (0.72, 0.92, -0.15, 0.0), (0.95, 0.16, 0.0, 0.0)],
                "AccL1": [(0.0, 0.05, 0.0, 0.0), (0.35, 0.65, 0.0, -0.25), (0.72, 0.72, 0.0, -0.28), (0.95, 0.08, 0.0, 0.0)],
                "AccR1": [(0.0, 0.05, 0.0, 0.0), (0.35, 0.65, 0.0, 0.25), (0.72, 0.72, 0.0, 0.28), (0.95, 0.08, 0.0, 0.0)],
            },
            pos_tracks={
                "Hips": [(0.0, 0.0, hip_y - 0.03, 0.0), (0.28, 0.0, hip_y - 0.14, 0.0), (0.72, 0.0, hip_y - 0.12, 0.0), (0.95, 0.0, hip_y - 0.03, 0.0)],
            },
        ))

    return clips


# ---------------------------------------------------------------------------
# Binary glTF 2.0 (.glb) Serializer
# ---------------------------------------------------------------------------
def pack_glb(kind: str, albedo_png: bytes, mr_png: bytes, normal_png: bytes) -> tuple[bytes, dict]:
    wp, parents, scale = make_skeleton(kind)
    mb = build_character_mesh(kind, wp, scale)
    clips = build_animations(kind, wp)

    bin_blob = bytearray()
    buffer_views = []
    accessors = []

    def align4():
        while len(bin_blob) % 4 != 0:
            bin_blob.append(0)

    def add_view(raw_bytes: bytes, target: int | None = None) -> int:
        align4()
        offset = len(bin_blob)
        bin_blob.extend(raw_bytes)
        view = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw_bytes)}
        if target is not None:
            view["target"] = target
        idx = len(buffer_views)
        buffer_views.append(view)
        return idx

    def add_accessor(view_idx: int, comp_type: int, count: int, acc_type: str, mins=None, maxs=None) -> int:
        acc = {
            "bufferView": view_idx,
            "componentType": comp_type,
            "count": count,
            "type": acc_type,
        }
        if mins is not None:
            acc["min"] = mins
        if maxs is not None:
            acc["max"] = maxs
        idx = len(accessors)
        accessors.append(acc)
        return idx

    # Geometry buffers
    v_count = len(mb.positions)
    pos_bytes = bytearray()
    min_p = [1e9, 1e9, 1e9]
    max_p = [-1e9, -1e9, -1e9]
    for p in mb.positions:
        pos_bytes.extend(struct.pack("<3f", *p))
        for k in range(3):
            if p[k] < min_p[k]:
                min_p[k] = p[k]
            if p[k] > max_p[k]:
                max_p[k] = p[k]
    nrm_bytes = b"".join(struct.pack("<3f", *n) for n in mb.normals)
    uv_bytes = b"".join(struct.pack("<2f", *uv) for uv in mb.uvs)
    jnt_bytes = b"".join(struct.pack("<4B", *j) for j in mb.joints)
    wgt_bytes = b"".join(struct.pack("<4f", *w) for w in mb.weights)
    use_u32 = v_count > 65535
    idx_bytes = b"".join(struct.pack("<I" if use_u32 else "<H", ix) for ix in mb.indices)

    acc_pos = add_accessor(add_view(bytes(pos_bytes), 34962), 5126, v_count, "VEC3", [round(x, 5) for x in min_p], [round(x, 5) for x in max_p])
    acc_nrm = add_accessor(add_view(nrm_bytes, 34962), 5126, v_count, "VEC3")
    acc_uv = add_accessor(add_view(uv_bytes, 34962), 5126, v_count, "VEC2")
    acc_jnt = add_accessor(add_view(jnt_bytes, 34962), 5121, v_count, "VEC4")
    acc_wgt = add_accessor(add_view(wgt_bytes, 34962), 5126, v_count, "VEC4")
    acc_idx = add_accessor(add_view(idx_bytes, 34963), 5125 if use_u32 else 5123, len(mb.indices), "SCALAR")

    # Inverse Bind Matrices (26 column-major 4x4 matrices; bind rotations are identity!)
    ibm_bytes = bytearray()
    for jname in JOINT_NAMES:
        wx, wy, wz = wp[jname]
        ibm_bytes.extend(struct.pack(
            "<16f",
            1.0, 0.0, 0.0, 0.0,
            0.0, 1.0, 0.0, 0.0,
            0.0, 0.0, 1.0, 0.0,
            -wx, -wy, -wz, 1.0,
        ))
    acc_ibm = add_accessor(add_view(bytes(ibm_bytes)), 5126, len(JOINT_NAMES), "MAT4")

    # Embedded PNG textures
    bv_albedo = add_view(albedo_png)
    bv_mr = add_view(mr_png)
    bv_normal = add_view(normal_png)

    # Nodes:
    #   0: CharacterRoot (children: [1 (Root joint), 27 (SkinnedMesh node)])
    #   1..26: Joint nodes (JOINT_NAMES[0..25])
    #   27: SkinnedMesh node
    joint_node_offset = 1
    mesh_node_idx = joint_node_offset + len(JOINT_NAMES)

    children_map: dict[str, list[int]] = {name: [] for name in JOINT_NAMES}
    for name, parent in parents.items():
        if parent is not None:
            children_map[parent].append(joint_node_offset + J[name])

    nodes = [
        {
            "name": f"Hulao_{kind}_Root",
            "children": [joint_node_offset + J["Root"], mesh_node_idx],
        }
    ]
    for name in JOINT_NAMES:
        p_name = parents[name]
        wx, wy, wz = wp[name]
        if p_name is None:
            tx, ty, tz = wx, wy, wz
        else:
            px, py, pz = wp[p_name]
            tx, ty, tz = wx - px, wy - py, wz - pz
        node = {
            "name": name,
            "translation": [round(tx, 5), round(ty, 5), round(tz, 5)],
            "rotation": [0.0, 0.0, 0.0, 1.0],
        }
        if children_map[name]:
            node["children"] = children_map[name]
        nodes.append(node)

    nodes.append({
        "name": f"Hulao_{kind}_Mesh",
        "mesh": 0,
        "skin": 0,
    })

    # Animations
    gltf_animations = []
    for clip_def in clips:
        samplers = []
        channels = []

        for jname, keys in clip_def["rot"].items():
            times = [k[0] for k in keys]
            quats = [euler_xyz_to_quat(k[1], k[2], k[3]) for k in keys]
            t_bytes = b"".join(struct.pack("<f", t) for t in times)
            q_bytes = b"".join(struct.pack("<4f", *q) for q in quats)
            in_acc = add_accessor(add_view(t_bytes), 5126, len(times), "SCALAR", [round(min(times), 5)], [round(max(times), 5)])
            out_acc = add_accessor(add_view(q_bytes), 5126, len(quats), "VEC4")
            s_idx = len(samplers)
            samplers.append({"input": in_acc, "output": out_acc, "interpolation": "LINEAR"})
            channels.append({
                "sampler": s_idx,
                "target": {"node": joint_node_offset + J[jname], "path": "rotation"},
            })

        for jname, keys in clip_def["pos"].items():
            p_name = parents[jname]
            px, py, pz = wp[p_name] if p_name else (0.0, 0.0, 0.0)
            times = [k[0] for k in keys]
            vecs = [(k[1] - px, k[2] - py, k[3] - pz) for k in keys]
            t_bytes = b"".join(struct.pack("<f", t) for t in times)
            v_bytes = b"".join(struct.pack("<3f", *v) for v in vecs)
            in_acc = add_accessor(add_view(t_bytes), 5126, len(times), "SCALAR", [round(min(times), 5)], [round(max(times), 5)])
            out_acc = add_accessor(add_view(v_bytes), 5126, len(vecs), "VEC3")
            s_idx = len(samplers)
            samplers.append({"input": in_acc, "output": out_acc, "interpolation": "LINEAR"})
            channels.append({
                "sampler": s_idx,
                "target": {"node": joint_node_offset + J[jname], "path": "translation"},
            })

        gltf_animations.append({
            "name": clip_def["name"],
            "samplers": samplers,
            "channels": channels,
        })

    align4()
    gltf_json = {
        "asset": {
            "version": "2.0",
            "generator": "GameAgent Hulao Gate Character Compiler (MIT)",
            "copyright": "Copyright (c) 2026 Kwan Wai-Pang (MIT License)",
        },
        "scene": 0,
        "scenes": [{"name": f"Hulao_{kind}", "nodes": [0]}],
        "nodes": nodes,
        "skins": [{
            "name": f"Hulao_{kind}_Skin",
            "inverseBindMatrices": acc_ibm,
            "skeleton": joint_node_offset + J["Root"],
            "joints": [joint_node_offset + i for i in range(len(JOINT_NAMES))],
        }],
        "meshes": [{
            "name": f"Hulao_{kind}_Body",
            "primitives": [{
                "attributes": {
                    "POSITION": acc_pos,
                    "NORMAL": acc_nrm,
                    "TEXCOORD_0": acc_uv,
                    "JOINTS_0": acc_jnt,
                    "WEIGHTS_0": acc_wgt,
                },
                "indices": acc_idx,
                "material": 0,
                "mode": 4,
            }],
        }],
        "materials": [{
            "name": f"Hulao_{kind}_PBR",
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0},
                "metallicRoughnessTexture": {"index": 1},
                "metallicFactor": 1.0,
                "roughnessFactor": 1.0,
            },
            "normalTexture": {"index": 2, "scale": 0.85},
            "doubleSided": False,
        }],
        "textures": [
            {"sampler": 0, "source": 0},
            {"sampler": 0, "source": 1},
            {"sampler": 0, "source": 2},
        ],
        "samplers": [{
            "magFilter": 9729,   # LINEAR
            "minFilter": 9987,   # LINEAR_MIPMAP_LINEAR
            "wrapS": 33071,      # CLAMP_TO_EDGE
            "wrapT": 33071,
        }],
        "images": [
            {"name": "albedo_atlas", "mimeType": "image/png", "bufferView": bv_albedo},
            {"name": "mr_atlas", "mimeType": "image/png", "bufferView": bv_mr},
            {"name": "normal_atlas", "mimeType": "image/png", "bufferView": bv_normal},
        ],
        "animations": gltf_animations,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    json_bytes = json.dumps(gltf_json, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    glb = bytearray()
    glb.extend(struct.pack("<III", 0x46546C67, 2, total_len))
    glb.extend(struct.pack("<II", len(json_bytes), 0x4E4F534A))
    glb.extend(json_bytes)
    glb.extend(struct.pack("<II", len(bin_blob), 0x004E4942))
    glb.extend(bin_blob)

    stats = {
        "vertices": v_count,
        "triangles": len(mb.indices) // 3,
        "joints": len(JOINT_NAMES),
        "clips": [c["name"] for c in clips],
        "bytes": len(glb),
    }
    return bytes(glb), stats


def main():
    out_dir = Path(__file__).resolve().parent.parent / "assets" / "characters"
    out_dir.mkdir(parents=True, exist_ok=True)
    albedo_png, mr_png, normal_png = build_pbr_atlases(256)
    targets = {
        "hero": "guanyu.glb",
        "boss": "lubu.glb",
        "soldier": "soldier.glb",
        "elite": "elite.glb",
    }
    for kind, filename in targets.items():
        glb_bytes, stats = pack_glb(kind, albedo_png, mr_png, normal_png)
        dest = out_dir / filename
        dest.write_bytes(glb_bytes)
        print(
            f"[OK] {filename:12s} | {stats['bytes'] / 1024:6.1f} KB | "
            f"{stats['vertices']:4d} verts | {stats['triangles']:4d} tris | "
            f"{stats['joints']} joints | clips={','.join(stats['clips'])}"
        )


if __name__ == "__main__":
    main()
