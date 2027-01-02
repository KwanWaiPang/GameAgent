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
    "Cape3",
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
    scale = {"p": 0.90, "b": 0.99, "r": 1.03, "q": 0.98, "k": 1.06}[piece]
    s = scale

    # Heroic 7.8-head adult proportions (longer athletic legs, sleek waist, natural neck!)
    hip_y = 0.95 * s
    spine_y = 1.14 * s
    chest_y = 1.34 * s
    neck_y = 1.50 * s
    head_y = 1.540 * s
    sh_x = (0.174 if female else (0.236 if heavy else (0.214 if king else 0.198))) * s
    sh_y = 1.445 * s
    elb_y = 1.185 * s
    hand_y = 0.935 * s
    hip_x = (0.092 if female else (0.124 if heavy else 0.108)) * s
    knee_y = 0.515 * s
    foot_y = 0.08 * s

    wpn_len = {"p": 1.38, "b": 1.08, "r": 1.36, "q": 1.08 if color == "w" else 1.28, "k": 1.14}[piece] * s

    wp = {
        "Root": (0.0, 0.0, 0.0),
        "Hips": (0.0, hip_y, 0.0),
        "Spine": (0.0, spine_y, 0.0),
        "Chest": (0.0, chest_y, 0.0),
        "Neck": (0.0, neck_y, 0.0),
        "Head": (0.0, head_y, 0.0),
        "Hair1": (0.0, head_y + 0.10 * s, -0.09 * s),
        "Hair2": (0.0, head_y - 0.18 * s, -0.14 * s),
        "PlumeL": (0.05 * s, head_y + 0.22 * s, -0.02 * s),
        "PlumeR": (-0.05 * s, head_y + 0.22 * s, -0.02 * s),
        "Cape1": (0.0, sh_y + 0.01 * s, -0.12 * s),
        "Cape2": (0.0, hip_y + 0.04 * s, -0.19 * s),
        "Cape3": (0.0, knee_y + 0.06 * s, -0.24 * s),
        "ShoulderL": (+sh_x, sh_y, 0.0),
        "ForearmL": (+sh_x + 0.018 * s, elb_y, 0.0),
        "HandL": (+sh_x + 0.018 * s, hand_y, 0.03 * s),
        "Offhand": (+sh_x + 0.028 * s, hand_y, 0.06 * s),
        "ShoulderR": (-sh_x, sh_y, 0.0),
        "ForearmR": (-sh_x - 0.018 * s, elb_y, 0.0),
        "HandR": (-sh_x - 0.018 * s, hand_y, 0.03 * s),
        "Weapon": (-sh_x - 0.018 * s, hand_y, 0.05 * s),
        "WeaponTip": (-sh_x - 0.018 * s, hand_y + wpn_len, 0.06 * s),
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
        "Cape3": "Cape2",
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
    # Scale headgear snugly to the sleek 7.8-head adult skull (0.84x relative to body scale)!
    s = s * 0.845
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
        # Sweeping arched crimson horsehair general crest plume curving heroically backward (NO cone!)
        pl_rows = []
        for ir in range(7):
            t = ir / 6.0
            py = head_y + (0.405 + math.sin(t * math.pi * 0.72) * 0.09 - t * t * 0.22) * s
            pz = (-0.01 - t * 0.28) * s
            pw = (0.016 + math.sin(t * math.pi) * 0.032) * s
            pl_rows.append([(-pw, py, pz), (0.0, py + 0.016 * s, pz), (pw, py, pz)])
        m.add_thick_sheet(pal["plume"], pl_rows, lambda t: ((J["Head"], J["PlumeL"], 0, 0), (1.0 - t * 0.6, t * 0.6, 0, 0)), thickness=0.018 * s)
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
        # Sculpted Hair Cap + Swept Organic Temple Hair Locks hugging cheekbones & ears (NO stiff chopsticks!)
        m.add_sphere("hair", (0.0, head_y + 0.175 * s, -0.014 * s), (0.094 * s, 0.090 * s, 0.106 * s), jh, segs_u=18, segs_v=12)
        for side in (-1.0, 1.0):
            lock = [
                (side * 0.056 * s, head_y + 0.195 * s, 0.068 * s, 0.020 * s, 0.013 * s),
                (side * 0.088 * s, head_y + 0.145 * s, 0.036 * s, 0.018 * s, 0.016 * s),
                (side * 0.092 * s, head_y + 0.065 * s, -0.008 * s, 0.016 * s, 0.015 * s),
                (side * 0.084 * s, head_y - 0.035 * s, -0.045 * s, 0.008 * s, 0.008 * s),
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

    torso_mat = pal["robe"] if scholar else pal["plate"]
    m.add_loft(torso_mat, torso_rings, 26, torso_skin, uv_repeat_u=2.0, uv_repeat_v=1.6, shape_fn=torso_shape)

    # 3D Sculpted Ming-Guang Plate Cuirass (立领护项 + 明光双镜胸甲 + 四层叠片腹甲) on all armored warriors!
    if scholar:
        # Smooth Contoured Cross-Collar Hanfu Lapel Band (交领右衽滚边) + Draped Cloud Shoulder Mantle (云肩)!
        for side in (-1.0, 1.0):
            lapel = [
                (side * 0.086 * s, neck_y - 0.01 * s, 0.062 * s, 0.018 * s, 0.014 * s),
                (side * 0.054 * s, chest_y + 0.04 * s, 0.138 * s, 0.020 * s, 0.014 * s),
                (side * 0.008 * s, spine_y + 0.09 * s, 0.134 * s, 0.020 * s, 0.014 * s),
                (-side * 0.048 * s, spine_y + 0.01 * s, 0.118 * s, 0.016 * s, 0.012 * s),
            ]
            m.add_tube_along_curve(pal["accent"], catmull_rom_sample(lapel, 2), 8, lambda _t: ((J["Chest"], J["Spine"], 0, 0), (0.75, 0.25, 0, 0)))
        m.add_loft(
            pal["accent"],
            [
                (0.0, chest_y + 0.05 * s, 0.0, 0.236 * s, 0.152 * s),
                (0.0, chest_y + 0.130 * s, 0.0, 0.214 * s, 0.140 * s),
                (0.0, neck_y - 0.01 * s, 0.0, 0.100 * s, 0.092 * s),
            ],
            22,
            lambda _y, _t: ((J["Chest"], J["Neck"], 0, 0), (0.82, 0.18, 0, 0)),
            cap_bottom=False,
            cap_top=False,
        )
    else:
        m.add_mingguang_cuirass(
            pal["plate"], pal["armor"], pal["gold"], pal["gem"],
            hip_y, spine_y, chest_y, neck_y, s,
            female=female, heavy=heavy, king=king,
        )

    # Sculpted Waist Girdle (蹀躞带) + Ornate Beast-Head Jade Belt Buckle (兽面玉带扣) + Hanging Jade Pendants (玉佩)!
    waist_rx = (0.124 if female else (0.182 if heavy else 0.156)) * s
    waist_rz = (0.108 if female else (0.134 if heavy else 0.122)) * s
    m.add_loft(
        pal["accent"] if (king or female or scholar) else "leather",
        [
            (0.0, spine_y - 0.072 * s, 0.0, waist_rx * 1.04, waist_rz * 1.04),
            (0.0, spine_y + 0.012 * s, 0.0, waist_rx, waist_rz),
        ],
        22,
        lambda _y, _t: ((J["Spine"], J["Hips"], 0, 0), (0.55, 0.45, 0, 0)),
        cap_bottom=False,
        cap_top=False,
    )
    m.add_sphere(pal["gold"], (0.0, spine_y - 0.03 * s, waist_rz + 0.018 * s), (0.056 * s, 0.046 * s, 0.024 * s), (J["Spine"], J["Hips"], 0, 0), (0.5, 0.5, 0, 0), segs_u=12, segs_v=8)
    if king or female or scholar:
        for side in (-1.0, 1.0):
            rib = []
            for ir in range(6):
                t = ir / 5.0
                rx = side * (waist_rx * 0.98 + t * 0.08 * s + math.sin(t * 3.5) * 0.014 * s)
                ry = spine_y - 0.06 * s - t * 0.54 * s
                rz = waist_rz * 0.55 - t * 0.10 * s
                rw = (0.020 + t * 0.012) * s
                rib.append([(rx, ry, rz - rw), (rx, ry, rz + rw)])
            m.add_thick_sheet(pal["accent"] if not dark else pal["gold"], rib, lambda t: ((J["Hips"], J["Cape2"], 0, 0), (1.0 - t * 0.5, t * 0.5, 0, 0)), thickness=0.008 * s)
            m.add_sphere(pal["gem"], (side * (waist_rx * 0.98), spine_y - 0.12 * s, waist_rz * 0.58), (0.018 * s, 0.026 * s, 0.014 * s), (J["Hips"], 0, 0, 0), segs_u=8, segs_v=6)

    # Iconic 4 General Back War-Flags (四面靠旗) for the Towering Siege Rook (重甲车 / 镇关重将)!
    if heavy:
        m.add_general_back_flags(pal["accent"], pal["gold"], (0.0, chest_y + 0.04 * s, 0.0), s, J["Chest"], count=4)

    # 2. Flowing Battle Skirt: Full Draped Hanfu for Strategist; DRAMATIC OPEN-FRONT SPLIT WAR-SKIRT for Queen & King (matches preview.jpg!)
    if scholar:
        skirt_len = 0.84 * s
        skirt_rings = []
        for ir in range(9):
            t = ir / 8.0
            sy = lerp(hip_y + 0.02 * s, hip_y + 0.02 * s - skirt_len, t)
            rx = lerp(waist_rx * 0.98, waist_rx * 1.88, t ** 0.85)
            rz = lerp(waist_rz * 1.02, waist_rz * 1.78, t ** 0.85)
            skirt_rings.append((0.0, sy, -0.02 * s * t, rx, rz))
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
    elif female or king:
        # Sweeping OPEN-FRONT SPLIT BATTLE SKIRT (exposes armored knee-guards & tall battle boots in front like preview.jpg!)
        # Skinned consistently to (Hips, ThighL, ThighR) ONLY — with matching border trim weights so ZERO strings detach!
        skirt_len = (0.86 if female else 0.82) * s
        sk_rows = []
        for ir in range(9):
            tv = ir / 8.0
            sy = hip_y + 0.01 * s - tv * skirt_len
            rx = lerp(waist_rx * 1.08, waist_rx * (2.24 if female else 1.96), tv ** 0.82)
            rz = lerp(waist_rz * 1.08, waist_rz * (2.14 if female else 1.90), tv ** 0.82)
            z_sweep = -(tv ** 1.3) * 0.16 * s
            split_ang = lerp(0.46, 0.88 if female else 0.72, tv ** 0.78)
            row = []
            for ic in range(19):
                u = ic / 18.0
                ang = lerp(split_ang, TAU - split_ang, u)
                sa, ca = math.sin(ang), math.cos(ang)
                pleat = 1.0 + math.sin(u * math.pi * 8.0) * 0.062 * (tv ** 0.75)
                row.append((sa * rx * pleat, sy, z_sweep + ca * rz * pleat))
            sk_rows.append(row)

        def split_skirt_skin(tv: float):
            w_h = max(0.28, 1.0 - tv * 0.72)
            rem = 1.0 - w_h
            return ((J["Hips"], J["ThighL"], J["ThighR"], 0), (w_h, rem * 0.5, rem * 0.5, 0.0))

        m.add_thick_sheet(
            pal["robe"],
            sk_rows,
            split_skirt_skin,
            thickness=0.013 * s,
            uv_repeat_u=2.2,
            uv_repeat_v=1.6,
        )
        # Matching gilded trim along split front edges (tv = 0..1) and bottom hem (constant tv = 1.0!) — ZERO detachment!
        for side_edge in ([sk_rows[r][0] for r in range(9)], [sk_rows[r][-1] for r in range(9)]):
            m.add_tube_along_curve(pal["gold"], [(*p, 0.008 * s, 0.008 * s) for p in side_edge], 6, split_skirt_skin)
        m.add_tube_along_curve(pal["gold"], [(*p, 0.008 * s, 0.008 * s) for p in sk_rows[-1]], 6, lambda _u: split_skirt_skin(1.0))

    # Sculpted Layered 3D Feathered Hip Faulds & Tassets (分层鎏金叶状甲裙) over robe/thighs!
    if not scholar:
        m.add_layered_armor_tassets(
            pal["armor"], pal["gold"], pal["accent"],
            hip_y, waist_rx, waist_rz, s,
            female=female, heavy=(heavy or king),
        )

    # 3. Sculpted 3-Bone Sinuous Gravity-Draped Silk Imperial War Cape (三节自然垂坠披风 — silky S-folds!)
    if king or female or heavy or scholar:
        c_len = (1.30 if king else (1.28 if female else (1.12 if heavy else 1.06))) * s
        cape_mat = pal["robe"] if (female and not dark) else pal["accent"]
        c_rows = []
        for ir in range(11):
            tv = ir / 10.0
            cy = wp["Cape1"][1] - tv * c_len
            # Sinuous natural silk drape: curves closely over back, then billows softly out behind heels!
            cz = wp["Cape1"][2] - (math.sin(tv * math.pi * 0.65) * 0.14 + (tv ** 1.35) * 0.24) * s
            cw = (0.17 + (tv ** 0.85) * (0.34 if (king or female) else 0.25)) * s
            row = []
            for ic in range(13):
                u = (ic / 12.0) * 2.0 - 1.0
                arch = -(1.0 - u * u) * 0.048 * s * (1.0 - tv * 0.4)
                pleat = math.sin(u * math.pi * 5.0) * 0.032 * s * (tv ** 0.7)
                row.append((u * cw, cy, cz + arch + pleat))
            c_rows.append(row)

        def cape_skin(tv: float):
            if tv < 0.35:
                w = smoothstep(0.0, 0.35, tv)
                return ((J["Chest"], J["Cape1"], 0, 0), (1.0 - w * 0.85, w * 0.85, 0.0, 0.0))
            if tv < 0.70:
                w = smoothstep(0.35, 0.70, tv)
                return ((J["Cape1"], J["Cape2"], 0, 0), (1.0 - w, w, 0.0, 0.0))
            w = smoothstep(0.70, 1.0, tv)
            return ((J["Cape2"], J["Cape3"], 0, 0), (1.0 - w, w, 0.0, 0.0))

        m.add_thick_sheet(
            cape_mat,
            c_rows,
            cape_skin,
            thickness=0.012 * s,
            uv_repeat_u=1.5,
            uv_repeat_v=1.6,
        )
        m.add_tube_along_curve(
            pal["gold"],
            [(*p, 0.009 * s, 0.009 * s) for p in c_rows[-1]],
            6,
            lambda _t: ((J["Cape3"], 0, 0, 0), (1, 0, 0, 0)),
        )

    # 4. High-Resolution 52x36 Sculpted Adult Human Head + Iconic Chinese Headgear!
    m.sculpt_human_head(pal["face"], head_y, neck_y, s, female=female)
    add_headgear(m, piece, color, head_y, s, pal)

    # 5. Anatomically Sculpted Arms + Layered Pauldrons + Sculpted Vambraces + ARTICULATED GAUNTLET HANDS!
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

        # Anatomically tapered upper arm (deltoid -> muscular bicep swell -> tapered elbow!)
        arm_r = (0.064 if scholar else (0.068 if heavy else (0.048 if female else 0.058))) * s
        upper_rings = [
            (ex, ey - 0.01 * s, ez, arm_r * (1.16 if scholar else 0.78), arm_r * (1.16 if scholar else 0.78)),
            (lerp(ex, sx, 0.35), lerp(ey, sy, 0.35), sz, arm_r * 1.00, arm_r * 0.98),
            (lerp(ex, sx, 0.65), lerp(ey, sy, 0.65), sz, arm_r * 1.06, arm_r * 1.02),
            (sx, sy + 0.01 * s, sz, arm_r * 0.94, arm_r * 0.94),
        ]
        m.add_loft(
            pal["robe"] if (scholar or not dark) else pal["plate"],
            upper_rings,
            16,
            lambda _y, t, a=j_sh, b=j_fa: ((a, b, 0, 0), (0.18 + 0.82 * t, 0.82 * (1.0 - t), 0, 0)),
        )
        # Sculpted Bronze Armored Rerebrace Band & Winged Elbow Couter (护肘翼甲)!
        if not scholar:
            mid_u = (lerp(ex, sx, 0.45), lerp(ey, sy, 0.45), sz)
            m.add_loft(
                pal["gold"],
                [(mid_u[0], mid_u[1] - 0.014 * s, mid_u[2], arm_r * 1.08, arm_r * 1.06), (mid_u[0], mid_u[1] + 0.014 * s, mid_u[2], arm_r * 1.08, arm_r * 1.06)],
                14,
                lambda _y, _t, a=j_sh, b=j_fa: ((a, b, 0, 0), (0.75, 0.25, 0, 0)),
                cap_bottom=False,
                cap_top=False,
            )
            m.add_sphere(pal["gold"], (ex + side * 0.022 * s, ey, ez - 0.032 * s), (0.040 * s, 0.044 * s, 0.034 * s), (j_sh, j_fa, 0, 0), (0.45, 0.55, 0, 0), segs_u=12, segs_v=8)

        # Sculpted Tapered Armored Vambrace (护臂甲) with longitudinal gilded ridge & flared wrist cuff!
        fa_r = (0.074 if scholar else (0.058 if heavy else (0.042 if female else 0.052))) * s
        fa_rings = [
            (hx, hy + 0.018 * s, hz, fa_r * (1.24 if scholar else 0.68), fa_r * (1.30 if scholar else 0.70)),
            (lerp(hx, ex, 0.35), lerp(hy, ey, 0.35), lerp(hz, ez, 0.35), fa_r * 0.86, fa_r * 0.88),
            (lerp(hx, ex, 0.72), lerp(hy, ey, 0.72), lerp(hz, ez, 0.72), fa_r * 1.02, fa_r * 1.02),
            (ex, ey + 0.01 * s, ez, fa_r * 0.92, fa_r * 0.92),
        ]
        m.add_loft(
            pal["robe"] if scholar else pal["plate"],
            fa_rings,
            16,
            lambda _y, t, a=j_fa, b=j_hd: ((a, b, 0, 0), (0.16 + 0.84 * t, 0.84 * (1.0 - t), 0, 0)),
        )
        if not scholar:
            # Crisp 3D gilded spine & flared vambrace wrist collar (like preview.jpg!)
            m.add_tube_along_curve(
                pal["gold"],
                [(ex + side * fa_r * 0.95, ey - 0.01 * s, ez, 0.009 * s, 0.009 * s), (hx + side * fa_r * 0.74, hy + 0.03 * s, hz, 0.008 * s, 0.008 * s)],
                6,
                lambda t, a=j_fa, b=j_hd: ((a, b, 0, 0), (1.0 - t * 0.7, t * 0.7, 0, 0)),
            )
        m.add_loft(
            pal["accent"] if scholar else pal["gold"],
            [(hx, hy + 0.012 * s, hz, fa_r * (1.26 if scholar else 0.84), fa_r * (1.32 if scholar else 0.86)), (hx, hy + 0.056 * s, hz, fa_r * (1.20 if scholar else 0.90), fa_r * (1.24 if scholar else 0.90))],
            14,
            lambda _y, _t, a=j_hd: ((a, 0, 0, 0), (1, 0, 0, 0)),
            cap_bottom=False,
            cap_top=False,
        )

        # Articulated Sculpted Armored Gauntlet Hand (palm + knuckle guard + thumb + 4 fingers!)
        hand_mat = pal["face"] if scholar else (pal["plate"] if dark else "leather")
        is_gripping = (side < 0) or (piece in ("p", "r", "b", "k"))
        m.add_sculpted_hand(hand_mat, pal["gold"], side, (hx, hy, hz), s, j_hd, gripping=is_gripping)

    # 6. Tall Sculpted Athletic Legs, Winged Knee-Guards (护膝翼甲), Fluted Armored Greaves & War Boots!
    for side, t_name, s_name, f_name in (
        (+1.0, "ThighL", "ShinL", "FootL"),
        (-1.0, "ThighR", "ShinR", "FootR"),
    ):
        jt, js, jf = J[t_name], J[s_name], J[f_name]
        tx, ty, tz = wp[t_name]
        kx, ky, kz = wp[s_name]
        fx, fy, fz = wp[f_name]
        leg_s = 0.84 if female else (1.12 if heavy else 1.0)

        # Sculpted thigh cuisse (armored front cuisse plates on dark/armored warriors, ivory breeches on White Marshal!)
        thigh_rings = [
            (kx, ky - 0.01 * s, kz, 0.060 * s * leg_s, 0.064 * s * leg_s),
            (tx, lerp(ky, ty, 0.35), lerp(kz, tz, 0.35), 0.076 * s * leg_s, 0.080 * s * leg_s),
            (tx, lerp(ky, ty, 0.72), lerp(kz, tz, 0.72), 0.088 * s * leg_s, 0.092 * s * leg_s),
            (tx, ty + 0.02 * s, tz, 0.092 * s * leg_s, 0.094 * s * leg_s),
        ]
        m.add_loft(pal["plate"] if (dark and not scholar) else pal["robe"], thigh_rings, 16, lambda _y, t, a=jt, b=js: ((a, b, 0, 0), (0.18 + 0.82 * t, 0.82 * (1.0 - t), 0, 0)))

        # Sculpted Winged Knee-Cop (护膝宝甲 — central domed cop + outer protective wing + gilded trim!)
        if not scholar:
            m.add_sphere(pal["gold"], (kx, ky + 0.015 * s, kz + 0.064 * s * leg_s), (0.052 * s * leg_s, 0.060 * s * leg_s, 0.032 * s), (jt, js, 0, 0), (0.4, 0.6, 0, 0), segs_u=14, segs_v=10)
            m.add_sphere(pal["plate"], (kx + side * 0.052 * s * leg_s, ky + 0.015 * s, kz + 0.024 * s), (0.024 * s * leg_s, 0.044 * s * leg_s, 0.038 * s), (jt, js, 0, 0), (0.4, 0.6, 0, 0), segs_u=10, segs_v=8)

        # Tall Anatomical Calf & Sculpted Fluted Armored Shin Greave (护胫甲 + 鎏金胫脊)!
        shin_rings = [
            (fx, fy + 0.02 * s, fz, 0.045 * s * leg_s, 0.050 * s * leg_s),
            (kx, lerp(fy, ky, 0.34), lerp(fz, kz, 0.34) - 0.006 * s, 0.056 * s * leg_s, 0.062 * s * leg_s),
            (kx, lerp(fy, ky, 0.62), lerp(fz, kz, 0.62) - 0.014 * s, 0.066 * s * leg_s, 0.072 * s * leg_s),
            (kx, ky + 0.01 * s, kz, 0.060 * s * leg_s, 0.065 * s * leg_s),
        ]
        m.add_loft(pal["plate"] if not scholar else "leather", shin_rings, 16, lambda _y, t, a=js, b=jf: ((a, b, 0, 0), (0.14 + 0.86 * t, 0.86 * (1.0 - t), 0, 0)))
        if not scholar:
            # Crisp 3D gilded front shin spine & ankle boot-collar!
            m.add_tube_along_curve(
                pal["gold"],
                [(kx, ky - 0.03 * s, kz + 0.068 * s * leg_s, 0.010 * s, 0.010 * s), (fx, fy + 0.04 * s, fz + 0.054 * s * leg_s, 0.009 * s, 0.009 * s)],
                6,
                lambda t, a=js, b=jf: ((a, b, 0, 0), (1.0 - t * 0.75, t * 0.75, 0, 0)),
            )

        # Grounded Sculpted Tall Armored War Boot (云头战靴, flat sole at Y = 0.0!)
        boot_ctrl = [
            (fx, 0.042 * s, fz - 0.044 * s, 0.046 * s * leg_s, 0.042 * s),
            (fx, 0.044 * s, fz + 0.036 * s, 0.052 * s * leg_s, 0.044 * s),
            (fx, 0.038 * s, fz + 0.118 * s, 0.042 * s * leg_s, 0.036 * s),
            (fx, 0.052 * s, fz + 0.162 * s, 0.022 * s * leg_s, 0.022 * s),
        ]
        m.add_tube_along_curve(pal["plate"] if dark else pal["gold"], boot_ctrl, 12, lambda _t, c=jf: ((c, 0, 0, 0), (1, 0, 0, 0)))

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

    # Armored Rider Torso (Burnished Plate + Sculpted Ming-Guang Twin Mirrors & Waist Girdle!)
    torso_rings = [
        (0.0, hip_y - 0.04 * rs, sz_c, 0.152 * rs, 0.118 * rs),
        (0.0, spine_y + 0.02 * rs, sz_c, 0.138 * rs, 0.110 * rs),
        (0.0, chest_y + 0.04 * rs, sz_c + 0.008 * rs, 0.196 * rs, 0.142 * rs),
        (0.0, neck_y - 0.01 * rs, sz_c, 0.082 * rs, 0.078 * rs),
    ]
    m.add_loft(
        pal["plate"],
        torso_rings,
        22,
        lambda y, _t: ((J["Chest"], J["Spine"], 0, 0), (0.85, 0.15, 0, 0)) if y > spine_y + 0.06 * rs else ((J["Hips"], J["Spine"], 0, 0), (0.65, 0.35, 0, 0)),
        uv_repeat_u=2.0,
        uv_repeat_v=1.5,
    )
    # Armored Rider Gorget Collar (snug!) + Majestic Central Heart-Mirror Medallion!
    m.add_loft(
        pal["plate"],
        [
            (0.0, chest_y + 0.06 * rs, sz_c, 0.205 * rs, 0.120 * rs),
            (0.0, neck_y - 0.025 * rs, sz_c, 0.094 * rs, 0.084 * rs),
            (0.0, neck_y - 0.006 * rs, sz_c, 0.064 * rs, 0.064 * rs),
        ],
        20,
        lambda _y, _t: ((J["Chest"], J["Neck"], 0, 0), (0.78, 0.22, 0, 0)),
        cap_bottom=False,
        cap_top=True,
    )
    m.add_sphere(pal["gold"], (0.0, chest_y + 0.025 * rs, sz_c + 0.144 * rs), (0.058 * rs, 0.060 * rs, 0.022 * rs), (J["Chest"], 0, 0, 0), segs_u=14, segs_v=8)
    m.add_sphere(pal["gem"], (0.0, chest_y + 0.025 * rs, sz_c + 0.160 * rs), (0.026 * rs, 0.030 * rs, 0.015 * rs), (J["Chest"], 0, 0, 0), segs_u=10, segs_v=8)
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
        cy = wp["Cape1"][1] - tv * 0.80 * rs
        cz = wp["Cape1"][2] - (tv * 0.34 + tv * tv * 0.16) * rs
        cw = (0.18 + tv * 0.24) * rs
        row = []
        for ic in range(9):
            u = (ic / 8.0) * 2.0 - 1.0
            pleat = math.sin(u * math.pi * 4.0) * 0.022 * rs * tv
            row.append((u * cw, cy, cz - (1.0 - u * u) * 0.04 * rs + pleat))
        c_rows.append(row)
    m.add_thick_sheet(
        pal["accent"],
        c_rows,
        lambda tv: ((J["Chest"], J["Cape1"], J["Cape2"], 0), (max(0.0, 0.5 - tv * 1.4), max(0.0, 1.0 - abs(tv - 0.45) * 1.8), max(0.0, (tv - 0.28) * 1.38), 0.0)),
        thickness=0.013 * rs,
    )
    m.add_tube_along_curve(pal["gold"], [(*p, 0.008 * rs, 0.008 * rs) for p in c_rows[-1]], 6, lambda _t: ((J["Cape2"], 0, 0, 0), (1, 0, 0, 0)))

    # Rider Arms + Layered Pauldrons + Sculpted Articulated Gauntlet Hands (Left holds reins, Right wields Halberd!)
    for side, sn, fn, hn in ((+1.0, "ShoulderL", "ForearmL", "HandL"), (-1.0, "ShoulderR", "ForearmR", "HandR")):
        j_sh, j_fa, j_hd = J[sn], J[fn], J[hn]
        p_sh, p_el, p_hd = wp[sn], wp[fn], wp[hn]
        m.add_sculpted_pauldron(pal["armor"], pal["gold"], side, p_sh, rs, j_sh, J["Chest"], heavy=False, spiked=dark)
        m.add_tube_along_curve(pal["plate"] if dark else pal["robe"], [(*p_sh, 0.058 * rs, 0.058 * rs), (*p_el, 0.048 * rs, 0.048 * rs)], 12, lambda t, a=j_sh, b=j_fa: ((a, b, 0, 0), (1.0 - t * 0.6, t * 0.6, 0, 0)))
        m.add_sphere(pal["gold"], p_el, (0.036 * rs, 0.038 * rs, 0.034 * rs), (j_sh, j_fa, 0, 0), (0.45, 0.55, 0, 0), segs_u=10, segs_v=8)
        m.add_tube_along_curve(pal["plate"], [(*p_el, 0.050 * rs, 0.050 * rs), (*p_hd, 0.038 * rs, 0.038 * rs)], 12, lambda t, a=j_fa, b=j_hd: ((a, b, 0, 0), (1.0 - t * 0.7, t * 0.7, 0, 0)))
        m.add_sculpted_hand(pal["plate"] if dark else "leather", pal["gold"], side, p_hd, rs, j_hd, gripping=True)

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
# Dense 24-FPS Eased Skeletal Animation Resampler (Fluid Martial Arts Motion!)
# Converts sparse key poses (t, x, y, z[, ease]) into smooth 24-FPS curves with
# coil (anticipation), whip (explosive strike), overshoot, and cubic Hermite easing!
# ---------------------------------------------------------------------------
def _apply_ease(u: float, kind: str) -> float:
    u = max(0.0, min(1.0, u))
    if kind == "linear":
        return u
    if kind == "coil":
        return u * u * (0.35 + 0.65 * u)
    if kind == "whip":
        inv = 1.0 - u
        return 1.0 - inv * inv * inv
    if kind == "snap":
        inv = 1.0 - u
        return 1.0 - inv * inv * inv * inv
    if kind == "overshoot":
        t = u - 1.0
        return 1.0 + 2.1 * (t * t * t) + 1.1 * (t * t)
    # Default smooth cubic ease-in-out
    return u * u * (3.0 - 2.0 * u)


def resample_track(keys: list[tuple], fps: int = 24) -> list[tuple[float, float, float, float]]:
    if len(keys) <= 1:
        return [(k[0], k[1], k[2], k[3]) for k in keys]
    out: list[tuple[float, float, float, float]] = []
    for i in range(len(keys) - 1):
        k0 = keys[i]
        k1 = keys[i + 1]
        t0, x0, y0, z0 = k0[0], k0[1], k0[2], k0[3]
        t1, x1, y1, z1 = k1[0], k1[1], k1[2], k1[3]
        ease = k1[4] if len(k1) >= 5 else "smooth"
        dt = max(1e-4, t1 - t0)
        steps = max(2, int(round(dt * fps)))
        for st in range(steps):
            f = st / steps
            u = _apply_ease(f, ease)
            out.append((round(t0 + dt * f, 4), lerp(x0, x1, u), lerp(y0, y1, u), lerp(z0, z1, u)))
    kl = keys[-1]
    out.append((round(kl[0], 4), kl[1], kl[2], kl[3]))
    return out


def make_smooth_clip(name: str, rot: dict, pos: dict | None = None, fps: int = 24) -> dict:
    return {
        "name": name,
        "rot": {j: resample_track(ks, fps=fps) for j, ks in rot.items()},
        "pos": {j: resample_track(ks, fps=fps) for j, ks in (pos or {}).items()},
    }


# ---------------------------------------------------------------------------
# Skeletal Animation Clips (Facing +Z: rx<0 swings hanging arm/leg FORWARD!)
# ---------------------------------------------------------------------------
def build_humanoid_animations(piece: str, color: str, wp: dict, s: float) -> list[dict]:
    hip_y = wp["Hips"][1]

    def clip(name: str, rot: dict, pos: dict | None = None, fps: int = 24):
        return make_smooth_clip(name, rot, pos, fps=fps)

    # Distinct Expressive Heroic Idle Stance per Archetype:
    # Arms sit naturally CLOSE to the torso (rz ~ ±0.10..0.16, NEVER stiff T-pose sticks!),
    # elbows relaxed & poised, weapons angled cleanly forward/outward, shields upright!
    if piece == "q" and color == "w":
        # White Marshal: Graceful Wuxia Jian poise — sword angled heroically forward, offhand relaxed & poised!
        r_sh_idle = (-0.28, 0.10, -0.14)
        r_fa_idle = (-0.62, 0.0, 0.06)
        wpn_idle = (1.16, 0.0, 0.14)
        l_sh_idle = (-0.20, -0.16, 0.12)
        l_fa_idle = (-0.54, 0.0, -0.14)
        off_idle = (0.52, 0.0, 0.0)
    elif piece == "q" and color == "b":
        # Black Marshal: Commanding Crimson Glaive held cleanly outside shoulder, poised open left hand!
        r_sh_idle = (-0.24, 0.12, -0.16)
        r_fa_idle = (-0.52, 0.0, 0.06)
        wpn_idle = (1.00, 0.0, 0.18)
        l_sh_idle = (-0.24, -0.18, 0.14)
        l_fa_idle = (-0.56, 0.0, -0.16)
        off_idle = (0.52, 0.0, 0.0)
    elif piece == "b":
        # Strategist: Serene Scholar Poise — Bagua Staff upright, Crane Feather Fan gracefully across chest!
        r_sh_idle = (-0.20, 0.04, -0.14)
        r_fa_idle = (-0.48, 0.0, 0.04)
        wpn_idle = (0.76, 0.0, 0.12)
        l_sh_idle = (-0.44, -0.26, 0.12)
        l_fa_idle = (-0.78, 0.0, -0.24)
        off_idle = (1.18, 0.18, 0.14)
    elif piece == "r":
        # Siege Rook: Immovable Fortress Guardian — Upright Taotie Tower Shield braced in front, Modao ready!
        r_sh_idle = (-0.22, 0.08, -0.16)
        r_fa_idle = (-0.52, 0.0, 0.04)
        wpn_idle = (0.90, 0.0, 0.18)
        l_sh_idle = (-0.36, -0.24, 0.14)
        l_fa_idle = (-0.58, 0.0, -0.22)
        off_idle = (0.90, 0.14, -0.06)
    elif piece == "k":
        # Emperor: Imperial Sovereignty — Dragon Jian poised boldly forward, Jade Seal upheld!
        r_sh_idle = (-0.22, 0.08, -0.15)
        r_fa_idle = (-0.54, 0.0, 0.06)
        wpn_idle = (1.04, 0.0, 0.16)
        l_sh_idle = (-0.34, -0.18, 0.13)
        l_fa_idle = (-0.64, 0.0, -0.18)
        off_idle = (0.92, 0.0, 0.0)
    else:
        # Pawn Spearman: Alert Guard — Round Shield braced upright, Red-Tasseled Spear couched forward!
        r_sh_idle = (-0.22, 0.06, -0.14)
        r_fa_idle = (-0.50, 0.0, 0.04)
        wpn_idle = (0.96, 0.0, 0.14)
        l_sh_idle = (-0.36, -0.24, 0.14)
        l_fa_idle = (-0.56, 0.0, -0.22)
        off_idle = (0.88, 0.12, -0.06)

    clips = []

    # 1. Idle (3.2s Organic Living Warrior Breathing, Subtle Weight Shift, Cape & Plume Sway!)
    hips_yaw = 0.24 if piece in ("q", "r", "p") else 0.16
    clips.append(clip(
        "Idle",
        rot={
            "Hips": [(0.0, 0.0, hips_yaw, 0.01), (0.8, 0.01, hips_yaw - 0.025, -0.01), (1.6, 0.0, hips_yaw - 0.04, -0.015), (2.4, 0.01, hips_yaw - 0.015, 0.005), (3.2, 0.0, hips_yaw, 0.01)],
            "Spine": [(0.0, 0.04, -0.05, 0.0), (1.6, 0.00, -0.02, 0.01), (3.2, 0.04, -0.05, 0.0)],
            "Chest": [(0.0, 0.03, -0.06, 0.0), (1.6, -0.02, -0.03, -0.01), (3.2, 0.03, -0.06, 0.0)],
            "Neck": [(0.0, -0.02, -0.04, 0.0), (1.6, 0.01, 0.02, 0.0), (3.2, -0.02, -0.04, 0.0)],
            "Head": [(0.0, -0.02, -hips_yaw + 0.08, 0.0), (1.1, 0.01, -hips_yaw + 0.14, 0.02), (2.2, -0.01, -hips_yaw + 0.02, -0.01), (3.2, -0.02, -hips_yaw + 0.08, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (1.6, r_sh_idle[0] - 0.05, r_sh_idle[1] + 0.02, r_sh_idle[2] - 0.02), (3.2, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (1.6, r_fa_idle[0] - 0.05, r_fa_idle[1], r_fa_idle[2]), (3.2, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (1.6, wpn_idle[0] + 0.04, wpn_idle[1], wpn_idle[2]), (3.2, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (1.6, l_sh_idle[0] - 0.04, l_sh_idle[1], l_sh_idle[2] + 0.02), (3.2, *l_sh_idle)],
            "ForearmL": [(0.0, *l_fa_idle), (1.6, l_fa_idle[0] - 0.04, l_fa_idle[1], l_fa_idle[2]), (3.2, *l_fa_idle)],
            "Offhand": [(0.0, *off_idle), (1.6, off_idle[0] + 0.04, off_idle[1], off_idle[2]), (3.2, *off_idle)],
            "ThighL": [(0.0, -0.20, -0.08, 0.06), (1.6, -0.23, -0.08, 0.06), (3.2, -0.20, -0.08, 0.06)],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (1.6, 0.29, 0.0, 0.0), (3.2, 0.24, 0.0, 0.0)],
            "FootL": [(0.0, -0.04, 0.0, 0.0), (1.6, -0.06, 0.0, 0.0), (3.2, -0.04, 0.0, 0.0)],
            "ThighR": [(0.0, 0.14, 0.10, -0.06), (1.6, 0.16, 0.10, -0.06), (3.2, 0.14, 0.10, -0.06)],
            "ShinR": [(0.0, 0.14, 0.0, 0.0), (1.6, 0.18, 0.0, 0.0), (3.2, 0.14, 0.0, 0.0)],
            "FootR": [(0.0, -0.26, 0.0, 0.0), (1.6, -0.30, 0.0, 0.0), (3.2, -0.26, 0.0, 0.0)],
            "Cape1": [(0.0, 0.06, 0.0, 0.02), (1.6, 0.14, 0.02, -0.02), (3.2, 0.06, 0.0, 0.02)],
            "Cape2": [(0.0, 0.04, 0.0, -0.03), (0.8, 0.12, -0.02, 0.02), (2.4, 0.02, 0.02, 0.03), (3.2, 0.04, 0.0, -0.03)],
            "Cape3": [(0.0, -0.02, 0.0, 0.03), (1.2, 0.10, 0.03, -0.04), (2.6, 0.04, -0.03, 0.02), (3.2, -0.02, 0.0, 0.03)],
            "Hair1": [(0.0, 0.04, 0.0, 0.02), (1.6, 0.11, 0.0, -0.02), (3.2, 0.04, 0.0, 0.02)],
            "Hair2": [(0.0, 0.02, 0.0, -0.03), (1.8, 0.09, 0.0, 0.03), (3.2, 0.02, 0.0, -0.03)],
            "PlumeL": [(0.0, 0.04, 0.0, 0.03), (1.6, 0.12, 0.0, -0.03), (3.2, 0.04, 0.0, 0.03)],
            "PlumeR": [(0.0, 0.04, 0.0, -0.03), (1.6, 0.12, 0.0, 0.03), (3.2, 0.04, 0.0, -0.03)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.024 * s, 0.0), (1.6, 0.008 * s, hip_y - 0.042 * s, 0.0), (3.2, 0.0, hip_y - 0.024 * s, 0.0)]},
        fps=14,
    ))

    # 2. Walk (0.80s Grounded Armored Martial Stride — Real Heel-Strike / Toe-Off Ankles + Hip Sway + Thoracic Counter-Twist!)
    wt = [0.0, 0.20, 0.40, 0.60, 0.80]
    clips.append(clip(
        "Walk",
        rot={
            "Hips": [(wt[0], 0.02, 0.11, 0.035), (wt[1], 0.0, 0.0, 0.02), (wt[2], 0.02, -0.11, -0.035), (wt[3], 0.0, 0.0, -0.02), (wt[4], 0.02, 0.11, 0.035)],
            "Spine": [(wt[0], 0.09, -0.08, -0.02), (wt[2], 0.09, 0.08, 0.02), (wt[4], 0.09, -0.08, -0.02)],
            "Chest": [(wt[0], 0.06, -0.12, -0.015), (wt[2], 0.06, 0.12, 0.015), (wt[4], 0.06, -0.12, -0.015)],
            "Head": [(wt[0], -0.10, 0.06, 0.0), (wt[2], -0.10, -0.06, 0.0), (wt[4], -0.10, 0.06, 0.0)],
            "ThighL": [(wt[0], -0.46, 0.0, 0.0), (wt[1], -0.04, 0.0, 0.0), (wt[2], 0.36, 0.0, 0.0), (wt[3], -0.22, 0.0, 0.0), (wt[4], -0.46, 0.0, 0.0)],
            "ShinL": [(wt[0], 0.10, 0.0, 0.0), (wt[1], 0.18, 0.0, 0.0), (wt[2], 0.24, 0.0, 0.0), (wt[3], 0.72, 0.0, 0.0), (wt[4], 0.10, 0.0, 0.0)],
            "FootL": [(wt[0], 0.24, 0.0, 0.0), (wt[1], -0.10, 0.0, 0.0), (wt[2], -0.42, 0.0, 0.0), (wt[3], -0.22, 0.0, 0.0), (wt[4], 0.24, 0.0, 0.0)],
            "ThighR": [(wt[0], 0.36, 0.0, 0.0), (wt[1], -0.22, 0.0, 0.0), (wt[2], -0.46, 0.0, 0.0), (wt[3], -0.04, 0.0, 0.0), (wt[4], 0.36, 0.0, 0.0)],
            "ShinR": [(wt[0], 0.24, 0.0, 0.0), (wt[1], 0.72, 0.0, 0.0), (wt[2], 0.10, 0.0, 0.0), (wt[3], 0.18, 0.0, 0.0), (wt[4], 0.24, 0.0, 0.0)],
            "FootR": [(wt[0], -0.42, 0.0, 0.0), (wt[1], -0.22, 0.0, 0.0), (wt[2], 0.24, 0.0, 0.0), (wt[3], -0.10, 0.0, 0.0), (wt[4], -0.42, 0.0, 0.0)],
            "ShoulderR": [(wt[0], r_sh_idle[0] + 0.16, 0.04, r_sh_idle[2]), (wt[2], r_sh_idle[0] - 0.18, -0.04, r_sh_idle[2]), (wt[4], r_sh_idle[0] + 0.16, 0.04, r_sh_idle[2])],
            "ForearmR": [(wt[0], r_fa_idle[0] + 0.08, 0.0, 0.04), (wt[2], r_fa_idle[0] - 0.12, 0.0, 0.04), (wt[4], r_fa_idle[0] + 0.08, 0.0, 0.04)],
            "Weapon": [(wt[0], *wpn_idle), (wt[2], wpn_idle[0] + 0.08, 0.0, wpn_idle[2]), (wt[4], *wpn_idle)],
            "ShoulderL": [(wt[0], l_sh_idle[0] - 0.22, -0.06, l_sh_idle[2]), (wt[2], l_sh_idle[0] + 0.22, 0.06, l_sh_idle[2]), (wt[4], l_sh_idle[0] - 0.22, -0.06, l_sh_idle[2])],
            "ForearmL": [(wt[0], *l_fa_idle), (wt[2], l_fa_idle[0] + 0.12, 0.0, l_fa_idle[2]), (wt[4], *l_fa_idle)],
            "Offhand": [(wt[0], *off_idle), (wt[4], *off_idle)],
            "Cape1": [(wt[0], 0.30, 0.0, 0.05), (wt[2], 0.38, 0.0, -0.05), (wt[4], 0.30, 0.0, 0.05)],
            "Cape2": [(wt[0], 0.24, 0.0, -0.06), (wt[1], 0.34, 0.0, 0.02), (wt[3], 0.20, 0.0, 0.06), (wt[4], 0.24, 0.0, -0.06)],
            "Cape3": [(wt[0], 0.16, 0.0, 0.06), (wt[2], 0.28, 0.0, -0.06), (wt[4], 0.16, 0.0, 0.06)],
        },
        pos={"Hips": [
            (wt[0], +0.020 * s, hip_y - 0.044 * s, 0.0),
            (wt[1], +0.028 * s, hip_y - 0.004 * s, 0.0),
            (wt[2], -0.020 * s, hip_y - 0.044 * s, 0.0),
            (wt[3], -0.028 * s, hip_y - 0.004 * s, 0.0),
            (wt[4], +0.020 * s, hip_y - 0.044 * s, 0.0),
        ]},
        fps=24,
    ))

    # 3. Charge (0.52s Explosive Forward Lean Battle Sprint!)
    ct = [0.0, 0.13, 0.26, 0.39, 0.52]
    clips.append(clip(
        "Charge",
        rot={
            "Hips": [(ct[0], 0.12, 0.16, 0.04), (ct[2], 0.12, -0.16, -0.04), (ct[4], 0.12, 0.16, 0.04)],
            "Spine": [(ct[0], 0.24, -0.14, 0.0), (ct[2], 0.24, 0.14, 0.0), (ct[4], 0.24, -0.14, 0.0)],
            "Head": [(ct[0], -0.26, 0.0, 0.0), (ct[4], -0.26, 0.0, 0.0)],
            "ThighL": [(ct[0], -0.78, 0.0, 0.0), (ct[2], 0.56, 0.0, 0.0), (ct[4], -0.78, 0.0, 0.0)],
            "ShinL": [(ct[0], 0.20, 0.0, 0.0), (ct[3], 1.12, 0.0, 0.0), (ct[4], 0.20, 0.0, 0.0)],
            "FootL": [(ct[0], 0.28, 0.0, 0.0), (ct[2], -0.52, 0.0, 0.0), (ct[4], 0.28, 0.0, 0.0)],
            "ThighR": [(ct[0], 0.56, 0.0, 0.0), (ct[2], -0.78, 0.0, 0.0), (ct[4], 0.56, 0.0, 0.0)],
            "ShinR": [(ct[0], 0.20, 0.0, 0.0), (ct[1], 1.12, 0.0, 0.0), (ct[4], 0.20, 0.0, 0.0)],
            "FootR": [(ct[0], -0.52, 0.0, 0.0), (ct[2], 0.28, 0.0, 0.0), (ct[4], -0.52, 0.0, 0.0)],
            "ShoulderR": [(ct[0], 0.34, 0.08, -0.24), (ct[2], 0.22, 0.08, -0.24), (ct[4], 0.34, 0.08, -0.24)],
            "ForearmR": [(ct[0], -0.72, 0.0, 0.0), (ct[4], -0.72, 0.0, 0.0)],
            "Weapon": [(ct[0], 0.88, 0.0, -0.14), (ct[4], 0.88, 0.0, -0.14)],
            "ShoulderL": [(ct[0], -0.68, -0.25, 0.16), (ct[2], -0.45, -0.20, 0.16), (ct[4], -0.68, -0.25, 0.16)],
            "Cape1": [(ct[0], 0.68, 0.0, 0.07), (ct[2], 0.80, 0.0, -0.07), (ct[4], 0.68, 0.0, 0.07)],
            "Cape2": [(ct[0], 0.42, 0.0, -0.08), (ct[2], 0.56, 0.0, 0.08), (ct[4], 0.42, 0.0, -0.08)],
            "Cape3": [(ct[0], 0.26, 0.0, 0.08), (ct[2], 0.40, 0.0, -0.08), (ct[4], 0.26, 0.0, 0.08)],
        },
        pos={"Hips": [(ct[0], 0.0, hip_y - 0.068 * s, 0.0), (ct[1], 0.0, hip_y + 0.022 * s, 0.0), (ct[2], 0.0, hip_y - 0.068 * s, 0.0), (ct[3], 0.0, hip_y + 0.022 * s, 0.0), (ct[4], 0.0, hip_y - 0.068 * s, 0.0)]},
        fps=24,
    ))

    # 4. Attack1 (0.72s Whip-Eased Heroic Diagonal Cleave: Deep Coil -> Blazing 120ms Strike -> Follow-Through!)
    clips.append(clip(
        "Attack1",
        rot={
            "Hips": [(0.0, 0.0, 0.24, 0.0), (0.26, -0.06, -0.58, -0.04, "coil"), (0.38, 0.14, 0.54, 0.05, "whip"), (0.50, 0.10, 0.62, 0.04, "smooth"), (0.72, 0.0, 0.24, 0.0, "smooth")],
            "Spine": [(0.0, 0.04, -0.05, 0.0), (0.26, -0.18, -0.38, -0.05, "coil"), (0.38, 0.28, 0.44, 0.06, "whip"), (0.50, 0.24, 0.48, 0.05, "smooth"), (0.72, 0.04, -0.05, 0.0, "smooth")],
            "Chest": [(0.0, 0.02, -0.04, 0.0), (0.26, -0.16, -0.42, 0.0, "coil"), (0.38, 0.24, 0.50, 0.0, "whip"), (0.72, 0.02, -0.04, 0.0, "smooth")],
            "Head": [(0.0, -0.04, -0.16, 0.0), (0.26, 0.08, 0.55, 0.0, "coil"), (0.38, -0.16, -0.58, 0.0, "whip"), (0.72, -0.04, -0.16, 0.0, "smooth")],
            "ShoulderR": [(0.0, *r_sh_idle), (0.26, -2.28, 0.42, -0.56, "coil"), (0.38, -0.52, -0.74, -0.14, "snap"), (0.50, -0.36, -0.84, -0.10, "smooth"), (0.72, *r_sh_idle, "smooth")],
            "ForearmR": [(0.0, *r_fa_idle), (0.26, -1.04, 0.0, 0.16, "coil"), (0.38, -0.14, 0.0, 0.0, "snap"), (0.72, *r_fa_idle, "smooth")],
            "Weapon": [(0.0, *wpn_idle), (0.26, -0.38, 0.0, 0.36, "coil"), (0.38, 1.24, -0.26, -0.48, "snap"), (0.50, 1.38, -0.32, -0.55, "smooth"), (0.72, *wpn_idle, "smooth")],
            "ShoulderL": [(0.0, *l_sh_idle), (0.26, -0.88, -0.30, 0.20, "coil"), (0.38, 0.26, 0.42, 0.44, "whip"), (0.72, *l_sh_idle, "smooth")],
            "ForearmL": [(0.0, *l_fa_idle), (0.38, -0.42, 0.0, -0.10, "whip"), (0.72, *l_fa_idle, "smooth")],
            "Offhand": [(0.0, *off_idle), (0.72, *off_idle)],
            "ThighL": [(0.0, -0.20, -0.08, 0.06), (0.26, 0.08, -0.05, 0.04, "coil"), (0.38, -0.54, -0.08, 0.08, "whip"), (0.72, -0.20, -0.08, 0.06, "smooth")],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (0.26, 0.14, 0.0, 0.0, "coil"), (0.38, 0.62, 0.0, 0.0, "whip"), (0.72, 0.24, 0.0, 0.0, "smooth")],
            "FootL": [(0.0, -0.04, 0.0, 0.0), (0.38, -0.08, 0.0, 0.0, "whip"), (0.72, -0.04, 0.0, 0.0, "smooth")],
            "ThighR": [(0.0, 0.14, 0.10, -0.06), (0.26, -0.18, 0.10, -0.06, "coil"), (0.38, 0.48, 0.10, -0.08, "whip"), (0.72, 0.14, 0.10, -0.06, "smooth")],
            "ShinR": [(0.0, 0.14, 0.0, 0.0), (0.26, 0.34, 0.0, 0.0, "coil"), (0.38, 0.24, 0.0, 0.0, "whip"), (0.72, 0.14, 0.0, 0.0, "smooth")],
            "FootR": [(0.0, -0.26, 0.0, 0.0), (0.38, -0.64, 0.0, 0.0, "whip"), (0.72, -0.26, 0.0, 0.0, "smooth")],
            "Cape1": [(0.0, 0.10, 0.0, 0.0), (0.28, 0.30, -0.36, 0.0, "coil"), (0.44, 0.84, 0.46, 0.0, "whip"), (0.72, 0.12, 0.0, 0.0, "smooth")],
            "Cape2": [(0.0, 0.08, 0.0, 0.0), (0.30, 0.24, -0.28, 0.0), (0.48, 0.62, 0.42, 0.0, "whip"), (0.72, 0.10, 0.0, 0.0)],
            "Cape3": [(0.0, 0.04, 0.0, 0.0), (0.52, 0.48, 0.36, 0.0, "whip"), (0.72, 0.06, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.025 * s, 0.0), (0.26, -0.02 * s, hip_y + 0.02 * s, -0.09 * s, "coil"), (0.38, 0.02 * s, hip_y - 0.13 * s, 0.18 * s, "whip"), (0.50, 0.02 * s, hip_y - 0.12 * s, 0.16 * s, "smooth"), (0.72, 0.0, hip_y - 0.025 * s, 0.0, "smooth")]},
        fps=24,
    ))

    # 5. Attack2 (0.72s Blistering Backhand Cross-Riposte!)
    clips.append(clip(
        "Attack2",
        rot={
            "Hips": [(0.0, 0.0, 0.34, 0.0), (0.24, 0.06, 0.62, 0.04, "coil"), (0.38, 0.08, -0.58, -0.04, "snap"), (0.52, 0.04, -0.64, -0.03), (0.72, 0.0, 0.24, 0.0)],
            "Spine": [(0.0, 0.08, 0.22, 0.0), (0.24, 0.18, 0.42, 0.0, "coil"), (0.38, -0.08, -0.48, 0.0, "snap"), (0.72, 0.04, -0.05, 0.0)],
            "Chest": [(0.0, 0.06, 0.20, 0.0), (0.24, 0.16, 0.36, 0.0, "coil"), (0.38, -0.06, -0.46, 0.0, "snap"), (0.72, 0.02, -0.04, 0.0)],
            "ShoulderR": [(0.0, -0.42, -0.54, -0.14), (0.24, -0.18, -0.92, -0.08, "coil"), (0.38, -1.24, 0.58, -0.82, "snap"), (0.52, -1.32, 0.66, -0.88), (0.72, *r_sh_idle)],
            "ForearmR": [(0.0, -0.44, 0.0, 0.0), (0.24, -0.68, 0.0, -0.12, "coil"), (0.38, -0.14, 0.0, 0.12, "snap"), (0.72, *r_fa_idle)],
            "Weapon": [(0.0, 1.08, -0.20, -0.62), (0.24, 0.92, -0.28, -0.88, "coil"), (0.38, 1.38, 0.34, 0.78, "snap"), (0.72, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.38, -0.42, -0.35, 0.34, "whip"), (0.72, *l_sh_idle)],
            "ThighL": [(0.0, -0.20, 0.0, 0.04), (0.38, -0.46, 0.0, 0.08, "whip"), (0.72, -0.20, -0.08, 0.06)],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (0.38, 0.54, 0.0, 0.0, "whip"), (0.72, 0.24, 0.0, 0.0)],
            "Cape1": [(0.0, 0.18, 0.22, 0.0), (0.42, 0.76, -0.52, 0.0, "whip"), (0.72, 0.12, 0.0, 0.0)],
            "Cape2": [(0.0, 0.14, 0.16, 0.0), (0.46, 0.56, -0.44, 0.0, "whip"), (0.72, 0.08, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.04 * s, 0.0), (0.24, 0.0, hip_y - 0.08 * s, -0.05 * s, "coil"), (0.38, 0.0, hip_y - 0.12 * s, 0.14 * s, "whip"), (0.72, 0.0, hip_y - 0.025 * s, 0.0)]},
        fps=24,
    ))

    # 6. BladeLock (0.90s Iconic Crossed-Blades Standoff — Direct Homage to preview.jpg!)
    clips.append(clip(
        "BladeLock",
        rot={
            "Hips": [(0.0, 0.04, 0.42, 0.0), (0.25, 0.06, 0.48, 0.02), (0.55, 0.05, 0.38, -0.02), (0.90, 0.04, 0.42, 0.0)],
            "Spine": [(0.0, 0.16, -0.22, 0.0), (0.45, 0.22, -0.28, 0.02), (0.90, 0.16, -0.22, 0.0)],
            "Chest": [(0.0, 0.12, -0.18, 0.0), (0.45, 0.16, -0.24, 0.02), (0.90, 0.12, -0.18, 0.0)],
            "Head": [(0.0, -0.16, -0.04, 0.0), (0.90, -0.16, -0.04, 0.0)],
            # Both arms raised pressing weapon horizontally/diagonally forward in tense blade lock!
            "ShoulderR": [(0.0, -1.32, 0.24, -0.28), (0.30, -1.38, 0.28, -0.24), (0.60, -1.28, 0.22, -0.30), (0.90, -1.32, 0.24, -0.28)],
            "ForearmR": [(0.0, -0.54, 0.0, 0.18), (0.45, -0.46, 0.0, 0.22), (0.90, -0.54, 0.0, 0.18)],
            "Weapon": [(0.0, 0.42, -0.15, -0.88), (0.30, 0.46, -0.18, -0.92), (0.60, 0.38, -0.12, -0.84), (0.90, 0.42, -0.15, -0.88)],
            "ShoulderL": [(0.0, -1.18, -0.36, 0.18), (0.45, -1.24, -0.40, 0.15), (0.90, -1.18, -0.36, 0.18)],
            "ForearmL": [(0.0, -0.62, 0.0, -0.24), (0.90, -0.62, 0.0, -0.24)],
            "Offhand": [(0.0, 1.24, 0.16, 0.0), (0.90, 1.24, 0.16, 0.0)],
            "ThighL": [(0.0, -0.54, -0.08, 0.06), (0.90, -0.54, -0.08, 0.06)],
            "ShinL": [(0.0, 0.64, 0.0, 0.0), (0.90, 0.64, 0.0, 0.0)],
            "FootL": [(0.0, -0.10, 0.0, 0.0), (0.90, -0.10, 0.0, 0.0)],
            "ThighR": [(0.0, 0.42, 0.10, -0.06), (0.90, 0.42, 0.10, -0.06)],
            "ShinR": [(0.0, 0.24, 0.0, 0.0), (0.90, 0.24, 0.0, 0.0)],
            "FootR": [(0.0, -0.58, 0.0, 0.0), (0.90, -0.58, 0.0, 0.0)],
            "Cape1": [(0.0, 0.42, 0.0, 0.05), (0.45, 0.56, 0.0, -0.06), (0.90, 0.42, 0.0, 0.05)],
            "Cape2": [(0.0, 0.34, 0.0, -0.06), (0.45, 0.48, 0.0, 0.06), (0.90, 0.34, 0.0, -0.06)],
            "Cape3": [(0.0, 0.26, 0.0, 0.06), (0.45, 0.38, 0.0, -0.06), (0.90, 0.26, 0.0, 0.06)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.13 * s, 0.08 * s), (0.45, 0.0, hip_y - 0.15 * s, 0.11 * s), (0.90, 0.0, hip_y - 0.13 * s, 0.08 * s)]},
        fps=24,
    ))

    # 7. ParryImpact (0.48s Visceral Clash Shock Absorption -> Forceful Shove Away!)
    clips.append(clip(
        "ParryImpact",
        rot={
            "Hips": [(0.0, 0.0, 0.32, 0.0), (0.09, -0.10, 0.48, -0.05, "snap"), (0.28, 0.06, 0.22, 0.02, "whip"), (0.48, 0.02, 0.32, 0.0)],
            "Spine": [(0.0, 0.10, -0.16, 0.0), (0.09, -0.14, -0.26, -0.06, "snap"), (0.28, 0.18, -0.08, 0.02, "whip"), (0.48, 0.10, -0.16, 0.0)],
            "Head": [(0.0, -0.08, -0.14, 0.0), (0.09, -0.22, -0.06, 0.0, "snap"), (0.48, -0.08, -0.14, 0.0)],
            "ShoulderL": [(0.0, -0.68, -0.45, 0.18), (0.09, -0.52, -0.62, 0.10, "snap"), (0.28, -0.92, -0.28, 0.24, "whip"), (0.48, -0.68, -0.45, 0.18)],
            "ForearmL": [(0.0, -0.62, 0.0, -0.28), (0.09, -0.88, 0.0, -0.34, "snap"), (0.28, -0.44, 0.0, -0.22, "whip"), (0.48, -0.62, 0.0, -0.28)],
            "Offhand": [(0.0, 1.24, 0.14, 0.0), (0.09, 1.38, 0.20, 0.0, "snap"), (0.48, 1.24, 0.14, 0.0)],
            "ShoulderR": [(0.0, -1.02, 0.34, -0.38), (0.09, -0.84, 0.50, -0.28, "snap"), (0.28, -1.16, 0.18, -0.48, "whip"), (0.48, -1.02, 0.34, -0.38)],
            "ForearmR": [(0.0, -0.92, 0.0, 0.32), (0.09, -1.18, 0.0, 0.42, "snap"), (0.48, -0.92, 0.0, 0.32)],
            "Weapon": [(0.0, 0.24, -0.24, -1.12), (0.09, 0.12, -0.34, -1.26, "snap"), (0.48, 0.24, -0.24, -1.12)],
            "ThighL": [(0.0, -0.38, -0.06, 0.06), (0.09, -0.56, -0.06, 0.08, "snap"), (0.48, -0.38, -0.06, 0.06)],
            "ShinL": [(0.0, 0.48, 0.0, 0.0), (0.09, 0.72, 0.0, 0.0, "snap"), (0.48, 0.48, 0.0, 0.0)],
            "Cape1": [(0.0, 0.24, 0.0, 0.0), (0.14, 0.56, 0.0, 0.0, "whip"), (0.48, 0.24, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.10 * s, -0.02 * s), (0.09, 0.0, hip_y - 0.18 * s, -0.11 * s, "snap"), (0.28, 0.0, hip_y - 0.09 * s, 0.02 * s, "whip"), (0.48, 0.0, hip_y - 0.10 * s, -0.02 * s)]},
        fps=24,
    ))

    # 8. Cast (1.28s Fluid Taoist Bagua Formation Ritual — Sweeping Crane Fan + Swirling Staff!)
    clips.append(clip(
        "Cast",
        rot={
            "Hips": [(0.0, 0.0, 0.16, 0.0), (0.42, -0.04, -0.24, 0.0), (0.88, 0.08, 0.30, 0.0, "whip"), (1.28, 0.0, 0.16, 0.0)],
            "Spine": [(0.0, 0.02, 0.0, 0.0), (0.42, -0.14, -0.22, 0.0), (0.88, 0.18, 0.26, 0.0, "whip"), (1.28, 0.02, 0.0, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.42, -1.96, 0.22, -0.38), (0.88, -1.36, -0.22, -0.18, "whip"), (1.28, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (0.42, -0.22, 0.0, 0.0), (0.88, -0.16, 0.0, 0.0), (1.28, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (0.42, 0.22, 0.0, 0.0), (0.88, 1.05, 0.0, 0.0, "whip"), (1.28, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.42, -1.32, -0.45, 0.38), (0.88, -0.78, 0.42, 0.24, "whip"), (1.28, *l_sh_idle)],
            "ForearmL": [(0.0, *l_fa_idle), (0.42, -0.48, 0.0, -0.20), (0.88, -0.24, 0.0, -0.10), (1.28, *l_fa_idle)],
            "Offhand": [(0.0, *off_idle), (0.42, 0.72, 0.25, 0.30), (0.88, 1.25, -0.25, -0.25), (1.28, *off_idle)],
            "Cape1": [(0.0, 0.10, 0.0, 0.0), (0.52, 0.62, 0.0, 0.0), (1.28, 0.12, 0.0, 0.0)],
            "Cape2": [(0.0, 0.08, 0.0, 0.0), (0.60, 0.46, 0.0, 0.0), (1.28, 0.08, 0.0, 0.0)],
            "Cape3": [(0.0, 0.04, 0.0, 0.0), (0.68, 0.36, 0.0, 0.0), (1.28, 0.04, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.024 * s, 0.0), (0.42, 0.0, hip_y + 0.04 * s, -0.04 * s), (0.88, 0.0, hip_y - 0.08 * s, 0.10 * s, "whip"), (1.28, 0.0, hip_y - 0.024 * s, 0.0)]},
        fps=24,
    ))

    # 9. Defend (0.55s Active Coiled Shield & Blade Braced Guard!)
    clips.append(clip(
        "Defend",
        rot={
            "Hips": [(0.0, 0.0, 0.24, 0.0), (0.16, -0.04, 0.36, 0.0, "whip"), (0.55, -0.04, 0.34, 0.0)],
            "Spine": [(0.0, 0.04, -0.05, 0.0), (0.16, 0.14, -0.20, 0.0, "whip"), (0.55, 0.14, -0.18, 0.0)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.16, -0.72, -0.46, 0.18, "whip"), (0.55, -0.70, -0.44, 0.18)],
            "ForearmL": [(0.0, *l_fa_idle), (0.16, -0.66, 0.0, -0.32, "whip"), (0.55, -0.64, 0.0, -0.30)],
            "Offhand": [(0.0, *off_idle), (0.16, 1.26, 0.16, 0.0, "whip"), (0.55, 1.24, 0.16, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.16, -1.04, 0.36, -0.38, "whip"), (0.55, -1.02, 0.36, -0.36)],
            "ForearmR": [(0.0, *r_fa_idle), (0.16, -0.96, 0.0, 0.34, "whip"), (0.55, -0.94, 0.0, 0.34)],
            "Weapon": [(0.0, *wpn_idle), (0.16, 0.22, -0.24, -1.14, "whip"), (0.55, 0.22, -0.24, -1.12)],
            "ThighL": [(0.0, -0.20, -0.08, 0.06), (0.16, -0.42, -0.08, 0.08, "whip"), (0.55, -0.42, -0.08, 0.08)],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (0.16, 0.54, 0.0, 0.0, "whip"), (0.55, 0.54, 0.0, 0.0)],
            "ThighR": [(0.0, 0.14, 0.10, -0.06), (0.16, 0.32, 0.10, -0.06, "whip"), (0.55, 0.32, 0.10, -0.06)],
            "ShinR": [(0.0, 0.14, 0.0, 0.0), (0.16, 0.26, 0.0, 0.0, "whip"), (0.55, 0.26, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.025 * s, 0.0), (0.16, 0.0, hip_y - 0.12 * s, -0.05 * s, "whip"), (0.55, 0.0, hip_y - 0.115 * s, -0.05 * s)]},
        fps=24,
    ))

    # 10. Stagger (0.48s Heavy Impact Knockback Stumble!)
    clips.append(clip(
        "Stagger",
        rot={
            "Hips": [(0.0, 0.0, 0.16, 0.0), (0.11, -0.22, -0.32, -0.10, "snap"), (0.28, -0.08, -0.12, -0.04), (0.48, 0.0, 0.24, 0.0)],
            "Spine": [(0.0, 0.04, 0.0, 0.0), (0.11, -0.38, -0.24, -0.12, "snap"), (0.48, 0.04, -0.05, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.13, -0.42, 0.26, 0.06, "snap"), (0.48, -0.02, -0.14, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.13, 0.30, 0.40, -0.82, "snap"), (0.48, *r_sh_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.13, 0.24, -0.40, 0.78, "snap"), (0.48, *l_sh_idle)],
            "ThighL": [(0.0, -0.20, 0.0, 0.06), (0.13, -0.48, 0.0, 0.08, "snap"), (0.48, -0.20, -0.08, 0.06)],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (0.13, 0.62, 0.0, 0.0, "snap"), (0.48, 0.24, 0.0, 0.0)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.16, 0.62, 0.0, 0.0, "whip"), (0.48, 0.14, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.025 * s, 0.0), (0.12, 0.0, hip_y - 0.14 * s, -0.13 * s, "snap"), (0.48, 0.0, hip_y - 0.025 * s, 0.0)]},
        fps=24,
    ))

    # 11. Fall (1.10s Realistic 4-Stage Defeat Collapse: Hit Jolt -> Knee Buckle -> Sideways Topple -> Ground Settle!)
    clips.append(clip(
        "Fall",
        rot={
            "Hips": [
                (0.00, 0.0, 0.18, 0.0),
                (0.20, -0.28, -0.24, -0.10, "snap"),
                (0.50, -0.18, -0.36, -0.16, "smooth"),
                (0.90, -1.48, -0.52, -0.24, "coil"),
                (1.10, -1.52, -0.54, -0.22, "smooth"),
            ],
            "Spine": [
                (0.00, 0.04, 0.0, 0.0),
                (0.20, -0.36, -0.18, -0.08, "snap"),
                (0.50, 0.34, 0.08, -0.12, "smooth"),
                (0.90, -0.14, 0.0, -0.06, "coil"),
                (1.10, -0.08, 0.0, -0.04),
            ],
            "Chest": [
                (0.00, 0.02, 0.0, 0.0),
                (0.20, -0.28, -0.12, 0.0, "snap"),
                (0.50, 0.28, 0.0, 0.0),
                (1.10, -0.08, 0.0, 0.0),
            ],
            "Head": [
                (0.00, 0.0, 0.0, 0.0),
                (0.22, -0.46, 0.24, 0.10, "snap"),
                (0.52, 0.42, -0.16, -0.14),
                (0.94, -0.18, 0.32, -0.10),
                (1.10, -0.12, 0.36, -0.08),
            ],
            "ShoulderR": [(0.0, *r_sh_idle), (0.22, 0.35, 0.25, -0.95, "snap"), (0.50, -0.55, -0.45, -0.35), (0.92, 0.18, 0.0, -1.24, "coil"), (1.10, 0.12, 0.0, -1.18)],
            "ForearmR": [(0.0, *r_fa_idle), (0.50, -1.05, 0.0, 0.25), (0.92, -0.35, 0.0, 0.0), (1.10, -0.40, 0.0, 0.0)],
            "Weapon": [(0.0, *wpn_idle), (0.92, 0.42, 0.0, -0.65), (1.10, 0.35, 0.0, -0.72)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.22, 0.30, -0.28, 0.92, "snap"), (0.50, -0.68, -0.42, 0.22), (0.92, 0.14, 0.0, 1.18, "coil"), (1.10, 0.10, 0.0, 1.12)],
            "ThighL": [(0.0, -0.20, 0.0, 0.06), (0.50, -1.12, -0.12, 0.16, "smooth"), (0.92, -0.28, -0.10, 0.18, "coil"), (1.10, -0.22, -0.08, 0.16)],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (0.50, 1.56, 0.0, 0.0, "smooth"), (0.92, 0.52, 0.0, 0.0), (1.10, 0.44, 0.0, 0.0)],
            "FootL": [(0.0, -0.04, 0.0, 0.0), (0.50, -0.45, 0.0, 0.0), (1.10, -0.22, 0.0, 0.0)],
            "ThighR": [(0.0, 0.14, 0.0, -0.06), (0.50, -0.22, 0.14, -0.12), (0.92, -0.08, 0.16, -0.16), (1.10, -0.06, 0.14, -0.14)],
            "ShinR": [(0.0, 0.14, 0.0, 0.0), (0.50, 1.48, 0.0, 0.0), (0.92, 0.28, 0.0, 0.0), (1.10, 0.22, 0.0, 0.0)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.24, 0.72, 0.0, 0.0, "snap"), (0.92, 0.18, 0.0, 0.0), (1.10, 0.06, 0.0, 0.0)],
            "Cape2": [(0.0, 0.08, 0.0, 0.0), (0.30, 0.55, 0.0, 0.0), (1.10, 0.04, 0.0, 0.0)],
        },
        pos={"Hips": [
            (0.00, 0.0, hip_y - 0.025 * s, 0.0),
            (0.20, 0.0, hip_y - 0.14 * s, -0.14 * s, "snap"),
            (0.50, -0.03 * s, hip_y - 0.44 * s, -0.22 * s, "smooth"),
            (0.90, -0.08 * s, 0.13 * s, -0.48 * s, "coil"),
            (0.99, -0.08 * s, 0.17 * s, -0.50 * s, "whip"),
            (1.10, -0.08 * s, 0.135 * s, -0.51 * s, "smooth"),
        ]},
        fps=24,
    ))

    # 12. Kneel (1.05s Solemn Emperor Surrender Knee-Drop & Sword Plant!)
    clips.append(clip(
        "Kneel",
        rot={
            "Spine": [(0.0, 0.04, 0.0, 0.0), (0.55, 0.22, 0.0, 0.0), (1.05, 0.42, 0.0, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.55, 0.18, 0.0, 0.0), (1.05, 0.52, 0.0, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (1.05, 0.16, 0.0, -0.16)],
            "ForearmR": [(0.0, *r_fa_idle), (1.05, -0.22, 0.0, 0.0)],
            "Weapon": [(0.0, *wpn_idle), (1.05, 1.38, 0.0, 0.0)],
            "ShoulderL": [(0.0, *l_sh_idle), (1.05, -0.28, -0.10, 0.14)],
            "ThighL": [(0.0, -0.20, 0.0, 0.06), (1.05, -1.28, 0.0, 0.06)],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (1.05, 1.42, 0.0, 0.0)],
            "FootL": [(0.0, -0.04, 0.0, 0.0), (1.05, -0.14, 0.0, 0.0)],
            "ThighR": [(0.0, 0.14, 0.0, -0.06), (1.05, 0.14, 0.0, -0.06)],
            "ShinR": [(0.0, 0.14, 0.0, 0.0), (1.05, 1.54, 0.0, 0.0)],
            "FootR": [(0.0, -0.26, 0.0, 0.0), (1.05, -0.82, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.025 * s, 0.0), (0.55, 0.0, hip_y - 0.22 * s, 0.02 * s), (1.05, 0.0, hip_y - 0.44 * s, 0.05 * s)]},
        fps=20,
    ))

    # 13. Statue (Heroic Dignified Terracotta Monument Pose!)
    clips.append(clip(
        "Statue",
        rot={
            "Hips": [(0.0, 0.0, 0.14, 0.0), (1.0, 0.0, 0.14, 0.0)],
            "Spine": [(0.0, 0.04, 0.0, 0.0), (1.0, 0.04, 0.0, 0.0)],
            "Head": [(0.0, 0.08, -0.12, 0.0), (1.0, 0.08, -0.12, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (1.0, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (1.0, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (1.0, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (1.0, *l_sh_idle)],
            "ForearmL": [(0.0, *l_fa_idle), (1.0, *l_fa_idle)],
            "Offhand": [(0.0, *off_idle), (1.0, *off_idle)],
        },
        fps=4,
    ))

    # 14. Ready (1.4s Tense Coiled Chinese Wushu Duel Stance!)
    clips.append(clip(
        "Ready",
        rot={
            "Hips": [(0.0, 0.05, 0.40, 0.0), (0.7, 0.06, 0.36, 0.01), (1.4, 0.05, 0.40, 0.0)],
            "Spine": [(0.0, 0.16, -0.22, 0.0), (0.7, 0.14, -0.18, 0.0), (1.4, 0.16, -0.22, 0.0)],
            "Chest": [(0.0, 0.10, -0.14, 0.0), (0.7, 0.08, -0.12, 0.0), (1.4, 0.10, -0.14, 0.0)],
            "Head": [(0.0, -0.14, -0.06, 0.0), (1.4, -0.14, -0.06, 0.0)],
            "ShoulderR": [(0.0, -0.74, 0.22, -0.26), (0.7, -0.82, 0.22, -0.28), (1.4, -0.74, 0.22, -0.26)],
            "ForearmR": [(0.0, -0.88, 0.0, 0.14), (1.4, -0.88, 0.0, 0.14)],
            "Weapon": [(0.0, 0.68, -0.14, -0.36), (0.7, 0.62, -0.14, -0.32), (1.4, 0.68, -0.14, -0.36)],
            "ShoulderL": [(0.0, -0.62, -0.36, 0.18), (0.7, -0.68, -0.36, 0.18), (1.4, -0.62, -0.36, 0.18)],
            "ForearmL": [(0.0, -0.66, 0.0, -0.28), (1.4, -0.66, 0.0, -0.28)],
            "Offhand": [(0.0, 1.16, 0.14, 0.0), (1.4, 1.16, 0.14, 0.0)],
            "ThighL": [(0.0, -0.44, -0.08, 0.07), (0.7, -0.48, -0.08, 0.07), (1.4, -0.44, -0.08, 0.07)],
            "ShinL": [(0.0, 0.54, 0.0, 0.0), (0.7, 0.60, 0.0, 0.0), (1.4, 0.54, 0.0, 0.0)],
            "FootL": [(0.0, -0.10, 0.0, 0.0), (1.4, -0.10, 0.0, 0.0)],
            "ThighR": [(0.0, 0.30, 0.10, -0.07), (1.4, 0.30, 0.10, -0.07)],
            "ShinR": [(0.0, 0.32, 0.0, 0.0), (1.4, 0.32, 0.0, 0.0)],
            "FootR": [(0.0, -0.52, 0.0, 0.0), (1.4, -0.52, 0.0, 0.0)],
            "Cape1": [(0.0, 0.28, 0.0, 0.04), (0.7, 0.40, 0.0, -0.04), (1.4, 0.28, 0.0, 0.04)],
            "Cape2": [(0.0, 0.22, 0.0, -0.04), (0.7, 0.32, 0.0, 0.04), (1.4, 0.22, 0.0, -0.04)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.11 * s, 0.0), (0.7, 0.0, hip_y - 0.135 * s, 0.02 * s), (1.4, 0.0, hip_y - 0.11 * s, 0.0)]},
        fps=20,
    ))

    # 15. Thrust (0.74s Explosive Chinese Spear / Jian Forward Martial Lunge!)
    clips.append(clip(
        "Thrust",
        rot={
            "Hips": [(0.0, 0.0, 0.28, 0.0), (0.28, -0.06, -0.68, -0.04, "coil"), (0.40, 0.16, 0.48, 0.04, "snap"), (0.54, 0.14, 0.50, 0.04), (0.74, 0.0, 0.24, 0.0)],
            "Spine": [(0.0, 0.08, 0.0, 0.0), (0.28, -0.14, -0.36, 0.0, "coil"), (0.40, 0.32, 0.38, 0.0, "snap"), (0.74, 0.04, -0.05, 0.0)],
            "ShoulderR": [(0.0, -0.52, 0.0, -0.18), (0.28, 0.62, 0.24, -0.30, "coil"), (0.40, -1.42, -0.06, -0.04, "snap"), (0.54, -1.38, -0.06, -0.04), (0.74, *r_sh_idle)],
            "ForearmR": [(0.0, -0.65, 0.0, 0.0), (0.28, -1.16, 0.0, 0.0, "coil"), (0.40, -0.06, 0.0, 0.0, "snap"), (0.74, *r_fa_idle)],
            "Weapon": [(0.0, 0.54, 0.0, -0.14), (0.28, 1.38, 0.0, -0.04, "coil"), (0.40, 2.38, 0.0, 0.04, "snap"), (0.54, 2.32, 0.0, 0.04), (0.74, *wpn_idle)],
            "ShoulderL": [(0.0, -0.78, -0.35, 0.16), (0.28, -0.98, -0.48, 0.14, "coil"), (0.40, 0.32, 0.28, 0.44, "snap"), (0.74, *l_sh_idle)],
            "ThighL": [(0.0, -0.24, 0.0, 0.06), (0.28, 0.12, 0.0, 0.04, "coil"), (0.40, -0.68, 0.0, 0.08, "snap"), (0.74, -0.20, -0.08, 0.06)],
            "ShinL": [(0.0, 0.30, 0.0, 0.0), (0.40, 0.78, 0.0, 0.0, "snap"), (0.74, 0.24, 0.0, 0.0)],
            "FootL": [(0.0, -0.06, 0.0, 0.0), (0.40, -0.10, 0.0, 0.0, "snap"), (0.74, -0.04, 0.0, 0.0)],
            "ThighR": [(0.0, 0.16, 0.0, -0.06), (0.28, -0.28, 0.0, -0.06, "coil"), (0.40, 0.56, 0.0, -0.08, "snap"), (0.74, 0.14, 0.10, -0.06)],
            "FootR": [(0.0, -0.26, 0.0, 0.0), (0.40, -0.74, 0.0, 0.0, "snap"), (0.74, -0.26, 0.0, 0.0)],
            "Cape1": [(0.0, 0.20, 0.0, 0.0), (0.44, 0.94, 0.24, 0.0, "whip"), (0.74, 0.18, 0.0, 0.0)],
            "Cape2": [(0.0, 0.14, 0.0, 0.0), (0.48, 0.72, 0.20, 0.0, "whip"), (0.74, 0.12, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.04 * s, 0.0), (0.28, 0.0, hip_y - 0.09 * s, -0.14 * s, "coil"), (0.40, 0.0, hip_y - 0.19 * s, 0.26 * s, "snap"), (0.54, 0.0, hip_y - 0.18 * s, 0.24 * s), (0.74, 0.0, hip_y - 0.025 * s, 0.0)]},
        fps=24,
    ))

    # 16. SpinSlash (0.76s 360-Degree Wuxia Hurricane Spin Cleave + Centrifugal Hair & Cape Whip!)
    clips.append(clip(
        "SpinSlash",
        rot={
            "Hips": [
                (0.00, 0.04, 0.34, 0.0),
                (0.14, 0.06, 0.56, 0.0, "coil"),
                (0.28, 0.04, -1.55, 0.0, "linear"),
                (0.42, 0.04, -3.45, 0.0, "linear"),
                (0.56, 0.08, -5.65, 0.0, "whip"),
                (0.76, 0.00, -6.04, 0.0, "smooth"),
            ],
            "Spine": [(0.0, 0.08, 0.22, 0.0), (0.14, 0.14, 0.32, 0.0, "coil"), (0.42, 0.26, -0.28, 0.0, "whip"), (0.76, 0.04, -0.05, 0.0)],
            "ShoulderR": [(0.0, -0.44, 0.26, -0.42), (0.22, -0.22, -0.24, -1.32, "whip"), (0.54, -0.28, -0.26, -1.16), (0.76, *r_sh_idle)],
            "ForearmR": [(0.0, -0.58, 0.0, 0.0), (0.22, -0.08, 0.0, 0.0, "whip"), (0.54, -0.14, 0.0, 0.0), (0.76, *r_fa_idle)],
            "Weapon": [(0.0, 0.68, 0.0, -0.38), (0.22, 1.44, 0.0, -0.22, "whip"), (0.54, 1.38, 0.0, 0.24), (0.76, *wpn_idle)],
            "ShoulderL": [(0.0, -0.50, -0.22, 0.18), (0.42, -0.20, 0.28, 1.12, "whip"), (0.76, *l_sh_idle)],
            "ThighL": [(0.0, -0.24, 0.0, 0.06), (0.42, -0.46, 0.0, 0.14), (0.76, -0.20, -0.08, 0.06)],
            "ShinL": [(0.0, 0.30, 0.0, 0.0), (0.42, 0.56, 0.0, 0.0), (0.76, 0.24, 0.0, 0.0)],
            "Cape1": [(0.0, 0.22, 0.0, 0.0), (0.42, 1.08, 0.42, 0.0, "whip"), (0.76, 0.18, 0.0, 0.0)],
            "Cape2": [(0.0, 0.16, 0.0, 0.0), (0.46, 0.78, 0.38, 0.0, "whip"), (0.76, 0.12, 0.0, 0.0)],
            "Cape3": [(0.0, 0.10, 0.0, 0.0), (0.50, 0.58, 0.32, 0.0, "whip"), (0.76, 0.06, 0.0, 0.0)],
            "Hair1": [(0.0, 0.10, 0.0, 0.0), (0.42, 0.84, 0.42, 0.0, "whip"), (0.76, 0.10, 0.0, 0.0)],
            "Hair2": [(0.0, 0.06, 0.0, 0.0), (0.48, 0.62, 0.36, 0.0, "whip"), (0.76, 0.06, 0.0, 0.0)],
        },
        pos={"Hips": [(0.0, 0.0, hip_y - 0.06 * s, 0.0), (0.14, 0.0, hip_y - 0.12 * s, -0.04 * s, "coil"), (0.42, 0.0, hip_y + 0.06 * s, 0.10 * s, "whip"), (0.58, 0.0, hip_y - 0.15 * s, 0.14 * s, "snap"), (0.76, 0.0, hip_y - 0.025 * s, 0.0)]},
        fps=28,
    ))

    # 17. HeavySlam (0.96s Airborne Skyward Leap -> Crushing Earth-Splitting Modao / Sovereign Slam!)
    clips.append(clip(
        "HeavySlam",
        rot={
            "Hips": [(0.0, 0.0, 0.20, 0.0), (0.14, 0.12, 0.16, 0.0, "coil"), (0.34, -0.14, 0.22, 0.0, "whip"), (0.50, 0.22, -0.16, 0.0, "snap"), (0.70, 0.20, -0.14, 0.0), (0.96, 0.0, 0.24, 0.0)],
            "Spine": [(0.0, 0.04, 0.0, 0.0), (0.14, 0.20, 0.0, 0.0, "coil"), (0.34, -0.32, 0.12, 0.0, "whip"), (0.50, 0.44, -0.10, 0.0, "snap"), (0.70, 0.40, -0.08, 0.0), (0.96, 0.04, -0.05, 0.0)],
            "Chest": [(0.0, 0.02, 0.0, 0.0), (0.34, -0.28, 0.14, 0.0, "whip"), (0.50, 0.36, -0.12, 0.0, "snap"), (0.70, 0.32, -0.10, 0.0), (0.96, 0.02, -0.04, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.34, -2.54, 0.14, -0.18, "whip"), (0.50, -0.48, -0.12, -0.12, "snap"), (0.70, -0.44, -0.12, -0.12), (0.96, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (0.34, -0.46, 0.0, 0.14, "whip"), (0.50, -0.14, 0.0, 0.0, "snap"), (0.96, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (0.34, -0.42, 0.0, -0.08, "whip"), (0.50, 1.44, 0.0, -0.06, "snap"), (0.70, 1.40, 0.0, -0.06), (0.96, *wpn_idle)],
            "ShoulderL": [(0.0, *l_sh_idle), (0.34, -2.28, -0.20, 0.18, "whip"), (0.50, -0.58, -0.24, 0.20, "snap"), (0.96, *l_sh_idle)],
            "ThighL": [(0.0, -0.20, 0.0, 0.06), (0.14, -0.48, 0.0, 0.06, "coil"), (0.34, -0.36, 0.0, 0.06), (0.50, -0.70, 0.0, 0.08, "snap"), (0.70, -0.66, 0.0, 0.08), (0.96, -0.20, -0.08, 0.06)],
            "ShinL": [(0.0, 0.24, 0.0, 0.0), (0.14, 0.62, 0.0, 0.0, "coil"), (0.50, 0.84, 0.0, 0.0, "snap"), (0.70, 0.78, 0.0, 0.0), (0.96, 0.24, 0.0, 0.0)],
            "ThighR": [(0.0, 0.14, 0.0, -0.06), (0.50, 0.50, 0.0, -0.08, "snap"), (0.96, 0.14, 0.10, -0.06)],
            "FootR": [(0.0, -0.26, 0.0, 0.0), (0.50, -0.72, 0.0, 0.0, "snap"), (0.96, -0.26, 0.0, 0.0)],
            "Cape1": [(0.0, 0.12, 0.0, 0.0), (0.34, 0.24, 0.0, 0.0), (0.54, 1.04, 0.0, 0.0, "whip"), (0.96, 0.14, 0.0, 0.0)],
            "Cape2": [(0.0, 0.08, 0.0, 0.0), (0.58, 0.76, 0.0, 0.0, "whip"), (0.96, 0.08, 0.0, 0.0)],
        },
        pos={"Hips": [
            (0.00, 0.0, hip_y - 0.025 * s, 0.0),
            (0.14, 0.0, hip_y - 0.14 * s, -0.05 * s, "coil"),
            (0.34, 0.0, hip_y + 0.24 * s, -0.02 * s, "whip"),
            (0.50, 0.0, hip_y - 0.22 * s, 0.20 * s, "snap"),
            (0.70, 0.0, hip_y - 0.20 * s, 0.19 * s),
            (0.96, 0.0, hip_y - 0.025 * s, 0.0),
        ]},
        fps=24,
    ))

    # 18. Victory (1.20s Triumphant Blade Flourish & Imperial Salute!)
    clips.append(clip(
        "Victory",
        rot={
            "Hips": [(0.0, 0.0, 0.24, 0.0), (0.38, -0.04, -0.18, 0.0, "whip"), (0.88, -0.03, -0.15, 0.0), (1.20, 0.0, 0.24, 0.0)],
            "Spine": [(0.0, 0.04, 0.0, 0.0), (0.38, -0.12, -0.18, 0.0, "whip"), (0.88, -0.10, -0.15, 0.0), (1.20, 0.04, -0.05, 0.0)],
            "Head": [(0.0, 0.0, 0.0, 0.0), (0.38, -0.16, 0.16, 0.0, "whip"), (1.20, -0.02, -0.14, 0.0)],
            "ShoulderR": [(0.0, *r_sh_idle), (0.38, -2.26, -0.16, -0.36, "whip"), (0.88, -2.18, -0.16, -0.34), (1.20, *r_sh_idle)],
            "ForearmR": [(0.0, *r_fa_idle), (0.38, -0.16, 0.0, 0.0, "whip"), (0.88, -0.16, 0.0, 0.0), (1.20, *r_fa_idle)],
            "Weapon": [(0.0, *wpn_idle), (0.38, 0.12, 0.0, -0.08, "whip"), (0.88, 0.16, 0.0, -0.08), (1.20, *wpn_idle)],
            "Cape1": [(0.0, 0.14, 0.0, 0.0), (0.46, 0.56, 0.0, 0.0, "whip"), (1.20, 0.12, 0.0, 0.0)],
            "Cape2": [(0.0, 0.10, 0.0, 0.0), (0.52, 0.42, 0.0, 0.0, "whip"), (1.20, 0.08, 0.0, 0.0)],
        },
        fps=20,
    ))

    return clips


def build_cavalry_animations(wp: dict, hs: float) -> list[dict]:
    by = wp["HorseBody"][1]

    def clip(name: str, rot: dict, pos: dict | None = None, fps: int = 24):
        return make_smooth_clip(name, rot, pos, fps=fps)

    clips = []
    # 1. Idle (2.8s Proud Tang Warhorse pawing gently, arched noble neck, poised halberd!)
    clips.append(clip(
        "Idle",
        rot={
            "HorseNeck": [(0.0, -0.06, 0.0, 0.0), (1.4, 0.05, 0.06, 0.0), (2.8, -0.06, 0.0, 0.0)],
            "HorseHead": [(0.0, 0.08, 0.0, 0.0), (1.4, -0.05, -0.05, 0.0), (2.8, 0.08, 0.0, 0.0)],
            "HorseTail": [(0.0, 0.08, 0.0, 0.10), (1.4, 0.14, 0.0, -0.10), (2.8, 0.08, 0.0, 0.10)],
            "H_FL_U": [(0.0, -0.26, 0.0, 0.0), (1.4, -0.40, 0.0, 0.0), (2.8, -0.26, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.44, 0.0, 0.0), (1.4, 0.64, 0.0, 0.0), (2.8, 0.44, 0.0, 0.0)],
            "H_BR_U": [(0.0, 0.08, 0.0, 0.0), (2.8, 0.08, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.22, 0.04, -0.16), (1.4, -0.26, 0.04, -0.18), (2.8, -0.22, 0.04, -0.16)],
            "ForearmR": [(0.0, -0.48, 0.0, 0.0), (2.8, -0.48, 0.0, 0.0)],
            "Weapon": [(0.0, 0.86, 0.0, 0.16), (2.8, 0.86, 0.0, 0.16)],
            "Cape1": [(0.0, 0.16, 0.0, 0.04), (1.4, 0.28, 0.0, -0.04), (2.8, 0.16, 0.0, 0.04)],
            "Cape2": [(0.0, 0.12, 0.0, -0.05), (1.4, 0.22, 0.0, 0.05), (2.8, 0.12, 0.0, -0.05)],
            "PlumeL": [(0.0, 0.05, 0.0, 0.04), (1.4, 0.14, 0.0, -0.04), (2.8, 0.05, 0.0, 0.04)],
            "PlumeR": [(0.0, 0.05, 0.0, -0.04), (1.4, 0.14, 0.0, 0.04), (2.8, 0.05, 0.0, -0.04)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (1.4, 0.0, by - 0.018 * hs, 0.0), (2.8, 0.0, by, 0.0)]},
        fps=14,
    ))

    # 2. Walk & 3. Charge (Dense 24-FPS Authentic 4-Beat Gallop with Hoof Flicks & Rider Counterbalance!)
    for cname, dur, amp in (("Walk", 0.68, 0.48), ("Charge", 0.46, 0.84)):
        t = [0.0, dur * 0.25, dur * 0.5, dur * 0.75, dur]
        clips.append(clip(
            cname,
            rot={
                "HorseBody": [(t[0], -0.12 * amp, 0.0, 0.0), (t[2], 0.12 * amp, 0.0, 0.0), (t[4], -0.12 * amp, 0.0, 0.0)],
                "HorseNeck": [(t[0], 0.16 * amp, 0.0, 0.0), (t[2], -0.08 * amp, 0.0, 0.0), (t[4], 0.16 * amp, 0.0, 0.0)],
                "HorseHead": [(t[0], -0.08 * amp, 0.0, 0.0), (t[2], 0.08 * amp, 0.0, 0.0), (t[4], -0.08 * amp, 0.0, 0.0)],
                "HorseTail": [(t[0], 0.52 * amp, 0.0, 0.0), (t[2], 0.30 * amp, 0.0, 0.0), (t[4], 0.52 * amp, 0.0, 0.0)],
                "H_FL_U": [(t[0], -amp, 0.0, 0.0), (t[2], amp * 0.88, 0.0, 0.0), (t[4], -amp, 0.0, 0.0)],
                "H_FL_L": [(t[0], amp * 0.88, 0.0, 0.0), (t[1], 0.12, 0.0, 0.0), (t[3], amp * 1.18, 0.0, 0.0), (t[4], amp * 0.88, 0.0, 0.0)],
                "H_FR_U": [(t[0], -amp * 0.68, 0.0, 0.0), (t[1], -amp, 0.0, 0.0), (t[3], amp * 0.88, 0.0, 0.0), (t[4], -amp * 0.68, 0.0, 0.0)],
                "H_FR_L": [(t[0], amp * 0.48, 0.0, 0.0), (t[2], amp * 1.12, 0.0, 0.0), (t[4], amp * 0.48, 0.0, 0.0)],
                "H_BL_U": [(t[0], amp * 0.88, 0.0, 0.0), (t[2], -amp, 0.0, 0.0), (t[4], amp * 0.88, 0.0, 0.0)],
                "H_BL_L": [(t[0], -amp * 0.38, 0.0, 0.0), (t[2], -amp * 0.72, 0.0, 0.0), (t[4], -amp * 0.38, 0.0, 0.0)],
                "H_BR_U": [(t[0], amp * 0.58, 0.0, 0.0), (t[1], amp * 0.94, 0.0, 0.0), (t[3], -amp, 0.0, 0.0), (t[4], amp * 0.58, 0.0, 0.0)],
                "Spine": [(t[0], 0.22 * amp, 0.0, 0.0), (t[2], 0.14 * amp, 0.0, 0.0), (t[4], 0.22 * amp, 0.0, 0.0)],
                "ShoulderR": [(t[0], -0.42, 0.0, -0.20), (t[4], -0.42, 0.0, -0.20)],
                "Weapon": [(t[0], 0.74, 0.0, -0.08), (t[4], 0.74, 0.0, -0.08)],
                "Cape1": [(t[0], 0.64 * amp + 0.18, 0.0, 0.06), (t[2], 0.78 * amp + 0.18, 0.0, -0.06), (t[4], 0.64 * amp + 0.18, 0.0, 0.06)],
                "Cape2": [(t[0], 0.44 * amp + 0.10, 0.0, -0.07), (t[2], 0.56 * amp + 0.10, 0.0, 0.07), (t[4], 0.44 * amp + 0.10, 0.0, -0.07)],
            },
            pos={"HorseBody": [(t[0], 0.0, by + 0.075 * amp * hs, 0.0), (t[1], 0.0, by - 0.035 * amp * hs, 0.0), (t[2], 0.0, by + 0.075 * amp * hs, 0.0), (t[3], 0.0, by - 0.035 * amp * hs, 0.0), (t[4], 0.0, by + 0.075 * amp * hs, 0.0)]},
            fps=24,
        ))

    # 4. Attack1 (0.78s Dramatic High Warhorse Rear + Whipping Crescent Halberd Cleave!)
    clips.append(clip(
        "Attack1",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.30, -0.60, 0.0, 0.0, "coil"), (0.48, 0.12, 0.0, 0.0, "snap"), (0.78, 0.0, 0.0, 0.0)],
            "HorseNeck": [(0.0, -0.06, 0.0, 0.0), (0.30, -0.28, 0.0, 0.0, "coil"), (0.48, 0.24, 0.0, 0.0, "snap"), (0.78, -0.06, 0.0, 0.0)],
            "H_FL_U": [(0.0, -0.26, 0.0, 0.0), (0.30, -1.24, 0.0, 0.0, "coil"), (0.48, -0.14, 0.0, 0.0, "snap"), (0.78, -0.26, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.44, 0.0, 0.0), (0.30, 1.54, 0.0, 0.0, "coil"), (0.48, 0.12, 0.0, 0.0, "snap"), (0.78, 0.44, 0.0, 0.0)],
            "H_FR_U": [(0.0, 0.0, 0.0, 0.0), (0.30, -1.02, 0.0, 0.0, "coil"), (0.48, -0.10, 0.0, 0.0, "snap"), (0.78, 0.0, 0.0, 0.0)],
            "H_FR_L": [(0.0, 0.0, 0.0, 0.0), (0.30, 1.38, 0.0, 0.0, "coil"), (0.48, 0.10, 0.0, 0.0, "snap"), (0.78, 0.0, 0.0, 0.0)],
            "H_BL_U": [(0.0, 0.0, 0.0, 0.0), (0.30, 0.54, 0.0, 0.0, "coil"), (0.78, 0.0, 0.0, 0.0)],
            "H_BR_U": [(0.0, 0.08, 0.0, 0.0), (0.30, 0.54, 0.0, 0.0, "coil"), (0.78, 0.08, 0.0, 0.0)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.30, 0.40, -0.44, 0.0, "coil"), (0.48, 0.28, 0.54, 0.0, "snap"), (0.78, 0.0, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.22, 0.04, -0.16), (0.30, -2.22, 0.34, -0.48, "coil"), (0.48, -0.54, -0.62, -0.16, "snap"), (0.78, -0.22, 0.04, -0.16)],
            "ForearmR": [(0.0, -0.48, 0.0, 0.0), (0.30, -0.92, 0.0, 0.0, "coil"), (0.48, -0.16, 0.0, 0.0, "snap"), (0.78, -0.48, 0.0, 0.0)],
            "Weapon": [(0.0, 0.86, 0.0, 0.16), (0.30, -0.34, 0.0, 0.28, "coil"), (0.48, 1.54, -0.22, -0.48, "snap"), (0.78, 0.86, 0.0, 0.16)],
            "Cape1": [(0.0, 0.16, 0.0, 0.0), (0.30, 0.62, 0.0, 0.0), (0.52, 0.88, 0.42, 0.0, "whip"), (0.78, 0.16, 0.0, 0.0)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (0.30, 0.0, by + 0.26 * hs, -0.10 * hs, "coil"), (0.48, 0.0, by - 0.05 * hs, 0.08 * hs, "snap"), (0.78, 0.0, by, 0.0)]},
        fps=24,
    ))

    # Defend, ParryImpact, Stagger, Fall, Statue, Ready, Victory for Cavalry
    clips.append(clip(
        "Defend",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.18, -0.20, 0.0, 0.0, "whip"), (0.50, -0.18, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.22, 0.04, -0.16), (0.18, -1.08, 0.36, -0.40, "whip"), (0.50, -1.06, 0.36, -0.38)],
            "Weapon": [(0.0, 0.86, 0.0, 0.16), (0.18, 0.35, -0.25, -1.08, "whip"), (0.50, 0.35, -0.25, -1.06)],
        },
        fps=20,
    ))
    clips.append(clip(
        "ParryImpact",
        rot={
            "HorseBody": [(0.0, -0.18, 0.0, 0.0), (0.10, -0.34, -0.08, 0.0, "snap"), (0.46, -0.18, 0.0, 0.0)],
            "HorseNeck": [(0.0, 0.0, 0.0, 0.0), (0.10, -0.24, 0.0, 0.0, "snap"), (0.46, 0.0, 0.0, 0.0)],
            "ShoulderR": [(0.0, -1.06, 0.36, -0.38), (0.10, -0.84, 0.54, -0.26, "snap"), (0.46, -1.06, 0.36, -0.38)],
            "Weapon": [(0.0, 0.35, -0.25, -1.06), (0.10, 0.18, -0.38, -1.24, "snap"), (0.46, 0.35, -0.25, -1.06)],
        },
        fps=24,
    ))
    clips.append(clip(
        "Stagger",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.12, -0.26, -0.16, 0.0, "snap"), (0.44, 0.0, 0.0, 0.0)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.12, -0.34, -0.22, 0.0, "snap"), (0.44, 0.0, 0.0, 0.0)],
        },
        fps=24,
    ))
    clips.append(clip(
        "Fall",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.24, -0.26, 0.0, 0.16, "snap"), (0.55, 0.14, 0.0, 0.72, "smooth"), (0.94, 0.10, 0.0, 1.50, "coil"), (1.10, 0.10, 0.0, 1.48)],
            "HorseNeck": [(0.0, -0.06, 0.0, 0.0), (0.24, -0.28, 0.0, 0.12), (0.94, 0.48, 0.0, 0.28, "coil"), (1.10, 0.46, 0.0, 0.26)],
            "Spine": [(0.0, 0.0, 0.0, 0.0), (0.94, -0.38, 0.0, 0.48), (1.10, -0.36, 0.0, 0.45)],
            "H_FL_U": [(0.0, -0.26, 0.0, 0.0), (0.94, -0.78, 0.0, 0.0), (1.10, -0.72, 0.0, 0.0)],
            "H_FR_U": [(0.0, 0.0, 0.0, 0.0), (0.94, -0.38, 0.0, 0.0), (1.10, -0.35, 0.0, 0.0)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (0.35, 0.0, by - 0.18 * hs, 0.0), (0.94, 0.0, 0.24 * hs, 0.0, "coil"), (1.02, 0.0, 0.28 * hs, 0.0, "whip"), (1.10, 0.0, 0.25 * hs, 0.0)]},
        fps=24,
    ))
    clips.append(clip(
        "Statue",
        rot={
            "HorseNeck": [(0.0, -0.06, 0.0, 0.0), (1.0, -0.06, 0.0, 0.0)],
            "H_FL_U": [(0.0, -0.45, 0.0, 0.0), (1.0, -0.45, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.65, 0.0, 0.0), (1.0, 0.65, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.24, 0.04, -0.16), (1.0, -0.24, 0.04, -0.16)],
            "Weapon": [(0.0, 0.86, 0.0, 0.16), (1.0, 0.86, 0.0, 0.16)],
        },
        fps=4,
    ))
    clips.append(clip(
        "Ready",
        rot={
            "HorseNeck": [(0.0, -0.08, 0.0, 0.0), (0.55, 0.08, 0.06, 0.0), (1.10, -0.08, 0.0, 0.0)],
            "H_FL_U": [(0.0, -0.20, 0.0, 0.0), (0.55, -0.78, 0.0, 0.0, "whip"), (1.10, -0.20, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.30, 0.0, 0.0), (0.55, 1.04, 0.0, 0.0, "whip"), (1.10, 0.30, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.68, 0.0, -0.24), (1.10, -0.68, 0.0, -0.24)],
            "Weapon": [(0.0, 0.58, 0.0, -0.22), (1.10, 0.58, 0.0, -0.22)],
        },
        fps=20,
    ))
    clips.append(clip(
        "Victory",
        rot={
            "HorseBody": [(0.0, 0.0, 0.0, 0.0), (0.38, -0.48, 0.0, 0.0, "whip"), (0.82, -0.42, 0.0, 0.0), (1.20, 0.0, 0.0, 0.0)],
            "H_FL_U": [(0.0, -0.26, 0.0, 0.0), (0.38, -1.08, 0.0, 0.0, "whip"), (1.20, -0.26, 0.0, 0.0)],
            "H_FL_L": [(0.0, 0.44, 0.0, 0.0), (0.38, 1.38, 0.0, 0.0, "whip"), (1.20, 0.44, 0.0, 0.0)],
            "H_FR_U": [(0.0, 0.0, 0.0, 0.0), (0.38, -0.92, 0.0, 0.0, "whip"), (1.20, 0.0, 0.0, 0.0)],
            "H_FR_L": [(0.0, 0.0, 0.0, 0.0), (0.38, 1.24, 0.0, 0.0, "whip"), (1.20, 0.0, 0.0, 0.0)],
            "ShoulderR": [(0.0, -0.22, 0.04, -0.16), (0.38, -2.26, 0.0, -0.32, "whip"), (0.82, -2.18, 0.0, -0.30), (1.20, -0.22, 0.04, -0.16)],
            "Weapon": [(0.0, 0.86, 0.0, 0.16), (0.38, 0.14, 0.0, -0.06, "whip"), (1.20, 0.86, 0.0, 0.16)],
        },
        pos={"HorseBody": [(0.0, 0.0, by, 0.0), (0.38, 0.0, by + 0.22 * hs, -0.08 * hs, "whip"), (0.82, 0.0, by + 0.18 * hs, -0.07 * hs), (1.20, 0.0, by, 0.0)]},
        fps=20,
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
