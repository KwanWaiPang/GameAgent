#!/usr/bin/env python3
"""
High-Resolution Parametric 3D Sculpting, Skinning & Multi-Material glTF 2.0 (.glb) Library
for Living Chess — Ancient Chinese Military Edition (国际象棋 · 铁甲风云).

Coordinate Convention (matches Three.js & scene.js natively):
  +Y = Up (feet/hooves grounded at Y = 0.0)
  +Z = Character Forward (face, chest, toes, weapon edge face +Z)
  +X = Character's LEFT (shield / offhand / reins)
  -X = Character's RIGHT (primary weapon)
"""
from __future__ import annotations
import json
import math
import struct
from pathlib import Path

TAU = math.pi * 2.0


def v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_len(a):
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def v_norm(a):
    l = v_len(a)
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-9 else (0.0, 1.0, 0.0)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def smoothstep(e0: float, e1: float, x: float) -> float:
    if e1 == e0:
        return 0.0
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def catmull_rom_sample(pts: list[tuple[float, ...]], samples_per_seg: int = 4) -> list[tuple[float, ...]]:
    """Smooth Catmull-Rom interpolation of N-dimensional control points."""
    if len(pts) < 2:
        return list(pts)
    dim = len(pts[0])
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[i + 1]
        p3 = pts[min(n - 1, i + 2)]
        steps = samples_per_seg if i < n - 2 else samples_per_seg + 1
        for s in range(steps):
            t = s / samples_per_seg
            t2 = t * t
            t3 = t2 * t
            pt = []
            for d in range(dim):
                val = 0.5 * (
                    (2.0 * p1[d])
                    + (-p0[d] + p2[d]) * t
                    + (2.0 * p0[d] - 5.0 * p1[d] + 4.0 * p2[d] - p3[d]) * t2
                    + (-p0[d] + 3.0 * p1[d] - 3.0 * p2[d] + p3[d]) * t3
                )
                pt.append(val)
            out.append(tuple(pt))
    return out


def euler_xyz_to_quat(rx: float, ry: float, rz: float) -> tuple[float, float, float, float]:
    cx, sx = math.cos(rx * 0.5), math.sin(rx * 0.5)
    cy, sy = math.cos(ry * 0.5), math.sin(ry * 0.5)
    cz, sz = math.cos(rz * 0.5), math.sin(rz * 0.5)
    x = sx * cy * cz + cx * sy * sz
    y = cx * sy * cz - sx * cy * sz
    z = cx * cy * sz + sx * sy * cz
    w = cx * cy * cz - sx * sy * sz
    return (round(x, 6), round(y, 6), round(z, 6), round(w, 6))


# Default standalone glTF PBR fallback properties (used in external viewers AND as tint/factor base in Three.js)
MATERIAL_DEFS = {
    "face_m_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.0, "rgh": 0.58},
    "face_f_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.0, "rgh": 0.52},
    "face_m_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.0, "rgh": 0.60},
    "face_f_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.0, "rgh": 0.54},
    "armor_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.82, "rgh": 0.28},
    "armor_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.88, "rgh": 0.26},
    "ivory_plate": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.62, "rgh": 0.22},
    "obsidian_plate": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.90, "rgh": 0.22},
    "gold_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.94, "rgh": 0.20},
    "gold_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.90, "rgh": 0.25},
    "robe_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.08, "rgh": 0.68},
    "robe_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.10, "rgh": 0.66},
    "accent_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.12, "rgh": 0.60},
    "accent_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.12, "rgh": 0.58},
    "shield_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.62, "rgh": 0.30},
    "shield_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.78, "rgh": 0.28, "em": [0.22, 0.04, 0.01]},
    "shield_tower_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.65, "rgh": 0.28},
    "shield_tower_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.80, "rgh": 0.26, "em": [0.20, 0.04, 0.01]},
    "blade_steel": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.96, "rgh": 0.14},
    "blade_gold": {"bc": [1.0, 0.96, 0.84, 1.0], "met": 0.82, "rgh": 0.16, "em": [0.32, 0.22, 0.05]},
    "blade_crimson": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.90, "rgh": 0.18, "em": [0.16, 0.03, 0.01]},
    "hair": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.08, "rgh": 0.44},
    "plume_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.15, "rgh": 0.50},
    "plume_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.15, "rgh": 0.48, "em": [0.16, 0.03, 0.01]},
    "wood": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.08, "rgh": 0.46},
    "leather": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.08, "rgh": 0.62},
    "horse_w": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.06, "rgh": 0.48},
    "horse_b": {"bc": [1.0, 1.0, 1.0, 1.0], "met": 0.10, "rgh": 0.38},
    "jade_w": {"bc": [0.22, 0.82, 0.58, 1.0], "met": 0.12, "rgh": 0.16, "em": [0.12, 0.55, 0.36]},
    "gem_b": {"bc": [0.98, 0.24, 0.16, 1.0], "met": 0.15, "rgh": 0.16, "em": [0.78, 0.14, 0.06]},
    "pearl_w": {"bc": [0.96, 0.92, 0.82, 1.0], "met": 0.28, "rgh": 0.18},
}


class SubMesh:
    def __init__(self, material_name: str):
        self.material = material_name
        self.positions: list[tuple[float, float, float]] = []
        self.normals: list[tuple[float, float, float]] = []
        self.uvs: list[tuple[float, float]] = []
        self.joints: list[tuple[int, int, int, int]] = []
        self.weights: list[tuple[float, float, float, float]] = []
        self.indices: list[int] = []
        self.smooth_groups: list[int] = []  # > 0 gets area-weighted smooth normals
        self._group_counter = 1

    def next_smooth_group(self) -> int:
        self._group_counter += 1
        return self._group_counter

    def add_v(self, pos, normal, uv, j4=(0, 0, 0, 0), w4=(1.0, 0.0, 0.0, 0.0), sg: int = 0) -> int:
        idx = len(self.positions)
        self.positions.append(pos)
        self.normals.append(v_norm(normal))
        self.uvs.append(uv)
        self.joints.append(j4)
        s = w4[0] + w4[1] + w4[2] + w4[3]
        w4 = (1.0, 0.0, 0.0, 0.0) if s <= 1e-6 else (w4[0] / s, w4[1] / s, w4[2] / s, w4[3] / s)
        self.weights.append(w4)
        self.smooth_groups.append(sg)
        return idx

    def add_tri(self, i0: int, i1: int, i2: int, orient_with_normals: bool = True):
        if orient_with_normals:
            p0, p1, p2 = self.positions[i0], self.positions[i1], self.positions[i2]
            fn = v_cross(v_sub(p1, p0), v_sub(p2, p0))
            avg_n = v_add(v_add(self.normals[i0], self.normals[i1]), self.normals[i2])
            if v_dot(fn, avg_n) < 0:
                self.indices.extend((i0, i2, i1))
                return
        self.indices.extend((i0, i1, i2))

    def add_quad(self, i0: int, i1: int, i2: int, i3: int, orient_with_normals: bool = True):
        self.add_tri(i0, i1, i2, orient_with_normals)
        self.add_tri(i0, i2, i3, orient_with_normals)

    def finalize_smooth_normals(self):
        """Recompute silky area-weighted normals for every vertex in a smooth_group > 0 (seam-welded by position!)."""
        n_v = len(self.positions)
        accum: dict[tuple[int, int, int, int], list[float]] = {}

        def key_of(vi: int):
            sg = self.smooth_groups[vi]
            p = self.positions[vi]
            return (sg, round(p[0] * 2500), round(p[1] * 2500), round(p[2] * 2500))

        for t in range(0, len(self.indices), 3):
            i0, i1, i2 = self.indices[t], self.indices[t + 1], self.indices[t + 2]
            p0, p1, p2 = self.positions[i0], self.positions[i1], self.positions[i2]
            fn = v_cross(v_sub(p1, p0), v_sub(p2, p0))
            for vi in (i0, i1, i2):
                if self.smooth_groups[vi] > 0:
                    k = key_of(vi)
                    acc = accum.get(k)
                    if acc is None:
                        accum[k] = [fn[0], fn[1], fn[2]]
                    else:
                        acc[0] += fn[0]
                        acc[1] += fn[1]
                        acc[2] += fn[2]

        for vi in range(n_v):
            if self.smooth_groups[vi] > 0:
                acc = accum.get(key_of(vi))
                if acc is not None:
                    self.normals[vi] = v_norm((acc[0], acc[1], acc[2]))


class SculptModel:
    def __init__(self, joint_names: list[str], world_pos: dict[str, tuple[float, float, float]], parents: dict[str, str | None]):
        self.joint_names = joint_names
        self.J = {n: i for i, n in enumerate(joint_names)}
        self.wp = world_pos
        self.parents = parents
        self.submeshes: dict[str, SubMesh] = {}

    def sub(self, mat_name: str) -> SubMesh:
        sm = self.submeshes.get(mat_name)
        if sm is None:
            sm = SubMesh(mat_name)
            self.submeshes[mat_name] = sm
        return sm

    # -----------------------------------------------------------------------
    # 1. Generic Sculpting Primitives
    # -----------------------------------------------------------------------
    def add_loft(
        self,
        mat: str,
        rings: list[tuple[float, float, float, float, float]],
        segs: int,
        skin_fn,
        cap_bottom: bool = True,
        cap_top: bool = True,
        uv_repeat_u: float = 1.0,
        uv_repeat_v: float = 1.0,
        smooth: bool = True,
        shape_fn=None,
    ):
        """
        Lofts elliptical/custom cross-section rings along arbitrary centers (cx, cy, cz, rx, rz).
        Optional shape_fn(angle, t) -> (scale_x, scale_z, dy_offset) sculpts organic contours!
        """
        sm = self.sub(mat)
        sg = sm.next_smooth_group() if smooth else 0
        n_rings = len(rings)
        grid = []
        for ri, (cx, cy, cz, rx, rz) in enumerate(rings):
            t = ri / max(1, n_rings - 1)
            j4, w4 = skin_fn(cy, t)
            prev_r = rings[max(0, ri - 1)]
            next_r = rings[min(n_rings - 1, ri + 1)]
            dy = next_r[1] - prev_r[1]
            dr = ((next_r[3] - prev_r[3]) + (next_r[4] - prev_r[4])) * 0.5
            ny_slope = -dr / max(0.01, abs(dy)) * (1.0 if dy >= 0 else -1.0) if abs(dy) > 1e-4 else 0.0
            row = []
            for si in range(segs + 1):
                u = si / segs
                ang = (u - 0.5) * TAU  # u=0.5 -> ang=0 -> +Z!
                sx, sz, dy_off = shape_fn(ang, t) if shape_fn else (1.0, 1.0, 0.0)
                sa, ca = math.sin(ang), math.cos(ang)
                px = cx + sa * rx * sx
                pz = cz + ca * rz * sz
                py = cy + dy_off
                nx = sa / max(0.004, rx * sx)
                nz = ca / max(0.004, rz * sz)
                row.append(sm.add_v((px, py, pz), (nx, ny_slope, nz), (u * uv_repeat_u, (1.0 - t) * uv_repeat_v), j4, w4, sg=sg))
            grid.append(row)

        for ri in range(n_rings - 1):
            r0, r1 = grid[ri], grid[ri + 1]
            for si in range(segs):
                sm.add_quad(r0[si], r0[si + 1], r1[si + 1], r1[si])

        if cap_bottom and rings[0][3] > 0.003:
            cx, cy, cz, _, _ = rings[0]
            j4, w4 = skin_fn(cy, 0.0)
            c_idx = sm.add_v((cx, cy, cz), (0.0, -1.0, 0.0), (0.5, 1.0), j4, w4, sg=0)
            for si in range(segs):
                sm.add_tri(c_idx, grid[0][si + 1], grid[0][si])

        if cap_top and rings[-1][3] > 0.003:
            cx, cy, cz, _, _ = rings[-1]
            j4, w4 = skin_fn(cy, 1.0)
            c_idx = sm.add_v((cx, cy, cz), (0.0, 1.0, 0.0), (0.5, 0.0), j4, w4, sg=0)
            for si in range(segs):
                sm.add_tri(c_idx, grid[-1][si], grid[-1][si + 1])

    def add_tube_along_curve(
        self,
        mat: str,
        curve_pts: list[tuple[float, float, float, float, float]],
        segs: int,
        skin_fn,
        cap_start: bool = True,
        cap_end: bool = True,
        uv_repeat_v: float = 1.0,
        smooth: bool = True,
    ):
        """
        Sweeps elliptical cross-sections (x, y, z, r_side, r_up) along ANY 3D curve (great for
        horse neck/body/legs, curved horns, arched bows, tails, dragon crests!).
        """
        sm = self.sub(mat)
        sg = sm.next_smooth_group() if smooth else 0
        n = len(curve_pts)
        grid = []
        prev_up = (0.0, 1.0, 0.0)

        for i, (cx, cy, cz, r_side, r_up) in enumerate(curve_pts):
            t = i / max(1, n - 1)
            j4, w4 = skin_fn(t)
            p_prev = curve_pts[max(0, i - 1)][:3]
            p_next = curve_pts[min(n - 1, i + 1)][:3]
            tang = v_norm(v_sub(p_next, p_prev))
            # Pick stable frame perpendicular to tangent
            ref = (1.0, 0.0, 0.0) if abs(tang[0]) < 0.85 else (0.0, 1.0, 0.0)
            side = v_norm(v_cross(prev_up, tang))
            if v_len(side) < 1e-4:
                side = v_norm(v_cross(ref, tang))
            up = v_norm(v_cross(tang, side))
            prev_up = up

            row = []
            for si in range(segs + 1):
                u = si / segs
                a = u * TAU
                ca, sa = math.cos(a), math.sin(a)
                off = v_add(v_mul(side, sa * r_side), v_mul(up, ca * r_up))
                nrm = v_norm(v_add(v_mul(side, sa / max(0.003, r_side)), v_mul(up, ca / max(0.003, r_up))))
                row.append(sm.add_v((cx + off[0], cy + off[1], cz + off[2]), nrm, (u, t * uv_repeat_v), j4, w4, sg=sg))
            grid.append(row)

        for i in range(n - 1):
            r0, r1 = grid[i], grid[i + 1]
            for si in range(segs):
                sm.add_quad(r0[si], r0[si + 1], r1[si + 1], r1[si])

        if cap_start and max(curve_pts[0][3], curve_pts[0][4]) > 0.003:
            p0 = curve_pts[0][:3]
            tang = v_norm(v_sub(curve_pts[1][:3], p0))
            j4, w4 = skin_fn(0.0)
            ci = sm.add_v(p0, v_mul(tang, -1.0), (0.5, 0.0), j4, w4, sg=0)
            for si in range(segs):
                sm.add_tri(ci, grid[0][si + 1], grid[0][si])

        if cap_end and max(curve_pts[-1][3], curve_pts[-1][4]) > 0.003:
            pe = curve_pts[-1][:3]
            tang = v_norm(v_sub(pe, curve_pts[-2][:3]))
            j4, w4 = skin_fn(1.0)
            ci = sm.add_v(pe, tang, (0.5, 1.0), j4, w4, sg=0)
            for si in range(segs):
                sm.add_tri(ci, grid[-1][si], grid[-1][si + 1])

    def add_sphere(self, mat: str, center, radii, j4, w4=(1.0, 0.0, 0.0, 0.0), segs_u: int = 16, segs_v: int = 12, smooth: bool = True):
        cx, cy, cz = center
        rx, ry, rz = radii
        rings = []
        for iv in range(segs_v + 1):
            phi = (iv / segs_v - 0.5) * math.pi  # -pi/2 .. +pi/2
            cp = math.cos(phi)
            sp = math.sin(phi)
            r_x = max(0.0005, rx * cp)
            r_z = max(0.0005, rz * cp)
            rings.append((cx, cy + sp * ry, cz, r_x, r_z))
        self.add_loft(mat, rings, segs_u, lambda _y, _t: (j4, w4), cap_bottom=False, cap_top=False, smooth=smooth)

    def add_thick_sheet(
        self,
        mat: str,
        rows_pts: list[list[tuple[float, float, float]]],
        row_skin_fn,
        thickness: float = 0.018,
        uv_repeat_u: float = 1.0,
        uv_repeat_v: float = 1.0,
        smooth: bool = True,
        close_edges: bool = True,
    ):
        """Double-sided sculpted thick cloth, lamellar armor plate, pauldron, or feather plume sheet."""
        sm = self.sub(mat)
        sg_f = sm.next_smooth_group() if smooth else 0
        sg_b = sm.next_smooth_group() if smooth else 0
        nr = len(rows_pts)
        nc = len(rows_pts[0])
        front = []
        back = []
        off = thickness * 0.5

        for r in range(nr):
            tv = r / max(1, nr - 1)
            j4, w4 = row_skin_fn(tv)
            f_row, b_row = [], []
            for c in range(nc):
                u = c / max(1, nc - 1)
                p = rows_pts[r][c]
                p_u0 = rows_pts[r][max(0, c - 1)]
                p_u1 = rows_pts[r][min(nc - 1, c + 1)]
                p_v0 = rows_pts[max(0, r - 1)][c]
                p_v1 = rows_pts[min(nr - 1, r + 1)][c]
                nrm = v_norm(v_cross(v_sub(p_u1, p_u0), v_sub(p_v0, p_v1)))
                f_row.append(sm.add_v((p[0] + nrm[0] * off, p[1] + nrm[1] * off, p[2] + nrm[2] * off), nrm, (u * uv_repeat_u, tv * uv_repeat_v), j4, w4, sg=sg_f))
                b_row.append(sm.add_v((p[0] - nrm[0] * off, p[1] - nrm[1] * off, p[2] - nrm[2] * off), (-nrm[0], -nrm[1], -nrm[2]), (u * uv_repeat_u, tv * uv_repeat_v), j4, w4, sg=sg_b))
            front.append(f_row)
            back.append(b_row)

        for r in range(nr - 1):
            for c in range(nc - 1):
                sm.add_quad(front[r][c], front[r][c + 1], front[r + 1][c + 1], front[r + 1][c])
                sm.add_quad(back[r][c + 1], back[r][c], back[r + 1][c], back[r + 1][c + 1])

        if close_edges and thickness > 0.004:
            # Stitch perimeter rim cleanly so armor plates have crisp solid thickness
            for c in range(nc - 1):
                sm.add_quad(front[0][c], back[0][c], back[0][c + 1], front[0][c + 1], orient_with_normals=False)
                sm.add_quad(front[nr - 1][c + 1], back[nr - 1][c + 1], back[nr - 1][c], front[nr - 1][c], orient_with_normals=False)
            for r in range(nr - 1):
                sm.add_quad(front[r + 1][0], back[r + 1][0], back[r][0], front[r][0], orient_with_normals=False)
                sm.add_quad(front[r][nc - 1], back[r][nc - 1], back[r + 1][nc - 1], front[r + 1][nc - 1], orient_with_normals=False)

    def add_beveled_box(self, mat: str, center, half_extents, j4, w4=(1.0, 0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0)):
        cx, cy, cz = center
        hx, hy, hz = half_extents
        rx, ry, rz = rot
        cxr, sxr = math.cos(rx), math.sin(rx)
        cyr, syr = math.cos(ry), math.sin(ry)
        czr, szr = math.cos(rz), math.sin(rz)

        def xf(vx, vy, vz, is_pos=True):
            x1, y1 = vx * czr - vy * szr, vx * szr + vy * czr
            y2, z2 = y1 * cxr - vz * sxr, y1 * sxr + vz * cxr
            x3, z3 = x1 * cyr + z2 * syr, -x1 * syr + z2 * cyr
            return (cx + x3, cy + y2, cz + z3) if is_pos else (x3, y2, z3)

        sm = self.sub(mat)
        faces = [
            ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
            ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
            ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ]
        uvs = [(0.05, 0.95), (0.95, 0.95), (0.95, 0.05), (0.05, 0.05)]
        for nrm, cs in faces:
            wn = xf(*nrm, is_pos=False)
            ids = [sm.add_v(xf(*c, True), wn, uvs[k], j4, w4, sg=0) for k, c in enumerate(cs)]
            sm.add_quad(*ids)

    def add_sculpted_blade_yz(
        self,
        mat: str,
        origin,
        poly_yz: list[tuple[float, float]],
        spine_thickness: float,
        edge_thickness: float,
        j4,
        w4=(1.0, 0.0, 0.0, 0.0),
        ridge_z_bias: float = 0.0,
    ):
        """
        Builds a sharp, beveled double-face Chinese blade (Guandao, Modao, Halberd ear, etc.)
        lying in the YZ plane (cutting edge faces +Z forward!) with a crisp central fuller ridge.
        poly_yz: list of (z_rel, y_rel) around perimeter.
        """
        ox, oy, oz = origin
        sm = self.sub(mat)
        n = len(poly_yz)
        zs = [p[0] for p in poly_yz]
        ys = [p[1] for p in poly_yz]
        min_z, max_z = min(zs), max(zs)
        min_y, max_y = min(ys), max(ys)
        span_z = max(0.01, max_z - min_z)
        span_y = max(0.01, max_y - min_y)
        cz_c = sum(zs) / n + ridge_z_bias
        cy_c = sum(ys) / n

        r_ids, l_ids = [], []
        for pz, py in poly_yz:
            is_edge = pz > cz_c
            th = edge_thickness if is_edge else spine_thickness
            u = (pz - min_z) / span_z
            v = 1.0 - (py - min_y) / span_y
            r_ids.append(sm.add_v((ox + th, oy + py, oz + pz), (1.0, 0.0, 0.25 if is_edge else -0.15), (u, v), j4, w4, sg=0))
            l_ids.append(sm.add_v((ox - th, oy + py, oz + pz), (-1.0, 0.0, 0.25 if is_edge else -0.15), (u, v), j4, w4, sg=0))

        cr = sm.add_v((ox + spine_thickness * 1.35, oy + cy_c, oz + cz_c), (1.0, 0.0, 0.0), (0.5, 0.5), j4, w4, sg=0)
        cl = sm.add_v((ox - spine_thickness * 1.35, oy + cy_c, oz + cz_c), (-1.0, 0.0, 0.0), (0.5, 0.5), j4, w4, sg=0)
        for i in range(n):
            ni = (i + 1) % n
            sm.add_tri(cr, r_ids[i], r_ids[ni])
            sm.add_tri(cl, l_ids[ni], l_ids[i])
            sm.add_quad(r_ids[i], l_ids[i], l_ids[ni], r_ids[ni])

    # -----------------------------------------------------------------------
    # 2. High-Resolution Anatomical Sculpted Human Head (52x36 ZBrush-style displacement!)
    # -----------------------------------------------------------------------
    def sculpt_human_head(
        self,
        face_mat: str,
        head_y: float,
        neck_y: float,
        scale: float,
        female: bool = False,
        segs_u: int = 52,
        segs_v: int = 36,
    ):
        """
        Sculpts a realistic East-Asian heroic adult human head & neck with 7.8-head proportions:
        cranium, brow ridge, deeply recessed eye orbits, upper/lower eyelid creases, sculpted
        nose bridge/tip/nostril wings, zygomatic cheekbones, Cupid's-bow lips, refined jawline,
        sculpted ears, and athletic sternocleidomastoid neck contour!
        UVs align 1:1 with pbr_textures.gen_face_texture().
        """
        sm = self.sub(face_mat)
        sg = sm.next_smooth_group()

        j_head = self.J["Head"]
        j_neck = self.J["Neck"]

        # Sleek 7.8-head realistic adult proportions (no more oversized toy/chibi heads!)
        H = (0.214 if female else 0.224) * scale
        W = (0.146 if female else 0.160) * scale
        D = (0.178 if female else 0.190) * scale
        y_top = head_y + H * 0.96
        y_neck = neck_y - 0.032 * scale
        z_center = 0.012 * scale

        # Vertical profile: (v, y, rx, rz, z_shift) — matches gen_face_texture() landmarks 1:1!
        prof = [
            (0.00, y_top, 0.002, 0.002, z_center - 0.009 * scale),
            (0.08, y_top - 0.016 * scale, W * 0.36, D * 0.38, z_center - 0.010 * scale),
            (0.18, y_top - 0.038 * scale, W * 0.47, D * 0.49, z_center - 0.008 * scale),
            (0.30, y_top - 0.064 * scale, W * 0.502, D * 0.510, z_center - 0.003 * scale),  # forehead
            (0.44, y_top - 0.094 * scale, W * 0.502, D * 0.510, z_center + 0.002 * scale),  # brow
            (0.50, y_top - 0.107 * scale, W * 0.488, D * 0.494, z_center + 0.002 * scale),  # eye line
            (0.58, y_top - 0.126 * scale, W * (0.484 if female else 0.498), D * 0.492, z_center + 0.004 * scale),  # cheekbones
            (0.66, y_top - 0.147 * scale, W * (0.428 if female else 0.464), D * 0.470, z_center + 0.006 * scale),  # lower cheek
            (0.72, y_top - 0.163 * scale, W * (0.372 if female else 0.424), D * 0.448, z_center + 0.008 * scale),  # lips/jaw
            (0.78, y_top - 0.180 * scale, W * (0.290 if female else 0.348), D * 0.402, z_center + 0.006 * scale),  # sculpted chin
            (0.84, y_top - 0.194 * scale, W * 0.295, D * 0.312, z_center - 0.012 * scale),  # under-jaw tuck
            (0.92, lerp(y_top - 0.194 * scale, y_neck, 0.55), W * (0.315 if female else 0.370), D * (0.310 if female else 0.365), -0.004 * scale),
            (1.00, y_neck, W * (0.365 if female else 0.425), D * (0.350 if female else 0.405), -0.004 * scale),
        ]

        def sample_prof(v: float):
            for i in range(len(prof) - 1):
                if prof[i][0] <= v <= prof[i + 1][0]:
                    t = (v - prof[i][0]) / max(1e-6, prof[i + 1][0] - prof[i][0])
                    t = t * t * (3.0 - 2.0 * t)
                    return tuple(lerp(prof[i][k], prof[i + 1][k], t) for k in range(1, 5))
            return prof[-1][1:]

        grid = []
        for iv in range(segs_v + 1):
            v = iv / segs_v
            y_base, rx, rz, zs = sample_prof(v)
            w_neck = smoothstep(0.80, 0.96, v)
            j4 = (j_head, j_neck, 0, 0)
            w4 = (1.0 - w_neck, w_neck, 0.0, 0.0)

            row = []
            for iu in range(segs_u + 1):
                u = iu / segs_u
                du = u - 0.5
                adu = abs(du)
                ang = du * TAU
                sa, ca = math.sin(ang), math.cos(ang)

                px = sa * rx
                pz = zs + ca * rz
                py = y_base

                if 0.25 < v < 0.80:
                    if not female:
                        jaw_corner = math.exp(-(((adu - 0.165) / 0.082) ** 2) - (((v - 0.72) / 0.072) ** 2))
                        px += (1.0 if du >= 0 else -1.0) * jaw_corner * 0.0045 * scale
                        pz += jaw_corner * 0.0035 * scale

                    # 1. Sculpted Brow Ridge
                    brow = math.exp(-(((v - 0.440) / 0.028) ** 2)) * smoothstep(0.16, 0.045, adu)
                    pz += brow * (0.0055 if female else 0.0105) * scale

                    # 2. Deep Recessed Eye Orbits + Crisp Upper/Lower Eyelids!
                    orbit = math.exp(-(((adu - 0.071) / 0.042) ** 2) - (((v - 0.498) / 0.036) ** 2))
                    pz -= orbit * (0.013 if female else 0.016) * scale
                    eyeball_swell = math.exp(-(((adu - 0.071) / 0.023) ** 2) - (((v - 0.502) / 0.016) ** 2))
                    upper_lid = math.exp(-(((adu - 0.071) / 0.029) ** 2) - (((v - 0.483) / 0.008) ** 2))
                    lower_lid = math.exp(-(((adu - 0.071) / 0.026) ** 2) - (((v - 0.520) / 0.008) ** 2))
                    pz += (eyeball_swell * 0.0075 + upper_lid * 0.0048 + lower_lid * 0.0022) * scale

                    # 3. Sculpted Nose Bridge, Tip & Nostril Alae
                    nose_bridge = math.exp(-((adu / 0.018) ** 2)) * smoothstep(0.45, 0.52, v) * smoothstep(0.64, 0.59, v)
                    nose_tip = math.exp(-((adu / 0.020) ** 2) - (((v - 0.600) / 0.024) ** 2))
                    nostril_wing = math.exp(-(((adu - 0.024) / 0.013) ** 2) - (((v - 0.612) / 0.015) ** 2))
                    pz += (nose_bridge * 0.0135 + nose_tip * (0.0145 if female else 0.0185) + nostril_wing * 0.0065) * scale
                    py -= nose_tip * 0.0035 * scale

                    # 4. Sculpted Zygomatic Cheekbones
                    cheek = math.exp(-(((adu - 0.116) / 0.056) ** 2) - (((v - 0.576) / 0.050) ** 2))
                    pz += cheek * 0.0075 * scale
                    px += (1.0 if du >= 0 else -1.0) * cheek * 0.0045 * scale

                    # 5. Crisp Cupid's-Bow Upper & Lower Lips + Mouth Crease
                    lip_u = math.exp(-((adu / 0.034) ** 2) - (((v - 0.686) / 0.011) ** 2))
                    lip_l = math.exp(-((adu / 0.031) ** 2) - (((v - 0.706) / 0.012) ** 2))
                    mouth_crease = math.exp(-((adu / 0.036) ** 2) - (((v - 0.695) / 0.0045) ** 2))
                    pz += (lip_u * 0.0085 + lip_l * 0.0095 - mouth_crease * 0.0058) * scale

                    # 6. Refined Sculpted Chin & Mentolabial Hollow
                    chin = math.exp(-((adu / 0.042) ** 2) - (((v - 0.768) / 0.030) ** 2))
                    pz += chin * (0.009 if female else 0.014) * scale
                    py -= chin * 0.004 * scale
                    hollow = math.exp(-((adu / 0.034) ** 2) - (((v - 0.730) / 0.015) ** 2))
                    pz -= hollow * 0.0055 * scale

                    # 7. Rounded Cranium Occiput
                    if ca < 0:
                        occ = math.exp(-(((v - 0.36) / 0.18) ** 2)) * (-ca)
                        pz -= occ * 0.010 * scale

                # Subtle sculpted ears behind temples
                ear = math.exp(-(((adu - 0.270) / 0.030) ** 2) - (((v - 0.575) / 0.060) ** 2))
                px += (1.0 if du >= 0 else -1.0) * ear * 0.006 * scale
                pz -= ear * 0.0035 * scale

                nrm = v_norm((sa, (0.5 - v) * 0.6, ca))
                row.append(sm.add_v((px, py, pz), nrm, (u, v), j4, w4, sg=sg))
            grid.append(row)

        for iv in range(segs_v):
            r0, r1 = grid[iv], grid[iv + 1]
            for iu in range(segs_u):
                sm.add_quad(r0[iu], r0[iu + 1], r1[iu + 1], r1[iu])

    # -----------------------------------------------------------------------
    # 2b. AAA 3D Sculpted Tang/Ming Ming-Guang Plate Cuirass (立领护项 + 明光双镜胸甲 + 四层腹甲叠片)
    #     Replaces flat wallpaper barrel torsos with real 3D layered metallic relief like preview.jpg!
    # -----------------------------------------------------------------------
    def add_mingguang_cuirass(
        self,
        plate_mat: str,
        armor_mat: str,
        gold_mat: str,
        gem_mat: str,
        hip_y: float,
        spine_y: float,
        chest_y: float,
        neck_y: float,
        scale: float,
        female: bool = False,
        heavy: bool = False,
        king: bool = False,
    ):
        s = scale
        J = self.J
        jc = (J["Chest"], 0, 0, 0)
        broad = 0.90 if female else (1.20 if heavy else (1.10 if king else 1.02))

        # 1. Snug Contoured Imperial Armored Gorget Collar (贴颈护项 — ZERO hollow soup-can gap!)
        neck_rx = (0.056 if female else 0.068) * s
        neck_rz = (0.056 if female else 0.066) * s
        gorget_rings = [
            (0.0, chest_y + 0.080 * s, 0.002 * s, 0.192 * s * broad, 0.124 * s),
            (0.0, neck_y - 0.038 * s, 0.000 * s, 0.118 * s, 0.098 * s),
            (0.0, neck_y - 0.012 * s, -0.004 * s, neck_rx, neck_rz),
        ]
        self.add_loft(
            plate_mat,
            gorget_rings,
            24,
            lambda _y, t: ((J["Chest"], J["Neck"], 0, 0), (1.0 - t * 0.35, t * 0.35, 0, 0)),
            cap_bottom=False,
            cap_top=True,
        )
        # Sculpted rounded gold collar ring hugging base of neck seamlessly!
        collar_pts = []
        for ic in range(17):
            a = (ic / 16.0) * TAU
            collar_pts.append((math.sin(a) * (neck_rx + 0.004 * s), neck_y - 0.012 * s, -0.004 * s + math.cos(a) * (neck_rz + 0.004 * s), 0.011 * s, 0.011 * s))
        self.add_tube_along_curve(gold_mat, collar_pts, 7, lambda _t: ((J["Chest"], J["Neck"], 0, 0), (0.65, 0.35, 0, 0)), cap_start=False, cap_end=False)
        # Beveled gold V-collar clavicle filigree trim (signature preview.jpg armor filigree!)
        v_collar = [
            (-0.156 * s * broad, chest_y + 0.102 * s, 0.062 * s, 0.012 * s, 0.012 * s),
            (-0.084 * s * broad, chest_y + 0.078 * s, 0.130 * s, 0.012 * s, 0.012 * s),
            (0.0, chest_y + 0.036 * s, (0.146 if female else 0.156) * s, 0.014 * s, 0.014 * s),
            (+0.084 * s * broad, chest_y + 0.078 * s, 0.130 * s, 0.012 * s, 0.012 * s),
            (+0.156 * s * broad, chest_y + 0.102 * s, 0.062 * s, 0.012 * s, 0.012 * s),
        ]
        self.add_tube_along_curve(gold_mat, catmull_rom_sample(v_collar, 2), 8, lambda _t: (jc, (1, 0, 0, 0)))

        # 2. Raised 3D Sculpted Breastplate Shell (前胸明光甲片 + 中央龙脊棱线)
        bp_rows = []
        for ir in range(6):
            tv = ir / 5.0
            py = lerp(chest_y + 0.105 * s, spine_y + 0.065 * s, tv)
            w_rad = lerp(0.172, 0.128 if female else 0.152, tv) * s * broad
            z_rad = lerp(0.134, 0.116 if female else 0.132, tv) * s
            row = []
            for ic in range(11):
                u = (ic / 10.0) * 2.0 - 1.0  # -1..+1
                ang = u * 1.28
                sa, ca = math.sin(ang), math.cos(ang)
                # Sculpted anatomical breastplate dome + center keel ridge!
                keel = (1.0 - abs(u)) * 0.016 * s * (1.0 - tv * 0.3)
                bust_lobe = 0.0
                if female and 0.15 < tv < 0.78:
                    bust_lobe = math.exp(-(((abs(u) - 0.38) / 0.24) ** 2)) * math.sin((tv - 0.15) / 0.63 * math.pi) * 0.030 * s
                elif not female and 0.10 < tv < 0.70:
                    bust_lobe = math.exp(-(((abs(u) - 0.38) / 0.28) ** 2)) * math.sin((tv - 0.10) / 0.60 * math.pi) * 0.018 * s
                row.append((sa * w_rad, py - (1.0 - u * u) * 0.022 * s * tv, ca * z_rad + keel + bust_lobe + 0.012 * s))
            bp_rows.append(row)
        self.add_thick_sheet(
            plate_mat,
            bp_rows,
            lambda tv: ((J["Chest"], J["Spine"], 0, 0), (max(0.45, 1.0 - tv * 0.55), min(0.55, tv * 0.55), 0, 0)),
            thickness=0.016 * s,
            uv_repeat_u=1.0,
            uv_repeat_v=1.0,
        )
        # Raised 3D Gilded Filigree Frame along breastplate bottom V-arch & vertical sternum dragon ridge!
        self.add_tube_along_curve(gold_mat, [(*p, 0.012 * s, 0.012 * s) for p in bp_rows[-1]], 7, lambda _t: ((J["Chest"], J["Spine"], 0, 0), (0.55, 0.45, 0, 0)))
        sternum = [(*bp_rows[ir][5], 0.011 * s, 0.012 * s) for ir in range(6)]
        self.add_tube_along_curve(gold_mat, sternum, 7, lambda tv: ((J["Chest"], J["Spine"], 0, 0), (1.0 - tv * 0.45, tv * 0.45, 0, 0)))
        # Majestic Central Ming-Guang Imperial Heart-Mirror Medallion + Sweeping Gilded Harness Straps!
        cp = bp_rows[2][5]
        med_r = (0.046 if female else (0.068 if (heavy or king) else 0.058)) * s
        self.add_sphere(gold_mat, (cp[0], cp[1], cp[2] + 0.012 * s), (med_r, med_r * 1.04, 0.022 * s), jc, segs_u=16, segs_v=10)
        self.add_sphere(gem_mat, (cp[0], cp[1], cp[2] + 0.028 * s), (med_r * 0.48, med_r * 0.54, 0.015 * s), jc, segs_u=12, segs_v=8)
        if not female:
            # Diagonal gilded imperial harness straps framing the chest cuirass!
            for side in (-1.0, 1.0):
                h_strap = [
                    (side * 0.145 * s * broad, chest_y + 0.105 * s, 0.068 * s, 0.012 * s, 0.009 * s),
                    (side * 0.075 * s * broad, cp[1] + 0.03 * s, cp[2] + 0.004 * s, 0.011 * s, 0.009 * s),
                    (side * 0.024 * s, cp[1], cp[2] + 0.012 * s, 0.010 * s, 0.008 * s),
                ]
                self.add_tube_along_curve(gold_mat, h_strap, 6, lambda _t: (jc, (1, 0, 0, 0)))

        # 3. Four Overlapping 3D Articulated Horizontal Abdomen Plate Lames (四层叠片腹甲 — crisp horizontal highlights!)
        for li in range(4):
            lt = li / 3.0
            ly = lerp(spine_y + 0.075 * s, hip_y + 0.025 * s, lt)
            rx_l = lerp(0.120 if female else 0.148, 0.132 if female else 0.158, lt) * s * broad
            rz_l = lerp(0.106 if female else 0.124, 0.114 if female else 0.130, lt) * s
            lame_rows = []
            for ir in range(3):
                rt = ir / 2.0
                row = []
                for ic in range(13):
                    u = (ic / 12.0) * 2.0 - 1.0
                    ang = u * 1.95
                    flare = 1.0 + rt * 0.08
                    dip = -(1.0 - min(1.0, abs(u) * 1.3)) * 0.018 * s
                    row.append((math.sin(ang) * rx_l * flare, ly - rt * 0.048 * s + dip, math.cos(ang) * rz_l * flare + 0.008 * s))
                lame_rows.append(row)
            self.add_thick_sheet(
                plate_mat if li % 2 == 0 else armor_mat,
                lame_rows,
                lambda _tv, w=lt: ((J["Spine"], J["Hips"], 0, 0), (max(0.25, 1.0 - w * 0.7), min(0.75, w * 0.7), 0, 0)),
                thickness=0.012 * s,
                uv_repeat_u=1.6,
                uv_repeat_v=0.45,
            )
            self.add_tube_along_curve(
                gold_mat,
                [(*p, 0.0075 * s, 0.0075 * s) for p in lame_rows[-1]],
                6,
                lambda _t, w=lt: ((J["Spine"], J["Hips"], 0, 0), (max(0.25, 1.0 - w * 0.7), min(0.75, w * 0.7), 0, 0)),
            )

    # -----------------------------------------------------------------------
    # 2c. Sculpted Articulated Armored Gauntlet Hand (Palm + Knuckles + Thumb + 4 Curled Fingers!)
    #     Eliminates ball/mitten hands completely!
    # -----------------------------------------------------------------------
    def add_sculpted_hand(
        self,
        hand_mat: str,
        gold_mat: str,
        side: float,  # +1 = Left (+X), -1 = Right (-X)
        pos: tuple[float, float, float],
        scale: float,
        j_hand: int,
        gripping: bool = True,
    ):
        hx, hy, hz = pos
        s = scale
        jh = (j_hand, 0, 0, 0)
        # Sculpted metacarpal palm & armored backplate
        self.add_beveled_box(hand_mat, (hx, hy - 0.022 * s, hz + 0.004 * s), (0.019 * s, 0.032 * s, 0.026 * s), jh)
        # Gilded knuckle guard ridge across back of gauntlet!
        self.add_tube_along_curve(
            gold_mat,
            [
                (hx + side * 0.019 * s, hy - 0.044 * s, hz - 0.022 * s, 0.008 * s, 0.008 * s),
                (hx + side * 0.022 * s, hy - 0.046 * s, hz + 0.004 * s, 0.009 * s, 0.009 * s),
                (hx + side * 0.019 * s, hy - 0.044 * s, hz + 0.028 * s, 0.008 * s, 0.008 * s),
            ],
            6,
            lambda _t: (jh, (1, 0, 0, 0)),
        )
        # Articulated Thumb curving inward around weapon shaft or poised gracefully
        thumb_pts = [
            (hx - side * 0.006 * s, hy - 0.016 * s, hz + 0.022 * s, 0.0095 * s, 0.0095 * s),
            (hx - side * 0.020 * s, hy - 0.028 * s, hz + (0.042 if gripping else 0.036) * s, 0.008 * s, 0.008 * s),
            (hx - side * (0.010 if gripping else 0.028) * s, hy - 0.042 * s, hz + (0.046 if gripping else 0.048) * s, 0.006 * s, 0.006 * s),
        ]
        self.add_tube_along_curve(hand_mat, thumb_pts, 6, lambda _t: (jh, (1, 0, 0, 0)))

        # 4 Articulated Fingers (curled around hilt when gripping; graceful Wushu open-hand curve when free!)
        for fi in range(4):
            fz = hz + (-0.018 + fi * 0.013) * s
            flen = (0.042 if fi in (1, 2) else 0.036) * s
            if gripping:
                f_pts = [
                    (hx + side * 0.014 * s, hy - 0.046 * s, fz, 0.0072 * s, 0.0072 * s),
                    (hx + side * 0.006 * s, hy - 0.046 * s - flen * 0.62, fz + 0.016 * s, 0.0062 * s, 0.0062 * s),
                    (hx - side * 0.016 * s, hy - 0.042 * s - flen * 0.35, fz + 0.018 * s, 0.0052 * s, 0.0052 * s),
                ]
            else:
                # Graceful poised open-hand / sword-finger silhouette (like Black Queen's left hand in preview.jpg!)
                spread = (fi - 1.5) * 0.006 * s
                f_pts = [
                    (hx + side * 0.010 * s, hy - 0.048 * s, fz, 0.0068 * s, 0.0068 * s),
                    (hx + side * 0.008 * s, hy - 0.048 * s - flen * 0.58, fz + spread + 0.006 * s, 0.0058 * s, 0.0058 * s),
                    (hx - side * 0.004 * s, hy - 0.048 * s - flen * 1.05, fz + spread * 1.8 + 0.014 * s, 0.0042 * s, 0.0042 * s),
                ]
            self.add_tube_along_curve(hand_mat, f_pts, 6, lambda _t: (jh, (1, 0, 0, 0)))

    # -----------------------------------------------------------------------
    # 3. Sculpted Curved Layered Chinese Armor Pauldrons (吞肩兽 / 披膊)
    #    Hugs the shoulder joint & upper deltoid snugly (ZERO floating gap!)
    # -----------------------------------------------------------------------
    def add_sculpted_pauldron(
        self,
        armor_mat: str,
        gold_mat: str,
        side: float,  # -1 = Right (-X), +1 = Left (+X)
        sh_pos: tuple[float, float, float],
        scale: float,
        j_sh: int,
        j_chest: int,
        heavy: bool = False,
        spiked: bool = False,
        crenelated: bool = False,
    ):
        sx, sy, sz = sh_pos
        s = scale
        # Center of spherical deltoid cap sits slightly inside the shoulder joint so it merges seamlessly with torso!
        cx = sx - side * 0.030 * s
        cy = sy - 0.030 * s
        cz = sz
        r_base = (0.125 if heavy else 0.102) * s

        # Tier 0: Upper sculpted beast-head dome cap hugging clavicle -> outer deltoid
        # Tiers 1..2: Overlapping flared lamellar arm-guards draping down over upper arm!
        tiers = 3 if heavy else 2
        for tier in range(tiers):
            rows = []
            r_rad = r_base + tier * 0.008 * s
            # Polar angle measured from +Y down toward outer arm
            phi0 = 0.28 + tier * 0.40
            phi1 = 0.92 + tier * 0.42
            for ir in range(5):
                tv = ir / 4.0
                phi = lerp(phi0, phi1, tv)
                # Slight flare at bottom rim of each lame
                flare = 1.0 + tv * 0.18
                row = []
                for ic in range(9):
                    tu = (ic / 8.0) * 2.0 - 1.0  # -1 (back) to +1 (front)
                    theta = tu * 1.48  # wraps richly around front & back of deltoid!
                    lx = side * math.sin(phi) * math.cos(theta) * r_rad * flare
                    ly = math.cos(phi) * r_rad * 0.85 - tier * 0.030 * s
                    lz = math.sin(phi) * math.sin(theta) * r_rad * 1.08 * flare
                    row.append((cx + lx, cy + ly, cz + lz))
                rows.append(row)
            mat = gold_mat if tier == 0 else armor_mat
            self.add_thick_sheet(
                mat,
                rows,
                lambda tv, t=tier: ((j_sh, j_chest, 0, 0), (0.55 + 0.35 * tv if t == 0 else 0.88, 0.45 - 0.35 * tv if t == 0 else 0.12, 0, 0)),
                thickness=(0.018 if tier == 0 else 0.014) * s,
                uv_repeat_u=1.4,
                uv_repeat_v=0.9,
            )
            # Crisp 3D gilded bevel piping hugging the flared lower rim of every pauldron tier!
            if tier > 0:
                rim_pts = [(*p, 0.010 * s, 0.010 * s) for p in rows[-1]]
                self.add_tube_along_curve(gold_mat, rim_pts, 6, lambda _t: ((j_sh, j_chest, 0, 0), (0.88, 0.12, 0, 0)))

        # Sculpted Beast-Mouth Shoulder Medallion (吞肩兽首 — domed muzzle + gilded brow crest!)
        self.add_sphere(
            gold_mat,
            (cx + side * (r_base * 0.88), cy + 0.018 * s, cz + 0.018 * s),
            (0.036 * s, 0.046 * s, 0.052 * s),
            (j_sh, j_chest, 0, 0),
            (0.8, 0.2, 0, 0),
            segs_u=12,
            segs_v=8,
        )
        # Sculpted upper beast brow horns framing the shoulder crest
        for bz in (-0.028 * s, 0.032 * s):
            self.add_sphere(
                gold_mat,
                (cx + side * (r_base * 0.72), cy + 0.058 * s, cz + bz),
                (0.020 * s, 0.018 * s, 0.018 * s),
                (j_sh, j_chest, 0, 0),
                (0.75, 0.25, 0, 0),
                segs_u=8,
                segs_v=6,
            )
        if spiked:
            # Swept sleek dark dragon-horn rising naturally from the top outer shoulder crest
            horn = [
                (cx + side * (r_base * 0.62), cy + 0.046 * s, cz, 0.022 * s, 0.022 * s),
                (cx + side * (r_base * 1.15), cy + 0.098 * s, cz - 0.015 * s, 0.013 * s, 0.013 * s),
                (cx + side * (r_base * 1.42), cy + 0.165 * s, cz - 0.035 * s, 0.003 * s, 0.003 * s),
            ]
            self.add_tube_along_curve(gold_mat, horn, 8, lambda _t: ((j_sh, j_chest, 0, 0), (0.75, 0.25, 0, 0)))
        # Refined curved armored ridge crest on Siege Rook shoulders (replaces chunky straw blocks!)
        if crenelated:
            arch = [
                (cx + side * (r_base * 0.42), cy + 0.072 * s, cz - 0.068 * s, 0.018 * s, 0.022 * s),
                (cx + side * (r_base * 0.56), cy + 0.105 * s, cz, 0.024 * s, 0.028 * s),
                (cx + side * (r_base * 0.42), cy + 0.072 * s, cz + 0.068 * s, 0.018 * s, 0.022 * s),
            ]
            self.add_tube_along_curve(gold_mat, arch, 8, lambda _t: ((j_sh, j_chest, 0, 0), (0.7, 0.3, 0, 0)))

    # -----------------------------------------------------------------------
    # 3a. Iconic Layered 3D Scalloped/Feathered Ming/Tang Hip Faulds & Tassets
    #     (分层鎏金叶状甲裙 — sculpted overlapping 3D feather-scales around waist like preview.jpg!)
    # -----------------------------------------------------------------------
    def add_layered_armor_tassets(
        self,
        armor_mat: str,
        gold_mat: str,
        accent_mat: str,
        hip_y: float,
        waist_rx: float,
        waist_rz: float,
        scale: float,
        female: bool = False,
        heavy: bool = False,
    ):
        s = scale
        J = self.J

        # Tier 0: Sculpted Crown of Overlapping 3D Feathered/Leaf Waist Scales framing BOTH hips & back!
        # Skip exact front center (pi == 0) so the central embroidered silk tabard hangs cleanly with ZERO overlap!
        n_petals = 12
        for pi in range(1, n_petals):
            a_mid = (pi / n_petals) * TAU
            # Skip exact back center slightly less so waist wraps 360 cleanly; longer on hips & sides!
            sa_m, ca_m = math.sin(a_mid), math.cos(a_mid)
            p_len = (0.24 if female else (0.27 if heavy else 0.23)) * s * (1.0 + 0.14 * abs(sa_m))
            p_half = 0.29  # angular overlap between adjacent petals!
            rows = []
            for ir in range(5):
                tv = ir / 4.0
                py = hip_y + 0.04 * s - tv * p_len
                # Tapered pointed feather/leaf blade profile!
                w_tap = math.sin(max(0.08, (1.0 - tv * 0.72) * math.pi * 0.5))
                flare = 1.08 + tv * (0.44 if female else 0.36)
                rx_p = waist_rx * flare + (0.012 * s if pi % 2 else 0.0)
                rz_p = waist_rz * flare + (0.012 * s if pi % 2 else 0.0)
                row = []
                for ic in range(5):
                    u = (ic / 4.0) * 2.0 - 1.0
                    a = a_mid + u * p_half * w_tap
                    ridge_out = (1.0 - abs(u)) * 0.014 * s * (0.4 + 0.6 * tv)
                    tip_drop = -(1.0 - u * u) * 0.036 * s * tv
                    row.append((math.sin(a) * (rx_p + ridge_out), py + tip_drop, math.cos(a) * (rz_p + ridge_out)))
                rows.append(row)

            side_l = smoothstep(-0.3, 0.3, sa_m)
            self.add_thick_sheet(
                gold_mat if (female and pi % 2 == 0) else armor_mat,
                rows,
                lambda tv, sl=side_l: ((J["Hips"], J["ThighL"], J["ThighR"], 0), (max(0.32, 1.0 - tv * 0.68), min(0.68, tv * 0.68) * sl, min(0.68, tv * 0.68) * (1.0 - sl), 0.0)),
                thickness=0.013 * s,
                uv_repeat_u=0.45,
                uv_repeat_v=0.65,
            )

        # Tier 1: Curved Flared Side Thigh Tassets (左右外展腿裙甲) with 3D Gilded Borders!
        t_len = (0.44 if female else (0.50 if heavy else 0.44)) * s
        flare_x = 1.66 if female else (1.56 if heavy else 1.48)
        flare_z = 1.50 if female else 1.44
        for side, j_th in ((+1.0, J["ThighL"]), (-1.0, J["ThighR"])):
            t_rows = []
            for ir in range(6):
                tv = ir / 5.0
                ty = hip_y - 0.02 * s - tv * t_len
                row = []
                for ic in range(7):
                    tu = ic / 6.0
                    # Leave graceful front-thigh opening on female/king so armored knee-greaves show when striding!
                    ang = side * lerp(0.54 if female else 0.32, 2.58, tu)
                    flare = 1.0 + (tv ** 0.85) * (flare_x - 1.0)
                    rad_x = waist_rx * 1.10 * flare
                    rad_z = waist_rz * 1.10 * (1.0 + (tv ** 0.85) * (flare_z - 1.0))
                    hem_dip = -0.048 * s * math.sin(tu * math.pi) * tv
                    row.append((math.sin(ang) * rad_x, ty + hem_dip, math.cos(ang) * rad_z))
                t_rows.append(row)
            self.add_thick_sheet(
                armor_mat,
                t_rows,
                lambda tv, jt=j_th: ((J["Hips"], jt, 0, 0), (max(0.18, 1.0 - tv * 0.82), min(0.82, tv * 0.82), 0, 0)),
                thickness=0.016 * s,
                uv_repeat_u=1.3,
                uv_repeat_v=1.1,
            )
            for border in (
                [t_rows[-1][c] for c in range(7)],
                [t_rows[r][0] for r in range(6)],
                [t_rows[r][-1] for r in range(6)],
            ):
                self.add_tube_along_curve(
                    gold_mat,
                    [(*p, 0.010 * s, 0.010 * s) for p in border],
                    6,
                    lambda t, jt=j_th: ((J["Hips"], jt, 0, 0), (max(0.2, 1.0 - t * 0.75), min(0.8, t * 0.75), 0, 0)),
                )

        # Tier 2: Sleek Pointed Center Front Tasset Tabard (前裆绣锦战裙带 — narrow enough to reveal armored legs!)
        ap_rows = []
        ap_len = (0.56 if female else 0.50) * s
        for ir in range(6):
            tv = ir / 5.0
            ay = hip_y - 0.02 * s - tv * ap_len
            aw = (0.068 + tv * 0.026) * s * (1.0 - 0.25 * (tv ** 2.4))
            az = waist_rz + 0.022 * s + tv * 0.070 * s
            ap_rows.append([(-aw, ay, az - 0.010 * s), (0.0, ay - 0.026 * s * tv, az + 0.010 * s), (aw, ay, az - 0.010 * s)])
        self.add_thick_sheet(
            accent_mat,
            ap_rows,
            lambda tv: ((J["Hips"], J["ThighL"], J["ThighR"], 0), (max(0.32, 1.0 - tv * 0.56), tv * 0.28, tv * 0.28, 0.0)),
            thickness=0.011 * s,
        )
        self.add_tube_along_curve(
            gold_mat,
            [(*p, 0.008 * s, 0.008 * s) for p in ap_rows[-1]],
            6,
            lambda _t: ((J["Hips"], J["ThighL"], J["ThighR"], 0), (0.4, 0.3, 0.3, 0.0)),
        )

    # -----------------------------------------------------------------------
    # 3b. Iconic Ancient Chinese Military General Back War-Flags (靠旗 / 护背战旗)!
    # -----------------------------------------------------------------------
    def add_general_back_flags(
        self,
        flag_mat: str,
        gold_mat: str,
        chest_pos: tuple[float, float, float],
        scale: float,
        j_chest: int,
        count: int = 4,
    ):
        """Sculpts authentic curved Chinese opera/Tang-Ming general back battle pennants fanning behind the shoulders!"""
        cx, cy, cz = chest_pos
        s = scale
        angles = [-0.58, -0.22, 0.22, 0.58] if count == 4 else [-0.36, 0.36]
        jc = (j_chest, 0, 0, 0)
        for idx, ang in enumerate(angles):
            sa, ca = math.sin(ang), math.cos(ang)
            flen = (0.64 if abs(ang) < 0.35 else 0.56) * s
            # Curved lacquered bamboo flagstaff rising out from armored back-quiver socket!
            base_x = cx + sa * 0.06 * s
            base_y = cy + 0.04 * s
            base_z = cz - 0.135 * s
            pole_pts = []
            for ir in range(5):
                t = ir / 4.0
                px = base_x + sa * (flen * t)
                py = base_y + ca * (flen * t) - (t * t) * 0.05 * s
                pz = base_z - (0.06 + t * 0.16 + t * t * 0.06) * s
                pole_pts.append((px, py, pz, 0.0085 * s, 0.0085 * s))
            self.add_tube_along_curve("wood", pole_pts, 6, lambda _t: (jc, (1, 0, 0, 0)))
            # Golden spearhead finial at tip of flagstaff
            tip = pole_pts[-1]
            self.add_sphere(gold_mat, (tip[0], tip[1] + 0.015 * s, tip[2]), (0.016 * s, 0.026 * s, 0.016 * s), jc, segs_u=8, segs_v=6)

            # Fluttering scalloped silk pennant banner attached to outer upper half of pole!
            f_rows = []
            side_sign = 1.0 if ang >= 0 else -1.0
            for ir in range(5):
                tv = ir / 4.0  # along pole from tip (0) toward mid-shaft (1)
                p_idx = lerp(4.0, 1.35, tv)
                i0 = int(p_idx)
                i1 = min(4, i0 + 1)
                fr = p_idx - i0
                px0 = lerp(pole_pts[i0][0], pole_pts[i1][0], fr)
                py0 = lerp(pole_pts[i0][1], pole_pts[i1][1], fr)
                pz0 = lerp(pole_pts[i0][2], pole_pts[i1][2], fr)
                # Triangular / swallowtail pennant tapering toward trailing edge
                fly = (0.20 * (1.0 - tv * 0.45) + 0.04 * math.sin(tv * math.pi)) * s
                row = []
                for ic in range(4):
                    tu = ic / 3.0
                    wave = math.sin(tu * 3.8 + idx) * 0.022 * s * tu
                    fx = px0 + side_sign * fly * tu * ca
                    fy = py0 - fly * tu * abs(sa) * 0.45 - tu * 0.06 * s
                    fz = pz0 - tu * 0.07 * s + wave
                    row.append((fx, fy, fz))
                f_rows.append(row)
            self.add_thick_sheet(flag_mat, f_rows, lambda _t: (jc, (1, 0, 0, 0)), thickness=0.009 * s)

    # -----------------------------------------------------------------------
    # 4. Sculpted Anatomical Armored Warhorse (Chinese Tang/Han Ferghana Charger!)
    # -----------------------------------------------------------------------
    def sculpt_warhorse(
        self,
        horse_mat: str,
        armor_mat: str,
        gold_mat: str,
        robe_mat: str,
        accent_mat: str,
        hair_mat: str,
        leather_mat: str,
        dark: bool,
        scale: float,
    ):
        """
        Sculpts a realistic, heroic, fully rigged Chinese warhorse facing +Z with hooves at Y = 0.
        Uses joints: HorseBody, HorseNeck, HorseHead, HorseTail,
        H_FL_U/L/H, H_FR_U/L/H, H_BL_U/L/H, H_BR_U/L/H.
        """
        s = scale
        J = self.J
        jb = (J["HorseBody"], 0, 0, 0)
        jn = (J["HorseNeck"], 0, 0, 0)
        jh = (J["HorseHead"], 0, 0, 0)

        # 1. Muscular Horse Barrel / Torso along Z (from croup z=-0.52*s to muscular chest z=+0.50*s)
        # Curve points: (x, y, z, r_side, r_up)
        body_ctrl = [
            (0.0, 0.90 * s, -0.52 * s, 0.05 * s, 0.06 * s),   # tail dock / rump tip
            (0.0, 0.94 * s, -0.44 * s, 0.19 * s, 0.20 * s),   # rounded croup / hindquarters
            (0.0, 0.96 * s, -0.26 * s, 0.22 * s, 0.225 * s),  # powerful haunches
            (0.0, 0.90 * s, -0.04 * s, 0.205 * s, 0.20 * s),  # slight saddle hollow / barrel
            (0.0, 0.95 * s, 0.20 * s, 0.22 * s, 0.235 * s),   # deep ribcage & withers
            (0.0, 0.94 * s, 0.40 * s, 0.205 * s, 0.225 * s),  # broad muscular chest
            (0.0, 0.89 * s, 0.51 * s, 0.10 * s, 0.11 * s),    # chest front curve
        ]
        body_curve = catmull_rom_sample(body_ctrl, 3)
        self.add_tube_along_curve(horse_mat, body_curve, 20, lambda _t: (jb, (1, 0, 0, 0)), uv_repeat_v=2.0)

        # 2. Graceful Heroic Arched Tang Warhorse Neck (昭陵六骏 arched muscular crest!)
        neck_ctrl = [
            (0.0, 0.94 * s, 0.33 * s, 0.165 * s, 0.205 * s),
            (0.0, 1.14 * s, 0.44 * s, 0.132 * s, 0.168 * s),
            (0.0, 1.35 * s, 0.51 * s, 0.104 * s, 0.134 * s),
            (0.0, 1.50 * s, 0.55 * s, 0.084 * s, 0.108 * s),
        ]
        neck_curve = catmull_rom_sample(neck_ctrl, 3)
        self.add_tube_along_curve(
            horse_mat,
            neck_curve,
            18,
            lambda t: ((J["HorseBody"], J["HorseNeck"], J["HorseHead"], 0), (max(0.0, 1.0 - t * 2.2), max(0.0, 1.0 - abs(t - 0.5) * 1.8), max(0.0, (t - 0.55) * 2.2), 0.0)),
            uv_repeat_v=1.5,
        )

        # Contoured Lamellar Horse Neck Barding (鸡颈铠) hugging throat & sides with gilded trim
        barding_rows = []
        for r in range(6):
            t = r / 5.0
            ny = lerp(0.96 * s, 1.44 * s, t)
            nz = lerp(0.49 * s, 0.59 * s, t)
            rw = lerp(0.165 * s, 0.096 * s, t)
            row = []
            for c in range(7):
                a = ((c / 6.0) * 2.0 - 1.0) * 1.40
                row.append((math.sin(a) * rw, ny, nz + math.cos(a) * rw * 0.62 - 0.055 * s))
            barding_rows.append(row)
        self.add_thick_sheet(
            armor_mat,
            barding_rows,
            lambda t: ((J["HorseBody"], J["HorseNeck"], 0, 0), (max(0.0, 1.0 - t * 1.6), min(1.0, t * 1.6), 0, 0)),
            thickness=0.014 * s,
        )

        # Sculpted Multi-Lock Flowing Horse Mane cascading naturally down the dorsal crest!
        mane_mat = hair_mat if dark else "gold_w"
        if not dark:
            # Silver-white flowing mane locks (uses horse_mat with layered swept tufts for real depth!)
            mane_mat = horse_mat
        for lk in range(7):
            t0 = lk / 6.0
            my0 = lerp(1.08 * s, 1.54 * s, t0)
            mz0 = lerp(0.28 * s, 0.49 * s, t0)
            lock_pts = [
                (0.0, my0 + 0.02 * s, mz0 + 0.01 * s, 0.032 * s, 0.034 * s),
                (0.035 * s * (1 if lk % 2 == 0 else -1), my0 - 0.03 * s, mz0 - 0.07 * s, 0.026 * s, 0.026 * s),
                (0.055 * s * (1 if lk % 2 == 0 else -1), my0 - 0.11 * s, mz0 - 0.14 * s, 0.008 * s, 0.009 * s),
            ]
            self.add_tube_along_curve(
                mane_mat,
                lock_pts,
                8,
                lambda _u, tt=t0: ((J["HorseBody"], J["HorseNeck"], J["HorseHead"], 0), (max(0.0, 1.0 - tt * 2.0), max(0.0, 1.0 - abs(tt - 0.5) * 2.0), max(0.0, (tt - 0.5) * 2.0), 0.0)),
            )

        # 3. Anatomically Sculpted Tang Warhorse Head (sculpted brow, orbital ridge, muscular jowl, nostrils, jaw, ears!)
        head_ctrl = [
            (0.0, 1.55 * s, 0.48 * s, 0.090 * s, 0.098 * s),   # poll / cranium
            (0.0, 1.50 * s, 0.58 * s, 0.112 * s, 0.132 * s),   # broad sculpted brow & cheek jowl
            (0.0, 1.41 * s, 0.71 * s, 0.074 * s, 0.092 * s),   # sculpted nasal bridge
            (0.0, 1.32 * s, 0.83 * s, 0.068 * s, 0.078 * s),   # broad flared muzzle & nostrils
            (0.0, 1.27 * s, 0.89 * s, 0.052 * s, 0.056 * s),   # rounded upper lip & chin
        ]
        head_curve = catmull_rom_sample(head_ctrl, 3)
        self.add_tube_along_curve(horse_mat, head_curve, 20, lambda _t: (jh, (1, 0, 0, 0)))
        # Sculpted Muscular Equine Cheek Jowls + Lower Jawbone + Flared Nostril Wings!
        for side in (-1.0, 1.0):
            self.add_sphere(horse_mat, (side * 0.062 * s, 1.43 * s, 0.58 * s), (0.068 * s, 0.092 * s, 0.088 * s), jh, segs_u=12, segs_v=8)
            # Orbital brow ridge above each eye
            self.add_sphere(horse_mat, (side * 0.078 * s, 1.525 * s, 0.625 * s), (0.028 * s, 0.020 * s, 0.036 * s), jh, segs_u=8, segs_v=6)
            # Sculpted flared nostril ridge + dark nostril recess
            self.add_sphere(horse_mat, (side * 0.044 * s, 1.325 * s, 0.835 * s), (0.028 * s, 0.026 * s, 0.034 * s), jh, segs_u=8, segs_v=6)
            self.add_sphere("leather", (side * 0.052 * s, 1.320 * s, 0.855 * s), (0.011 * s, 0.013 * s, 0.010 * s), jh, segs_u=6, segs_v=6)
            # Tall Alert Sculpted Cupped Warhorse Ears!
            ear_pts = [
                (side * 0.054 * s, 1.57 * s, 0.50 * s, 0.024 * s, 0.030 * s),
                (side * 0.072 * s, 1.66 * s, 0.54 * s, 0.017 * s, 0.022 * s),
                (side * 0.064 * s, 1.74 * s, 0.58 * s, 0.004 * s, 0.005 * s),
            ]
            self.add_tube_along_curve(horse_mat, ear_pts, 8, lambda _t: (jh, (1, 0, 0, 0)))
            # Glossy Expressive Dark Warhorse Eyes + Gilded Cheek Blinker Guard
            self.add_sphere("hair", (side * 0.088 * s, 1.495 * s, 0.630 * s), (0.020 * s, 0.021 * s, 0.025 * s), jh, segs_u=10, segs_v=8)
            # Leather bridle cheek-strap & bronze bit ring at mouth corner!
            strap_pts = [
                (side * 0.082 * s, 1.55 * s, 0.52 * s, 0.008 * s, 0.008 * s),
                (side * 0.092 * s, 1.43 * s, 0.66 * s, 0.008 * s, 0.008 * s),
                (side * 0.068 * s, 1.30 * s, 0.80 * s, 0.008 * s, 0.008 * s),
            ]
            self.add_tube_along_curve("leather", strap_pts, 6, lambda _t: (jh, (1, 0, 0, 0)))
            self.add_sphere(gold_mat, (side * 0.068 * s, 1.295 * s, 0.805 * s), (0.018 * s, 0.018 * s, 0.018 * s), jh, segs_u=8, segs_v=6)

        # Ornate Gilded Bronze Chamfron Face-Armor (马面帘) + Brow Gem + Noseband!
        self.add_tube_along_curve(
            gold_mat,
            [(-0.076 * s, 1.335 * s, 0.78 * s, 0.011 * s, 0.011 * s), (0.0, 1.375 * s, 0.825 * s, 0.012 * s, 0.012 * s), (0.076 * s, 1.335 * s, 0.78 * s, 0.011 * s, 0.011 * s)],
            6,
            lambda _t: (jh, (1, 0, 0, 0)),
        )
        chanfron_rows = []
        for r in range(6):
            t = r / 5.0
            cy = lerp(1.58 * s, 1.36 * s, t)
            cz = lerp(0.56 * s, 0.84 * s, t)
            cw = lerp(0.082 * s, 0.042 * s, t)
            chanfron_rows.append([(-cw, cy - 0.018 * s, cz - 0.014 * s), (0.0, cy + 0.026 * s, cz + 0.024 * s), (cw, cy - 0.018 * s, cz - 0.014 * s)])
        self.add_thick_sheet(gold_mat if not dark else armor_mat, chanfron_rows, lambda _t: (jh, (1, 0, 0, 0)), thickness=0.015 * s)
        self.add_sphere("jade_w" if not dark else "gem_b", (0.0, 1.53 * s, 0.65 * s), (0.018 * s, 0.024 * s, 0.016 * s), jh, segs_u=10, segs_v=8)
        # Central chanfron crest spire
        spire = [
            (0.0, 1.57 * s, 0.59 * s, 0.016 * s, 0.016 * s),
            (0.0, 1.68 * s, 0.63 * s, 0.010 * s, 0.010 * s),
            (0.0, 1.77 * s, 0.65 * s if dark else 0.57 * s, 0.003 * s, 0.003 * s),
        ]
        self.add_tube_along_curve(gold_mat, spire, 8, lambda _t: (jh, (1, 0, 0, 0)))

        # 4. Contour-Hugging Sculpted Silk Saddlecloth & Lamellar Barding (贴体具装马铠 — NO flat box skirts!)
        for side in (-1.0, 1.0):
            skirt_rows = []
            for r in range(7):
                tv = r / 6.0
                ang = lerp(0.22, 1.85, tv)
                row = []
                for c in range(9):
                    tu = c / 8.0
                    sz = lerp(-0.43 * s, 0.30 * s, tu)
                    eff_ang = ang * (0.78 + 0.22 * math.sin(tu * math.pi))
                    barrel_rx = (0.222 + 0.020 * math.cos((tu - 0.5) * math.pi)) * s
                    barrel_ry = 0.224 * s
                    cy_b = 0.93 * s - 0.022 * s * math.sin(tu * math.pi)
                    sx = side * (math.sin(eff_ang) * (barrel_rx + 0.032 * s) + math.sin(tu * TAU * 3.0) * 0.006 * s * tv)
                    sy = cy_b + math.cos(eff_ang) * (barrel_ry + 0.030 * s)
                    row.append((sx, sy, sz))
                skirt_rows.append(row)
            self.add_thick_sheet(accent_mat, skirt_rows, lambda _t: (jb, (1, 0, 0, 0)), thickness=0.014 * s, uv_repeat_u=1.8, uv_repeat_v=1.0)
            hem_pts = [skirt_rows[-1][c] for c in range(9)]
            self.add_tube_along_curve(gold_mat, [(*p, 0.016 * s, 0.016 * s) for p in hem_pts], 8, lambda _t: (jb, (1, 0, 0, 0)))

        # Snug Contoured Curved Lamellar Chest Peytral (贴体当胸铠 — follows curved barrel, ZERO flat slab!)
        peytral_rows = []
        for r in range(6):
            tv = r / 5.0
            phi = lerp(-0.32, 0.86, tv)  # curves smoothly around upper-to-lower chest
            row = []
            for c in range(9):
                a = ((c / 8.0) * 2.0 - 1.0) * 1.48
                rad = (0.224 - 0.024 * tv) * s
                px = math.sin(a) * rad * math.cos(phi * 0.55)
                py = 0.94 * s - math.sin(phi) * 0.21 * s
                pz = 0.34 * s + math.cos(a) * rad * 0.86 * math.cos(phi * 0.45)
                row.append((px, py, pz))
            peytral_rows.append(row)
        self.add_thick_sheet(armor_mat, peytral_rows, lambda _t: (jb, (1, 0, 0, 0)), thickness=0.014 * s, uv_repeat_u=1.8, uv_repeat_v=1.0)
        # Gilded lower & upper border rims on horse breastplate
        for rim_row in (peytral_rows[0], peytral_rows[-1]):
            self.add_tube_along_curve(gold_mat, [(*p, 0.012 * s, 0.012 * s) for p in rim_row], 6, lambda _t: (jb, (1, 0, 0, 0)))
        # Central gilded horse-chest medallion + iconic Chinese hanging silk chest tassel (马胸红缨流苏)!
        self.add_sphere(gold_mat, (0.0, 0.91 * s, 0.545 * s), (0.052 * s, 0.052 * s, 0.024 * s), jb, segs_u=12, segs_v=8)
        self.add_loft(
            "plume_b" if dark else "plume_w",
            [
                (0.0, 0.68 * s, 0.545 * s, 0.044 * s, 0.040 * s),
                (0.0, 0.79 * s, 0.548 * s, 0.032 * s, 0.030 * s),
                (0.0, 0.87 * s, 0.545 * s, 0.014 * s, 0.014 * s),
            ],
            12,
            lambda _y, _t: (jb, (1, 0, 0, 0)),
        )

        # High-bridge Ancient Chinese War Saddle (高桥龙头战鞍) + Sleek Sculpted Bronze Stirrup Arches (马镫)!
        self.add_beveled_box(leather_mat, (0.0, 1.11 * s, -0.02 * s), (0.16 * s, 0.030 * s, 0.22 * s), jb)
        self.add_sphere(gold_mat, (0.0, 1.19 * s, 0.17 * s), (0.135 * s, 0.080 * s, 0.034 * s), jb, segs_u=12, segs_v=8)
        self.add_sphere(gold_mat, (0.0, 1.23 * s, -0.21 * s), (0.155 * s, 0.100 * s, 0.036 * s), jb, segs_u=12, segs_v=8)
        for side in (-1.0, 1.0):
            # Leather stirrup strap & sleek bronze U-arch stirrup ring (no chunky foot-box!)
            self.add_tube_along_curve(
                leather_mat,
                [(side * 0.19 * s, 1.05 * s, 0.02 * s, 0.007 * s, 0.007 * s), (side * 0.24 * s, 0.65 * s, 0.04 * s, 0.007 * s, 0.007 * s)],
                6,
                lambda _t: (jb, (1, 0, 0, 0)),
            )
            st_ring = [
                (side * 0.24 * s, 0.65 * s, 0.04 * s, 0.009 * s, 0.009 * s),
                (side * 0.24 * s, 0.61 * s, 0.09 * s, 0.009 * s, 0.009 * s),
                (side * 0.24 * s, 0.56 * s, 0.04 * s, 0.011 * s, 0.009 * s),
                (side * 0.24 * s, 0.61 * s, -0.01 * s, 0.009 * s, 0.009 * s),
                (side * 0.24 * s, 0.65 * s, 0.04 * s, 0.009 * s, 0.009 * s),
            ]
            self.add_tube_along_curve(gold_mat, st_ring, 6, lambda _t: (jb, (1, 0, 0, 0)), cap_start=False, cap_end=False)

        # 5. Four Anatomically Articulated Multi-Jointed Horse Legs (Grounded cleanly at Y = 0.0!)
        leg_specs = [
            ("H_FL", +1.0, +0.32 * s, True),
            ("H_FR", -1.0, +0.32 * s, True),
            ("H_BL", +1.0, -0.34 * s, False),
            ("H_BR", -1.0, -0.34 * s, False),
        ]
        for prefix, side, z_base, is_front in leg_specs:
            ju, jl, jhf = J[f"{prefix}_U"], J[f"{prefix}_L"], J[f"{prefix}_H"]
            lx = side * 0.145 * s
            # Anatomical horse leg curve (front leg straighter; hind leg has sculpted gaskin & hock bend!)
            if is_front:
                pts = [
                    (lx, 0.86 * s, z_base, 0.095 * s, 0.105 * s),          # shoulder/upper arm
                    (lx, 0.64 * s, z_base - 0.01 * s, 0.064 * s, 0.072 * s),  # forearm
                    (lx, 0.44 * s, z_base + 0.01 * s, 0.052 * s, 0.056 * s),  # knee (carpus)
                    (lx, 0.22 * s, z_base - 0.01 * s, 0.038 * s, 0.044 * s),  # cannon bone
                    (lx, 0.11 * s, z_base - 0.02 * s, 0.042 * s, 0.046 * s),  # fetlock joint
                    (lx, 0.04 * s, z_base + 0.03 * s, 0.040 * s, 0.044 * s),  # pastern angled forward
                ]
            else:
                pts = [
                    (lx, 0.90 * s, z_base + 0.04 * s, 0.115 * s, 0.135 * s),  # muscular haunch/stifle
                    (lx, 0.64 * s, z_base + 0.01 * s, 0.074 * s, 0.088 * s),  # gaskin
                    (lx, 0.44 * s, z_base - 0.08 * s, 0.050 * s, 0.062 * s),  # angled hock joint!
                    (lx, 0.22 * s, z_base - 0.05 * s, 0.038 * s, 0.045 * s),  # hind cannon
                    (lx, 0.11 * s, z_base - 0.06 * s, 0.042 * s, 0.046 * s),  # fetlock
                    (lx, 0.04 * s, z_base - 0.01 * s, 0.040 * s, 0.044 * s),  # pastern
                ]
            leg_curve = catmull_rom_sample(pts, 2)

            def leg_skin(t, a=ju, b=jl, c=jhf):
                if t < 0.42:
                    w = smoothstep(0.28, 0.46, t)
                    return ((a, b, 0, 0), (1.0 - w, w, 0, 0))
                if t < 0.80:
                    w = smoothstep(0.72, 0.88, t)
                    return ((b, c, 0, 0), (1.0 - w, w, 0, 0))
                return ((c, 0, 0, 0), (1, 0, 0, 0))

            self.add_tube_along_curve(horse_mat, leg_curve, 12, leg_skin, cap_end=False)

            # Grounded sculpted hoof (Y = 0.0 .. 0.065*s)
            hz = (z_base + 0.045 * s) if is_front else (z_base + 0.005 * s)
            hoof_rings = [
                (lx, 0.000, hz + 0.012 * s, 0.052 * s, 0.058 * s),
                (lx, 0.055 * s, hz, 0.044 * s, 0.048 * s),
            ]
            self.add_loft("leather", hoof_rings, 12, lambda _y, _t, c=jhf: ((c, 0, 0, 0), (1, 0, 0, 0)))

        # 6. Flowing Multi-Strand Sculpted Horsetail (skinned to HorseTail)
        tail_mat = horse_mat if not dark else hair_mat
        for ti, tx_off, tz_off, rad_sc in ((0, 0.0, 0.0, 1.0), (1, -0.042, 0.015, 0.72), (2, +0.042, 0.015, 0.72)):
            tail_ctrl = [
                (tx_off * 0.4 * s, 0.96 * s, (-0.50 + tz_off) * s, 0.034 * s * rad_sc, 0.034 * s * rad_sc),
                (tx_off * 0.9 * s, 0.91 * s, (-0.61 + tz_off) * s, 0.052 * s * rad_sc, 0.056 * s * rad_sc),
                (tx_off * 1.4 * s, 0.70 * s, (-0.70 + tz_off) * s, 0.064 * s * rad_sc, 0.068 * s * rad_sc),
                (tx_off * 1.6 * s, 0.42 * s, (-0.75 + tz_off) * s, 0.050 * s * rad_sc, 0.054 * s * rad_sc),
                (tx_off * 1.3 * s, 0.20 * s, (-0.80 + tz_off) * s, 0.016 * s * rad_sc, 0.018 * s * rad_sc),
            ]
            tail_curve = catmull_rom_sample(tail_ctrl, 3)
            self.add_tube_along_curve(
                tail_mat,
                tail_curve,
                10,
                lambda t: ((J["HorseBody"], J["HorseTail"], 0, 0), (max(0.0, 1.0 - t * 3.0), min(1.0, t * 3.0), 0, 0)),
            )

    # -----------------------------------------------------------------------
    # 5. Export Multi-Material Skinned glTF 2.0 (.glb) with Animations!
    # -----------------------------------------------------------------------
    def export_glb(self, model_name: str, animations: list[dict]) -> tuple[bytes, dict]:
        # Compute smooth normals for all organic smooth groups before packing!
        for sm in self.submeshes.values():
            sm.finalize_smooth_normals()

        bin_blob = bytearray()
        buffer_views = []
        accessors = []

        def align4():
            while len(bin_blob) % 4 != 0:
                bin_blob.append(0)

        def add_view(raw: bytes, target: int | None = None) -> int:
            align4()
            off = len(bin_blob)
            bin_blob.extend(raw)
            bv = {"buffer": 0, "byteOffset": off, "byteLength": len(raw)}
            if target is not None:
                bv["target"] = target
            idx = len(buffer_views)
            buffer_views.append(bv)
            return idx

        def add_acc(bv_idx: int, comp_type: int, count: int, acc_type: str, mins=None, maxs=None) -> int:
            acc = {"bufferView": bv_idx, "componentType": comp_type, "count": count, "type": acc_type}
            if mins is not None:
                acc["min"] = mins
            if maxs is not None:
                acc["max"] = maxs
            idx = len(accessors)
            accessors.append(acc)
            return idx

        materials = []
        primitives = []
        total_verts = 0
        total_tris = 0

        for mat_name, sm in self.submeshes.items():
            if not sm.indices:
                continue
            mat_idx = len(materials)
            mdef = MATERIAL_DEFS.get(mat_name, {"bc": [0.85, 0.85, 0.85, 1.0], "met": 0.2, "rgh": 0.5})
            mat_obj = {
                "name": mat_name,
                "pbrMetallicRoughness": {
                    "baseColorFactor": mdef["bc"],
                    "metallicFactor": mdef["met"],
                    "roughnessFactor": mdef["rgh"],
                },
                "doubleSided": False,
            }
            if "em" in mdef:
                mat_obj["emissiveFactor"] = mdef["em"]
            materials.append(mat_obj)

            vc = len(sm.positions)
            total_verts += vc
            total_tris += len(sm.indices) // 3
            min_p = [1e9, 1e9, 1e9]
            max_p = [-1e9, -1e9, -1e9]
            pos_b = bytearray()
            for p in sm.positions:
                pos_b.extend(struct.pack("<3f", *p))
                for k in range(3):
                    if p[k] < min_p[k]:
                        min_p[k] = p[k]
                    if p[k] > max_p[k]:
                        max_p[k] = p[k]
            nrm_b = b"".join(struct.pack("<3f", *n) for n in sm.normals)
            uv_b = b"".join(struct.pack("<2f", *uv) for uv in sm.uvs)
            jnt_b = b"".join(struct.pack("<4B", *j) for j in sm.joints)
            wgt_b = b"".join(struct.pack("<4f", *w) for w in sm.weights)
            use_u32 = vc > 65535
            idx_b = b"".join(struct.pack("<I" if use_u32 else "<H", ix) for ix in sm.indices)

            primitives.append({
                "attributes": {
                    "POSITION": add_acc(add_view(bytes(pos_b), 34962), 5126, vc, "VEC3", [round(x, 5) for x in min_p], [round(x, 5) for x in max_p]),
                    "NORMAL": add_acc(add_view(nrm_b, 34962), 5126, vc, "VEC3"),
                    "TEXCOORD_0": add_acc(add_view(uv_b, 34962), 5126, vc, "VEC2"),
                    "JOINTS_0": add_acc(add_view(jnt_b, 34962), 5121, vc, "VEC4"),
                    "WEIGHTS_0": add_acc(add_view(wgt_b, 34962), 5126, vc, "VEC4"),
                },
                "indices": add_acc(add_view(idx_b, 34963), 5125 if use_u32 else 5123, len(sm.indices), "SCALAR"),
                "material": mat_idx,
                "mode": 4,
            })

        # Inverse bind matrices
        ibm_b = bytearray()
        for jname in self.joint_names:
            wx, wy, wz = self.wp[jname]
            ibm_b.extend(struct.pack(
                "<16f",
                1.0, 0.0, 0.0, 0.0,
                0.0, 1.0, 0.0, 0.0,
                0.0, 0.0, 1.0, 0.0,
                -wx, -wy, -wz, 1.0,
            ))
        acc_ibm = add_acc(add_view(bytes(ibm_b)), 5126, len(self.joint_names), "MAT4")

        # Node hierarchy
        j_off = 1
        mesh_node = j_off + len(self.joint_names)
        children_map: dict[str, list[int]] = {n: [] for n in self.joint_names}
        for name, parent in self.parents.items():
            if parent is not None:
                children_map[parent].append(j_off + self.J[name])

        nodes = [{"name": f"{model_name}_Root", "children": [j_off + self.J["Root"], mesh_node]}]
        for name in self.joint_names:
            p_name = self.parents[name]
            wx, wy, wz = self.wp[name]
            if p_name is None:
                tx, ty, tz = wx, wy, wz
            else:
                px, py, pz = self.wp[p_name]
                tx, ty, tz = wx - px, wy - py, wz - pz
            node = {
                "name": name,
                "translation": [round(tx, 5), round(ty, 5), round(tz, 5)],
                "rotation": [0.0, 0.0, 0.0, 1.0],
            }
            if children_map[name]:
                node["children"] = children_map[name]
            nodes.append(node)

        nodes.append({"name": f"{model_name}_Mesh", "mesh": 0, "skin": 0})

        # Keyframe Animations
        gltf_anims = []
        for clip_def in animations:
            samplers = []
            channels = []
            for jname, keys in clip_def["rot"].items():
                if jname not in self.J:
                    continue
                times = [k[0] for k in keys]
                quats = [euler_xyz_to_quat(k[1], k[2], k[3]) for k in keys]
                t_b = b"".join(struct.pack("<f", t) for t in times)
                q_b = b"".join(struct.pack("<4f", *q) for q in quats)
                in_a = add_acc(add_view(t_b), 5126, len(times), "SCALAR", [round(min(times), 5)], [round(max(times), 5)])
                out_a = add_acc(add_view(q_b), 5126, len(quats), "VEC4")
                s_i = len(samplers)
                samplers.append({"input": in_a, "output": out_a, "interpolation": "LINEAR"})
                channels.append({"sampler": s_i, "target": {"node": j_off + self.J[jname], "path": "rotation"}})

            for jname, keys in clip_def.get("pos", {}).items():
                if jname not in self.J:
                    continue
                p_name = self.parents[jname]
                px, py, pz = self.wp[p_name] if p_name else (0.0, 0.0, 0.0)
                times = [k[0] for k in keys]
                vecs = [(k[1] - px, k[2] - py, k[3] - pz) for k in keys]
                t_b = b"".join(struct.pack("<f", t) for t in times)
                v_b = b"".join(struct.pack("<3f", *v) for v in vecs)
                in_a = add_acc(add_view(t_b), 5126, len(times), "SCALAR", [round(min(times), 5)], [round(max(times), 5)])
                out_a = add_acc(add_view(v_b), 5126, len(vecs), "VEC3")
                s_i = len(samplers)
                samplers.append({"input": in_a, "output": out_a, "interpolation": "LINEAR"})
                channels.append({"sampler": s_i, "target": {"node": j_off + self.J[jname], "path": "translation"}})

            gltf_anims.append({"name": clip_def["name"], "samplers": samplers, "channels": channels})

        align4()
        gltf = {
            "asset": {
                "version": "2.0",
                "generator": "GameAgent Living Chess Chinese Warrior Sculptor (MIT)",
                "copyright": "Copyright (c) 2026-2027 Kwan Wai-Pang (MIT License)",
            },
            "scene": 0,
            "scenes": [{"name": model_name, "nodes": [0]}],
            "nodes": nodes,
            "skins": [{
                "name": f"{model_name}_Skin",
                "inverseBindMatrices": acc_ibm,
                "skeleton": j_off + self.J["Root"],
                "joints": [j_off + i for i in range(len(self.joint_names))],
            }],
            "meshes": [{"name": f"{model_name}_Geometry", "primitives": primitives}],
            "materials": materials,
            "animations": gltf_anims,
            "accessors": accessors,
            "bufferViews": buffer_views,
            "buffers": [{"byteLength": len(bin_blob)}],
        }

        j_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(j_bytes) % 4 != 0:
            j_bytes += b" "

        total_len = 12 + 8 + len(j_bytes) + 8 + len(bin_blob)
        glb = bytearray()
        glb.extend(struct.pack("<III", 0x46546C67, 2, total_len))
        glb.extend(struct.pack("<II", len(j_bytes), 0x4E4F534A))
        glb.extend(j_bytes)
        glb.extend(struct.pack("<II", len(bin_blob), 0x004E4942))
        glb.extend(bin_blob)

        return bytes(glb), {
            "verts": total_verts,
            "tris": total_tris,
            "mats": len(materials),
            "joints": len(self.joint_names),
            "clips": len(gltf_anims),
            "kb": len(glb) / 1024.0,
        }
