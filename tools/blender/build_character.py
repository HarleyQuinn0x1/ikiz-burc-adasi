import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from b_common import clear_scene, get_palette_mats, add_box, add_cyl, add_cone, join_subset, export_glb, render_preview

ROOT = r'c:\Users\Ömer\Desktop\AI\medieval-fps\client\public\models'
SCRATCH = r'C:\Users\Ömer\.gemini\antigravity\brain\1ba08e3a-4ce4-4cc0-84b0-2b78a23d7a35\scratch'

def _build_char_parts(mats):
    objs = []
    # Torso base (y: 0.72..1.40 in upperGroup space, center 1.06)
    torso_parts = [
        add_box(-0.30, 0.30, 0.72, 0.92, -0.17, 0.17, mats['olive'], bevel=0.05),   # hips/waist
        add_box(-0.33, 0.33, 0.90, 1.38, -0.19, 0.19, mats['olive'], bevel=0.06),   # sculpted chest
        add_cyl(0, 1.41, 0, 0.13, 0.15, 0.12, 7, mats['olive']),                    # neck collar
    ]
    objs.append(join_subset(torso_parts, 'char_torso_base'))

    # Tactical vest / chest rig (separate named part so Three.js applies uniform vest color!)
    vest_parts = [
        add_box(-0.35, 0.35, 0.88, 1.32, -0.22, 0.22, mats['vest_dark'], bevel=0.05),
        add_box(-0.29, 0.29, 0.90, 1.24, -0.26, -0.20, mats['vest_dark'], bevel=0.02),
        add_box(-0.26, 0.26, 0.94, 1.26, 0.19, 0.26, mats['vest_dark'], bevel=0.04), # back pack
        # 3 front magazine pouches
        add_box(-0.25, -0.11, 0.92, 1.08, -0.285, -0.24, mats['polymer'], bevel=0.015),
        add_box(-0.07, 0.07, 0.92, 1.08, -0.285, -0.24, mats['polymer'], bevel=0.015),
        add_box(0.11, 0.25, 0.92, 1.08, -0.285, -0.24, mats['polymer'], bevel=0.015),
        # Tactical belt & buckle
        add_box(-0.34, 0.34, 0.78, 0.86, -0.21, 0.21, mats['dark_metal'], bevel=0.02),
        add_box(-0.06, 0.06, 0.77, 0.87, -0.23, -0.20, mats['gold'], bevel=0.01),
    ]
    objs.append(join_subset(vest_parts, 'char_torso_vest'))

    # Head + balaclava + sculpted tactical goggles (centered at y=1.62 in upperGroup)
    head_parts = [
        add_cyl(0, 1.62, 0, 0.21, 0.23, 0.36, 8, mats['olive']),
        add_box(-0.18, 0.18, 1.54, 1.72, -0.22, -0.12, mats['dark_metal'], bevel=0.03),
        add_box(-0.16, 0.16, 1.60, 1.69, -0.245, -0.20, mats['glass'], bevel=0.015),
    ]
    objs.append(join_subset(head_parts, 'char_head'))

    # Arms (origin at shoulder pivot (0,0,0), hanging down -Y)
    def mk_arm(name, mirror=1):
        ps = [
            add_cyl(0, -0.12, 0, 0.11, 0.095, 0.28, 7, mats['olive']),
            add_box(-0.11, 0.11, -0.02, 0.11, -0.12, 0.12, mats['vest_dark'], bevel=0.03), # shoulder pad
            add_cyl(0, -0.34, -0.02, 0.088, 0.075, 0.24, 7, mats['olive'], rot_x=0.14),
            add_box(-0.07, 0.07, -0.50, -0.40, -0.10, 0.04, mats['dark_metal'], bevel=0.02), # tactical glove
        ]
        return join_subset(ps, name)
    objs.append(mk_arm('char_arm_l', -1))
    objs.append(mk_arm('char_arm_r', 1))

    # Legs (origin at hip pivot (0,0,0), hanging down -Y to -0.72)
    def mk_leg(name):
        ps = [
            add_cyl(0, -0.18, 0, 0.118, 0.102, 0.36, 7, mats['olive']),
            add_box(-0.085, 0.085, -0.38, -0.26, -0.125, -0.06, mats['dark_metal'], bevel=0.02), # knee pad
            add_cyl(0, -0.48, 0.01, 0.098, 0.088, 0.28, 7, mats['olive']),
            add_box(-0.095, 0.095, -0.72, -0.56, -0.16, 0.12, mats['dark_metal'], bevel=0.03), # combat boot
        ]
        return join_subset(ps, name)
    objs.append(mk_leg('char_leg_l'))
    objs.append(mk_leg('char_leg_r'))

    # Military Hats (origin at hatRoot (0,0,0))
    objs.append(join_subset([
        add_cyl(0, 0.12, 0.01, 0.29, 0.24, 0.15, 8, mats['olive'], rot_x=-0.06),
    ], 'hat_subay_kepi_base'))
    objs.append(join_subset([
        add_cyl(0, 0.03, 0, 0.252, 0.252, 0.075, 8, mats['dark_metal']),
        add_box(-0.16, 0.16, -0.02, 0.02, -0.33, -0.15, mats['dark_metal'], bevel=0.01, rot_x=0.14),
        add_box(-0.04, 0.04, 0.08, 0.16, -0.27, -0.23, mats['gold'], bevel=0.008),
    ], 'hat_subay_kepi_trim'))
    objs.append(join_subset([
        add_box(-0.22, 0.22, 0.0, 0.13, -0.22, 0.22, mats['olive'], bevel=0.04),
        add_box(-0.16, 0.16, -0.01, 0.025, -0.34, -0.16, mats['vest_dark'], bevel=0.01, rot_x=0.14),
    ], 'hat_kamuflaj_kepi'))
    objs.append(join_subset([
        add_cyl(0.035, 0.095, 0, 0.29, 0.23, 0.11, 10, mats['crimson'], rot_z=-0.16),
    ], 'hat_bere_top'))
    objs.append(join_subset([
        add_cyl(0, 0.022, 0, 0.238, 0.242, 0.055, 10, mats['dark_metal']),
        add_box(-0.13, -0.06, 0.04, 0.11, -0.23, -0.19, mats['gold'], bevel=0.008),
    ], 'hat_bere_rim'))
    crown_ps = [add_cyl(0, 0, 0, 0.24, 0.22, 0.14, 10, mats['gold'])]
    for i in range(5):
        a = (i / 5) * math.pi * 2
        crown_ps.append(add_cone(math.cos(a) * 0.20, 0.14, math.sin(a) * 0.20, 0.06, 0.18, 5, mats['gold']))
    objs.append(join_subset(crown_ps, 'hat_crown'))
    return objs

def main():
    clear_scene()
    mats = get_palette_mats()
    objs = _build_char_parts(mats)
    exp = export_glb(os.path.join(ROOT, 'character_parts.glb'))

    # Assemble visual pose for preview render
    for o in objs:
        if o.name == 'char_arm_l': o.location = (-0.42, 0.0, 1.28)
        elif o.name == 'char_arm_r': o.location = (0.42, 0.0, 1.28)
        elif o.name == 'char_leg_l': o.location = (-0.16, 0.0, 0.72)
        elif o.name == 'char_leg_r': o.location = (0.16, 0.0, 0.72)
        elif o.name.startswith('hat_subay') or o.name.startswith('hat_bere'):
            o.location = (0.0, 0.0, 1.81)
        elif o.name == 'hat_kamuflaj_kepi':
            o.location = (1.1, 0.0, 1.45)
        elif o.name == 'hat_crown':
            o.location = (-1.1, 0.0, 1.45)
    prev = render_preview(os.path.join(SCRATCH, 'character_preview.png'), (0.6, 1.15, 3.6), (0.0, 1.1, 0.0), res=(560, 420))
    return {'char': exp, 'preview': prev}

result = main()
