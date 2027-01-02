import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(__file__))
from b_common import clear_scene, get_palette_mats, add_box, add_cyl, add_cone, join_subset, export_glb, render_preview, to_b, _finalize_bm

ROOT = r'c:\Users\Ömer\Desktop\AI\medieval-fps\client\public\models'
SCRATCH = r'C:\Users\Ömer\.gemini\antigravity\brain\1ba08e3a-4ce4-4cc0-84b0-2b78a23d7a35\scratch'

def _part_list(fn, name, offset_x=0.0):
    objs = [o for o in fn() if o is not None]
    joined = join_subset(objs, name)
    if offset_x:
        joined.location.x += offset_x
    return joined

def _build_cs_weapons(mats):
    def knife():
        parts = [
            add_cyl(0, -0.075, 0, 0.021, 0.024, 0.145, 8, mats['leather'], rot_x=0.12),
            add_cyl(0, -0.16, 0.014, 0.025, 0.015, 0.032, 6, mats['gunmetal'], rot_x=0.12),
            add_box(-0.048, 0.048, -0.011, 0.011, -0.012, 0.02, mats['gunmetal'], bevel=0.004),
            # Tapered dagger blade along +Y
            add_box(-0.008, 0.008, 0.01, 0.15, -0.022, 0.024, mats['steel'], bevel=0.004, rot_x=-0.06),
            add_cone(0, 0.215, -0.006, 0.023, 0.14, 4, mats['steel_edge'], rot_x=-0.06),
        ]
        for i in range(4):
            parts.append(add_cyl(0, -0.125 + i * 0.032, 0.008 - i * 0.004, 0.024, 0.024, 0.009, 8, mats['dark_metal'], rot_x=0.12))
        for i in range(3):
            parts.append(add_box(-0.006, 0.006, 0.038 + i * 0.028, 0.052 + i * 0.028, 0.018, 0.03, mats['dark_metal']))
        return parts

    def pistol():
        return [
            add_box(-0.027, 0.027, 0.015, 0.072, -0.31, 0.03, mats['gunmetal'], bevel=0.007),
            add_box(-0.022, 0.022, 0.064, 0.080, -0.305, 0.028, mats['steel'], bevel=0.004),
            add_box(-0.007, 0.007, 0.078, 0.094, -0.302, -0.288, mats['sight_green']),
            add_box(-0.02, -0.01, 0.078, 0.094, 0.004, 0.018, mats['sight_green']),
            add_box(0.01, 0.02, 0.078, 0.094, 0.004, 0.018, mats['sight_green']),
            add_cyl(0, 0.042, -0.325, 0.012, 0.012, 0.055, 8, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_box(-0.024, 0.024, -0.028, 0.018, -0.25, 0.04, mats['polymer'], bevel=0.005),
            add_box(-0.020, 0.020, -0.038, -0.022, -0.245, -0.155, mats['dark_metal']),
            add_box(-0.01, 0.01, -0.068, -0.056, -0.125, -0.025, mats['polymer']),
            add_box(-0.01, 0.01, -0.062, -0.024, -0.125, -0.112, mats['polymer']),
            add_box(-0.006, 0.006, -0.052, -0.018, -0.07, -0.058, mats['steel'], rot_x=0.25),
            add_box(-0.023, 0.023, -0.172, -0.008, -0.012, 0.056, mats['leather'], bevel=0.008, rot_x=-0.22),
            add_box(-0.025, 0.025, -0.184, -0.164, 0.002, 0.078, mats['dark_metal'], rot_x=-0.22),
        ]

    def smg():
        parts = [
            add_box(-0.039, 0.039, -0.052, 0.054, -0.40, 0.08, mats['dark_metal'], bevel=0.01),
            add_box(-0.026, 0.026, 0.052, 0.068, -0.36, 0.06, mats['gunmetal'], bevel=0.004),
            # Reflex optic
            add_box(-0.025, 0.025, 0.066, 0.088, -0.165, -0.095, mats['dark_metal'], bevel=0.004),
            add_box(-0.026, -0.018, 0.086, 0.128, -0.155, -0.105, mats['dark_metal']),
            add_box(0.018, 0.026, 0.086, 0.128, -0.155, -0.105, mats['dark_metal']),
            add_box(-0.025, 0.025, 0.122, 0.132, -0.155, -0.105, mats['dark_metal']),
            add_box(-0.018, 0.018, 0.086, 0.122, -0.138, -0.132, mats['optic_glow']),
            add_box(-0.004, 0.004, 0.099, 0.107, -0.132, -0.126, mats['sight_red']),
            # Barrel & suppressor/muzzle
            add_cyl(0, 0.01, -0.46, 0.029, 0.031, 0.19, 8, mats['gunmetal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.01, -0.58, 0.018, 0.019, 0.16, 8, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.01, -0.65, 0.023, 0.023, 0.048, 8, mats['steel'], rot_x=math.pi * 0.5),
            # Foregrip, ribbed mag, pistol grip & wire stock
            add_cyl(0, -0.095, -0.34, 0.018, 0.021, 0.11, 7, mats['polymer'], rot_x=0.06),
            add_box(-0.023, 0.023, -0.25, -0.04, -0.25, -0.19, mats['gunmetal'], bevel=0.005, rot_x=0.15),
            add_box(-0.025, 0.025, -0.18, -0.04, -0.01, 0.05, mats['leather'], bevel=0.007, rot_x=-0.18),
            add_box(-0.039, -0.025, 0.0, 0.02, 0.07, 0.29, mats['gunmetal']),
            add_box(0.025, 0.039, 0.0, 0.02, 0.07, 0.29, mats['gunmetal']),
            add_box(-0.038, 0.038, -0.076, 0.046, 0.28, 0.306, mats['polymer'], bevel=0.008),
        ]
        for i in range(3):
            parts.append(add_box(-0.026, 0.026, -0.105 - i * 0.048, -0.093 - i * 0.048, -0.25 - i * 0.008, -0.186 - i * 0.008, mats['dark_metal'], rot_x=0.15))
        return parts

    def rifle():
        return [
            add_box(-0.037, 0.037, -0.05, 0.05, -0.35, 0.09, mats['dark_metal'], bevel=0.008),
            add_box(-0.034, 0.034, 0.042, 0.07, -0.29, 0.07, mats['gunmetal'], bevel=0.008),
            add_box(-0.033, 0.033, -0.085, 0.035, 0.085, 0.375, mats['wood_gun'], bevel=0.012, rot_x=-0.09),
            add_box(-0.034, 0.034, -0.10, 0.025, 0.368, 0.388, mats['dark_metal']),
            add_box(-0.035, 0.035, -0.052, 0.014, -0.585, -0.315, mats['wood_gun'], bevel=0.01),
            add_box(-0.028, 0.028, 0.016, 0.056, -0.555, -0.325, mats['wood_gun'], bevel=0.008),
            add_cyl(0, 0.044, -0.56, 0.015, 0.015, 0.22, 7, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.008, -0.71, 0.016, 0.018, 0.44, 8, mats['gunmetal'], rot_x=math.pi * 0.5),
            add_box(-0.016, 0.016, 0.0, 0.06, -0.65, -0.61, mats['dark_metal']),
            add_cyl(0, 0.008, -0.94, 0.019, 0.019, 0.058, 8, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_box(-0.019, 0.019, 0.06, 0.086, -0.355, -0.285, mats['dark_metal']),
            add_box(-0.01, 0.01, 0.014, 0.086, -0.88, -0.86, mats['dark_metal']),
            add_box(-0.004, 0.004, 0.068, 0.09, -0.875, -0.865, mats['sight_green']),
            # Curved AK banana magazine
            add_box(-0.022, 0.022, -0.155, -0.04, -0.268, -0.192, mats['dark_metal'], bevel=0.005, rot_x=0.16),
            add_box(-0.021, 0.021, -0.258, -0.132, -0.304, -0.232, mats['gunmetal'], bevel=0.005, rot_x=0.42),
            add_box(-0.023, 0.023, -0.185, -0.035, 0.01, 0.07, mats['wood_gun'], bevel=0.008, rot_x=-0.22),
            add_box(-0.01, 0.01, -0.068, -0.056, -0.125, -0.035, mats['dark_metal']),
        ]

    def awp():
        return [
            add_box(-0.044, 0.044, -0.074, 0.034, -0.54, 0.18, mats['olive'], bevel=0.012),
            add_box(-0.039, 0.039, -0.11, 0.02, 0.13, 0.41, mats['olive'], bevel=0.012),
            add_box(-0.037, 0.037, 0.01, 0.052, 0.17, 0.35, mats['polymer'], bevel=0.008),
            add_box(-0.04, 0.04, -0.115, 0.025, 0.405, 0.432, mats['dark_metal']),
            add_box(-0.025, 0.025, -0.15, -0.05, 0.04, 0.12, mats['polymer'], bevel=0.006, rot_x=-0.2),
            add_box(-0.023, 0.023, -0.13, -0.045, -0.24, -0.12, mats['dark_metal']),
            # Fluted barrel, brake & folded bipod
            add_cyl(0, 0.026, -0.80, 0.019, 0.025, 0.72, 8, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_box(-0.03, 0.03, 0.002, 0.05, -1.235, -1.125, mats['gunmetal'], bevel=0.006),
            add_cyl(-0.048, -0.048, -0.60, 0.012, 0.012, 0.26, 6, mats['dark_metal'], rot_x=math.pi * 0.5, rot_z=-0.06),
            add_cyl(0.048, -0.048, -0.60, 0.012, 0.012, 0.26, 6, mats['dark_metal'], rot_x=math.pi * 0.5, rot_z=0.06),
            # Scope rail, rings, stepped body, lens & brass turret
            add_box(-0.022, 0.022, 0.034, 0.054, -0.34, 0.0, mats['dark_metal']),
            add_box(-0.028, 0.028, 0.052, 0.108, -0.255, -0.225, mats['gunmetal'], bevel=0.004),
            add_box(-0.028, 0.028, 0.052, 0.108, -0.115, -0.085, mats['gunmetal'], bevel=0.004),
            add_cyl(0, 0.105, -0.15, 0.027, 0.027, 0.24, 10, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.105, -0.32, 0.039, 0.028, 0.11, 10, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.105, -0.39, 0.044, 0.044, 0.055, 10, mats['gunmetal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.105, -0.01, 0.033, 0.028, 0.07, 10, mats['dark_metal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.105, 0.026, 0.029, 0.029, 0.012, 10, mats['optic_glow'], rot_x=math.pi * 0.5),
            add_cyl(0, 0.138, -0.17, 0.017, 0.017, 0.026, 8, mats['gold']),
        ]

    def nade(body_m, band_m):
        return [
            add_cyl(0, 0, 0, 0.054, 0.052, 0.145, 10, body_m),
            add_cyl(0, 0.01, 0, 0.058, 0.058, 0.032, 10, band_m),
            add_cyl(0, -0.046, 0, 0.056, 0.056, 0.012, 10, mats['dark_metal']),
            add_cyl(0, 0.050, 0, 0.056, 0.056, 0.012, 10, mats['dark_metal']),
            add_cyl(0, 0.088, 0, 0.023, 0.029, 0.036, 8, mats['gunmetal']),
            add_box(0.044, 0.062, -0.02, 0.09, -0.008, 0.008, mats['steel'], rot_z=-0.14),
            add_cyl(-0.028, 0.095, 0.018, 0.018, 0.018, 0.006, 8, mats['gold'], rot_x=math.pi * 0.5),
        ]

    return [
        ('cs_knife', knife), ('cs_pistol', pistol), ('cs_smg', smg), ('cs_rifle', rifle),
        ('cs_awp', awp), ('cs_he', lambda: nade(mats['olive'], mats['crimson'])),
        ('cs_flash', lambda: nade(mats['flash_silver'], mats['blue_team'])),
        ('cs_smoke', lambda: nade(mats['smoke_grey'], mats['sight_green'])),
    ]

def _build_med_weapons(mats):
    def saber():
        # Curved Turkish Officer Saber matching knightMesh/weaponModels (+Y blade)
        bm = bmesh.new()
        pts = [(-0.024, 0.0), (-0.026, 0.22), (-0.018, 0.44), (0.002, 0.64), (0.036, 0.80),
               (0.062, 0.86), (0.056, 0.72), (0.034, 0.56), (0.020, 0.36), (0.018, 0.16), (0.022, 0.0)]
        vf = [bm.verts.new(to_b(px, py, 0.008)) for px, py in pts]
        vb = [bm.verts.new(to_b(px, py, -0.008)) for px, py in pts]
        bm.faces.new(vf); bm.faces.new(list(reversed(vb)))
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([vf[i], vb[i], vb[j], vf[j]])
        parts = [
            _finalize_bm(bm, 'SaberBlade', mats['steel']),
            add_cyl(0, -0.105, 0, 0.022, 0.025, 0.20, 6, mats['leather']),
            add_cyl(0, -0.22, 0, 0.032, 0.025, 0.052, 6, mats['gold']),
            add_box(-0.055, 0.065, -0.006, 0.02, -0.028, 0.028, mats['gold'], bevel=0.005),
            add_box(-0.102, -0.078, -0.21, 0.01, -0.014, 0.014, mats['gold'], bevel=0.005),
            add_box(-0.098, 0.012, -0.225, -0.205, -0.014, 0.014, mats['gold'], bevel=0.005),
            add_box(-0.034, 0.034, 0.01, 0.048, -0.018, 0.018, mats['gold']),
            add_cone(0.02, -0.275, 0.01, 0.024, 0.09, 6, mats['crimson'], rot_x=math.pi),
        ]
        for i in range(4):
            parts.append(add_cyl(0, -0.165 + i * 0.04, 0, 0.025, 0.025, 0.009, 8, mats['gold']))
        return parts

    def spear():
        parts = [
            add_cyl(0, 0, -0.14, 0.023, 0.026, 1.5, 8, mats['wood_gun'], rot_x=math.pi * 0.5),
            add_cyl(0, 0, 0.16, 0.027, 0.027, 0.24, 8, mats['leather'], rot_x=math.pi * 0.5),
            add_cone(0, 0, 0.65, 0.027, 0.10, 6, mats['gunmetal'], rot_x=math.pi * 0.5),
            add_cyl(0, 0, -0.89, 0.034, 0.028, 0.11, 8, mats['gunmetal'], rot_x=math.pi * 0.5),
            add_box(-0.068, 0.068, -0.012, 0.012, -0.94, -0.905, mats['gold'], bevel=0.004),
            add_cone(0, 0, -1.09, 0.062, 0.34, 4, mats['steel_edge'], rot_x=-math.pi * 0.5),
            add_cone(0, -0.095, -0.87, 0.028, 0.125, 6, mats['crimson'], rot_z=math.pi),
        ]
        for rz in (-0.82, -0.66, -0.34, 0.02, 0.30):
            parts.append(add_cyl(0, 0, rz, 0.029, 0.029, 0.028, 8, mats['gunmetal'], rot_x=math.pi * 0.5))
        return parts

    def bow():
        parts = [
            add_box(-0.023, 0.023, -0.105, 0.105, -0.028, 0.028, mats['leather'], bevel=0.008),
            add_box(-0.026, 0.026, 0.098, 0.122, -0.032, 0.032, mats['gold']),
            add_box(-0.026, 0.026, -0.122, -0.098, -0.032, 0.032, mats['gold']),
        ]
        for s in (-1, 1):
            parts.extend([
                add_box(-0.019, 0.019, s * 0.21 - 0.11, s * 0.21 + 0.11, 0.003, 0.047, mats['wood_gun'], bevel=0.005, rot_x=s * 0.22),
                add_box(-0.017, 0.017, s * 0.39 - 0.105, s * 0.39 + 0.105, 0.072, 0.112, mats['wood_dark'], bevel=0.005, rot_x=s * 0.48),
                add_box(-0.015, 0.015, s * 0.525 - 0.09, s * 0.525 + 0.09, 0.165, 0.195, mats['wood_gun'], bevel=0.004, rot_x=s * 0.62),
                add_box(-0.013, 0.013, s * 0.60 - 0.055, s * 0.60 + 0.055, 0.192, 0.218, mats['bone'], rot_x=-s * 0.35),
                add_cone(0, s * 0.65, 0.185, 0.017, 0.048, 5, mats['bone'], rot_x=s * 0.45),
            ])
        return parts

    def xbow():
        parts = [
            add_box(-0.042, 0.042, -0.06, 0.02, -0.29, 0.33, mats['wood_gun'], bevel=0.01),
            add_box(-0.035, 0.035, -0.115, -0.015, 0.23, 0.45, mats['wood_dark'], bevel=0.01, rot_x=-0.22),
            add_box(-0.036, 0.036, -0.145, -0.03, 0.435, 0.46, mats['dark_metal']),
            add_box(-0.025, 0.025, -0.14, -0.04, 0.155, 0.225, mats['leather'], bevel=0.006, rot_x=-0.35),
            add_box(-0.017, 0.017, -0.104, -0.092, 0.03, 0.128, mats['gold']),
            add_box(-0.024, 0.024, 0.018, 0.036, -0.28, 0.20, mats['dark_metal']),
            add_box(-0.021, 0.021, 0.034, 0.072, 0.132, 0.148, mats['gold']),
            add_box(-0.006, 0.006, 0.034, 0.070, -0.278, -0.262, mats['steel_edge']),
            add_box(-0.064, 0.064, -0.029, -0.011, -0.41, -0.39, mats['dark_metal']),
        ]
        for s in (-1, 1):
            parts.extend([
                add_box(s * 0.12 - 0.09, s * 0.12 + 0.09, -0.008, 0.028, -0.285, -0.235, mats['dark_metal'], bevel=0.005, rot_y=-s * 0.2),
                add_box(s * 0.26 - 0.08, s * 0.26 + 0.08, -0.004, 0.024, -0.22, -0.18, mats['steel'], bevel=0.004, rot_y=-s * 0.44),
                add_box(s * 0.33 - 0.014, s * 0.33 + 0.014, -0.008, 0.028, -0.178, -0.142, mats['gold']),
                add_box(s * 0.055 - 0.008, s * 0.055 + 0.008, -0.028, -0.012, -0.405, -0.275, mats['dark_metal']),
            ])
        return parts

    def bat():
        parts = [
            add_cyl(0, -0.06, 0, 0.025, 0.032, 0.29, 8, mats['leather']),
            add_cyl(0, -0.215, 0, 0.042, 0.040, 0.042, 8, mats['gold']),
            add_cyl(0, 0.20, 0, 0.044, 0.029, 0.26, 10, mats['steel']),
            add_cyl(0, 0.54, 0, 0.064, 0.044, 0.44, 12, mats['steel_edge']),
            add_cyl(0, 0.42, 0, 0.067, 0.065, 0.045, 12, mats['gold']),
            add_cyl(0, 0.78, 0, 0.067, 0.065, 0.06, 12, mats['gold']),
        ]
        for i in range(4):
            parts.append(add_cyl(0, -0.14 + i * 0.055, 0, 0.03, 0.03, 0.012, 8, mats['crimson']))
        return parts

    return [('med_saber', saber), ('med_spear', spear), ('med_bow', bow), ('med_xbow', xbow), ('med_bat', bat)]

def main():
    # 1. CS Weapons GLB
    clear_scene()
    mats = get_palette_mats()
    cs_objs = [_part_list(fn, name) for name, fn in _build_cs_weapons(mats)]
    cs_res = export_glb(os.path.join(ROOT, 'weapons_cs.glb'))

    # 2. Medieval Weapons GLB
    clear_scene()
    mats = get_palette_mats()
    med_objs = [_part_list(fn, name) for name, fn in _build_med_weapons(mats)]
    med_res = export_glb(os.path.join(ROOT, 'weapons_medieval.glb'))

    # 3. Lineup preview render (CS weapons + saber/spear/bat)
    clear_scene()
    mats = get_palette_mats()
    all_specs = _build_cs_weapons(mats) + _build_med_weapons(mats)
    for idx, (name, fn) in enumerate(all_specs):
        _part_list(fn, name, offset_x=(idx - 6) * 0.95)
    prev = render_preview(os.path.join(SCRATCH, 'weapons_preview.png'), (0.0, 2.2, 6.2), (0.0, 0.05, -0.2), res=(760, 320))
    return {'cs': cs_res, 'medieval': med_res, 'preview': prev}

result = main()
