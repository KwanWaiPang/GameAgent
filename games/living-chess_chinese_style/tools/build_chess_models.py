#!/usr/bin/env python3
"""
Deterministic 3D Sculpted Chinese Warrior & Warhorse glTF 2.0 (.glb) Compiler
for Living Chess — Ancient Chinese Military Edition (国际象棋 · 铁甲风云).

Builds 12 DISTINCT, anatomically sculpted, multi-material, rigged & animated .glb models:
  White Army (白玉金甲军): w_p, w_n, w_b, w_r, w_q, w_k
  Black Army (玄铁赤焰军): b_p, b_n, b_b, b_r, b_q, b_k

Run:
  python3 games/living-chess_chinese_style/tools/build_chess_models.py
"""
from __future__ import annotations
import math
import sys
from pathlib import Path

from pbr_textures import generate_all_textures
from sculpt_lib import SculptModel, catmull_rom_sample, lerp, smoothstep

TAU = math.pi * 2.0

# ---------------------------------------------------------------------------
# Skeleton Topologies
# ---------------------------------------------------------------------------
HUMANOID_JOINTS = [
    "Root",
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    "Hair1",      # Ponytail / long hair / beard secondary motion
    "Hair2",
    "PlumeL",     # Left pheasant plume / crown streamer
    "PlumeR",     # Right pheasant plume / crown streamer
    "Cape1",
    "Cape2",
    "ShoulderL",  # +X (Left)
    "ForearmL",
    "HandL",
    "Offhand",    # Shield / Fan / Jade Seal / Offhand dagger
    "ShoulderR",  # -X (Right)
    "ForearmR",
    "HandR",
    "Weapon",
    "WeaponTip",  # World socket for duel sparks & slash arcs!
    "ThighL",
    "ShinL",
    "FootL",
    "ThighR",
    "ShinR",
    "FootR",
]

CAVALRY_JOINTS = [
    "Root",
    "HorseBody",
    "HorseNeck",
    "HorseHead",
    "HorseTail",
    "H_FL_U", "H_FL_L", "H_FL_H",
    "H_FR_U", "H_FR_L", "H_FR_H",
    "H_BL_U", "H_BL_L", "H_BL_H",
    "H_BR_U", "H_BR_L", "H_BR_H",
    # Mounted general mounted atop HorseBody
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    "PlumeL",
    "PlumeR",
    "Cape1",
    "Cape2",
    "ShoulderL",
    "ForearmL",
    "HandL",
    "ShoulderR",
    "ForearmR",
    "HandR",
    "Weapon",
    "WeaponTip",
    "ThighL",
    "ShinL",
    "ThighR",
    "ShinR",
]


def make_humanoid_skeleton(piece: str, color: str):
    female = piece == "q"
    heavy = piece == "r"
    king = piece == "k"
    scale = {"p": 0.90, "b": 1.00, "r": 1.04, "q": 0.98, "k": 1.08}[piece]
    s = scale

    hip_y = 0.88 * s
    spine_y = 1.07 * s
    chest_y = 1.27 * s
    neck_y = 1.43 * s
    head_y = 1.495 * s
    sh_x = (0.184 if female else (0.246 if heavy else (0.220 if king else 0.206))) * s
    sh_y = 1.38 * s
    elb_y = 1.12 * s
    hand_y = 0.88 * s
    hip_x = (0.095 if female else (0.128 if heavy else 0.112)) * s
    knee_y = 0.47 * s
    foot_y = 0.08 * s

    wpn_len = {"p": 1.38, "b": 1.08, "r": 1.34, "q": 1.06 if color == "w" else 1.28, "k": 1.12}[piece] * s

    wp = {
        "Root": (0.0, 0.0, 0.0),
        "Hips": (0.0, hip_y, 0.0),
        "Spine": (0.0, spine_y, 0.0),
        "Chest": (0.0, chest_y, 0.0),
        "Neck": (0.0, neck_y, 0.0),
        "Head": (0.0, head_y, 0.0),
        "Hair1": (0.0, head_y + 0.12 * s, -0.10 * s),
        "Hair2": (0.0, head_y - 0.18 * s, -0.15 * s),
        "PlumeL": (0.06 * s, head_y + 0.26 * s, -0.02 * s),
        "PlumeR": (-0.06 * s, head_y + 0.26 * s, -0.02 * s),
        "Cape1": (0.0, sh_y + 0.01 * s, -0.12 * s),
        "Cape2": (0.0, hip_y, -0.20 * s),
        "ShoulderL": (+sh_x, sh_y, 0.0),
        "ForearmL": (+sh_x + 0.02 * s, elb_y, 0.0),
        "HandL": (+sh_x + 0.02 * s, hand_y, 0.03 * s),
        "Offhand": (+sh_x + 0.03 * s, hand_y, 0.06 * s),
        "ShoulderR": (-sh_x, sh_y, 0.0),
        "ForearmR": (-sh_x - 0.02 * s, elb_y, 0.0),
        "HandR": (-sh_x - 0.02 * s, hand_y, 0.03 * s),
        "Weapon": (-sh_x - 0.02 * s, hand_y, 0.05 * s),
        "WeaponTip": (-sh_x - 0.02 * s, hand_y + wpn_len, 0.06 * s),
        "ThighL": (+hip_x, hip_y - 0.02 * s, 0.0),
        "ShinL": (+hip_x, knee_y, 0.01 * s),
        "FootL": (+hip_x, foot_y, 0.01 * s),
        "ThighR": (-hip_x, hip_y - 0.02 * s, 0.0),
        "ShinR": (-hip_x, knee_y, 0.01 * s),
        "FootR": (-hip_x, foot_y, 0.01 * s),
    }

    parents = {
        "Root": None,
        "Hips": "Root",
        "Spine": "Hips",
        "Chest": "Spine",
        "Neck": "Chest",
        "Head": "Neck",
        "Hair1": "Head",
        "Hair2": "Hair1",
        "PlumeL": "Head",
        "PlumeR": "Head",
        "Cape1": "Chest",
        "Cape2": "Cape1",
        "ShoulderL": "Chest",
        "ForearmL": "ShoulderL",
        "HandL": "ForearmL",
        "Offhand": "HandL",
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
    return wp, parents, s


def make_cavalry_skeleton():
    hs = 0.96  # warhorse scale (fits gracefully on 1.6 square!)
    rs = 0.84  # rider scale sitting in saddle
    seat_y = 1.10 * hs
    seat_z = -0.02 * hs

    sh_x = 0.196 * rs
    sh_y = seat_y + 0.46 * rs
    elb_y = seat_y + 0.23 * rs
    hand_y = seat_y + 0.05 * rs

    wp = {
        "Root": (0.0, 0.0, 0.0),
        "HorseBody": (0.0, 0.92 * hs, 0.0),
        "HorseNeck": (0.0, 1.12 * hs, 0.42 * hs),
        "HorseHead": (0.0, 1.48 * hs, 0.54 * hs),
        "HorseTail": (0.0, 0.95 * hs, -0.52 * hs),
        "H_FL_U": (+0.145 * hs, 0.86 * hs, +0.32 * hs),
        "H_FL_L": (+0.145 * hs, 0.44 * hs, +0.33 * hs),
        "H_FL_H": (+0.145 * hs, 0.11 * hs, +0.30 * hs),
        "H_FR_U": (-0.145 * hs, 0.86 * hs, +0.32 * hs),
        "H_FR_L": (-0.145 * hs, 0.44 * hs, +0.33 * hs),
        "H_FR_H": (-0.145 * hs, 0.11 * hs, +0.30 * hs),
        "H_BL_U": (+0.145 * hs, 0.88 * hs, -0.32 * hs),
        "H_BL_L": (+0.145 * hs, 0.44 * hs, -0.42 * hs),
        "H_BL_H": (+0.145 * hs, 0.11 * hs, -0.40 * hs),
        "H_BR_U": (-0.145 * hs, 0.88 * hs, -0.32 * hs),
        "H_BR_L": (-0.145 * hs, 0.44 * hs, -0.42 * hs),
        "H_BR_H": (-0.145 * hs, 0.11 * hs, -0.40 * hs),
        # Mounted General
        "Hips": (0.0, seat_y, seat_z),
        "Spine": (0.0, seat_y + 0.17 * rs, seat_z),
        "Chest": (0.0, seat_y + 0.35 * rs, seat_z),
        "Neck": (0.0, seat_y + 0.47 * rs, seat_z),
        "Head": (0.0, seat_y + 0.515 * rs, seat_z),
        "PlumeL": (+0.05 * rs, seat_y + 0.76 * rs, seat_z - 0.02 * rs),
        "PlumeR": (-0.05 * rs, seat_y + 0.76 * rs, seat_z - 0.02 * rs),
        "Cape1": (0.0, sh_y, seat_z - 0.13 * rs),
        "Cape2": (0.0, seat_y + 0.05 * rs, seat_z - 0.25 * rs),
        "ShoulderL": (+sh_x, sh_y, seat_z),
        "ForearmL": (+sh_x + 0.02 * rs, elb_y, seat_z + 0.06 * rs),
        "HandL": (+0.12 * rs, hand_y + 0.08 * rs, seat_z + 0.24 * rs),
        "ShoulderR": (-sh_x, sh_y, seat_z),
        "ForearmR": (-sh_x - 0.02 * rs, elb_y, seat_z + 0.04 * rs),
        "HandR": (-sh_x - 0.02 * rs, hand_y + 0.04 * rs, seat_z + 0.12 * rs),
        "Weapon": (-sh_x - 0.02 * rs, hand_y + 0.04 * rs, seat_z + 0.15 * rs),
        "WeaponTip": (-sh_x - 0.02 * rs, hand_y + 1.52 * rs, seat_z + 0.18 * rs),
        "ThighL": (+0.19 * rs, seat_y - 0.04 * rs, seat_z + 0.02 * rs),
        "ShinL": (+0.23 * rs, seat_y - 0.30 * rs, seat_z + 0.15 * rs),
        "ThighR": (-0.19 * rs, seat_y - 0.04 * rs, seat_z + 0.02 * rs),
        "ShinR": (-0.23 * rs, seat_y - 0.30 * rs, seat_z + 0.15 * rs),
    }

    parents = {
        "Root": None,
        "HorseBody": "Root",
        "HorseNeck": "HorseBody",
        "HorseHead": "HorseNeck",
        "HorseTail": "HorseBody",
        "H_FL_U": "HorseBody", "H_FL_L": "H_FL_U", "H_FL_H": "H_FL_L",
        "H_FR_U": "HorseBody", "H_FR_L": "H_FR_U", "H_FR_H": "H_FR_L",
        "H_BL_U": "HorseBody", "H_BL_L": "H_BL_U", "H_BL_H": "H_BL_L",
        "H_BR_U": "HorseBody", "H_BR_L": "H_BR_U", "H_BR_H": "H_BR_L",
        "Hips": "HorseBody",
        "Spine": "Hips",
        "Chest": "Spine",
        "Neck": "Chest",
        "Head": "Neck",
        "PlumeL": "Head",
        "PlumeR": "Head",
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
        "ThighR": "Hips",
        "ShinR": "ThighR",
    }
    return wp, parents, hs, rs


def palette_for(color: str, female: bool = False):
    w = color == "w"
    return {
        "face": ("face_f_w" if female else "face_m_w") if w else ("face_f_b" if female else "face_m_b"),
        "armor": "armor_w" if w else "armor_b",
        "plate": "ivory_plate" if w else "obsidian_plate",
        "gold": "gold_w" if w else "gold_b",
        "robe": "robe_w" if w else "robe_b",
        "accent": "accent_w" if w else "accent_b",
        "shield": "shield_w" if w else "shield_b",
        "tower_shield": "shield_tower_w" if w else "shield_tower_b",
        "plume": "plume_w" if w else "plume_b",
        "gem": "jade_w" if w else "gem_b",
        "glow_blade": "blade_gold" if w else "blade_crimson",
        "horse": "horse_w" if w else "horse_b",
    }


# ---------------------------------------------------------------------------
# Shared Chinese Headgear Sculptor (6 Archetypes x 2 Armies = 12 Unique Crowns/Helms!)
# ---------------------------------------------------------------------------
def add_headgear(m: SculptModel, piece: str, color: str, head_y: float, s: float, pal: dict):
    J = m.J
    jh = (J["Head"], 0, 0, 0)
    dark = color == "b"

    if piece == "p":
        # PAWN: Conical Ming Imperial Dome Helm (兜鍪) for White; Horned Iron Kettle Helm + Ember Visor for Black
        brim_r = 0.136 * s
        helm_rings = [
            (0.0, head_y + 0.145 * s, 0.005 * s, brim_r, brim_r * 1.08),
            (0.0, head_y + 0.175 * s, 0.004 * s, 0.108 * s, 0.118 * s),
            (0.0, head_y + 0.235 * s, 0.002 * s, 0.098 * s, 0.108 * s),
            (0.0, head_y + 0.295 * s, 0.0, 0.058 * s, 0.064 * s),
            (0.0, head_y + 0.345 * s, 0.0, 0.016 * s, 0.018 * s),
            (0.0, head_y + 0.395 * s, 0.0, 0.004 * s, 0.004 * s),
        ]
        m.add_loft(pal["plate"], helm_rings, 20, lambda _y, _t: (jh, (1, 0, 0, 0)))
        # Golden brow band & forehead ornament (眉庇)
        m.add_loft(
            pal["gold"],
            [
                (0.0, head_y + 0.152 * s, 0.008 * s, 0.116 * s, 0.126 * s),
                (0.0, head_y + 0.180 * s, 0.006 * s, 0.112 * s, 0.122 * s),
            ],
            20,
            lambda _y, _t: (jh, (1, 0, 0, 0)),
            cap_bottom=False,
            cap_top=False,
        )
        # Armored cheek & neck-guard curtain (护颊 / 顿项)
        neck_guard = []
        for ir in range(4):
            tv = ir / 3.0
            ny = lerp(head_y + 0.15 * s, head_y + 0.01 * s, tv)
            rad = lerp(0.110 * s, 0.132 * s, tv)
            row = []
            for ic in range(9):
                ang = lerp(math.pi * 0.42, math.pi * 1.58, ic / 8.0)
                row.append((math.sin(ang) * rad, ny, math.cos(ang) * rad * 1.05))
            neck_guard.append(row)
        m.add_thick_sheet(pal["armor"], neck_guard, lambda _t: (jh, (1, 0, 0, 0)), thickness=0.014 * s)

        if dark:
            # Twin curved dark-iron war horns + menacing iron visor with glowing ember eyes!
            for side in (-1.0, 1.0):
                horn = [
                    (side * 0.075 * s, head_y + 0.22 * s, 0.02 * s, 0.020 * s, 0.020 * s),
                    (side * 0.135 * s, head_y + 0.28 * s, 0.04 * s, 0.014 * s, 0.014 * s),
                    (side * 0.145 * s, head_y + 0.37 * s, 0.03 * s, 0.004 * s, 0.004 * s),
                ]
                m.add_tube_along_curve(pal["plate"], horn, 8, lambda _t: (jh, (1, 0, 0, 0)))
            m.add_beveled_box(pal["plate"], (0.0, head_y + 0.13 * s, 0.108 * s), (0.072 * s, 0.032 * s, 0.014 * s), jh)
            for side in (-1.0, 1.0):
                m.add_sphere("gem_b", (side * 0.032 * s, head_y + 0.135 * s, 0.118 * s), (0.014 * s, 0.007 * s, 0.007 * s), jh, segs_u=8, segs_v=6)
        else:
            # Crimson flowing tassel plume on White Imperial spearman helm!
            plume = []
            for ir in range(6):
                t = ir / 5.0
                py = head_y + (0.37 + math.sin(t * 2.2) * 0.05 - t * 0.16) * s
                pz = (-0.01 - t * 0.24) * s
                pw = (0.018 + math.sin(t * math.pi) * 0.032) * s
                plume.append([(-pw, py, pz), (0.0, py + 0.012 * s, pz), (pw, py, pz)])
            m.add_thick_sheet(pal["plume"], plume, lambda t: ((J["Head"], J["PlumeL"], 0, 0), (1.0 - t, t, 0, 0)), thickness=0.016 * s)

    elif piece == "n":
        # CAVALRY KNIGHT: Winged Phoenix Helmet + Iconic Twin Sweeping Pheasant Tail Plumes (凤翅双雉翎盔)!
        helm_rings = [
            (0.0, head_y + 0.155 * s, 0.006 * s, 0.114 * s, 0.122 * s),
            (0.0, head_y + 0.215 * s, 0.004 * s, 0.104 * s, 0.114 * s),
            (0.0, head_y + 0.285 * s, 0.0, 0.072 * s, 0.078 * s),
            (0.0, head_y + 0.355 * s, -0.004 * s, 0.034 * s, 0.038 * s),
            (0.0, head_y + 0.415 * s, -0.005 * s, 0.010 * s, 0.010 * s),
        ]
        m.add_loft(pal["gold"] if not dark else pal["plate"], helm_rings, 18, lambda _y, _t: (jh, (1, 0, 0, 0)))
        m.add_sphere(pal["gold"], (0.0, head_y + 0.195 * s, 0.118 * s), (0.042 * s, 0.034 * s, 0.022 * s), jh, segs_u=10, segs_v=8)
        m.add_sphere(pal["gem"], (0.0, head_y + 0.195 * s, 0.135 * s), (0.016 * s, 0.020 * s, 0.012 * s), jh, segs_u=10, segs_v=8)
        for side in (-1.0, 1.0):
            wing = [
                (side * 0.098 * s, head_y + 0.15 * s, 0.02 * s, 0.016 * s, 0.032 * s),
                (side * 0.142 * s, head_y + 0.22 * s, 0.00 * s, 0.014 * s, 0.040 * s),
                (side * 0.162 * s, head_y + 0.33 * s, -0.04 * s, 0.010 * s, 0.030 * s),
                (side * 0.148 * s, head_y + 0.41 * s, -0.08 * s, 0.004 * s, 0.012 * s),
            ]
            m.add_tube_along_curve(pal["gold"], wing, 8, lambda _t: (jh, (1, 0, 0, 0)))
        for side, j_pl in ((+1.0, J["PlumeL"]), (-1.0, J["PlumeR"])):
            pl_rows = []
            for ir in range(9):
                t = ir / 8.0
                px = side * (0.035 + t * 0.24 + math.sin(t * math.pi) * 0.05) * s
                py = head_y + (0.34 + math.sin(t * math.pi * 0.80) * 0.36 - t * t * 0.22) * s
                pz = (-0.01 - t * 0.82) * s
                pw = (0.014 + math.sin(t * math.pi) * 0.028) * s
                pl_rows.append([(px - pw * 0.5, py + pw * 0.6, pz), (px + pw * 0.5, py - pw * 0.6, pz)])
            m.add_thick_sheet(
                pal["plume"],
                pl_rows,
                lambda t, jp=j_pl: ((J["Head"], jp, 0, 0), (max(0.0, 1.0 - t * 1.8), min(1.0, t * 1.8), 0, 0)),
                thickness=0.010 * s,
                uv_repeat_v=2.0,
            )

    elif piece == "b":
        # BISHOP / STRATEGIST: Noble Scholar Hair-Bun + Jade Lotus Taoist Crown (玉莲道冠) + Golden Hairpin + Tapered Sage Beard!
        m.add_sphere("hair", (0.0, head_y + 0.185 * s, -0.012 * s), (0.098 * s, 0.092 * s, 0.112 * s), jh, segs_u=16, segs_v=12)
        m.add_loft(
            pal["gold"],
            [
                (0.0, head_y + 0.245 * s, -0.005 * s, 0.054 * s, 0.058 * s),
                (0.0, head_y + 0.295 * s, -0.005 * s, 0.062 * s, 0.064 * s),
                (0.0, head_y + 0.355 * s, -0.005 * s, 0.048 * s, 0.052 * s),
                (0.0, head_y + 0.390 * s, -0.005 * s, 0.022 * s, 0.024 * s),
            ],
            14,
            lambda _y, _t: (jh, (1, 0, 0, 0)),
        )
        for side in (-1.0, 1.0):
            petal = [
                (side * 0.044 * s, head_y + 0.27 * s, 0.0, 0.014 * s, 0.020 * s),
                (side * 0.072 * s, head_y + 0.35 * s, 0.01 * s, 0.012 * s, 0.018 * s),
                (side * 0.058 * s, head_y + (0.45 if dark else 0.41) * s, 0.015 * s, 0.004 * s, 0.006 * s),
            ]
            m.add_tube_along_curve(pal["gold"], petal, 8, lambda _t: (jh, (1, 0, 0, 0)))
        pin = [
            (-0.145 * s, head_y + 0.31 * s, -0.005 * s, 0.008 * s, 0.008 * s),
            (0.0, head_y + 0.31 * s, -0.005 * s, 0.009 * s, 0.009 * s),
            (+0.145 * s, head_y + 0.31 * s, -0.005 * s, 0.008 * s, 0.008 * s),
        ]
        m.add_tube_along_curve(pal["gold"], pin, 8, lambda _t: (jh, (1, 0, 0, 0)))
        m.add_sphere(pal["gem"], (0.0, head_y + 0.31 * s, 0.058 * s), (0.022 * s, 0.028 * s, 0.016 * s), jh, segs_u=10, segs_v=8)
        for side, j_pl in ((+1.0, J["PlumeL"]), (-1.0, J["PlumeR"])):
            rib = []
            for ir in range(6):
                t = ir / 5.0
                rx = side * (0.035 + t * 0.045) * s
                ry = head_y + (0.24 - t * 0.48) * s
                rz = (-0.09 - t * 0.14) * s
                rib.append([(rx - 0.022 * s, ry, rz), (rx + 0.022 * s, ry, rz)])
            m.add_thick_sheet(pal["accent"], rib, lambda t, jp=j_pl: ((J["Head"], jp, 0, 0), (1.0 - t, t, 0, 0)), thickness=0.010 * s)
        # Sculpted Tapered Scholar Goatee (hugging chin organically, tapering to a point!)
        beard_pts = [
            (0.0, head_y + 0.038 * s, 0.090 * s, 0.042 * s, 0.024 * s),
            (0.0, head_y - 0.030 * s, 0.102 * s, 0.036 * s, 0.020 * s),
            (0.0, head_y - 0.125 * s, 0.098 * s, 0.024 * s, 0.014 * s),
            (0.0, head_y - 0.215 * s, 0.088 * s, 0.005 * s, 0.004 * s),
        ]
        m.add_tube_along_curve("hair", catmull_rom_sample(beard_pts, 2), 10, lambda t: ((J["Head"], J["Hair1"], 0, 0), (1.0 - t * 0.5, t * 0.5, 0, 0)))

    elif piece == "r":
        # ROOK / SIEGE GUARDIAN: Fearsome Tang/Ming Domed Heavy General Helmet (重甲铁兜鍪) + Sculpted Watchtower Crown Collar!
        helm_rings = [
            (0.0, head_y + 0.148 * s, 0.008 * s, 0.128 * s, 0.136 * s),
            (0.0, head_y + 0.215 * s, 0.004 * s, 0.118 * s, 0.128 * s),
            (0.0, head_y + 0.278 * s, 0.001 * s, 0.106 * s, 0.114 * s),
            (0.0, head_y + 0.315 * s, 0.0, 0.072 * s, 0.078 * s),
            (0.0, head_y + 0.365 * s, 0.0, 0.020 * s, 0.022 * s),
            (0.0, head_y + 0.410 * s, 0.0, 0.005 * s, 0.005 * s),
        ]
        m.add_loft(pal["plate"], helm_rings, 22, lambda _y, _t: (jh, (1, 0, 0, 0)))
        # Sculpted Golden Crown Collar & Refined Architectural Fortress Battlement Crest (sleek low-profile merlons!)
        m.add_loft(
            pal["gold"],
            [
                (0.0, head_y + 0.252 * s, 0.002 * s, 0.114 * s, 0.122 * s),
                (0.0, head_y + 0.290 * s, 0.001 * s, 0.118 * s, 0.126 * s),
            ],
            22,
            lambda _y, _t: (jh, (1, 0, 0, 0)),
            cap_bottom=False,
            cap_top=False,
        )
        for i in range(6):
            ang = (i / 6.0) * TAU + math.pi / 6.0
            mx = math.sin(ang) * 0.106 * s
            mz = math.cos(ang) * 0.112 * s
            m.add_beveled_box(pal["gold"], (mx, head_y + 0.310 * s, mz), (0.026 * s, 0.026 * s, 0.016 * s), jh, rot=(0.0, ang, 0.0))
        # Full Sweeping Armored Forehead Brow Visor Rim (眉庇) + Top Crimson War Tassel Plume!
        brow_rim = []
        for ic in range(9):
            a = lerp(-1.18, 1.18, ic / 8.0)
            brow_rim.append((math.sin(a) * 0.130 * s, head_y + 0.155 * s + math.cos(a) * 0.012 * s, math.cos(a) * 0.138 * s + 0.008 * s, 0.013 * s, 0.014 * s))
        m.add_tube_along_curve(pal["gold"], brow_rim, 8, lambda _t: (jh, (1, 0, 0, 0)))
        m.add_sphere(pal["gem"], (0.0, head_y + 0.212 * s, 0.128 * s), (0.018 * s, 0.022 * s, 0.014 * s), jh, segs_u=10, segs_v=8)
        # Heroic top helm plume tuft emerging from the golden finial!
        m.add_loft(
            pal["plume"],
            [
                (0.0, head_y + 0.355 * s, -0.02 * s, 0.044 * s, 0.044 * s),
                (0.0, head_y + 0.415 * s, 0.0, 0.016 * s, 0.016 * s),
            ],
            10,
            lambda _y, _t: (jh, (1, 0, 0, 0)),
        )
        # Flared Lamellar Cheek & Neck-Guard Curtain (重甲顿项护颈)
        ng_rows = []
        for ir in range(5):
            tv = ir / 4.0
            ny = lerp(head_y + 0.155 * s, head_y - 0.015 * s, tv)
            rad = lerp(0.112 * s, 0.148 * s, tv)
            row = []
            for ic in range(9):
                ang = lerp(math.pi * 0.34, math.pi * 1.66, ic / 8.0)
                row.append((math.sin(ang) * rad, ny, math.cos(ang) * rad * 1.04))
            ng_rows.append(row)
        m.add_thick_sheet(pal["armor"], ng_rows, lambda _t: (jh, (1, 0, 0, 0)), thickness=0.016 * s)
        # Tapered powerful warrior chin beard & mustache
        beard_pts = [
            (0.0, head_y + 0.036 * s, 0.092 * s, 0.048 * s, 0.024 * s),
            (0.0, head_y - 0.035 * s, 0.100 * s, 0.038 * s, 0.018 * s),
            (0.0, head_y - 0.095 * s, 0.094 * s, 0.012 * s, 0.009 * s),
        ]
        m.add_tube_along_curve("hair", beard_pts, 10, lambda _t: (jh, (1, 0, 0, 0)))

    elif piece == "q":
        # QUEEN / FEMALE MARSHAL — HERO PIECE matching preview.jpg!!
        # Sculpted Hair Cap + Delicate 3D Side Hair Locks framing her cheekbones!
        m.add_sphere("hair", (0.0, head_y + 0.175 * s, -0.014 * s), (0.094 * s, 0.090 * s, 0.106 * s), jh, segs_u=18, segs_v=12)
        for side in (-1.0, 1.0):
            lock = [
                (side * 0.072 * s, head_y + 0.19 * s, 0.052 * s, 0.020 * s, 0.015 * s),
                (side * 0.088 * s, head_y + 0.12 * s, 0.044 * s, 0.018 * s, 0.016 * s),
                (side * 0.084 * s, head_y + 0.02 * s, 0.036 * s, 0.014 * s, 0.014 * s),
                (side * 0.075 * s, head_y - 0.08 * s, 0.020 * s, 0.006 * s, 0.007 * s),
            ]
            m.add_tube_along_curve("hair", catmull_rom_sample(lock, 2), 8, lambda _t: (jh, (1, 0, 0, 0)))

        if not dark:
            # WHITE MARSHAL: Lush Multi-Strand Billowing High Ponytail + Open-Faced Golden Phoenix War-Helm (matches preview.jpg!)
            for li, (xo, zo, rsc, len_sc) in enumerate([
                (0.0, 0.0, 1.0, 1.0),
                (-0.036, 0.010, 0.72, 0.90),
                (+0.036, 0.010, 0.72, 0.90),
                (-0.022, -0.022, 0.65, 0.80),
                (+0.022, -0.022, 0.65, 0.80),
            ]):
                pony_ctrl = [
                    (xo * 0.4 * s, head_y + 0.24 * s, (-0.07 + zo * 0.4) * s, 0.034 * s * rsc, 0.034 * s * rsc),
                    (xo * 1.1 * s, head_y + 0.23 * s, (-0.17 + zo) * s, 0.044 * s * rsc, 0.040 * s * rsc),
                    (xo * 1.5 * s, head_y + (0.04 * len_sc) * s, (-0.23 + zo) * s, 0.046 * s * rsc, 0.038 * s * rsc),
                    (xo * 1.6 * s, head_y - (0.20 * len_sc) * s, (-0.25 + zo) * s, 0.034 * s * rsc, 0.028 * s * rsc),
                    (xo * 1.3 * s, head_y - (0.38 * len_sc) * s, (-0.23 + zo) * s, 0.010 * s * rsc, 0.009 * s * rsc),
                ]
                m.add_tube_along_curve(
                    "hair",
                    catmull_rom_sample(pony_ctrl, 3),
                    10,
                    lambda t: ((J["Head"], J["Hair1"], J["Hair2"], 0), (max(0.0, 1.0 - t * 2.4), max(0.0, 1.0 - abs(t - 0.45) * 2.0), max(0.0, (t - 0.35) * 1.54), 0.0)),
                )
            # Sleek Golden Hair-Crown Collar gripping high ponytail
            m.add_loft(
                pal["gold"],
                [(0.0, head_y + 0.22 * s, -0.095 * s, 0.046 * s, 0.046 * s), (0.0, head_y + 0.26 * s, -0.105 * s, 0.042 * s, 0.042 * s)],
                12,
                lambda _y, _t: (jh, (1, 0, 0, 0)),
            )
            # Open-Faced Sculpted Imperial Phoenix War-Helm (金凤朝冠盔 — sleek dome + cheek-wings hugging jaw!)
            crown_rings = [
                (0.0, head_y + 0.175 * s, 0.006 * s, 0.098 * s, 0.108 * s),
                (0.0, head_y + 0.222 * s, 0.000 * s, 0.092 * s, 0.102 * s),
                (0.0, head_y + 0.268 * s, -0.006 * s, 0.068 * s, 0.074 * s),
                (0.0, head_y + 0.305 * s, -0.012 * s, 0.032 * s, 0.036 * s),
            ]
            m.add_loft(pal["gold"], crown_rings, 22, lambda _y, _t: (jh, (1, 0, 0, 0)))
            # Delicate arched forehead tiara brow + rising phoenix-beak spire + jade gem!
            brow = [
                (-0.088 * s, head_y + 0.165 * s, 0.065 * s, 0.011 * s, 0.014 * s),
                (-0.048 * s, head_y + 0.195 * s, 0.100 * s, 0.013 * s, 0.016 * s),
                (0.0, head_y + 0.176 * s, 0.112 * s, 0.015 * s, 0.018 * s),
                (+0.048 * s, head_y + 0.195 * s, 0.100 * s, 0.013 * s, 0.016 * s),
                (+0.088 * s, head_y + 0.165 * s, 0.065 * s, 0.011 * s, 0.014 * s),
            ]
            m.add_tube_along_curve(pal["gold"], catmull_rom_sample(brow, 2), 8, lambda _t: (jh, (1, 0, 0, 0)))
            crest = [
                (0.0, head_y + 0.20 * s, 0.106 * s, 0.015 * s, 0.011 * s),
                (0.0, head_y + 0.30 * s, 0.106 * s, 0.011 * s, 0.009 * s),
                (0.0, head_y + 0.40 * s, 0.084 * s, 0.003 * s, 0.003 * s),
            ]
            m.add_tube_along_curve(pal["gold"], crest, 8, lambda _t: (jh, (1, 0, 0, 0)))
            m.add_sphere("jade_w", (0.0, head_y + 0.212 * s, 0.115 * s), (0.015 * s, 0.020 * s, 0.011 * s), jh, segs_u=10, segs_v=8)
            for side in (-1.0, 1.0):
                # Sculpted cheek-guard wings sweeping from jaw up into flared phoenix crest wings!
                wing = [
                    (side * 0.078 * s, head_y + 0.068 * s, 0.056 * s, 0.008 * s, 0.016 * s),
                    (side * 0.094 * s, head_y + 0.145 * s, 0.044 * s, 0.011 * s, 0.024 * s),
                    (side * 0.122 * s, head_y + 0.245 * s, 0.008 * s, 0.010 * s, 0.022 * s),
                    (side * 0.132 * s, head_y + 0.345 * s, -0.028 * s, 0.003 * s, 0.008 * s),
                ]
                m.add_tube_along_curve(pal["gold"], catmull_rom_sample(wing, 2), 8, lambda _t: (jh, (1, 0, 0, 0)))
            for side, j_pl in ((+1.0, J["PlumeL"]), (-1.0, J["PlumeR"])):
                pl_rows = []
                for ir in range(10):
                    t = ir / 9.0
                    px = side * (0.032 + t * 0.24 + math.sin(t * math.pi) * 0.065) * s
                    py = head_y + (0.30 + math.sin(t * math.pi * 0.85) * 0.36 - t * t * 0.22) * s
                    pz = (-0.02 - t * 0.78) * s
                    pw = (0.011 + math.sin(t * math.pi) * 0.024) * s
                    pl_rows.append([(px - pw * 0.5, py + pw * 0.6, pz), (px + pw * 0.5, py - pw * 0.6, pz)])
                m.add_thick_sheet(pal["plume"], pl_rows, lambda t, jp=j_pl: ((J["Head"], jp, 0, 0), (max(0.0, 1.0 - t * 1.8), min(1.0, t * 1.8), 0, 0)), thickness=0.007 * s)
        else:
            # BLACK MARSHAL: Multi-Strand Cascading Raven Hair + Faceted Obsidian Dragon-Antler War-Crown (matches preview.jpg!)
            for li, (xo, zo, rsc, len_sc) in enumerate([
                (0.0, 0.0, 1.0, 1.0),
                (-0.055, 0.015, 0.78, 0.92),
                (+0.055, 0.015, 0.78, 0.92),
                (-0.095, 0.035, 0.62, 0.78),
                (+0.095, 0.035, 0.62, 0.78),
            ]):
                strand = [
                    (xo * 0.75 * s, head_y + 0.19 * s, (-0.08 + zo) * s, 0.038 * s * rsc, 0.028 * s * rsc),
                    (xo * 1.15 * s, head_y + 0.02 * s, (-0.12 + zo) * s, 0.044 * s * rsc, 0.030 * s * rsc),
                    (xo * 1.45 * s, head_y - (0.18 * len_sc) * s, (-0.15 + zo) * s, 0.036 * s * rsc, 0.026 * s * rsc),
                    (xo * 1.65 * s, head_y - (0.38 * len_sc) * s, (-0.17 + zo) * s, 0.012 * s * rsc, 0.010 * s * rsc),
                ]
                m.add_tube_along_curve(
                    "hair",
                    catmull_rom_sample(strand, 3),
                    8,
                    lambda t: ((J["Head"], J["Hair1"], J["Hair2"], 0), (max(0.0, 1.0 - t * 2.2), max(0.0, 1.0 - abs(t - 0.5) * 2.0), max(0.0, (t - 0.35) * 1.54), 0.0)),
                )
            # Sleek burnished obsidian steel crown band + forehead dragon peak + ruby gem
            diadem_rings = [
                (0.0, head_y + 0.170 * s, 0.008 * s, 0.100 * s, 0.110 * s),
                (0.0, head_y + 0.220 * s, 0.005 * s, 0.104 * s, 0.114 * s),
            ]
            m.add_loft(pal["plate"], diadem_rings, 20, lambda _y, _t: (jh, (1, 0, 0, 0)), cap_top=False, cap_bottom=False)
            m.add_tube_along_curve(
                pal["gold"],
                [
                    (-0.088 * s, head_y + 0.172 * s, 0.068 * s, 0.010 * s, 0.012 * s),
                    (0.0, head_y + 0.168 * s, 0.114 * s, 0.014 * s, 0.016 * s),
                    (+0.088 * s, head_y + 0.172 * s, 0.068 * s, 0.010 * s, 0.012 * s),
                ],
                8,
                lambda _t: (jh, (1, 0, 0, 0)),
            )
            m.add_tube_along_curve(
                pal["plate"],
                [
                    (0.0, head_y + 0.18 * s, 0.110 * s, 0.018 * s, 0.012 * s),
                    (0.0, head_y + 0.29 * s, 0.108 * s, 0.012 * s, 0.009 * s),
                    (0.0, head_y + 0.39 * s, 0.092 * s, 0.003 * s, 0.003 * s),
                ],
                6,
                lambda _t: (jh, (1, 0, 0, 0)),
                smooth=False,
            )
            m.add_sphere("gem_b", (0.0, head_y + 0.212 * s, 0.118 * s), (0.015 * s, 0.021 * s, 0.012 * s), jh, segs_u=10, segs_v=8)
            for side in (-1.0, 1.0):
                # Sharp faceted notched Obsidian Dragon-Antler Horns (6-sided angular facets + forked dragon tines!)
                horn = [
                    (side * 0.064 * s, head_y + 0.195 * s, 0.066 * s, 0.022 * s, 0.022 * s),
                    (side * 0.108 * s, head_y + 0.275 * s, 0.056 * s, 0.017 * s, 0.017 * s),
                    (side * 0.122 * s, head_y + 0.380 * s, 0.032 * s, 0.011 * s, 0.011 * s),
                    (side * 0.090 * s, head_y + 0.485 * s, 0.016 * s, 0.003 * s, 0.003 * s),
                ]
                m.add_tube_along_curve(pal["plate"], catmull_rom_sample(horn, 2), 6, lambda _t: (jh, (1, 0, 0, 0)), smooth=False)
                # Forked outer dragon antler tine + bronze ear-crown flare
                tine = [
                    (side * 0.106 * s, head_y + 0.285 * s, 0.050 * s, 0.012 * s, 0.012 * s),
                    (side * 0.162 * s, head_y + 0.355 * s, 0.025 * s, 0.007 * s, 0.007 * s),
                    (side * 0.178 * s, head_y + 0.415 * s, 0.010 * s, 0.002 * s, 0.002 * s),
                ]
                m.add_tube_along_curve(pal["plate"], tine, 6, lambda _t: (jh, (1, 0, 0, 0)), smooth=False)
                sp2 = [
                    (side * 0.094 * s, head_y + 0.18 * s, 0.025 * s, 0.010 * s, 0.014 * s),
                    (side * 0.148 * s, head_y + 0.28 * s, -0.018 * s, 0.003 * s, 0.005 * s),
                ]
                m.add_tube_along_curve(pal["gold"], sp2, 6, lambda _t: (jh, (1, 0, 0, 0)))

    elif piece == "k":
        # KING / EMPEROR: Iconic Chinese Twelve-Tassel Imperial Mian-Guan Dragon Crown (十二旒龙冕) + Natural Sovereign Beard!
        m.add_loft(
            pal["plate"] if dark else "hair",
            [
                (0.0, head_y + 0.165 * s, 0.004 * s, 0.106 * s, 0.116 * s),
                (0.0, head_y + 0.242 * s, 0.0, 0.096 * s, 0.106 * s),
                (0.0, head_y + 0.285 * s, -0.004 * s, 0.072 * s, 0.080 * s),
            ],
            20,
            lambda _y, _t: (jh, (1, 0, 0, 0)),
        )
        m.add_loft(
            pal["gold"],
            [
                (0.0, head_y + 0.172 * s, 0.006 * s, 0.110 * s, 0.120 * s),
                (0.0, head_y + 0.208 * s, 0.006 * s, 0.108 * s, 0.118 * s),
            ],
            20,
            lambda _y, _t: (jh, (1, 0, 0, 0)),
            cap_bottom=False,
            cap_top=False,
        )
        m.add_sphere(pal["gem"], (0.0, head_y + 0.190 * s, 0.120 * s), (0.016 * s, 0.020 * s, 0.012 * s), jh, segs_u=10, segs_v=8)
        m.add_tube_along_curve(
            pal["gold"],
            [(-0.165 * s, head_y + 0.22 * s, 0.0, 0.008 * s, 0.008 * s), (+0.165 * s, head_y + 0.22 * s, 0.0, 0.008 * s, 0.008 * s)],
            8,
            lambda _t: (jh, (1, 0, 0, 0)),
        )
        # Sleek Lacquered Imperial Mortarboard (冕板) + Carved Golden Dragon Finial Ridge atop Crown!
        m.add_beveled_box("obsidian_plate", (0.0, head_y + 0.298 * s, 0.008 * s), (0.162 * s, 0.012 * s, 0.218 * s), jh, rot=(0.05, 0.0, 0.0))
        m.add_beveled_box(pal["gold"], (0.0, head_y + 0.310 * s, 0.008 * s), (0.168 * s, 0.006 * s, 0.224 * s), jh, rot=(0.05, 0.0, 0.0))
        # Arched imperial golden dragon crest running along center top of the crown!
        d_ridge = [
            (0.0, head_y + 0.316 * s, -0.14 * s, 0.012 * s, 0.016 * s),
            (0.0, head_y + 0.360 * s, -0.02 * s, 0.015 * s, 0.024 * s),
            (0.0, head_y + 0.382 * s, +0.08 * s, 0.014 * s, 0.022 * s),
            (0.0, head_y + 0.345 * s, +0.16 * s, 0.006 * s, 0.010 * s),
        ]
        m.add_tube_along_curve(pal["gold"], catmull_rom_sample(d_ridge, 2), 8, lambda _t: (jh, (1, 0, 0, 0)))
        if dark:
            for side in (-1.0, 1.0):
                h_pts = [
                    (side * 0.095 * s, head_y + 0.31 * s, 0.04 * s, 0.016 * s, 0.016 * s),
                    (side * 0.145 * s, head_y + 0.41 * s, 0.02 * s, 0.004 * s, 0.004 * s),
                ]
                m.add_tube_along_curve(pal["gold"], h_pts, 6, lambda _t: (jh, (1, 0, 0, 0)))

        # Crisp Carved Jade/Pearl Bead Tassels (玉旒) front & back on visible golden silk cords!
        bead_mat = "pearl_w" if not dark else "gem_b"
        for z_end in (+0.205 * s, -0.195 * s):
            for idx_b in range(-3, 4):
                bx = idx_b * 0.044 * s
                m.add_tube_along_curve(
                    pal["gold"],
                    [(bx, head_y + 0.292 * s, z_end, 0.0045 * s, 0.0045 * s), (bx, head_y + 0.168 * s, z_end, 0.0045 * s, 0.0045 * s)],
                    6,
                    lambda _t: (jh, (1, 0, 0, 0)),
                )
                for b_step in range(4):
                    by = head_y + (0.268 - b_step * 0.030) * s
                    m.add_sphere(bead_mat if b_step % 2 == 0 else pal["gold"], (bx, by, z_end), (0.0078 * s, 0.0082 * s, 0.0078 * s), jh, segs_u=8, segs_v=6)

        # Majestic Natural Sculpted Imperial Beard (3 layered locks + refined subtle mustache + temple sideburns!)
        for bi, (bxo, rsc, blen) in enumerate([(0.0, 1.0, 1.0), (-0.028, 0.65, 0.78), (+0.028, 0.65, 0.78)]):
            beard_pts = [
                (bxo * 0.8 * s, head_y + 0.046 * s, 0.088 * s, 0.038 * s * rsc, 0.022 * s * rsc),
                (bxo * 1.0 * s, head_y - 0.030 * s * blen, 0.098 * s, 0.034 * s * rsc, 0.018 * s * rsc),
                (bxo * 0.9 * s, head_y - 0.125 * s * blen, 0.094 * s, 0.022 * s * rsc, 0.012 * s * rsc),
                (bxo * 0.6 * s, head_y - 0.215 * s * blen, 0.084 * s, 0.005 * s * rsc, 0.004 * s * rsc),
            ]
            m.add_tube_along_curve("hair", catmull_rom_sample(beard_pts, 2), 10, lambda t: ((J["Head"], J["Hair1"], 0, 0), (1.0 - t * 0.5, t * 0.5, 0, 0)))
        # Continuous dignified curved imperial mustache seated cleanly across upper lip!
        must_arc = [
            (-0.070 * s, head_y + 0.036 * s, 0.088 * s, 0.003 * s, 0.004 * s),
            (-0.040 * s, head_y + 0.068 * s, 0.112 * s, 0.0068 * s, 0.0068 * s),
            (0.0, head_y + 0.077 * s, 0.120 * s, 0.0074 * s, 0.0074 * s),
            (+0.040 * s, head_y + 0.068 * s, 0.112 * s, 0.0068 * s, 0.0068 * s),
            (+0.070 * s, head_y + 0.036 * s, 0.088 * s, 0.003 * s, 0.004 * s),
        ]
        m.add_tube_along_curve("hair", catmull_rom_sample(must_arc, 2), 8, lambda _t: (jh, (1, 0, 0, 0)))


# ---------------------------------------------------------------------------
# Shared Chinese Weapons & Offhand Sculptor (Held in HandR/Weapon & HandL/Offhand!)
# ---------------------------------------------------------------------------
def add_weapons(m: SculptModel, piece: str, color: str, s: float, pal: dict):
    J = m.J
    dark = color == "b"
    wx, wy, wz = m.wp["Weapon"]
    jw = (J["Weapon"], 0, 0, 0)

    if piece == "p":
        # RIGHT: Long Chinese Red-Tasseled Spear (红缨枪) / Obsidian Barbed Spear (玄铁倒钩枪)
        m.add_loft("wood", [(wx, wy - 0.58 * s, wz, 0.018 * s, 0.018 * s), (wx, wy + 1.05 * s, wz, 0.020 * s, 0.020 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Gilded butt spike & spearhead socket collar
        m.add_loft(pal["gold"], [(wx, wy - 0.68 * s, wz, 0.003 * s, 0.003 * s), (wx, wy - 0.58 * s, wz, 0.024 * s, 0.024 * s)], 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
        m.add_loft(pal["gold"], [(wx, wy + 1.02 * s, wz, 0.026 * s, 0.026 * s), (wx, wy + 1.09 * s, wz, 0.022 * s, 0.028 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Flowing horsehair tassel (红缨)
        m.add_loft(pal["plume"], [(wx, wy + 0.88 * s, wz, 0.048 * s, 0.048 * s), (wx, wy + 1.03 * s, wz, 0.022 * s, 0.022 * s)], 12, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Leaf-shaped beveled diamond spearhead
        spear_poly = [
            (0.0, 1.08 * s),
            (0.042 * s, 1.15 * s),
            (0.032 * s, 1.24 * s),
            (0.0, 1.44 * s),
            (-0.032 * s, 1.24 * s),
            (-0.042 * s, 1.15 * s),
        ]
        m.add_sculpted_blade_yz("blade_steel", (wx, wy, wz), spear_poly, 0.012 * s, 0.003 * s, jw)
        if dark:
            # Side armor-piercing barbs
            for z_s in (-1.0, 1.0):
                m.add_beveled_box(pal["gold"], (wx, wy + 1.10 * s, wz + z_s * 0.055 * s), (0.008 * s, 0.014 * s, 0.042 * s), jw, rot=(z_s * -0.45, 0.0, 0.0))

        # LEFT: Sculpted Domed Round Shield (团牌) facing outward/forward (+X/+Z)!
        ox, oy, oz = m.wp["Offhand"]
        jo = (J["Offhand"], 0, 0, 0)
        sh_r = 0.285 * s
        # Domed circular face mapped cleanly onto shield_w / shield_b UVs!
        sm = m.sub(pal["shield"])
        sg = sm.next_smooth_group()
        scx, scy, scz = ox + 0.06 * s, oy + 0.04 * s, oz + 0.05 * s
        # Shield normal points outward toward (+0.65, 0, +0.76) so it protects the warrior heroically!
        nx_s, nz_s = 0.55, 0.835
        tx_s, tz_s = -nz_s, nx_s  # tangent in XZ
        rings_sh = []
        n_rad = 4
        n_ang = 24
        for ir in range(n_rad + 1):
            frac = ir / n_rad
            r_cur = sh_r * frac
            dome = (1.0 - frac * frac) * 0.072 * s
            ring = []
            for ia in range(n_ang + 1):
                a = (ia / n_ang) * TAU
                ca, sa = math.cos(a), math.sin(a)
                px = scx + tx_s * (ca * r_cur) + nx_s * dome
                py = scy + sa * r_cur
                pz = scz + tz_s * (ca * r_cur) + nz_s * dome
                u = 0.5 + ca * frac * 0.49
                v = 0.5 - sa * frac * 0.49
                ring.append(sm.add_v((px, py, pz), (nx_s, 0.0, nz_s), (u, v), jo, (1, 0, 0, 0), sg=sg))
            rings_sh.append(ring)
        for ir in range(n_rad):
            for ia in range(n_ang):
                sm.add_quad(rings_sh[ir][ia], rings_sh[ir + 1][ia], rings_sh[ir + 1][ia + 1], rings_sh[ir][ia + 1])
        # Clean concave backing face strictly BEHIND the domed front (ZERO poke-through!) + Gilded Bronze Rim Torus!
        sm_bk = m.sub("leather")
        back_c = sm_bk.add_v((scx - nx_s * 0.018 * s, scy, scz - nz_s * 0.018 * s), (-nx_s, 0.0, -nz_s), (0.5, 0.5), jo, (1, 0, 0, 0), sg=0)
        back_rim = []
        rim_pts = []
        for ia in range(n_ang + 1):
            a = (ia / n_ang) * TAU
            ca, sa = math.cos(a), math.sin(a)
            bx = scx + tx_s * (ca * sh_r) - nx_s * 0.012 * s
            by = scy + sa * sh_r
            bz = scz + tz_s * (ca * sh_r) - nz_s * 0.012 * s
            back_rim.append(sm_bk.add_v((bx, by, bz), (-nx_s, 0.0, -nz_s), (0.5 + ca * 0.45, 0.5 - sa * 0.45), jo, (1, 0, 0, 0), sg=0))
            rim_pts.append((scx + tx_s * (ca * sh_r), scy + sa * sh_r, scz + tz_s * (ca * sh_r), 0.018 * s, 0.018 * s))
        for ia in range(n_ang):
            sm_bk.add_tri(back_c, back_rim[ia + 1], back_rim[ia])
        m.add_tube_along_curve(pal["gold"], rim_pts, 8, lambda _t: (jo, (1, 0, 0, 0)), cap_start=False, cap_end=False)
        # Embossed Central Bronze Boss Dome!
        m.add_sphere(pal["gold"], (scx + nx_s * 0.072 * s, scy, scz + nz_s * 0.072 * s), (0.048 * s, 0.048 * s, 0.048 * s), jo, segs_u=12, segs_v=8)

    elif piece == "n":
        # CAVALRY: Imperial Dragon Crescent Halberd (月牙戟) / Twin-Crescent Sky Piercer (方天画戟)
        m.add_loft("wood", [(wx, wy - 0.62 * s, wz, 0.020 * s, 0.020 * s), (wx, wy + 1.12 * s, wz, 0.022 * s, 0.022 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
        m.add_loft(pal["gold"], [(wx, wy + 1.08 * s, wz, 0.030 * s, 0.032 * s), (wx, wy + 1.18 * s, wz, 0.026 * s, 0.030 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
        m.add_loft(pal["plume"], [(wx, wy + 0.90 * s, wz, 0.052 * s, 0.052 * s), (wx, wy + 1.08 * s, wz, 0.022 * s, 0.022 * s)], 12, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Tall diamond central spear blade
        m.add_sculpted_blade_yz("blade_steel", (wx, wy, wz), [(0.0, 1.16 * s), (0.046 * s, 1.28 * s), (0.0, 1.66 * s), (-0.046 * s, 1.28 * s)], 0.013 * s, 0.003 * s, jw)
        # Crescent side blade(s): Single ornate crescent for White Dragon Halberd; Twin crescents (方天画戟) for Black!
        z_sides = (+1.0, -1.0) if dark else (+1.0,)
        for zs in z_sides:
            ear = [
                (zs * 0.03 * s, 1.12 * s),
                (zs * 0.14 * s, 1.14 * s),
                (zs * 0.24 * s, 0.98 * s),
                (zs * 0.26 * s, 1.22 * s),
                (zs * 0.25 * s, 1.42 * s),
                (zs * 0.17 * s, 1.54 * s),
                (zs * 0.12 * s, 1.38 * s),
                (zs * 0.03 * s, 1.34 * s),
            ]
            m.add_sculpted_blade_yz("blade_steel" if not dark else pal["glow_blade"], (wx, wy, wz), ear, 0.010 * s, 0.0025 * s, jw)

    elif piece == "b":
        # STRATEGIST: Right = Gilded Bagua Rune Staff (八卦法杖) with floating glowing jade/crimson orb; Left = Sculpted Crane Feather Fan (白羽扇)!
        m.add_loft("wood", [(wx, wy - 0.56 * s, wz, 0.019 * s, 0.019 * s), (wx, wy + 0.88 * s, wz, 0.022 * s, 0.022 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
        m.add_loft(pal["gold"], [(wx, wy + 0.84 * s, wz, 0.034 * s, 0.034 * s), (wx, wy + 0.94 * s, wz, 0.026 * s, 0.026 * s)], 12, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Octagonal Gilded Bagua Ring Halo atop staff
        ring_pts = []
        ring_r = 0.135 * s
        rcy = wy + 1.08 * s
        for i in range(17):
            a = (i / 16.0) * TAU
            ring_pts.append((wx + math.cos(a) * ring_r, rcy + math.sin(a) * ring_r, wz, 0.014 * s, 0.014 * s))
        m.add_tube_along_curve(pal["gold"], ring_pts, 8, lambda _t: (jw, (1, 0, 0, 0)), cap_start=False, cap_end=False)
        # Luminous Floating Jade/Ember Orb in center of Bagua halo
        m.add_sphere(pal["gem"], (wx, rcy, wz), (0.068 * s, 0.068 * s, 0.068 * s), jw, segs_u=14, segs_v=10)

        # LEFT: Ornate Multi-Plume Crane Feather Fan (白羽扇) with high-contrast gilded bone frame!
        ox, oy, oz = m.wp["Offhand"]
        jo = (J["Offhand"], 0, 0, 0)
        m.add_loft(pal["gold"], [(ox, oy - 0.06 * s, oz, 0.012 * s, 0.012 * s), (ox, oy + 0.10 * s, oz + 0.05 * s, 0.016 * s, 0.016 * s)], 8, lambda _y, _t: (jo, (1, 0, 0, 0)))
        # High-contrast gilded fan spine ribs + 7 overlapping sculpted feathers!
        fan_mat = pal["accent"] if not dark else pal["gold"]
        for fi in range(-3, 4):
            fa = fi * 0.25
            flen = (0.31 - abs(fi) * 0.022) * s
            f_rows = []
            for ir in range(5):
                t = ir / 4.0
                fx = ox + math.sin(fa) * flen * t
                fy = oy + 0.10 * s + math.cos(fa) * flen * t
                fz = oz + 0.05 * s + t * 0.07 * s + abs(fi) * 0.004 * s
                fw = (0.014 + math.sin(t * math.pi) * 0.030) * s
                f_rows.append([(fx - math.cos(fa) * fw, fy + math.sin(fa) * fw, fz), (fx + math.cos(fa) * fw, fy - math.sin(fa) * fw, fz)])
            m.add_thick_sheet(fan_mat if abs(fi) == 3 else ("robe_w" if not dark else "armor_b"), f_rows, lambda _t: (jo, (1, 0, 0, 0)), thickness=0.007 * s)
            # Crisp gilded fan rib spine along every feather so fan pops unmistakably!
            m.add_tube_along_curve(
                pal["gold"],
                [(ox, oy + 0.10 * s, oz + 0.05 * s, 0.005 * s, 0.005 * s), (ox + math.sin(fa) * flen * 0.85, oy + 0.10 * s + math.cos(fa) * flen * 0.85, oz + 0.11 * s, 0.004 * s, 0.004 * s)],
                5,
                lambda _t: (jo, (1, 0, 0, 0)),
            )

    elif piece == "r":
        # ROOK: Right = Massive Tang Modao / Heavy Guandao Greatsword (斩马陌刀); Left = Towering Fortress Shield (镇关巨盾)!
        m.add_loft("wood", [(wx, wy - 0.50 * s, wz, 0.024 * s, 0.024 * s), (wx, wy + 0.56 * s, wz, 0.026 * s, 0.026 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
        # Dragon-mouth collar (吞口)
        m.add_beveled_box(pal["gold"], (wx, wy + 0.60 * s, wz + 0.01 * s), (0.044 * s, 0.068 * s, 0.064 * s), jw)
        # Massive broad curved Greatsword / Guandao blade (edge faces +Z!)
        blade_poly = [
            (-0.025 * s, 0.60 * s),
            (0.055 * s, 0.62 * s),
            (0.145 * s, 0.84 * s),
            (0.185 * s, 1.10 * s),
            (0.135 * s, 1.32 * s),
            (0.025 * s, 1.46 * s),
            (-0.065 * s, 1.24 * s),
            (-0.040 * s, 1.12 * s),
            (-0.072 * s, 0.94 * s),
            (-0.040 * s, 0.74 * s),
        ]
        m.add_sculpted_blade_yz("blade_steel" if not dark else pal["glow_blade"], (wx, wy, wz), blade_poly, 0.018 * s, 0.004 * s, jw)

        # LEFT: Towering Curved Arch Fortress Tower Shield (镇关饕餮重盾) mapped cleanly to shield_tower_w/b!
        ox, oy, oz = m.wp["Offhand"]
        jo = (J["Offhand"], 0, 0, 0)
        sh_rows = []
        for ir in range(7):
            tv = ir / 6.0
            sy = lerp(oy + 0.44 * s, oy - 0.34 * s, tv)
            w_scale = 1.0 - 0.16 * tv * tv
            row = []
            for ic in range(7):
                u = (ic / 6.0) * 2.0 - 1.0
                arc = (1.0 - u * u) * 0.075 * s
                lx = u * 0.225 * s * w_scale
                px = ox + 0.06 * s + (-0.835 * lx + 0.55 * arc)
                pz = oz + 0.08 * s + (0.55 * lx + 0.835 * arc)
                row.append((px, sy, pz))
            sh_rows.append(row)
        m.add_thick_sheet(pal["tower_shield"], sh_rows, lambda _t: (jo, (1, 0, 0, 0)), thickness=0.032 * s)
        # Ornate Gilded Fortress Shield Outer Rim Frame + Battlement Top Teeth!
        for rim_pts in (
            [sh_rows[0][c] for c in range(7)],
            [sh_rows[-1][c] for c in range(7)],
            [sh_rows[r][0] for r in range(7)],
            [sh_rows[r][-1] for r in range(7)],
        ):
            m.add_tube_along_curve(pal["gold"], [(*p, 0.020 * s, 0.020 * s) for p in rim_pts], 6, lambda _t: (jo, (1, 0, 0, 0)))
        for mi in (1, 3, 5):
            mp = sh_rows[0][mi]
            m.add_beveled_box(pal["gold"], (mp[0], mp[1] + 0.034 * s, mp[2]), (0.030 * s, 0.026 * s, 0.022 * s), jo)
        # Sculpted Central Raised Shield Boss & Gem (proud of the front face!)
        mid_p = sh_rows[3][3]
        m.add_sphere(pal["gold"], (mid_p[0] + 0.022 * s, mid_p[1], mid_p[2] + 0.032 * s), (0.056 * s, 0.068 * s, 0.034 * s), jo, segs_u=12, segs_v=10)
        m.add_sphere(pal["gem"], (mid_p[0] + 0.034 * s, mid_p[1], mid_p[2] + 0.050 * s), (0.024 * s, 0.030 * s, 0.018 * s), jo, segs_u=10, segs_v=8)

    elif piece == "q":
        # QUEEN / FEMALE MARSHAL — Matching preview.jpg!
        if not dark:
            # WHITE MARSHAL: Luminous Dragon-Phoenix Imperial Jian Sword (凤鸣金剑)
            m.add_loft("wood", [(wx, wy - 0.16 * s, wz, 0.015 * s, 0.015 * s), (wx, wy + 0.08 * s, wz, 0.017 * s, 0.017 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
            m.add_sphere(pal["gold"], (wx, wy - 0.18 * s, wz), (0.026 * s, 0.026 * s, 0.026 * s), jw, segs_u=10, segs_v=8)
            # Swept Phoenix-Wing Golden Crossguard (凤翼剑格)
            for zs in (-1.0, 1.0):
                gd = [
                    (wx, wy + 0.08 * s, wz, 0.022 * s, 0.024 * s),
                    (wx, wy + 0.10 * s, wz + zs * 0.08 * s, 0.016 * s, 0.022 * s),
                    (wx, wy + 0.14 * s, wz + zs * 0.12 * s, 0.006 * s, 0.008 * s),
                ]
                m.add_tube_along_curve(pal["gold"], gd, 8, lambda _t: (jw, (1, 0, 0, 0)))
            # Double-edged tapering luminous Jian blade with diamond spine!
            jian_poly = [
                (0.0, 0.10 * s),
                (0.042 * s, 0.12 * s),
                (0.032 * s, 0.94 * s),
                (0.0, 1.12 * s),
                (-0.032 * s, 0.94 * s),
                (-0.042 * s, 0.12 * s),
            ]
            m.add_sculpted_blade_yz("blade_gold", (wx, wy, wz), jian_poly, 0.013 * s, 0.0025 * s, jw)
            # Flowing silk sword tassel hanging from pommel
            m.add_loft(pal["plume"], [(wx, wy - 0.34 * s, wz - 0.02 * s, 0.024 * s, 0.024 * s), (wx, wy - 0.19 * s, wz, 0.008 * s, 0.008 * s)], 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
        else:
            # BLACK MARSHAL: Sweeping Crimson-Flame Dragon Crescent Halberd/Guandao (赤焰长刀 — matches preview.jpg!)
            m.add_loft("wood", [(wx, wy - 0.56 * s, wz, 0.019 * s, 0.019 * s), (wx, wy + 0.62 * s, wz, 0.021 * s, 0.021 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
            m.add_loft(pal["gold"], [(wx, wy - 0.66 * s, wz, 0.004 * s, 0.004 * s), (wx, wy - 0.56 * s, wz, 0.026 * s, 0.026 * s)], 8, lambda _y, _t: (jw, (1, 0, 0, 0)))
            # Sculpted Bronze Dragon-Mouth Blade Collar (龙首吞口) + Crimson War Tassel
            m.add_beveled_box(pal["gold"], (wx, wy + 0.64 * s, wz), (0.038 * s, 0.060 * s, 0.056 * s), jw)
            m.add_sphere(pal["gold"], (wx, wy + 0.69 * s, wz + 0.035 * s), (0.028 * s, 0.034 * s, 0.034 * s), jw, segs_u=10, segs_v=8)
            m.add_loft(pal["plume"], [(wx, wy + 0.44 * s, wz - 0.04 * s, 0.038 * s, 0.038 * s), (wx, wy + 0.62 * s, wz - 0.02 * s, 0.014 * s, 0.014 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
            # Sweeping curved Crimson-Flame crescent glaive blade!
            glaive_poly = [
                (-0.02 * s, 0.64 * s),
                (0.04 * s, 0.68 * s),
                (0.15 * s, 0.88 * s),
                (0.21 * s, 1.14 * s),
                (0.14 * s, 1.34 * s),
                (0.01 * s, 1.44 * s),
                (-0.06 * s, 1.22 * s),
                (-0.03 * s, 1.06 * s),
                (-0.06 * s, 0.88 * s),
                (-0.03 * s, 0.72 * s),
            ]
            m.add_sculpted_blade_yz("blade_crimson", (wx, wy, wz), glaive_poly, 0.015 * s, 0.003 * s, jw)

    elif piece == "k":
        # EMPEROR / KING: Right = Imperial Dragon Sovereign Jian Sword (天子宝剑); Left = Carved Jade Imperial Seal (传国玉玺)!
        m.add_loft("wood", [(wx, wy - 0.18 * s, wz, 0.018 * s, 0.018 * s), (wx, wy + 0.09 * s, wz, 0.020 * s, 0.020 * s)], 10, lambda _y, _t: (jw, (1, 0, 0, 0)))
        m.add_sphere(pal["gold"], (wx, wy - 0.20 * s, wz), (0.032 * s, 0.030 * s, 0.030 * s), jw, segs_u=10, segs_v=8)
        # Ornate Imperial Dragon Crossguard
        m.add_beveled_box(pal["gold"], (wx, wy + 0.10 * s, wz), (0.026 * s, 0.032 * s, 0.125 * s), jw)
        m.add_sphere(pal["gem"], (wx, wy + 0.10 * s, wz), (0.030 * s, 0.026 * s, 0.026 * s), jw, segs_u=10, segs_v=8)
        # Broad Majestic Sovereign Double-Edged Jian Blade
        king_jian = [
            (0.0, 0.11 * s),
            (0.052 * s, 0.13 * s),
            (0.040 * s, 0.98 * s),
            (0.0, 1.18 * s),
            (-0.040 * s, 0.98 * s),
            (-0.052 * s, 0.13 * s),
        ]
        m.add_sculpted_blade_yz("blade_steel" if not dark else pal["glow_blade"], (wx, wy, wz), king_jian, 0.016 * s, 0.003 * s, jw)

        # LEFT: Imperial Carved Dragon Jade Seal (传国玉玺)
        ox, oy, oz = m.wp["Offhand"]
        jo = (J["Offhand"], 0, 0, 0)
        m.add_beveled_box(pal["gold"], (ox, oy + 0.02 * s, oz + 0.03 * s), (0.058 * s, 0.044 * s, 0.058 * s), jo)
        m.add_sphere(pal["gem"], (ox, oy + 0.08 * s, oz + 0.03 * s), (0.038 * s, 0.038 * s, 0.038 * s), jo, segs_u=10, segs_v=8)


# ---------------------------------------------------------------------------
# Build Humanoid Warrior Body (Pawn, Bishop, Rook, Queen, King)
# ---------------------------------------------------------------------------
def build_humanoid_warrior(piece: str, color: str) -> tuple[bytes, dict]:
    female = piece == "q"
    heavy = piece == "r"
    scholar = piece == "b"
    king = piece == "k"
    dark = color == "b"

    wp, parents, s = make_humanoid_skeleton(piece, color)
    m = SculptModel(HUMANOID_JOINTS, wp, parents)
    J = m.J
    pal = palette_for(color, female=female)

    hip_y = wp["Hips"][1]
    spine_y = wp["Spine"][1]
    chest_y = wp["Chest"][1]
    neck_y = wp["Neck"][1]
    head_y = wp["Head"][1]

    # 1. Sculpted Anatomical Torso & Armored Cuirass (明光铠 / 锦绣战袍)
    def torso_skin(y: float, _t: float):
        if y < spine_y - 0.04 * s:
            return ((J["Hips"], J["Spine"], 0, 0), (0.78, 0.22, 0.0, 0.0))
        if y < chest_y - 0.04 * s:
            w = smoothstep(spine_y - 0.04 * s, chest_y - 0.02 * s, y)
            return ((J["Spine"], J["Chest"], 0, 0), (1.0 - w * 0.65, w * 0.65, 0.0, 0.0))
        return ((J["Chest"], J["Spine"], 0, 0), (0.92, 0.08, 0.0, 0.0))

    if female:
        # Graceful heroic sculpted female armored bodice (narrow waist, sculpted bust armor, tapered shoulders)
        torso_rings = [
            (0.0, hip_y - 0.05 * s, 0.0, 0.148 * s, 0.118 * s),
            (0.0, hip_y + 0.06 * s, 0.0, 0.132 * s, 0.106 * s),
            (0.0, spine_y + 0.02 * s, 0.0, 0.108 * s, 0.092 * s),  # refined feminine waist!
            (0.0, spine_y + 0.11 * s, 0.008 * s, 0.132 * s, 0.110 * s),
            (0.0, chest_y + 0.02 * s, 0.016 * s, 0.156 * s, 0.128 * s),  # sculpted armored bodice
            (0.0, chest_y + 0.11 * s, 0.006 * s, 0.168 * s, 0.110 * s),  # collar/upper chest
            (0.0, neck_y - 0.01 * s, 0.0, 0.082 * s, 0.074 * s),
        ]
    else:
        broad = 1.24 if heavy else (1.12 if king else (0.98 if scholar else 1.04))
        torso_rings = [
            (0.0, hip_y - 0.06 * s, 0.0, 0.155 * s * broad, 0.120 * s),
            (0.0, hip_y + 0.05 * s, 0.0, 0.148 * s * broad, 0.116 * s),
            (0.0, spine_y + 0.01 * s, 0.0, 0.138 * s * broad, 0.110 * s),
            (0.0, spine_y + 0.12 * s, 0.005 * s, 0.172 * s * broad, 0.132 * s),
            (0.0, chest_y + 0.04 * s, 0.010 * s, 0.202 * s * broad, 0.145 * s),
            (0.0, chest_y + 0.13 * s, 0.004 * s, 0.188 * s * broad, 0.122 * s),
            (0.0, neck_y - 0.01 * s, 0.0, 0.086 * s, 0.080 * s),
        ]

    # Subtle chest/back anatomical sculpting function
    def torso_shape(ang: float, t: float):
        ca = math.cos(ang)  # +1 front (+Z), -1 back (-Z)
        sa = math.sin(ang)
        sz = 1.0
        if female and 0.45 < t < 0.80 and ca > 0.25:
            # Sculpted twin armored bodice contour on female marshal
            bust = math.exp(-(((abs(sa) - 0.42) / 0.34) ** 2)) * math.sin((t - 0.45) / 0.35 * math.pi)
            sz += bust * 0.18 * ca
        elif not female and 0.50 < t < 0.85 and ca > 0.25:
            # Heroic pectoral armor relief
            pec = math.exp(-(((abs(sa) - 0.38) / 0.38) ** 2)) * math.sin((t - 0.50) / 0.35 * math.pi)
            sz += pec * 0.10 * ca
        if ca < -0.5 and 0.2 < t < 0.85:
            # Subtle spinal groove along back
            sz -= 0.06 * ((-ca - 0.5) * 2.0)
        return (1.0, sz, 0.0)

    torso_mat = pal["robe"] if scholar else pal["armor"]
    m.add_loft(torso_mat, torso_rings, 24, torso_skin, uv_repeat_u=3.0, uv_repeat_v=2.2, shape_fn=torso_shape)

    # Sculpted Armored Shoulder Yoke / Trapezius Collar bridging smoothly from neck to pauldrons (ZERO shoulder gaps!)
    yoke_rx = (0.21 if female else (0.265 if heavy else (0.238 if king else 0.222))) * s
    m.add_loft(
        pal["gold"] if (king or female) else pal["plate"],
        [
            (0.0, chest_y + 0.07 * s, 0.0, yoke_rx, 0.125 * s),
            (0.0, neck_y - 0.02 * s, 0.0, 0.115 * s, 0.098 * s),
            (0.0, neck_y + 0.035 * s, -0.005 * s, 0.092 * s, 0.090 * s),
        ],
        20,
        lambda _y, _t: ((J["Chest"], J["Neck"], 0, 0), (0.78, 0.22, 0, 0)),
        cap_bottom=False,
        cap_top=False,
    )

    # Ming-Guang Heart-Protecting Circular Mirror Plate (明光护心圆镜) & Gilded Chest Trim!
    if scholar:
        # Smooth Contoured Cross-Collar Hanfu Lapel Band (交领右衽滚边) + Draped Cloud Shoulder Mantle (云肩)!
        for side in (-1.0, 1.0):
            lapel = [
                (side * 0.088 * s, neck_y - 0.01 * s, 0.062 * s, 0.018 * s, 0.014 * s),
                (side * 0.056 * s, chest_y + 0.04 * s, 0.138 * s, 0.020 * s, 0.014 * s),
                (side * 0.008 * s, spine_y + 0.09 * s, 0.134 * s, 0.020 * s, 0.014 * s),
                (-side * 0.048 * s, spine_y + 0.01 * s, 0.118 * s, 0.016 * s, 0.012 * s),
            ]
            m.add_tube_along_curve(pal["accent"], catmull_rom_sample(lapel, 2), 8, lambda _t: ((J["Chest"], J["Spine"], 0, 0), (0.75, 0.25, 0, 0)))
        # Graceful scalloped Cloud-Collar Shoulder Mantle (织锦云肩 — eliminates square shoulder edge!)
        m.add_loft(
            pal["accent"],
            [
                (0.0, chest_y + 0.06 * s, 0.0, 0.242 * s, 0.156 * s),
                (0.0, chest_y + 0.135 * s, 0.0, 0.220 * s, 0.142 * s),
                (0.0, neck_y - 0.01 * s, 0.0, 0.104 * s, 0.094 * s),
            ],
            22,
            lambda _y, _t: ((J["Chest"], J["Neck"], 0, 0), (0.82, 0.18, 0, 0)),
            cap_bottom=False,
            cap_top=False,
        )
    else:
        # Ornate embossed Golden Heart-Mirror (明光护心宝镜) + Crossed Ming-Guang Gilded Harness Straps!
        mirror_z = (0.148 if female else (0.165 if heavy else 0.152)) * s
        m.add_sphere(pal["gold"], (0.0, chest_y + 0.025 * s, mirror_z), (0.072 * s, 0.072 * s, 0.024 * s), (J["Chest"], 0, 0, 0), segs_u=16, segs_v=10)
        m.add_sphere(pal["gem"] if (king or female) else pal["armor"], (0.0, chest_y + 0.025 * s, mirror_z + 0.018 * s), (0.032 * s, 0.032 * s, 0.014 * s), (J["Chest"], 0, 0, 0), segs_u=12, segs_v=8)
        # Twin gilded Ming-Guang shoulder-to-mirror armor harness straps
        for side in (-1.0, 1.0):
            strap = [
                (side * 0.125 * s, neck_y - 0.03 * s, 0.075 * s, 0.014 * s, 0.010 * s),
                (side * 0.078 * s, chest_y + 0.06 * s, mirror_z - 0.010 * s, 0.014 * s, 0.010 * s),
                (side * 0.030 * s, chest_y + 0.02 * s, mirror_z, 0.012 * s, 0.009 * s),
            ]
            m.add_tube_along_curve(pal["gold"], strap, 6, lambda _t: ((J["Chest"], 0, 0, 0), (1, 0, 0, 0)))

    # Sculpted Waist Girdle (蹀躞带) + Ornate Beast-Head Jade Belt Buckle (兽面玉带扣) + Hanging Jade Pendants (玉佩)!
    waist_rx = (0.132 if female else (0.188 if heavy else 0.162)) * s
    waist_rz = (0.112 if female else (0.136 if heavy else 0.124)) * s
    m.add_loft(
        pal["accent"] if (king or female or scholar) else "leather",
        [
            (0.0, spine_y - 0.075 * s, 0.0, waist_rx * 1.04, waist_rz * 1.04),
            (0.0, spine_y + 0.015 * s, 0.0, waist_rx, waist_rz),
        ],
        20,
        lambda _y, _t: ((J["Spine"], J["Hips"], 0, 0), (0.55, 0.45, 0, 0)),
        cap_bottom=False,
        cap_top=False,
    )
    m.add_sphere(pal["gold"], (0.0, spine_y - 0.03 * s, waist_rz + 0.016 * s), (0.058 * s, 0.048 * s, 0.024 * s), (J["Spine"], J["Hips"], 0, 0), (0.5, 0.5, 0, 0), segs_u=12, segs_v=8)
    # Ceremonial Jade Belt Pendants / Flowing Silk Waist Ribbons (玉佩飘带) for King, Queen, & Strategist!
    if king or female or scholar:
        for side in (-1.0, 1.0):
            rib = []
            for ir in range(6):
                t = ir / 5.0
                rx = side * (waist_rx * 0.96 + t * 0.08 * s + math.sin(t * 3.5) * 0.015 * s)
                ry = spine_y - 0.06 * s - t * 0.52 * s
                rz = waist_rz * 0.55 - t * 0.10 * s
                rw = (0.022 + t * 0.012) * s
                rib.append([(rx, ry, rz - rw), (rx, ry, rz + rw)])
            m.add_thick_sheet(pal["accent"] if not dark else pal["gold"], rib, lambda t: ((J["Hips"], J["Cape2"], 0, 0), (1.0 - t * 0.5, t * 0.5, 0, 0)), thickness=0.008 * s)
            m.add_sphere(pal["gem"], (side * (waist_rx * 0.98), spine_y - 0.12 * s, waist_rz * 0.58), (0.020 * s, 0.028 * s, 0.014 * s), (J["Hips"], 0, 0, 0), segs_u=8, segs_v=6)

    # Iconic 4 General Back War-Flags (四面靠旗) for the Towering Siege Rook (重甲车 / 镇关重将)!
    if heavy:
        m.add_general_back_flags(pal["accent"], pal["gold"], (0.0, chest_y + 0.04 * s, 0.0), s, J["Chest"], count=4)

    # 2. Layered Lamellar Battle Skirt (甲裙) + Pleated Flowing Silk Battle Robe (战袍下摆)!
    if female or scholar or king:
        # Sweeping sculpted pleated floor-length / calf-length split silk battle skirt!
        skirt_len = (0.76 if female else (0.78 if scholar else 0.74)) * s
        skirt_rings = []
        for ir in range(8):
            t = ir / 7.0
            sy = lerp(hip_y + 0.02 * s, hip_y + 0.02 * s - skirt_len, t)
            rx = lerp(waist_rx * 0.98, waist_rx * (2.15 if female else 1.85), t ** 0.85)
            rz = lerp(waist_rz * 1.02, waist_rz * (2.05 if female else 1.78), t ** 0.85)
            skirt_rings.append((0.0, sy, -0.02 * s * t, rx, rz))

        # Build left/right thigh-weighted silk skirt so stepping legs push the silk naturally with ZERO poke-through!
        sm_sk = m.sub(pal["robe"])
        sg_sk = sm_sk.next_smooth_group()
        segs_sk = 28
        sk_grid = []
        n_sk = len(skirt_rings)
        for ri, (cx, cy, cz, rx, rz) in enumerate(skirt_rings):
            t = ri / max(1, n_sk - 1)
            row = []
            for si in range(segs_sk + 1):
                u = si / segs_sk
                ang = (u - 0.5) * TAU
                sa, ca = math.sin(ang), math.cos(ang)
                fold = 1.0 + math.sin(ang * 9.0) * 0.065 * t + math.cos(ang * 5.0) * 0.035 * t
                px = cx + sa * rx * fold
                pz = cz + ca * rz * fold
                # Smooth left-vs-right thigh weight so left hem follows ThighL and right hem follows ThighR!
                side_l = smoothstep(-0.35, 0.35, sa)
                w_hip = max(0.18, 1.0 - t * 0.82)
                rem = 1.0 - w_hip
                j4 = (J["Hips"], J["ThighL"], J["ThighR"], 0)
                w4 = (w_hip, rem * side_l, rem * (1.0 - side_l), 0.0)
                row.append(sm_sk.add_v((px, cy, pz), (sa, 0.15, ca), (u * 2.4, (1.0 - t) * 1.6), j4, w4, sg=sg_sk))
            sk_grid.append(row)
        for ri in range(n_sk - 1):
            for si in range(segs_sk):
                sm_sk.add_quad(sk_grid[ri][si], sk_grid[ri][si + 1], sk_grid[ri + 1][si + 1], sk_grid[ri + 1][si])

    # Sculpted Iconic 4-Panel Flared Ming/Tang Battle Armor Tassets (四片包边甲裙 + 腹吞甲) over robe/thighs!
    if not scholar:
        m.add_layered_armor_tassets(
            pal["armor"], pal["gold"], pal["accent"],
            hip_y, waist_rx, waist_rz, s,
            female=female, heavy=(heavy or king),
        )

    # 3. Sculpted Gravity-Draped Pleated Imperial War Cape (自然垂坠褶皱披风 — NO stiff diagonal board!)
    if king or female or heavy or scholar:
        c_len = (1.18 if king else (1.14 if female else (1.04 if heavy else 0.98))) * s
        cape_mat = pal["robe"] if (female and not dark) else pal["accent"]
        c_rows = []
        for ir in range(9):
            tv = ir / 8.0
            cy = wp["Cape1"][1] - tv * c_len
            # Natural gravity drape: curves smoothly out over shoulders then hangs gracefully behind heels!
            cz = wp["Cape1"][2] - (math.sin(tv * math.pi * 0.62) * 0.18 + tv * 0.11) * s
            cw = (0.18 + tv * (0.28 if (king or female) else 0.22)) * s
            row = []
            for ic in range(11):
                u = (ic / 10.0) * 2.0 - 1.0
                # Deep organic vertical silk pleats & curved shoulder wrap
                arch = -(1.0 - u * u) * 0.045 * s * (1.0 - tv * 0.35)
                pleat = math.sin(u * math.pi * 4.0) * 0.028 * s * (tv ** 0.7)
                row.append((u * cw, cy, cz + arch + pleat))
            c_rows.append(row)
        m.add_thick_sheet(
            cape_mat,
            c_rows,
            lambda tv: ((J["Chest"], J["Cape1"], J["Cape2"], 0), (max(0.0, 0.5 - tv * 1.4), max(0.0, 1.0 - abs(tv - 0.45) * 1.8), max(0.0, (tv - 0.28) * 1.38), 0.0)),
            thickness=0.013 * s,
            uv_repeat_u=1.4,
            uv_repeat_v=1.5,
        )
        # Embroidered 3D gilded bottom hem piping along flowing cape edge!
        m.add_tube_along_curve(
            pal["gold"],
            [(*p, 0.010 * s, 0.010 * s) for p in c_rows[-1]],
            6,
            lambda _t: ((J["Cape2"], 0, 0, 0), (1, 0, 0, 0)),
        )

    # 4. High-Resolution Sculpted Anatomical Human Head + Iconic Chinese Headgear!
    m.sculpt_human_head(pal["face"], head_y, neck_y, s, female=female)
    add_headgear(m, piece, color, head_y, s, pal)

    # 5. Anatomically Sculpted Arms + Layered Beast Pauldrons + Vambraces + Sculpted Hands!
    for side, s_name, f_name, h_name in (
        (+1.0, "ShoulderL", "ForearmL", "HandL"),
        (-1.0, "ShoulderR", "ForearmR", "HandR"),
    ):
        j_sh, j_fa, j_hd = J[s_name], J[f_name], J[h_name]
        sx, sy, sz = wp[s_name]
        ex, ey, ez = wp[f_name]
        hx, hy, hz = wp[h_name]

        if not scholar:
            m.add_sculpted_pauldron(
                pal["armor"], pal["gold"], side, (sx, sy, sz), s, j_sh, J["Chest"],
                heavy=(heavy or king), spiked=(dark and piece in ("q", "k", "r")), crenelated=heavy,
            )

        # Upper arm (fitted imperial sleeve, draped flowing Hanfu sleeve for Strategist!)
        arm_r = (0.068 if scholar else (0.072 if heavy else (0.052 if female else 0.062))) * s
        upper_rings = [
            (ex, ey - 0.01 * s, ez, arm_r * (1.18 if scholar else 0.84), arm_r * (1.18 if scholar else 0.84)),
            ((sx + ex) * 0.5, (sy + ey) * 0.5, sz, arm_r * 1.02, arm_r * 1.00),
            (sx, sy + 0.01 * s, sz, arm_r * 0.96, arm_r * 0.96),
        ]
        m.add_loft(
            pal["robe"],
            upper_rings,
            14,
            lambda _y, t, a=j_sh, b=j_fa: ((a, b, 0, 0), (0.2 + 0.8 * t, 0.8 * (1.0 - t), 0, 0)),
        )
        # Sculpted Bronze Elbow Guard (护肘甲) on armored warriors!
        if not scholar:
            m.add_sphere(pal["gold"], (ex + side * 0.025 * s, ey, ez - 0.032 * s), (0.042 * s, 0.044 * s, 0.034 * s), (j_sh, j_fa, 0, 0), (0.45, 0.55, 0, 0), segs_u=10, segs_v=8)

        # Forearm & Sculpted Armored Vambrace (护臂甲) / Draped Curved Hanfu Sleeve for Strategist!
        fa_r = (0.078 if scholar else (0.062 if heavy else (0.044 if female else 0.054))) * s
        fa_rings = [
            (hx, hy + 0.02 * s, hz, fa_r * (1.22 if scholar else 0.72), fa_r * (1.28 if scholar else 0.74)),
            ((ex + hx) * 0.5, (ey + hy) * 0.5, (ez + hz) * 0.5, fa_r * 0.98, fa_r * 0.98),
            (ex, ey + 0.01 * s, ez, fa_r * 0.94, fa_r * 0.94),
        ]
        m.add_loft(
            pal["robe"] if scholar else pal["plate"],
            fa_rings,
            14,
            lambda _y, t, a=j_fa, b=j_hd: ((a, b, 0, 0), (0.18 + 0.82 * t, 0.82 * (1.0 - t), 0, 0)),
        )
        # Elegant Draped Jade/Gold Sleeve Cuff Trim on Strategist OR Gilded Wrist Cuff on Warriors!
        m.add_loft(
            pal["accent"] if scholar else pal["gold"],
            [(hx, hy + 0.015 * s, hz, fa_r * (1.26 if scholar else 0.84), fa_r * (1.32 if scholar else 0.84)), (hx, hy + 0.055 * s, hz, fa_r * (1.20 if scholar else 0.88), fa_r * (1.24 if scholar else 0.88))],
            12,
            lambda _y, _t, a=j_hd: ((a, 0, 0, 0), (1, 0, 0, 0)),
            cap_bottom=False,
            cap_top=False,
        )

        # Sculpted Gauntleted Hand / Fist (palm + curled fingers + thumb!)
        hand_mat = pal["face"] if scholar else ("leather" if dark else pal["gold"])
        m.add_sphere(hand_mat, (hx, hy - 0.018 * s, hz + 0.005 * s), (0.032 * s, 0.042 * s, 0.034 * s), (j_hd, 0, 0, 0), segs_u=10, segs_v=8)
        m.add_sphere(hand_mat, (hx - side * 0.018 * s, hy - 0.012 * s, hz + 0.028 * s), (0.016 * s, 0.024 * s, 0.020 * s), (j_hd, 0, 0, 0), segs_u=8, segs_v=6)

    # 6. Anatomically Sculpted Legs, Embossed Knee-Guards (护膝), Greaves (护胫) & Cloud-Toe War Boots (云头战靴)!
    for side, t_name, s_name, f_name in (
        (+1.0, "ThighL", "ShinL", "FootL"),
        (-1.0, "ThighR", "ShinR", "FootR"),
    ):
        jt, js, jf = J[t_name], J[s_name], J[f_name]
        tx, ty, tz = wp[t_name]
        kx, ky, kz = wp[s_name]
        fx, fy, fz = wp[f_name]
        leg_s = 0.82 if female else (1.14 if heavy else 1.0)

        # Thigh
        thigh_rings = [
            (kx, ky - 0.01 * s, kz, 0.064 * s * leg_s, 0.068 * s * leg_s),
            (tx, (ty + ky) * 0.5, (tz + kz) * 0.5, 0.084 * s * leg_s, 0.088 * s * leg_s),
            (tx, ty + 0.02 * s, tz, 0.092 * s * leg_s, 0.094 * s * leg_s),
        ]
        m.add_loft(pal["robe"], thigh_rings, 14, lambda _y, t, a=jt, b=js: ((a, b, 0, 0), (0.2 + 0.8 * t, 0.8 * (1.0 - t), 0, 0)))

        # Embossed Golden Beast Knee-Guard (护膝)
        if not scholar:
            m.add_sphere(pal["gold"], (kx, ky + 0.015 * s, kz + 0.065 * s * leg_s), (0.052 * s * leg_s, 0.056 * s * leg_s, 0.032 * s), (jt, js, 0, 0), (0.4, 0.6, 0, 0), segs_u=12, segs_v=8)

        # Sculpted Calf & Armored Shin Greave (护胫甲)
        shin_rings = [
            (fx, fy + 0.02 * s, fz, 0.048 * s * leg_s, 0.054 * s * leg_s),
            (kx, lerp(fy, ky, 0.56), lerp(fz, kz, 0.56) - 0.012 * s, 0.068 * s * leg_s, 0.074 * s * leg_s),  # anatomical calf swell!
            (kx, ky + 0.01 * s, kz, 0.064 * s * leg_s, 0.068 * s * leg_s),
        ]
        m.add_loft(pal["plate"] if not scholar else "leather", shin_rings, 14, lambda _y, t, a=js, b=jf: ((a, b, 0, 0), (0.15 + 0.85 * t, 0.85 * (1.0 - t), 0, 0)))

        # Grounded Sculpted Upturned Chinese War Boot (云头战靴, soles flat on Y = 0.0!)
        boot_ctrl = [
            (fx, 0.045 * s, fz - 0.042 * s, 0.048 * s * leg_s, 0.045 * s),
            (fx, 0.045 * s, fz + 0.035 * s, 0.054 * s * leg_s, 0.045 * s),
            (fx, 0.040 * s, fz + 0.115 * s, 0.044 * s * leg_s, 0.038 * s),
            (fx, 0.054 * s, fz + 0.158 * s, 0.024 * s * leg_s, 0.024 * s),  # upturned Chinese cloud-toe!
        ]
        m.add_tube_along_curve("leather" if dark else pal["gold"], boot_ctrl, 12, lambda _t, c=jf: ((c, 0, 0, 0), (1, 0, 0, 0)))

    # 7. Signature Ancient Chinese Weapons & Offhand!
    add_weapons(m, piece, color, s, pal)

    # 8. Build Skeletal Animation Clips!
    anims = build_humanoid_animations(piece, color, wp, s)
    return m.export_glb(f"{color}_{piece}", anims)


# ---------------------------------------------------------------------------
# Build Cavalry Knight (Sculpted Armored Warhorse + Mounted Chinese General!)
# ---------------------------------------------------------------------------
def build_cavalry_knight(color: str) -> tuple[bytes, dict]:
    dark = color == "b"
    wp, parents, hs, rs = make_cavalry_skeleton()
    m = SculptModel(CAVALRY_JOINTS, wp, parents)
    J = m.J
    pal = palette_for(color, female=False)

    # 1. Sculpt the Full Anatomical Armored Warhorse!
    m.sculpt_warhorse(pal["horse"], pal["armor"], pal["gold"], pal["robe"], pal["accent"], "hair", "leather", dark, hs)

    # 2. Mounted Cavalry General seated naturally astride the war saddle!
    hip_y = wp["Hips"][1]
    spine_y = wp["Spine"][1]
    chest_y = wp["Chest"][1]
    neck_y = wp["Neck"][1]
    head_y = wp["Head"][1]
    sz_c = wp["Hips"][2]

    # Armored Rider Torso
    torso_rings = [
        (0.0, hip_y - 0.04 * rs, sz_c, 0.152 * rs, 0.118 * rs),
        (0.0, spine_y + 0.02 * rs, sz_c, 0.140 * rs, 0.112 * rs),
        (0.0, chest_y + 0.04 * rs, sz_c + 0.008 * rs, 0.195 * rs, 0.142 * rs),
        (0.0, neck_y - 0.01 * rs, sz_c, 0.084 * rs, 0.080 * rs),
    ]
    m.add_loft(
        pal["armor"],
        torso_rings,
        20,
        lambda y, _t: ((J["Chest"], J["Spine"], 0, 0), (0.85, 0.15, 0, 0)) if y > spine_y + 0.06 * rs else ((J["Hips"], J["Spine"], 0, 0), (0.65, 0.35, 0, 0)),
        uv_repeat_u=2.0,
        uv_repeat_v=1.5,
    )
    # Armored Rider Shoulder Collar Yoke & Heart-Mirror + Waist Belt & Tassets draping cleanly over saddle!
    m.add_loft(
        pal["gold"],
        [
            (0.0, chest_y + 0.06 * rs, sz_c, 0.215 * rs, 0.124 * rs),
            (0.0, neck_y - 0.01 * rs, sz_c, 0.108 * rs, 0.094 * rs),
            (0.0, neck_y + 0.03 * rs, sz_c, 0.088 * rs, 0.084 * rs),
        ],
        18,
        lambda _y, _t: ((J["Chest"], J["Neck"], 0, 0), (0.8, 0.2, 0, 0)),
        cap_bottom=False,
        cap_top=False,
    )
    m.add_sphere(pal["gold"], (0.0, chest_y + 0.02 * rs, sz_c + 0.146 * rs), (0.066 * rs, 0.066 * rs, 0.022 * rs), (J["Chest"], 0, 0, 0), segs_u=14, segs_v=8)
    m.add_loft(
        pal["accent"],
        [
            (0.0, spine_y - 0.06 * rs, sz_c, 0.162 * rs, 0.126 * rs),
            (0.0, spine_y + 0.02 * rs, sz_c, 0.154 * rs, 0.120 * rs),
        ],
        18,
        lambda _y, _t: ((J["Spine"], J["Hips"], 0, 0), (0.5, 0.5, 0, 0)),
        cap_bottom=False,
        cap_top=False,
    )
    m.add_sphere(pal["gold"], (0.0, spine_y - 0.02 * rs, sz_c + 0.132 * rs), (0.052 * rs, 0.044 * rs, 0.022 * rs), (J["Hips"], 0, 0, 0), segs_u=10, segs_v=8)

    # Rider Sculpted Head + Phoenix-Winged Pheasant-Plume Helmet + Twin Cavalry Back Pennants (双面靠旗)!
    m.sculpt_human_head(pal["face"], head_y, neck_y, rs, female=False)
    add_headgear(m, "n", color, head_y, rs, pal)
    m.add_general_back_flags(pal["accent"], pal["gold"], (0.0, chest_y + 0.02 * rs, sz_c), rs * 0.92, J["Chest"], count=2)

    # Flowing Rider Cape streaming behind saddle
    c_rows = []
    for ir in range(7):
        tv = ir / 6.0
        cy = wp["Cape1"][1] - tv * 0.78 * rs
        cz = wp["Cape1"][2] - (tv * 0.34 + tv * tv * 0.16) * rs
        cw = (0.18 + tv * 0.22) * rs
        row = []
        for ic in range(7):
            u = (ic / 6.0) * 2.0 - 1.0
            row.append((u * cw, cy, cz - (1.0 - u * u) * 0.04 * rs))
        c_rows.append(row)
    m.add_thick_sheet(
        pal["accent"],
        c_rows,
        lambda tv: ((J["Chest"], J["Cape1"], J["Cape2"], 0), (max(0.0, 0.5 - tv * 1.4), max(0.0, 1.0 - abs(tv - 0.45) * 1.8), max(0.0, (tv - 0.28) * 1.38), 0.0)),
        thickness=0.014 * rs,
    )

    # Rider Arms + Layered Pauldrons (Left holds horse reins, Right wields Halberd!)
    for side, sn, fn, hn in ((+1.0, "ShoulderL", "ForearmL", "HandL"), (-1.0, "ShoulderR", "ForearmR", "HandR")):
        j_sh, j_fa, j_hd = J[sn], J[fn], J[hn]
        p_sh, p_el, p_hd = wp[sn], wp[fn], wp[hn]
        m.add_sculpted_pauldron(pal["armor"], pal["gold"], side, p_sh, rs, j_sh, J["Chest"], heavy=False, spiked=dark)
        m.add_tube_along_curve(pal["robe"], [(*p_sh, 0.062 * rs, 0.062 * rs), (*p_el, 0.052 * rs, 0.052 * rs)], 12, lambda t, a=j_sh, b=j_fa: ((a, b, 0, 0), (1.0 - t * 0.6, t * 0.6, 0, 0)))
        m.add_tube_along_curve(pal["armor"], [(*p_el, 0.054 * rs, 0.054 * rs), (*p_hd, 0.042 * rs, 0.042 * rs)], 12, lambda t, a=j_fa, b=j_hd: ((a, b, 0, 0), (1.0 - t * 0.7, t * 0.7, 0, 0)))
        m.add_sphere("leather" if dark else pal["gold"], p_hd, (0.032 * rs, 0.036 * rs, 0.036 * rs), (j_hd, 0, 0, 0), segs_u=10, segs_v=8)

    # Dual Leather Reins flowing cleanly from Left Hand to BOTH sides of Horse's Bronze Bit Rings!
    hl = wp["HandL"]
    for side in (-1.0, 1.0):
        m.add_tube_along_curve(
            "leather",
            [
                (*hl, 0.007 * rs, 0.007 * rs),
                (side * 0.11 * hs, 1.24 * hs, 0.44 * hs, 0.006 * rs, 0.006 * rs),
                (side * 0.068 * hs, 1.30 * hs, 0.80 * hs, 0.006 * rs, 0.006 * rs),
            ],
            6,
            lambda t: ((J["HandL"], J["HorseHead"], 0, 0), (1.0 - t, t, 0, 0)),
        )

    # Mounted Rider Bent Legs Astride Saddle + Armored Greaves & Upturned Cloud-Toe War Boots inside Stirrups!
    for side, tn, sn in ((+1.0, "ThighL", "ShinL"), (-1.0, "ThighR", "ShinR")):
        jt, js = J[tn], J[sn]
        pt, ps = wp[tn], wp[sn]
        foot_p = (side * 0.24 * hs, 0.59 * hs, sz_c + 0.04 * hs)
        m.add_tube_along_curve(pal["robe"], [(*pt, 0.074 * rs, 0.074 * rs), (*ps, 0.060 * rs, 0.060 * rs)], 12, lambda t, a=jt, b=js: ((a, b, 0, 0), (1.0 - t * 0.5, t * 0.5, 0, 0)))
        m.add_sphere(pal["gold"], ps, (0.046 * rs, 0.046 * rs, 0.040 * rs), (jt, js, 0, 0), (0.4, 0.6, 0, 0), segs_u=10, segs_v=8)
        m.add_tube_along_curve(pal["plate"], [(*ps, 0.056 * rs, 0.056 * rs), (*foot_p, 0.044 * rs, 0.044 * rs)], 12, lambda _t, b=js: ((b, 0, 0, 0), (1, 0, 0, 0)))
        # Sleek sculpted upturned boot resting naturally inside bronze stirrup ring!
        boot_pts = [
            (foot_p[0], foot_p[1] - 0.01 * rs, foot_p[2] - 0.03 * rs, 0.036 * rs, 0.032 * rs),
            (foot_p[0], foot_p[1] - 0.01 * rs, foot_p[2] + 0.04 * rs, 0.038 * rs, 0.032 * rs),
            (foot_p[0], foot_p[1] + 0.01 * rs, foot_p[2] + 0.11 * rs, 0.020 * rs, 0.020 * rs),
        ]
        m.add_tube_along_curve("leather" if dark else pal["gold"], boot_pts, 10, lambda _t, b=js: ((b, 0, 0, 0), (1, 0, 0, 0)))

    # Cavalry Crescent Halberd / Sky-Piercer Halberd!
    add_weapons(m, "n", color, rs, pal)

    anims = build_cavalry_animations(wp, hs)
    return m.export_glb(f"{color}_n", anims)


# ---------------------------------------------------------------------------
# Skeletal Animation Clips (Facing +Z: rx<0 swings hanging arm/leg FORWARD!)
# ---------------------------------------------------------------------------
def build_humanoid_animations(piece: str, color: str, wp: dict, s: float) -> list[dict]:
    hip_y = wp["Hips"][1]
    is_shield = piece in ("p", "r")
    is_sword = piece in ("q", "k") and not (piece == "q" and color == "b")

    def clip(name: str, rot: dict, pos: dict | None = None):
        return {"name": name, "rot": rot, "pos": pos or {}}

    # Distinct Expressive Heroic Idle Stance per Archetype — ZERO shoulder clipping, UPRIGHT shields!
    # Remember: arm forward pitch = r_sh[0] + r_fa[0] (negative pitches forward/up);
    # adding positive rx on Weapon/Offhand counter-rotates it back upright/forward cleanly!
    if piece == "q" and color == "w":
        # White Marshal: Wuxia Ready Sword Stance — Jian pointing heroically forward & slightly right, clear of shoulder!
        r_sh_idle = (-0.34, 0.08, -0.30)
        r_fa_idle = (-0.54, 0.0, 0.08)
        wpn_idle = (1.12, 0.0, 0.18)
        l_sh_idle = (-0.30, -0.18, 0.28)
        l_fa_idle = (-0.48, 0.0, -0.16)
        off_idle = (0.55, 0.0, 0.0)
    elif piece == "q" and color == "b":
        # Black Marshal: Menacing Crimson Guandao held cleanly forward-outward at ready guard!
        r_sh_idle = (-0.28, 0.10, -0.32)
        r_fa_idle = (-0.46, 0.0, 0.06)
        wpn_idle = (0.98, 0.0, 0.22)
        l_sh_idle = (-0.32, -0.20, 0.26)
        l_fa_idle = (-0.52, 0.0, -0.18)
        off_idle = (0.55, 0.0, 0.0)
    elif piece == "b":
        # Strategist: Serene Scholar Poise — Bagua Staff upright, Crane Feather Fan upright across chest!
        r_sh_idle = (-0.22, 0.0, -0.24)
        r_fa_idle = (-0.42, 0.0, 0.04)
        wpn_idle = (0.72, 0.0, 0.18)
        l_sh_idle = (-0.42, -0.24, 0.18)
        l_fa_idle = (-0.72, 0.0, -0.26)
        off_idle = (1.15, 0.18, 0.16)
    elif piece == "r":
        # Siege Rook: Immovable Wall — Towering Taotie Shield UPRIGHT protecting front, Modao held boldly outside shoulder!
        r_sh_idle = (-0.24, 0.06, -0.28)
        r_fa_idle = (-0.46, 0.0, 0.05)
        wpn_idle = (0.86, 0.0, 0.22)
        l_sh_idle = (-0.36, -0.22, 0.22)
        l_fa_idle = (-0.52, 0.0, -0.20)
        off_idle = (0.84, 0.12, -0.06)
    elif piece == "k":
        # Emperor: Imperial Sovereignty — Dragon Jian angled heroically forward-outward, Jade Seal upright!
        r_sh_idle = (-0.26, 0.06, -0.28)
        r_fa_idle = (-0.48, 0.0, 0.06)
        wpn_idle = (1.02, 0.0, 0.20)
        l_sh_idle = (-0.34, -0.16, 0.20)
        l_fa_idle = (-0.58, 0.0, -0.16)
        off_idle = (0.88, 0.0, 0.0)
    else:
        # Pawn Spearman: Alert Guard — Round Shield UPRIGHT angled forward, Red-Tasseled Spear couched forward!
        r_sh_idle = (-0.24, 0.04, -0.26)
        r_fa_idle = (-0.46, 0.0, 0.05)
        wpn_idle = (0.94, 0.0, 0.18)
        l_sh_idle = (-0.36, -0.22, 0.22)
        l_fa_idle = (-0.52, 0.0, -0.20)
        off_idle = (0.84, 0.10, -0.05)

    clips = []

    # 1. Idle (Grounded Athletic Martial Stance with subtle breathing, cape & plume sway)
    hips_yaw = 0.22 if piece in ("q", "r", "p") else 0.15
    clips.append(clip(
        "Idle",
        rot={
            "Hips": [(0.0, 0.0, hips_yaw, 0.0), (1.0, 0.0, hips_yaw - 0.03, 0.0), (2.0, 0.0, hips_yaw, 0.0)],
            "Spine": [(0.0, 0.04, 0.04, 0.0), (1.0, 0.01, 0.02, 0.0), (2.0, 0.04, 0.04, 0.0)],
            "Chest": [(0.0, 0.03, 0.04, 0.0), (1.0, -0.01, 0.02, 0.0), (2.0, 0.03, 0.04, 0.0)],
            "Head": [(0.0, -0.02, -hips_yaw - 0.06, 0.0), (1.0, 0.01, -hips_yaw - 0.02, 0.0), (2.0, -0.02, -hips_yaw - 0.06, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (1.0, r_sh_idle[0] - 0.04, r_sh_idle[1], r_sh_idle[2] - 0.02), (2.0, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (1.0, r_fa_idle[0] - 0.04, r_fa_idle[1], r_fa_idle[2]), (2.0, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (1.0, wpn_idle[0] + 0.03, wpn_idle[1], wpn_idle[2]), (2.0, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (1.0, l_sh_idle[0] - 0.03, l_sh_idle[1], l_sh_idle[2]), (2.0, *l_sh_idle)],
            "ForearmL": [(0.0, *l_fa_idle), (1.0, l_fa_idle[0] - 0.03, l_fa_idle[1], l_fa_idle[2]), (2.0, *l_fa_idle)],
            "Offhand": [(0.0, *off_idle), (1.0, off_idle[0] + 0.04, off_idle[1], off_idle[2]), (2.0, *off_idle)],
            "ThighL": [(0.0, -0.18, -0.08, 0.07), (1.0, -0.20, -0.08, 0.07), (2.0, -0.18, -0.08, 0.07)],
            "ShinL": [(0.0, 0.22, 0.0, 0.0), (1.0, 0.26, 0.0, 0.0), (2.0, 0.22, 0.0, 0.0)],
            "ThighR": [(0.0, 0.12, 0.08, -0.07), (1.0, 0.14, 0.08, -0.07), (2.0, 0.12, 0.08, -0.07)],
            "ShinR": [(0.0, 0.14, 0.0, 0.0), (1.0, 0.17, 0.0, 0.0), (2.0, 0.14, 0.0, 0.0)],
            "Cape1": [(0.0, 0.06, 0.0, 0.02), (1.0, 0.14, 0.0, -0.02), (2.0, 0.06, 0.0, 0.02)],
            "Cape2": [(0.0, 0.05, 0.0, -0.03), (1.0, 0.12, 0.0, 0.03), (2.0, 0.05, 0.0, -0.03)],
            "Hair1": [(0.0, 0.04, 0.0, 0.02), (1.0, 0.10, 0.0, -0.02), (2.0, 0.04, 0.0, 0.02)],
            "PlumeL": [(0.0, 0.04, 0.0, 0.03), (1.0, 0.10, 0.0, -0.03), (2.0, 0.04, 0.0, 0.03)],
            "PlumeR": [(0.0, 0.04, 0.0, -0.03), (1.0, 0.10, 0.0, 0.03), (2.0, 0.04, 0.0, -0.03)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.024 * s, 0.0), (1.0, 0.0, hip_y - 0.038 * s, 0.0), (2.0, 0.0, hip_y - 0.024 * s, 0.0)]},
    ))

    # 2. Walk (Grounded armored martial stride)
    wt = [0.0, 0.21, 0.42, 0.63, 0.84]
    clips.append(clip(
        "Walk",
        rot={
            "Hips": [(wt[0], 0.0, 0.08, 0.02), (wt[2], 0.0, -0.08, -0.02), (wt[4], 0.0, 0.08, 0.02)],
            "Spine": [(wt[0], 0.08, -0.06, 0.0), (wt[2], 0.08, 0.06, 0.0), (wt[4], 0.08, -0.06, 0.0)],
            "Chest": [(wt[0], 0.05, -0.08, 0.0), (wt[2], 0.05, 0.08, 0.0), (wt[4], 0.05, -0.08, 0.0)],
            "ThighL": [(wt[0], -0.44, 0.0, 0.0), (wt[1], -0.04, 0.0, 0.0), (wt[2], 0.34, 0.0, 0.0), (wt[3], -0.14, 0.0, 0.0), (wt[4], -0.44, 0.0, 0.0)],
            "ShinL": [(wt[0], 0.12, 0.0, 0.0), (wt[1], 0.16, 0.0, 0.0), (wt[2], 0.20, 0.0, 0.0), (wt[3], 0.62, 0.0, 0.0), (wt[4], 0.12, 0.0, 0.0)],
            "ThighR": [(wt[0], 0.34, 0.0, 0.0), (wt[1], -0.14, 0.0, 0.0), (wt[2], -0.44, 0.0, 0.0), (wt[3], -0.04, 0.0, 0.0), (wt[4], 0.34, 0.0, 0.0)],
            "ShinR": [(wt[0], 0.20, 0.0, 0.0), (wt[1], 0.62, 0.0, 0.0), (wt[2], 0.12, 0.0, 0.0), (wt[3], 0.16, 0.0, 0.0), (wt[4], 0.20, 0.0, 0.0)],
            "ShoulderR": [(wt[0], r_sh_idle[0] + 0.12, 0.0, -0.20), (wt[2], r_sh_idle[0] - 0.16, 0.0, -0.20), (wt[4], r_sh_idle[0] + 0.12, 0.0, -0.20)],
            "ForearmR": [(wt[0], -0.48, 0.0, 0.0), (wt[2], -0.60, 0.0, 0.0), (wt[4], -0.48, 0.0, 0.0)],
            "Weapon": [(wt[0], *wpn_idle), (wt[2], wpn_idle[0] + 0.08, 0.0, wpn_idle[2]), (wt[4], *wpn_idle)],
            "ShoulderL": [(wt[0], l_sh_idle[0] - 0.18, 0.0, 0.16), (wt[2], l_sh_idle[0] + 0.18, 0.0, 0.16), (wt[4], l_sh_idle[0] - 0.18, 0.0, 0.16)],
            "ForearmL": [(wt[0], *l_fa_idle), (wt[4], *l_fa_idle)],
            "Cape1": [(wt[0], 0.28, 0.0, 0.04), (wt[2], 0.34, 0.0, -0.04), (wt[4], 0.28, 0.0, 0.04)],
            "Cape2": [(wt[0], 0.22, 0.0, -0.05), (wt[2], 0.28, 0.0, 0.05), (wt[4], 0.22, 0.0, -0.05)],
        },
        pos={"Hips": [(wt[0], 0.0, hip_y - 0.036 * s, 0.0), (wt[1], 0.0, hip_y - 0.005 * s, 0.0), (wt[2], 0.0, hip_y - 0.036 * s, 0.0), (wt[3], 0.0, hip_y - 0.005 * s, 0.0), (wt[4], 0.0, hip_y - 0.036 * s, 0.0)]},
    ))

    # 3. Charge (Dynamic forward lean dash)
    ct = [0.0, 0.14, 0.28, 0.42, 0.56]
    clips.append(clip(
        "Charge",
        rot={
            "Hips": [(ct[0], 0.08, 0.12, 0.0), (ct[2], 0.08, -0.12, 0.0), (ct[4], 0.08, 0.12, 0.0)],
            "Spine": [(ct[0], 0.20, -0.10, 0.0), (ct[2], 0.20, 0.10, 0.0), (ct[4], 0.20, -0.10, 0.0)],
            "Head": [(ct[0], -0.22, 0.0, 0.0), (ct[4], -0.22, 0.0, 0.0)],
            "ThighL": [(ct[0], -0.72, 0.0, 0.0), (ct[2], 0.52, 0.0, 0.0), (ct[4], -0.72, 0.0, 0.0)],
            "ShinL": [(ct[0], 0.22, 0.0, 0.0), (ct[3], 0.98, 0.0, 0.0), (ct[4], 0.22, 0.0, 0.0)],
            "ThighR": [(ct[0], 0.52, 0.0, 0.0), (ct[2], -0.72, 0.0, 0.0), (ct[4], 0.52, 0.0, 0.0)],
            "ShinR": [(ct[0], 0.22, 0.0, 0.0), (ct[1], 0.98, 0.0, 0.0), (ct[4], 0.22, 0.0, 0.0)],
            "ShoulderR": [(ct[0], 0.25, 0.0, -0.32), (ct[4], 0.25, 0.0, -0.32)],
            "ForearmR": [(ct[0], -0.68, 0.0, 0.0), (ct[4], -0.68, 0.0, 0.0)],
            "Weapon": [(ct[0], 0.85, 0.0, -0.15), (ct[4], 0.85, 0.0, -0.15)],
            "Cape1": [(ct[0], 0.62, 0.0, 0.06), (ct[2], 0.72, 0.0, -0.06), (ct[4], 0.62, 0.0, 0.06)],
        },
        pos={"Hips": [(ct[0], 0.0, hip_y - 0.055 * s, 0.0), (ct[1], 0.0, hip_y + 0.015 * s, 0.0), (ct[2], 0.0, hip_y - 0.055 * s, 0.0), (ct[3], 0.0, hip_y + 0.015 * s, 0.0), (ct[4], 0.0, hip_y - 0.055 * s, 0.0)]},
    ))

    # 4. Attack1 (Heroic Wind-up -> Explosive Forward Cleave / Thrust -> Follow-through!)
    clips.append(clip(
        "Attack1",
        rot={
            "Hips": [(0.0, 0.0, 0.14, 0.0), (0.18, -0.06, -0.45, 0.0), (0.34, 0.10, 0.48, 0.0), (0.58, 0.0, 0.14, 0.0)],
            "Spine": [(0.0, 0.02, 0.0, 0.0), (0.18, -0.14, -0.34, 0.0), (0.34, 0.24, 0.42, 0.0), (0.58, 0.02, 0.0, 0.0)],
            "Chest": [(0.0, 0.0, 0.0, 0.0), (0.18, -0.12, -0.36, 0.0), (0.34, 0.20, 0.46, 0.0), (0.58, 0.0, 0.0, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.18, -2.15, 0.35, -0.58), (0.34, -0.58, -0.62, -0.18), (0.58, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (0.18, -0.92, 0.0, 0.18), (0.34, -0.18, 0.0, 0.0), (0.58, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (0.18, -0.35, 0.0, 0.35), (0.34, 1.12, -0.22, -0.45), (0.58, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.18, -0.78, -0.25, 0.22), (0.34, 0.18, 0.38, 0.45), (0.58, *l_sh_idle)],
            "ForearmL": [(0.0, *l_fa_idle), (0.34, -0.45, 0.0, 0.0), (0.58, *l_fa_idle)],
            "ThighL": [(0.0, -0.12, 0.0, 0.0), (0.34, -0.42, 0.0, 0.06), (0.58, -0.12, 0.0, 0.0)],
            "ShinL": [(0.0, 0.16, 0.0, 0.0), (0.34, 0.44, 0.0, 0.0), (0.58, 0.16, 0.0, 0.0)],
            "ThighR": [(0.0, 0.08, 0.0, 0.0), (0.34, 0.38, 0.0, -0.06), (0.58, 0.08, 0.0, 0.0)],
            "Cape1": [(0.0, 0.10, 0.0, 0.0), (0.18, 0.28, -0.32, 0.0), (0.36, 0.72, 0.38, 0.0), (0.58, 0.14, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.02 * s, 0.0), (0.18, 0.0, hip_y + 0.03 * s, -0.05 * s), (0.34, 0.0, hip_y - 0.10 * s, 0.12 * s), (0.58, 0.0, hip_y - 0.02 * s, 0.0)]},
    ))

    # 5. Attack2 (Reverse Cross-Slash / Overhead Decisive Strike)
    clips.append(clip(
        "Attack2",
        rot={
            "Hips": [(0.0, 0.0, 0.38, 0.0), (0.18, 0.04, 0.52, 0.0), (0.36, 0.06, -0.54, 0.0), (0.60, 0.0, 0.14, 0.0)],
            "Spine": [(0.0, 0.08, 0.24, 0.0), (0.18, 0.14, 0.36, 0.0), (0.36, -0.06, -0.44, 0.0), (0.60, 0.02, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.45, -0.52, -0.14), (0.18, -0.25, -0.78, -0.10), (0.36, -1.05, 0.52, -0.78), (0.60, *r_sh_idle)],
            "ForearmR": [(0.0, -0.42, 0.0, 0.0), (0.36, -0.18, 0.0, 0.12), (0.60, *r_fa_idle)],
            "Weapon": [(0.0, 1.08, -0.20, -0.62), (0.36, 1.32, 0.32, 0.72), (0.60, *wpn_idle)],
            "Cape1": [(0.0, 0.20, 0.20, 0.0), (0.36, 0.66, -0.42, 0.0), (0.60, 0.12, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.05 * s, 0.0), (0.36, 0.0, hip_y - 0.09 * s, 0.10 * s), (0.60, 0.0, hip_y - 0.02 * s, 0.0)]},
    ))

    # 6. Cast (Strategist channeling Bagua rune array with raised staff & sweeping fan!)
    clips.append(clip(
        "Cast",
        rot={
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.45, -0.12, -0.16, 0.0), (0.95, 0.10, 0.18, 0.0), (1.20, 0.0, 0.0, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.45, -1.78, 0.18, -0.42), (0.95, -1.42, -0.18, -0.22), (1.20, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (0.45, -0.25, 0.0, 0.0), (1.20, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (0.45, 0.25, 0.0, 0.0), (0.95, 0.92, 0.0, 0.0), (1.20, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.45, -1.22, -0.35, 0.42), (0.95, -0.78, 0.35, 0.24), (1.20, *l_sh_idle)],
            "Cape1": [(0.0, 0.10, 0.0, 0.0), (0.55, 0.52, 0.0, 0.0), (1.20, 0.12, 0.0, 0.0)],
        },
    ))

    # 7. Defend (Crisp shield & blade guard bracing against clash!)
    clips.append(clip(
        "Defend",
        rot={
            "Hips": [(0.0, 0.0, 0.14, 0.0), (0.14, -0.04, 0.32, 0.0), (0.45, -0.04, 0.32, 0.0)],
            "Spine": [(0.0, 0.02, 0.0, 0.0), (0.14, 0.12, -0.16, 0.0), (0.45, 0.12, -0.16, 0.0)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.14, -0.68, -0.45, 0.24), (0.45, -0.68, -0.45, 0.24)],
            "ForearmL": [(0.0, *l_fa_idle), (0.14, -0.62, 0.0, -0.32), (0.45, -0.62, 0.0, -0.32)],
            "Offhand": [(0.0, *off_idle), (0.14, 1.24, 0.15, 0.0), (0.45, 1.24, 0.15, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.14, -0.98, 0.36, -0.45), (0.45, -0.98, 0.36, -0.45)],
            "ForearmR": [(0.0, *r_fa_idle), (0.14, -0.95, 0.0, 0.35), (0.45, -0.95, 0.0, 0.35)],
            "Weapon": [(0.0, *wpn_idle), (0.14, 0.22, -0.25, -1.12), (0.45, 0.22, -0.25, -1.12)],
            "ThighL": [(0.0, -0.12, 0.0, 0.0), (0.14, -0.38, 0.0, 0.08), (0.45, -0.38, 0.0, 0.08)],
            "ShinL": [(0.0, 0.16, 0.0, 0.0), (0.14, 0.48, 0.0, 0.0), (0.45, 0.48, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.02 * s, 0.0), (0.14, 0.0, hip_y - 0.10 * s, -0.04 * s), (0.45, 0.0, hip_y - 0.10 * s, -0.04 * s)]},
    ))

    # 8. Stagger (Sharp impact recoil)
    clips.append(clip(
        "Stagger",
        rot={
            "Hips": [(0.0, 0.0, 0.0, 0.0), (0.10, -0.16, -0.24, -0.08), (0.38, 0.0, 0.12, 0.0)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.10, -0.32, -0.18, -0.10), (0.38, 0.02, 0.0, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.12, -0.35, 0.22, 0.0), (0.38, 0.0, -0.16, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.12, 0.22, 0.35, -0.78), (0.38, *r_sh_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.12, 0.18, -0.35, 0.72), (0.38, *l_sh_idle)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.02 * s, 0.0), (0.12, 0.0, hip_y - 0.11 * s, -0.09 * s), (0.38, 0.0, hip_y - 0.02 * s, 0.0)]},
    ))

    # 9. Fall (Dramatic defeat collapse onto the board!)
    clips.append(clip(
        "Fall",
        rot={
            "Hips": [(0.0, 0.0, 0.0, 0.0), (0.24, -0.32, -0.28, -0.10), (0.58, -1.05, -0.45, -0.18), (0.85, -1.50, -0.48, -0.15)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.28, -0.34, 0.0, 0.0), (0.85, -0.10, 0.0, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.30, -0.40, 0.25, 0.0), (0.85, -0.15, 0.30, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.40, 0.25, 0.0, -0.95), (0.85, 0.10, 0.0, -1.15)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.40, 0.22, 0.0, 0.90), (0.85, 0.08, 0.0, 1.10)],
            "ThighL": [(0.0, -0.12, 0.0, 0.0), (0.40, -0.58, 0.0, 0.12), (0.85, -0.14, 0.0, 0.14)],
            "ShinL": [(0.0, 0.16, 0.0, 0.0), (0.40, 0.82, 0.0, 0.0), (0.85, 0.22, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.02 * s, 0.0), (0.30, 0.0, hip_y - 0.20 * s, -0.14 * s), (0.62, 0.0, 0.34 * s, -0.34 * s), (0.85, 0.0, 0.14 * s, -0.46 * s)]},
    ))

    # 10. Kneel (Solemn Emperor surrender kneel on checkmate!)
    clips.append(clip(
        "Kneel",
        rot={
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.85, 0.38, 0.0, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.85, 0.48, 0.0, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.85, 0.18, 0.0, -0.22)],
            "ForearmR": [(0.0, *r_fa_idle), (0.85, -0.18, 0.0, 0.0)],
            "Weapon": [(0.0, *wpn_idle), (0.85, 1.35, 0.0, 0.0)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.85, -0.25, 0.0, 0.18)],
            "ThighL": [(0.0, -0.12, 0.0, 0.0), (0.85, -1.25, 0.0, 0.0)],
            "ShinL": [(0.0, 0.16, 0.0, 0.0), (0.85, 1.35, 0.0, 0.0)],
            "ThighR": [(0.0, 0.08, 0.0, 0.0), (0.85, 0.12, 0.0, 0.0)],
            "ShinR": [(0.0, 0.10, 0.0, 0.0), (0.85, 1.48, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.02 * s, 0.0), (0.85, 0.0, hip_y - 0.38 * s, 0.04 * s)]},
    ))

    # 11. Statue (Heroic dignified Terracotta Monument pose for the Fallen Statues gallery!)
    clips.append(clip(
        "Statue",
        rot={
            "Spine": [(0.0, 0.04, 0.0, 0.0), (1.0, 0.04, 0.0, 0.0)],
            "Head": [(0.0, 0.10, 0.0, 0.0), (1.0, 0.10, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.18, 0.0, -0.14), (1.0, -0.18, 0.0, -0.14)],
            "ForearmR": [(0.0, -0.45, 0.0, 0.0), (1.0, -0.45, 0.0, 0.0)],
            "Weapon": [(0.0, 0.18, 0.0, -0.05), (1.0, 0.18, 0.0, -0.05)],
            "ShoulderL": [(0.0, -0.24, -0.14, 0.14), (1.0, -0.24, -0.14, 0.14)],
            "ForearmL": [(0.0, -0.52, 0.0, -0.15), (1.0, -0.52, 0.0, -0.15)],
        },
    ))

    # 12. Ready (Tense martial duel stance: weapon raised forward, shield angled, athletic knees bent!)
    clips.append(clip(
        "Ready",
        rot={
            "Hips": [(0.0, 0.04, 0.34, 0.0), (0.6, 0.04, 0.30, 0.0), (1.2, 0.04, 0.34, 0.0)],
            "Spine": [(0.0, 0.12, -0.18, 0.0), (0.6, 0.10, -0.15, 0.0), (1.2, 0.12, -0.18, 0.0)],
            "Head": [(0.0, -0.08, -0.18, 0.0), (1.2, -0.08, -0.18, 0.0)],
            "ShoulderR": [(0.0, -0.68, 0.18, -0.34), (0.6, -0.74, 0.18, -0.36), (1.2, -0.68, 0.18, -0.34)],
            "ForearmR": [(0.0, -0.82, 0.0, 0.15), (1.2, -0.82, 0.0, 0.15)],
            "Weapon": [(0.0, 0.65, -0.12, -0.38), (0.6, 0.60, -0.12, -0.35), (1.2, 0.65, -0.12, -0.38)],
            "ShoulderL": [(0.0, -0.55, -0.32, 0.22), (1.2, -0.55, -0.32, 0.22)],
            "ForearmL": [(0.0, -0.62, 0.0, -0.26), (1.2, -0.62, 0.0, -0.26)],
            "Offhand": [(0.0, 1.12, 0.12, 0.0), (1.2, 1.12, 0.12, 0.0)],
            "ThighL": [(0.0, -0.34, -0.08, 0.06), (1.2, -0.34, -0.08, 0.06)],
            "ShinL": [(0.0, 0.44, 0.0, 0.0), (1.2, 0.44, 0.0, 0.0)],
            "ThighR": [(0.0, 0.24, 0.08, -0.06), (1.2, 0.24, 0.08, -0.06)],
            "ShinR": [(0.0, 0.32, 0.0, 0.0), (1.2, 0.32, 0.0, 0.0)],
            "Cape1": [(0.0, 0.26, 0.0, 0.04), (0.6, 0.36, 0.0, -0.04), (1.2, 0.26, 0.0, 0.04)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.08 * s, 0.0), (0.6, 0.0, hip_y - 0.10 * s, 0.0), (1.2, 0.0, hip_y - 0.08 * s, 0.0)]},
    ))

    # 13. Thrust (Explosive Spear / Jian forward martial lunge — coiled pull-back -> piercing drive!)
    clips.append(clip(
        "Thrust",
        rot={
            "Hips": [(0.0, 0.0, 0.24, 0.0), (0.24, -0.05, -0.62, 0.0), (0.40, 0.14, 0.44, 0.0), (0.66, 0.0, 0.24, 0.0)],
            "Spine": [(0.0, 0.06, 0.0, 0.0), (0.24, -0.10, -0.32, 0.0), (0.40, 0.28, 0.34, 0.0), (0.66, 0.06, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.52, 0.0, -0.25), (0.24, 0.58, 0.22, -0.40), (0.40, -1.35, -0.12, -0.08), (0.66, -0.52, 0.0, -0.25)],
            "ForearmR": [(0.0, -0.65, 0.0, 0.0), (0.24, -1.12, 0.0, 0.0), (0.40, -0.06, 0.0, 0.0), (0.66, -0.65, 0.0, 0.0)],
            "Weapon": [(0.0, 0.52, 0.0, -0.18), (0.24, 0.92, 0.0, -0.06), (0.40, 1.56, 0.0, 0.04), (0.66, 0.52, 0.0, -0.18)],
            "ShoulderL": [(0.0, -0.78, -0.35, 0.20), (0.24, -0.95, -0.45, 0.18), (0.40, 0.25, 0.22, 0.48), (0.66, -0.78, -0.35, 0.20)],
            "ThighL": [(0.0, -0.22, 0.0, 0.0), (0.24, 0.10, 0.0, 0.0), (0.40, -0.56, 0.0, 0.06), (0.66, -0.22, 0.0, 0.0)],
            "ShinL": [(0.0, 0.28, 0.0, 0.0), (0.40, 0.62, 0.0, 0.0), (0.66, 0.28, 0.0, 0.0)],
            "ThighR": [(0.0, 0.16, 0.0, 0.0), (0.24, -0.24, 0.0, 0.0), (0.40, 0.48, 0.0, -0.06), (0.66, 0.16, 0.0, 0.0)],
            "Cape1": [(0.0, 0.20, 0.0, 0.0), (0.42, 0.85, 0.22, 0.0), (0.66, 0.22, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.04 * s, 0.0), (0.24, 0.0, hip_y - 0.08 * s, -0.12 * s), (0.40, 0.0, hip_y - 0.15 * s, 0.22 * s), (0.66, 0.0, hip_y - 0.04 * s, 0.0)]},
    ))

    # 14. SpinSlash (360-degree Wuxia Hurricane Spin Cleave — iconic Female Marshal & Emperor move!)
    clips.append(clip(
        "SpinSlash",
        rot={
            "Hips": [
                (0.0, 0.0, 0.30, 0.0),
                (0.16, 0.0, -1.55, 0.0),
                (0.32, 0.0, -3.14, 0.0),
                (0.48, 0.0, -4.85, 0.0),
                (0.64, 0.0, -6.10, 0.0),
            ],
            "Spine": [(0.0, 0.06, 0.18, 0.0), (0.32, 0.22, -0.24, 0.0), (0.64, 0.04, 0.12, 0.0)],
            "ShoulderR": [(0.0, -0.42, 0.25, -0.48), (0.22, -0.25, -0.20, -1.25), (0.48, -0.30, -0.25, -1.12), (0.64, *r_sh_idle)],
            "ForearmR": [(0.0, -0.55, 0.0, 0.0), (0.22, -0.10, 0.0, 0.0), (0.48, -0.16, 0.0, 0.0), (0.64, *r_fa_idle)],
            "Weapon": [(0.0, 0.65, 0.0, -0.40), (0.22, 1.38, 0.0, -0.18), (0.48, 1.32, 0.0, 0.20), (0.64, *wpn_idle)],
            "ShoulderL": [(0.0, -0.50, -0.20, 0.20), (0.32, -0.22, 0.25, 1.05), (0.64, *l_sh_idle)],
            "ThighL": [(0.0, -0.20, 0.0, 0.06), (0.32, -0.38, 0.0, 0.12), (0.64, -0.12, 0.0, 0.04)],
            "ShinL": [(0.0, 0.26, 0.0, 0.0), (0.32, 0.48, 0.0, 0.0), (0.64, 0.16, 0.0, 0.0)],
            "Cape1": [(0.0, 0.22, 0.0, 0.0), (0.32, 0.96, 0.35, 0.0), (0.64, 0.20, 0.0, 0.0)],
            "Cape2": [(0.0, 0.16, 0.0, 0.0), (0.32, 0.58, 0.28, 0.0), (0.64, 0.14, 0.0, 0.0)],
            "Hair1": [(0.0, 0.10, 0.0, 0.0), (0.32, 0.72, 0.32, 0.0), (0.64, 0.12, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.05 * s, 0.0), (0.32, 0.0, hip_y - 0.11 * s, 0.08 * s), (0.64, 0.0, hip_y - 0.02 * s, 0.0)]},
    ))

    # 15. HeavySlam (Two-handed Skyward Raise & Leap -> Crushing Earth-Splitting Modao/Jian Slam!)
    clips.append(clip(
        "HeavySlam",
        rot={
            "Hips": [(0.0, 0.0, 0.14, 0.0), (0.28, -0.10, 0.18, 0.0), (0.46, 0.18, -0.12, 0.0), (0.66, 0.18, -0.12, 0.0), (0.88, 0.0, 0.14, 0.0)],
            "Spine": [(0.0, 0.04, 0.0, 0.0), (0.28, -0.26, 0.10, 0.0), (0.46, 0.38, -0.08, 0.0), (0.66, 0.34, -0.08, 0.0), (0.88, 0.04, 0.0, 0.0)],
            "Chest": [(0.0, 0.02, 0.0, 0.0), (0.28, -0.24, 0.12, 0.0), (0.46, 0.32, -0.10, 0.0), (0.66, 0.28, -0.10, 0.0), (0.88, 0.02, 0.0, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.28, -2.42, 0.12, -0.20), (0.46, -0.52, -0.10, -0.14), (0.66, -0.46, -0.10, -0.14), (0.88, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (0.28, -0.48, 0.0, 0.15), (0.46, -0.16, 0.0, 0.0), (0.88, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (0.28, -0.35, 0.0, -0.10), (0.46, 1.38, 0.0, -0.06), (0.66, 1.35, 0.0, -0.06), (0.88, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.28, -2.18, -0.18, 0.22), (0.46, -0.58, -0.24, 0.22), (0.88, *l_sh_idle)],
            "ThighL": [(0.0, -0.12, 0.0, 0.0), (0.28, -0.30, 0.0, 0.0), (0.46, -0.60, 0.0, 0.06), (0.66, -0.58, 0.0, 0.06), (0.88, -0.12, 0.0, 0.0)],
            "ShinL": [(0.0, 0.16, 0.0, 0.0), (0.46, 0.72, 0.0, 0.0), (0.66, 0.68, 0.0, 0.0), (0.88, 0.16, 0.0, 0.0)],
            "ThighR": [(0.0, 0.08, 0.0, 0.0), (0.46, 0.44, 0.0, -0.06), (0.88, 0.08, 0.0, 0.0)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.28, 0.22, 0.0, 0.0), (0.48, 0.92, 0.0, 0.0), (0.88, 0.14, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.02 * s, 0.0), (0.28, 0.0, hip_y + 0.16 * s, -0.06 * s), (0.46, 0.0, hip_y - 0.18 * s, 0.16 * s), (0.66, 0.0, hip_y - 0.17 * s, 0.16 * s), (0.88, 0.0, hip_y - 0.02 * s, 0.0)]},
    ))

    # 16. Victory (Heroic post-duel weapon flourish & salute!)
    clips.append(clip(
        "Victory",
        rot={
            "Spine": [(0.0, 0.04, 0.0, 0.0), (0.35, -0.10, -0.15, 0.0), (0.80, -0.08, -0.12, 0.0), (1.10, 0.02, 0.0, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.35, -0.14, 0.12, 0.0), (1.10, 0.0, -0.16, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.35, -2.15, -0.15, -0.45), (0.80, -2.05, -0.15, -0.42), (1.10, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (0.35, -0.18, 0.0, 0.0), (0.80, -0.18, 0.0, 0.0), (1.10, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (0.35, 0.12, 0.0, -0.08), (0.80, 0.15, 0.0, -0.08), (1.10, *wpn_idle)],
            "Cape1": [(0.0, 0.14, 0.0, 0.0), (0.45, 0.45, 0.0, 0.0), (1.10, 0.14, 0.0, 0.0)],
        },
    ))

    return clips


def build_cavalry_animations(wp: dict, hs: float) -> list[dict]:
    by = wp["HorseBody"][1]

    def clip(name: str, rot: dict, pos: dict | None = None):
        return {"name": name, "rot": rot, "pos": pos or {}}

    clips = []
    # 1. Idle (Proud Tang Warhorse gently lifting foreleg, arched noble neck, poised halberd!)
    clips.append(clip(
        "Idle",
        rot={
            "HorseNeck": [(0.0, -0.06, 0.0, 0.0), (1.1, 0.04, 0.05, 0.0), (2.2, -0.06, 0.0, 0.0)],
            "HorseHead": [(0.0, 0.08, 0.0, 0.0), (1.1, -0.04, -0.04, 0.0), (2.2, 0.08, 0.0, 0.0)],
            "HorseTail": [(0.0, 0.08, 0.0, 0.08), (1.1, 0.12, 0.0, -0.08), (2.2, 0.08, 0.0, 0.08)],
            "H_FL_U": [(0.0, -0.26, 0.0, 0.0), (1.1, -0.36, 0.0, 0.0), (2.2, -0.26, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.42, 0.0, 0.0), (1.1, 0.56, 0.0, 0.0), (2.2, 0.42, 0.0, 0.0)],
            "H_BR_U": [(0.0, 0.08, 0.0, 0.0), (2.2, 0.08, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.26, 0.0, -0.28), (1.1, -0.30, 0.0, -0.30), (2.2, -0.26, 0.0, -0.28)],
            "ForearmR": [(0.0, -0.44, 0.0, 0.0), (2.2, -0.44, 0.0, 0.0)],
            "Weapon": [(0.0, 0.88, 0.0, 0.20), (2.2, 0.88, 0.0, 0.20)],
            "Cape1": [(0.0, 0.16, 0.0, 0.03), (1.1, 0.24, 0.0, -0.03), (2.2, 0.16, 0.0, 0.03)],
            "PlumeL": [(0.0, 0.05, 0.0, 0.04), (1.1, 0.12, 0.0, -0.04), (2.2, 0.05, 0.0, 0.04)],
            "PlumeR": [(0.0, 0.05, 0.0, -0.04), (1.1, 0.12, 0.0, 0.04), (2.2, 0.05, 0.0, -0.04)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (1.1, 0.0, by - 0.015 * hs, 0.0), (2.2, 0.0, by, 0.0)]},
    ))

    # 2. Walk & 3. Charge (Dynamic 4-beat Warhorse Gallop & Cavalry Leap!)
    for cname, dur, amp in (("Walk", 0.72, 0.45), ("Charge", 0.48, 0.78)):
        t = [0.0, dur * 0.25, dur * 0.5, dur * 0.75, dur]
        clips.append(clip(
            cname,
            rot={
                "HorseBody": [(t[0], -0.10 * amp, 0.0, 0.0), (t[2], 0.10 * amp, 0.0, 0.0), (t[4], -0.10 * amp, 0.0, 0.0)],
                "HorseNeck": [(t[0], 0.14 * amp, 0.0, 0.0), (t[2], -0.06 * amp, 0.0, 0.0), (t[4], 0.14 * amp, 0.0, 0.0)],
                "HorseTail": [(t[0], 0.45 * amp, 0.0, 0.0), (t[2], 0.28 * amp, 0.0, 0.0), (t[4], 0.45 * amp, 0.0, 0.0)],
                "H_FL_U": [(t[0], -amp, 0.0, 0.0), (t[2], amp * 0.85, 0.0, 0.0), (t[4], -amp, 0.0, 0.0)],
                "H_FL_L": [(t[0], amp * 0.85, 0.0, 0.0), (t[1], 0.15, 0.0, 0.0), (t[3], amp * 1.1, 0.0, 0.0), (t[4], amp * 0.85, 0.0, 0.0)],
                "H_FR_U": [(t[0], -amp * 0.65, 0.0, 0.0), (t[1], -amp, 0.0, 0.0), (t[3], amp * 0.85, 0.0, 0.0), (t[4], -amp * 0.65, 0.0, 0.0)],
                "H_FR_L": [(t[0], amp * 0.45, 0.0, 0.0), (t[2], amp * 1.05, 0.0, 0.0), (t[4], amp * 0.45, 0.0, 0.0)],
                "H_BL_U": [(t[0], amp * 0.85, 0.0, 0.0), (t[2], -amp, 0.0, 0.0), (t[4], amp * 0.85, 0.0, 0.0)],
                "H_BL_L": [(t[0], -amp * 0.35, 0.0, 0.0), (t[2], -amp * 0.65, 0.0, 0.0), (t[4], -amp * 0.35, 0.0, 0.0)],
                "H_BR_U": [(t[0], amp * 0.55, 0.0, 0.0), (t[1], amp * 0.90, 0.0, 0.0), (t[3], -amp, 0.0, 0.0), (t[4], amp * 0.55, 0.0, 0.0)],
                "Spine": [(t[0], 0.18 * amp, 0.0, 0.0), (t[4], 0.18 * amp, 0.0, 0.0)],
                "ShoulderR": [(t[0], -0.42, 0.0, -0.26), (t[4], -0.42, 0.0, -0.26)],
                "Weapon": [(t[0], 0.72, 0.0, -0.10), (t[4], 0.72, 0.0, -0.10)],
                "Cape1": [(t[0], 0.58 * amp + 0.15, 0.0, 0.05), (t[2], 0.70 * amp + 0.15, 0.0, -0.05), (t[4], 0.58 * amp + 0.15, 0.0, 0.05)],
            },
            pos={"HorseBody": [(t[0], 0.0, by + 0.06 * amp * hs, 0.0), (t[1], 0.0, by - 0.03 * amp * hs, 0.0), (t[2], 0.0, by + 0.06 * amp * hs, 0.0), (t[3], 0.0, by - 0.03 * amp * hs, 0.0), (t[4], 0.0, by + 0.06 * amp * hs, 0.0)]},
        ))

    # 4. Attack1 & Attack2 (Majestic Warhorse Rearing High on Hind Legs + Halberd Cleave!)
    clips.append(clip(
        "Attack1",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.24, -0.52, 0.0, 0.0), (0.42, 0.08, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "HorseNeck": [(0.0, 0.0, 0.0, 0.0), (0.24, -0.22, 0.0, 0.0), (0.42, 0.18, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "H_FL_U": [(0.0, 0.0, 0.0, 0.0), (0.24, -1.05, 0.0, 0.0), (0.42, -0.15, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.0, 0.0, 0.0), (0.24, 1.35, 0.0, 0.0), (0.42, 0.10, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "H_FR_U": [(0.0, 0.0, 0.0, 0.0), (0.24, -0.88, 0.0, 0.0), (0.42, -0.10, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "H_FR_L": [(0.0, 0.0, 0.0, 0.0), (0.24, 1.25, 0.0, 0.0), (0.42, 0.10, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "H_BL_U": [(0.0, 0.0, 0.0, 0.0), (0.24, 0.48, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "H_BR_U": [(0.0, 0.0, 0.0, 0.0), (0.24, 0.48, 0.0, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.24, 0.35, -0.38, 0.0), (0.42, 0.25, 0.48, 0.0), (0.65, 0.0, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.35, 0.0, -0.22), (0.24, -2.05, 0.30, -0.52), (0.42, -0.55, -0.55, -0.18), (0.65, -0.35, 0.0, -0.22)],
            "ForearmR": [(0.0, -0.52, 0.0, 0.0), (0.24, -0.85, 0.0, 0.0), (0.42, -0.18, 0.0, 0.0), (0.65, -0.52, 0.0, 0.0)],
            "Weapon": [(0.0, 0.30, 0.0, -0.12), (0.24, -0.32, 0.0, 0.28), (0.42, 1.48, -0.20, -0.45), (0.65, 0.30, 0.0, -0.12)],
            "Cape1": [(0.0, 0.16, 0.0, 0.0), (0.24, 0.55, 0.0, 0.0), (0.45, 0.78, 0.35, 0.0), (0.65, 0.16, 0.0, 0.0)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (0.24, 0.0, by + 0.22 * hs, -0.08 * hs), (0.42, 0.0, by - 0.04 * hs, 0.06 * hs), (0.65, 0.0, by, 0.0)]},
    ))

    # Defend, Stagger, Fall, Statue for Cavalry
    clips.append(clip(
        "Defend",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.18, -0.18, 0.0, 0.0), (0.45, -0.18, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.35, 0.0, -0.22), (0.18, -1.05, 0.35, -0.42), (0.45, -1.05, 0.35, -0.42)],
            "Weapon": [(0.0, 0.30, 0.0, -0.12), (0.18, 0.35, -0.25, -1.08), (0.45, 0.35, -0.25, -1.08)],
        },
    ))
    clips.append(clip(
        "Stagger",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.12, -0.22, -0.14, 0.0), (0.38, 0.0, 0.0, 0.0)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.12, -0.28, -0.18, 0.0), (0.38, 0.0, 0.0, 0.0)],
        },
    ))
    clips.append(clip(
        "Fall",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.35, 0.15, 0.0, 0.55), (0.85, 0.10, 0.0, 1.48)],
            "HorseNeck": [(0.0, 0.0, 0.0, 0.0), (0.85, 0.45, 0.0, 0.25)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.85, -0.35, 0.0, 0.45)],
            "H_FL_U": [(0.0, 0.0, 0.0, 0.0), (0.85, -0.65, 0.0, 0.0)],
            "H_FR_U": [(0.0, 0.0, 0.0, 0.0), (0.85, -0.35, 0.0, 0.0)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (0.35, 0.0, by - 0.22 * hs, 0.0), (0.85, 0.0, 0.26 * hs, 0.0)]},
    ))
    clips.append(clip(
        "Statue",
        rot={
            "HorseNeck": [(0.0, -0.06, 0.0, 0.0), (1.0, -0.06, 0.0, 0.0)],
            "H_FL_U": [(0.0, -0.45, 0.0, 0.0), (1.0, -0.45, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.65, 0.0, 0.0), (1.0, 0.65, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.28, 0.0, -0.18), (1.0, -0.28, 0.0, -0.18)],
            "Weapon": [(0.0, 0.24, 0.0, -0.10), (1.0, 0.24, 0.0, -0.10)],
        },
    ))
    # Ready (Restless warhorse pawing marble with raised halberd!)
    clips.append(clip(
        "Ready",
        rot={
            "HorseNeck": [(0.0, -0.08, 0.0, 0.0), (0.5, 0.06, 0.05, 0.0), (1.0, -0.08, 0.0, 0.0)],
            "H_FL_U": [(0.0, -0.15, 0.0, 0.0), (0.5, -0.68, 0.0, 0.0), (1.0, -0.15, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.25, 0.0, 0.0), (0.5, 0.92, 0.0, 0.0), (1.0, 0.25, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.65, 0.0, -0.32), (1.0, -0.65, 0.0, -0.32)],
            "Weapon": [(0.0, 0.58, 0.0, -0.24), (1.0, 0.58, 0.0, -0.24)],
        },
    ))
    # Victory (Majestic celebratory horse rear & skyward halberd salute!)
    clips.append(clip(
        "Victory",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.35, -0.42, 0.0, 0.0), (0.78, -0.38, 0.0, 0.0), (1.10, 0.0, 0.0, 0.0)],
            "H_FL_U": [(0.0, 0.0, 0.0, 0.0), (0.35, -0.95, 0.0, 0.0), (1.10, 0.0, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.0, 0.0, 0.0), (0.35, 1.25, 0.0, 0.0), (1.10, 0.0, 0.0, 0.0)],
            "H_FR_U": [(0.0, 0.0, 0.0, 0.0), (0.35, -0.82, 0.0, 0.0), (1.10, 0.0, 0.0, 0.0)],
            "H_FR_L": [(0.0, 0.0, 0.0, 0.0), (0.35, 1.15, 0.0, 0.0), (1.10, 0.0, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.35, 0.0, -0.22), (0.35, -2.18, 0.0, -0.35), (0.78, -2.10, 0.0, -0.35), (1.10, -0.35, 0.0, -0.22)],
            "Weapon": [(0.0, 0.30, 0.0, -0.12), (0.35, 0.15, 0.0, 0.0), (1.10, 0.30, 0.0, -0.12)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (0.35, 0.0, by + 0.18 * hs, -0.06 * hs), (0.78, 0.0, by + 0.16 * hs, -0.06 * hs), (1.10, 0.0, by, 0.0)]},
    ))
    return clips


def main():
    root_dir = Path(__file__).resolve().parent.parent
    tex_dir = root_dir / "assets" / "textures"
    mod_dir = root_dir / "assets" / "models"
    mod_dir.mkdir(parents=True, exist_ok=True)

    if "--textures" in sys.argv or not (tex_dir / "terracotta_albedo.png").exists():
        generate_all_textures(tex_dir)
    else:
        print(f"[Textures] Reusing up-to-date PBR textures in {tex_dir} (pass --textures to regenerate)")

    print(f"[Models] Compiling 12 sculpted & animated Chinese warrior .glb models into {mod_dir} ...")
    total_kb = 0.0
    for color in ("w", "b"):
        for piece in ("p", "n", "b", "r", "q", "k"):
            if piece == "n":
                glb, st = build_cavalry_knight(color)
            else:
                glb, st = build_humanoid_warrior(piece, color)
            dest = mod_dir / f"{color}_{piece}.glb"
            dest.write_bytes(glb)
            total_kb += st["kb"]
            print(
                f"  [OK] {dest.name:8s} | {st['kb']:6.1f} KB | "
                f"{st['verts']:5d} verts | {st['tris']:5d} tris | "
                f"{st['mats']:2d} mats | {st['joints']:2d} joints | {st['clips']:2d} clips"
            )
    print(f"[Models] Complete! Total size of all 12 .glb models: {total_kb / 1024.0:.2f} MB")


if __name__ == "__main__":
    main()
