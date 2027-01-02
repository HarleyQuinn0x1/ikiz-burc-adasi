import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from b_common import (
    clear_scene, get_palette_mats, add_box, add_ramp, add_cyl, add_cone,
    add_arch_spandrel, add_crate, add_barrel, add_sculpted_car, add_palm_tree,
    add_pine_tree, join_by_material, export_glb, render_preview,
)

OUT_DIR = r'c:\Users\Ömer\Desktop\AI\medieval-fps\client\public\maps'
SCRATCH = r'C:\Users\Ömer\.gemini\antigravity\brain\1ba08e3a-4ce4-4cc0-84b0-2b78a23d7a35\scratch'

def _emit_wall(axis, f1, f2, a0, a1, y0, y1, mat, ops=None, ns=False):
    ops = sorted(ops or [], key=lambda o: o[0] - o[1] * 0.5)
    cur = a0
    def put(s, e, b, t):
        if e - s < 0.08 or t - b < 0.08:
            return
        if axis == 'x':
            add_box(s, e, b, t, f1, f2, mat, no_shadow=ns)
        else:
            add_box(f1, f2, b, t, s, e, mat, no_shadow=ns)
    for c, w, oy0, oy1 in ops:
        s, e = max(cur, c - w * 0.5), min(a1, c + w * 0.5)
        if s > cur: put(cur, s, y0, y1)
        if oy0 > y0 + 0.04: put(s, e, y0, min(y1, oy0))
        if oy1 < y1 - 0.04: put(s, e, max(y0, oy1), y1)
        cur = max(cur, e)
    if cur < a1: put(cur, a1, y0, y1)

def build_crossfire():
    clear_scene()
    m = get_palette_mats(textured=True)
    def rail(axis, fixed, a0, a1, base_y, h=1.0):
        if axis == 'x':
            add_box(a0, a1, base_y + h - 0.06, base_y + h, fixed - 0.04, fixed + 0.04, m['iron'], no_shadow=True)
            add_box(a0, a1, base_y + h * 0.48, base_y + h * 0.53, fixed - 0.03, fixed + 0.03, m['iron'], no_shadow=True)
            step = max(1.8, (a1 - a0) / 4)
            p = a0
            while p <= a1 + 0.01:
                add_box(p - 0.04, p + 0.04, base_y, base_y + h, fixed - 0.04, fixed + 0.04, m['iron'], no_shadow=True)
                p += step
        else:
            add_box(fixed - 0.04, fixed + 0.04, base_y + h - 0.06, base_y + h, a0, a1, m['iron'], no_shadow=True)
            add_box(fixed - 0.03, fixed + 0.03, base_y + h * 0.48, base_y + h * 0.53, a0, a1, m['iron'], no_shadow=True)
            step = max(1.8, (a1 - a0) / 4)
            p = a0
            while p <= a1 + 0.01:
                add_box(fixed - 0.04, fixed + 0.04, base_y, base_y + h, p - 0.04, p + 0.04, m['iron'], no_shadow=True)
                p += step

    def helipad(cx, cz):
        r = 4.6
        add_box(cx - r, cx + r, 3.005, 3.025, cz - r, cz + r, m['conc_dark'], no_shadow=True)
        yl, yh, w, s = 3.026, 3.044, 0.24, 1.95
        add_box(cx - s, cx + s, yl, yh, cz - r + 0.2, cz - r + 0.2 + w, m['heli_yellow'], no_shadow=True)
        add_box(cx - s, cx + s, yl, yh, cz + r - 0.2 - w, cz + r - 0.2, m['heli_yellow'], no_shadow=True)
        add_box(cx - r + 0.2, cx - r + 0.2 + w, yl, yh, cz - s, cz + s, m['heli_yellow'], no_shadow=True)
        add_box(cx + r - 0.2 - w, cx + r - 0.2, yl, yh, cz - s, cz + s, m['heli_yellow'], no_shadow=True)
        for sx, sz in [(-1, -1), (1, -1), (-1, 1), (1, 1)]:
            add_box(cx + sx * 3.12 - 1.85, cx + sx * 3.12 + 1.85, yl, yh, cz + sz * 3.12 - w * 0.5, cz + sz * 3.12 + w * 0.5,
                    m['heli_yellow'], rot_y=sx * sz * math.pi * 0.25, no_shadow=True)
        add_box(cx - 1.55, cx - 1.0, yl, yh, cz - 1.95, cz + 1.95, m['heli_yellow'], no_shadow=True)
        add_box(cx + 1.0, cx + 1.55, yl, yh, cz - 1.95, cz + 1.95, m['heli_yellow'], no_shadow=True)
        add_box(cx - 1.0, cx + 1.0, yl, yh, cz - 0.28, cz + 0.28, m['heli_yellow'], no_shadow=True)

    # Red Canyon bedrock & stratified perimeter cliffs
    add_box(-52, 52, -0.5, 0.0, -58, 58, m['rock_dark'], no_shadow=True)
    for x1, x2, y1, y2, z1, z2, mt in [
        (-46, -38, 0, 18, -50, 50, m['rock_red']), (38, 46, 0, 19, -50, 50, m['rock_red']),
        (-46, 46, 0, 20, -52, -44, m['rock_red']), (-46, 46, 0, 17, 44, 52, m['rock_red']),
        (-54, -44, 0, 22, -56, 56, m['rock_dark']), (44, 54, 0, 23, -56, 56, m['rock_dark']),
        (-54, 54, 0, 24, -60, -50, m['rock_dark']), (-54, 54, 0, 22, 50, 60, m['rock_dark']),
        (-40, -34, 0, 9, -46, -36, m['rock_top']), (34, 40, 0, 10, -46, -34, m['rock_top']),
        (-40, -34, 0, 8, 28, 46, m['rock_top']), (34, 40, 0, 9, 26, 46, m['rock_top']),
    ]:
        add_box(x1, x2, y1, y2, z1, z2, mt, bevel=0.35, no_shadow=True)
    for cx, cz, w, d, h in [(-42, -12, 6, 18, 13), (42, 8, 6, 20, 14), (-18, -48, 22, 6, 15), (20, 48, 20, 6, 13)]:
        add_box(cx - w * 0.5, cx + w * 0.5, 0, h, cz - d * 0.5, cz + d * 0.5, m['rock_top'], bevel=0.45, no_shadow=True)

    # Underground tunnel & ramps
    add_box(-4.6, -4.0, 0, 3.0, -29, 16, m['conc_dark'], no_shadow=True)
    add_box(4.0, 4.6, 0, 3.0, -29, 16, m['conc_dark'], no_shadow=True)
    add_box(-4.6, -4.0, 0, 4.2, 16, 26, m['conc_dark'], no_shadow=True)
    add_box(4.0, 4.6, 0, 4.2, 16, 26, m['conc_dark'], no_shadow=True)
    add_box(-4.6, 4.6, 2.7, 3.0, -22, 16, m['conc'])
    add_box(-4.6, 4.6, 2.7, 4.2, 16, 18, m['conc'])
    for z in range(-18, 15, 8):
        add_box(-1.2, 1.2, 2.63, 2.7, z - 0.14, z + 0.14, m['lamp_glow'], no_shadow=True)
    add_ramp(-4.0, 4.0, -29.0, -22.0, 0, 3.0, 'z', -1, m['conc_dark'])
    add_ramp(-4.0, 4.0, 18.0, 26.0, 0, 4.2, 'z', 1, m['conc_dark'])

    # Courtyard slabs + Double Helipads + cover crates
    for x1, x2, z1, z2 in [(-38, 38, -44, -29), (-38, -4.6, -29, 16), (4.6, 38, -29, 16), (-38, -22, 16, 44), (22, 38, 16, 44), (-22, 22, 40, 44)]:
        add_box(x1, x2, 0, 3.0, z1, z2, m['conc'], no_shadow=True)
    helipad(-9, 0); helipad(9, 0)
    add_box(-2.6, 2.6, 3.0, 4.1, -4.9, -4.3, m['conc_dark'], bevel=0.05)
    add_box(-2.6, 2.6, 3.0, 4.1, 4.3, 4.9, m['conc_dark'], bevel=0.05)
    add_box(-2.6, 2.6, 4.02, 4.13, -4.94, -4.26, m['hazard'], no_shadow=True)
    add_box(-2.6, 2.6, 4.02, 4.13, 4.26, 4.94, m['hazard'], no_shadow=True)
    add_crate(-1.3, 3.0, -0.5, 1.35, 1.35, 1.35, m['mil_crate'], m)
    add_crate(1.3, 3.0, 0.5, 1.35, 1.35, 1.35, m['mil_crate'], m)
    add_crate(0.0, 4.35, 0.0, 1.15, 1.15, 1.15, m['crate'], m)

    # South Fortified Satellite Bunker (Y=4.2, Roof Y=8.0)
    for x1, x2, z1, z2 in [(-22, -4.6, 16, 40), (4.6, 22, 16, 40), (-4.6, 4.6, 26, 40)]:
        add_box(x1, x2, 0, 4.2, z1, z2, m['conc_light'], no_shadow=True)
    add_ramp(-6.0, 6.0, 11.0, 16.0, 3.0, 4.2, 'z', 1, m['conc'])
    add_ramp(-22.0, -16.0, 11.0, 16.0, 3.0, 4.2, 'z', 1, m['conc'])
    add_ramp(16.0, 22.0, 11.0, 16.0, 3.0, 4.2, 'z', 1, m['conc'])
    for bx1, bx2, bz1, bz2 in [(-16, -11, 16, 16.6), (11, 16, 16, 16.6), (-22, -21.4, 16, 22), (21.4, 22, 16, 22)]:
        add_box(bx1, bx2, 4.2, 5.3, bz1, bz2, m['conc_dark'], bevel=0.05)
    for gunx in (-13.5, 13.5):
        add_cyl(gunx, 4.85, 17.6, 0.22, 0.36, 1.3, 6, m['iron'])
        add_box(gunx - 0.14, gunx + 0.14, 5.28, 5.56, 15.8, 18.0, m['iron'], rot_x=0.08)
    _emit_wall('x', 20.0, 20.7, -11, 11, 4.2, 8.0, m['conc_dark'], [(0, 6.4, 4.2, 7.2), (-8.2, 2.8, 4.2, 6.8), (8.2, 2.8, 4.2, 6.8), (-5.35, 1.7, 5.4, 6.5), (5.35, 1.7, 5.4, 6.5)])
    add_box(-3.4, 3.4, 7.2, 7.52, 19.86, 20.12, m['hazard'], no_shadow=True)
    add_box(-4.4, -3.25, 4.2, 7.15, 20.7, 21.1, m['metal_deck'], no_shadow=True)
    add_box(3.25, 4.4, 4.2, 7.15, 20.7, 21.1, m['metal_deck'], no_shadow=True)
    _emit_wall('z', -11.0, -10.3, 20.7, 37.3, 4.2, 8.0, m['conc_dark'], [(22.8, 2.6, 4.2, 6.8)])
    _emit_wall('z', 10.3, 11.0, 20.7, 37.3, 4.2, 8.0, m['conc_dark'], [(22.8, 2.6, 4.2, 6.8)])
    add_box(-11, 11, 4.2, 8.0, 37.3, 38.0, m['conc_dark'])
    add_box(-11.3, 11.3, 7.7, 8.0, 19.8, 38.2, m['conc'])
    # Nuke console & CRTs
    add_box(-1.4, 1.4, 4.2, 5.2, 35.1, 36.8, m['dark_metal'], bevel=0.05)
    add_cyl(0, 5.38, 35.8, 0.34, 0.42, 0.36, 8, m['nuke_red'], no_shadow=True)
    add_cyl(0, 6.45, 36.35, 0.08, 0.08, 2.2, 6, m['iron'])
    for bx in (-6.4, 3.4):
        add_box(bx, bx + 3.0, 4.2, 5.25, 35.4, 36.9, m['dark_metal'])
        add_box(bx + 0.25, bx + 1.35, 5.25, 5.85, 35.6, 36.4, m['screen_green'], no_shadow=True)
        add_box(bx + 1.65, bx + 2.75, 5.25, 5.85, 35.6, 36.4, m['screen_amber'], no_shadow=True)
    # Roof ramps + guardrails + Satellite Dish
    add_ramp(-16.0, -12.0, 24.0, 36.0, 4.2, 8.0, 'z', -1, m['metal_deck'])
    add_ramp(12.0, 16.0, 24.0, 36.0, 4.2, 8.0, 'z', -1, m['metal_deck'])
    add_box(-16.0, -11.3, 7.7, 8.0, 20.0, 24.0, m['metal_deck'])
    add_box(11.3, 16.0, 7.7, 8.0, 20.0, 24.0, m['metal_deck'])
    rail('x', 20.0, -11, 11, 8.0); rail('x', 38.0, -11, 11, 8.0)
    rail('z', -11.1, 24.2, 38.0, 8.0); rail('z', 11.1, 24.2, 38.0, 8.0)
    add_box(5.8, 8.2, 8.0, 8.5, 31.8, 34.2, m['conc_dark'])
    add_cyl(7.0, 9.6, 33.0, 0.35, 0.5, 2.2, 8, m['iron'])
    add_cyl(7.0, 11.3, 32.5, 2.5, 0.55, 0.85, 10, m['dish_white'], rot_x=-0.68)
    add_cyl(7.0, 12.1, 31.7, 0.08, 0.12, 1.8, 6, m['iron'])
    add_cyl(7.0, 12.85, 31.2, 0.16, 0.16, 0.25, 6, m['nuke_red'], no_shadow=True)
    add_cyl(-7.6, 10.6, 34.0, 0.12, 0.24, 5.2, 6, m['iron'])
    add_cone(-7.6, 13.4, 34.0, 0.3, 0.6, 6, m['nuke_red'], no_shadow=True)

    # North Warehouse, 2F Offices, Balconies & 3F Sniper Tower
    _emit_wall('x', -16.6, -16.0, -22, 22, 3.0, 6.8, m['conc'], [(-14, 5.0, 3.0, 6.1), (0, 7.4, 3.0, 6.0), (14, 5.0, 3.0, 6.1)])
    add_box(-3.9, 3.9, 6.0, 6.32, -16.04, -15.86, m['hazard'], no_shadow=True)
    add_box(-34, 34, 3.0, 10.4, -40.0, -39.4, m['conc_dark'])
    add_box(-34.0, -33.4, 3.0, 10.2, -39.4, 14.0, m['conc_dark'])
    add_box(33.4, 34.0, 3.0, 10.2, -39.4, 14.0, m['conc_dark'])
    _emit_wall('x', 13.4, 14.0, -33.4, -22.0, 3.0, 6.8, m['conc'], [(-28, 3.8, 3.0, 6.1)])
    _emit_wall('x', 13.4, 14.0, 22.0, 33.4, 3.0, 6.8, m['conc'], [(28, 3.8, 3.0, 6.1)])
    wing_w = [(8, 3.8, 3.0, 6.0), (-2, 3.6, 4.1, 5.6), (-9, 3.6, 4.1, 5.6)]
    _emit_wall('z', -22.6, -22.0, -16.0, 13.4, 3.0, 6.8, m['conc'], wing_w)
    _emit_wall('z', 22.0, 22.6, -16.0, 13.4, 3.0, 6.8, m['conc'], wing_w)
    add_box(-22, 22, 6.5, 6.8, -39.4, -16.0, m['conc_light'])
    _emit_wall('x', -16.6, -16.0, -22, 22, 6.8, 10.4, m['conc'], [(-11, 6.8, 7.9, 9.6), (0, 7.8, 7.85, 9.65), (11, 6.8, 7.9, 9.6)])
    add_box(-22.2, 7.8, 10.1, 10.45, -39.4, -16.0, m['conc_dark'], no_shadow=True)
    add_box(7.8, 14.0, 10.1, 10.45, -24.0, -16.0, m['conc_dark'], no_shadow=True)
    add_box(7.8, 14.0, 10.1, 10.45, -39.4, -32.0, m['conc_dark'], no_shadow=True)
    for x1, x2, z1, z2 in [(-33.4, -22, -39.4, -10), (-33.4, -32, -10, 2), (-26, -22, -10, 2), (-33.4, -22, 2, 10),
                           (22, 33.4, -39.4, -10), (32, 33.4, -10, 2), (22, 26, -10, 2), (22, 33.4, 2, 10)]:
        add_box(x1, x2, 6.5, 6.8, z1, z2, m['conc_light'])
    add_ramp(-32.0, -26.0, -10.0, 2.0, 3.0, 6.8, 'z', -1, m['metal_deck'])
    add_ramp(26.0, 32.0, -10.0, 2.0, 3.0, 6.8, 'z', -1, m['metal_deck'])
    add_box(-22, -20, 6.5, 6.8, -16, 10, m['metal_deck']); add_box(20, 22, 6.5, 6.8, -16, 10, m['metal_deck'])
    add_box(-20.4, -20, 6.8, 7.65, -16, 10, m['conc_dark']); add_box(20, 20.4, 6.8, 7.65, -16, 10, m['conc_dark'])
    rail('x', 10.0, -33.4, -20.0, 6.8); rail('x', 10.0, 20.0, 33.4, 6.8)
    add_box(14, 30, 9.9, 10.2, -36, -22, m['metal_deck'])
    add_ramp(8, 14, -32, -24, 6.8, 10.2, 'x', 1, m['metal_deck'])
    for bx1, bx2, bz1, bz2 in [(14, 30, -22.5, -22), (29.5, 30, -36, -22.5), (14, 14.5, -36, -32), (14, 14.5, -24, -22.5)]:
        add_box(bx1, bx2, 10.2, 11.15, bz1, bz2, m['conc_dark'])
    add_cyl(27.8, 13.0, -34.0, 0.1, 0.2, 5.6, 6, m['iron'])
    add_cone(27.8, 16.0, -34.0, 0.28, 0.55, 6, m['nuke_red'], no_shadow=True)
    add_crate(24.5, 10.2, -26.5, 1.35, 1.35, 1.35, m['mil_crate'], m)
    add_crate(-17.5, 3.0, -24.5, 1.45, 1.45, 1.45, m['mil_crate'], m)
    add_crate(17.5, 3.0, -24.5, 1.45, 1.45, 1.45, m['mil_crate'], m)

    join_by_material()
    prev = render_preview(os.path.join(SCRATCH, 'crossfire_preview.png'), (42.0, 34.0, 42.0), (0.0, 4.0, -2.0), res=(640, 400), textured=True)
    return {'crossfire': export_glb(os.path.join(OUT_DIR, 'crossfire.glb'), with_textures=True), 'preview': prev}

def build_city():
    clear_scene()
    m = get_palette_mats(textured=True)
    def ruin(x1, x2, z1, z2, wmat, floors=1, stair=None, roof='half', ops=None):
        ops = ops or {}
        h1 = 3.8
        add_box(x1, x2, 0, 0.04, z1, z2, m['sidewalk'], no_shadow=True)
        _emit_wall('x', z1, z1 + 0.55, x1, x2, 0, h1, wmat, ops.get('n1'))
        _emit_wall('x', z2 - 0.55, z2, x1, x2, 0, h1, wmat, ops.get('s1'))
        _emit_wall('z', x1, x1 + 0.55, z1 + 0.55, z2 - 0.55, 0, h1, wmat, ops.get('w1'))
        _emit_wall('z', x2 - 0.55, x2, z1 + 0.55, z2 - 0.55, 0, h1, wmat, ops.get('e1'))
        # Arched doorways on ground floor openings
        for op in (ops.get('n1') or []) + (ops.get('s1') or []):
            if op[2] == 0:
                zf = z1 if op in (ops.get('n1') or []) else z2 - 0.55
                add_arch_spandrel('x', zf, zf + 0.55, op[0], op[1] * 0.5, op[3] - 0.7, op[3], m['trim'], segs=5)
        if floors >= 2:
            # 2F slab with stair cutout
            sx1, sx2 = (x1 + 0.6, x1 + 4.4) if stair == 'w' else (x2 - 4.4, x2 - 0.6)
            if stair == 'w':
                add_box(sx2, x2, 3.55, 3.8, z1, z2, m['conc_dark'])
                add_box(x1, sx2, 3.55, 3.8, z1, z1 + 6.0, m['conc_dark'])
                add_ramp(sx1, sx2, z1 + 6.0, z2 - 2.0, 0, 3.8, 'z', -1, m['timber'])
            else:
                add_box(x1, sx1, 3.55, 3.8, z1, z2, m['conc_dark'])
                add_box(sx1, x2, 3.55, 3.8, z1, z1 + 6.0, m['conc_dark'])
                add_ramp(sx1, sx2, z1 + 6.0, z2 - 2.0, 0, 3.8, 'z', -1, m['timber'])
            h2 = 7.4
            _emit_wall('x', z1, z1 + 0.55, x1, x2, h1, h2, wmat, ops.get('n2'))
            _emit_wall('x', z2 - 0.55, z2, x1, x2, h1, h2, wmat, ops.get('s2'))
            _emit_wall('z', x1, x1 + 0.55, z1 + 0.55, z2 - 0.55, h1, h2, wmat, ops.get('w2'))
            _emit_wall('z', x2 - 0.55, x2, z1 + 0.55, z2 - 0.55, h1, h2, wmat, ops.get('e2'))
            add_box(x1 - 0.14, x2 + 0.14, h2, h2 + 0.28, z1 - 0.14, z2 + 0.14, m['trim'], bevel=0.05, no_shadow=True)
        else:
            if roof == 'half':
                add_box(x1, (x1 + x2) * 0.5, h1, h1 + 0.35, z1, z2, m['conc_dark'], bevel=0.04)
            elif roof == 'side':
                add_box((x1 + x2) * 0.5, x2, h1, h1 + 0.35, z1, z2, m['conc_dark'], bevel=0.04)
            else:
                add_box(x1, x2, h1, h1 + 0.35, z1, z2, m['conc_dark'], bevel=0.04)
            add_box(x1 - 0.12, x2 + 0.12, h1 - 0.08, h1 + 0.18, z1 - 0.12, z2 + 0.12, m['trim'], no_shadow=True)

    # Island base, beaches & ocean
    add_box(-160, 160, -6.2, -5.0, -160, 160, m['ocean'], no_shadow=True)
    add_box(-56, 56, -5.1, -4.85, -60, 60, m['foam'], no_shadow=True)
    add_box(-52, 52, -5.2, -0.3, -56, 56, m['cliff'], no_shadow=True)
    add_box(-50, 50, -0.3, 0.0, -54, 54, m['ground_city'], no_shadow=True)
    add_box(-10, 10, 0.01, 0.04, -40, 39, m['asphalt'], no_shadow=True)
    for z in range(-36, 36, 6):
        add_box(-0.18, 0.18, 0.042, 0.055, z, z + 2.8, m['lane_yellow'], no_shadow=True)
    # South elevated terrace + North harbor arch
    add_box(-14, 14, 0, 1.4, 39, 50, m['sidewalk'], no_shadow=True)
    add_ramp(-4.2, 4.2, 34.5, 39.0, 0, 1.4, 'z', 1, m['sidewalk'])
    add_ramp(-14.0, -8.5, 34.8, 39.0, 0, 1.4, 'z', 1, m['sidewalk'])
    add_ramp(8.5, 14.0, 34.8, 39.0, 0, 1.4, 'z', 1, m['sidewalk'])
    add_box(-12.5, 12.5, 4.4, 5.7, -40.5, -38.5, m['conc'], bevel=0.08)
    add_box(-12.5, -10.8, 0, 4.4, -40.5, -38.5, m['brick'])
    add_box(10.8, 12.5, 0, 4.4, -40.5, -38.5, m['brick'])
    add_arch_spandrel('x', -40.5, -38.5, 0.0, 10.8, 2.8, 4.5, m['trim'], segs=8)
    # 7 Enterable ruined buildings (exact City coordinates)
    ruin(-34, -16, -18, 2, m['plaster'], 2, 'w', ops={'n1': [(-25, 3.4, 0, 3.0)], 's1': [(-23, 3.4, 0, 3.0)], 'e1': [(-8, 3.6, 0, 3.0), (-14, 2.6, 1.05, 2.55), (-2, 2.6, 1.05, 2.55)], 'w1': [(-14, 2.6, 1.05, 2.55)], 'e2': [(-12, 3.0, 4.85, 6.45), (-5, 3.0, 4.85, 6.45)], 'n2': [(-24, 3.4, 4.85, 6.45)], 's2': [(-23, 3.4, 4.85, 6.45)]})
    ruin(16, 34, -18, 2, m['terracotta'], 2, 'e', ops={'n1': [(25, 3.4, 0, 3.0)], 's1': [(23, 3.4, 0, 3.0)], 'w1': [(-8, 3.6, 0, 3.0), (-14, 2.6, 1.05, 2.55), (-2, 2.6, 1.05, 2.55)], 'e1': [(-14, 2.6, 1.05, 2.55)], 'w2': [(-12, 3.0, 4.85, 6.45), (-5, 3.0, 4.85, 6.45)], 'n2': [(24, 3.4, 4.85, 6.45)], 's2': [(23, 3.4, 4.85, 6.45)]})
    ruin(-9.5, 9.5, -11, -3, m['conc'], 1, roof='arch', ops={'n1': [(0, 4.6, 0, 3.2)], 's1': [(0, 4.6, 0, 3.2)], 'w1': [(-7, 3.6, 0, 3.0)], 'e1': [(-7, 3.6, 0, 3.0)]})
    ruin(-38, -18, 13, 29, m['slate_wall'], 1, roof='half', ops={'e1': [(21, 4.6, 0, 3.1)], 'w1': [(20, 3.2, 0, 3.0)], 'n1': [(-28, 3.4, 0, 3.0)], 's1': [(-28, 3.2, 0, 3.0)]})
    ruin(18, 38, 13, 29, m['plaster'], 1, roof='side', ops={'w1': [(21, 4.6, 0, 3.1)], 'e1': [(20, 3.2, 0, 3.0)], 'n1': [(28, 3.4, 0, 3.0)], 's1': [(28, 3.2, 0, 3.0)]})
    ruin(-46, -32, -39, -26, m['terracotta'], 1, roof='half', ops={'e1': [(-32.5, 3.4, 0, 3.0)], 'n1': [(-39, 3.0, 0, 3.0)], 's1': [(-39, 3.2, 0, 3.0)]})
    ruin(32, 46, -39, -26, m['slate_wall'], 1, roof='side', ops={'w1': [(-32.5, 3.4, 0, 3.0)], 'n1': [(39, 3.0, 0, 3.0)], 's1': [(39, 3.2, 0, 3.0)]})
    # Props: sculpted cars, ribbed containers, crates & coastal palms
    add_sculpted_car(-5.0, 0.0, 14.0, True, m['car_slate'], m)
    add_sculpted_car(5.5, 0.0, -24.0, True, m['car_red'], m)
    add_box(-16.0, -10.5, 0.0, 2.7, 22.0, 24.6, m['red_cont'], bevel=0.06)
    add_box(10.5, 16.0, 0.0, 2.7, -26.0, -23.4, m['blue_steel'], bevel=0.06)
    add_crate(-10.5, 1.4, 43.0, 1.45, 1.45, 1.45, m['crate'], m)
    add_crate(10.5, 1.4, 43.0, 1.45, 1.45, 1.45, m['mil_crate'], m)
    add_crate(-11.0, 0.0, -45.0, 1.45, 1.45, 1.45, m['mil_crate'], m)
    add_crate(11.0, 0.0, -45.0, 1.45, 1.45, 1.45, m['crate'], m)
    for px, pz in [(-44, 44), (44, 44), (-46, -48), (46, -48)]:
        add_palm_tree(px, 0.0, pz, 6.2, m)

    join_by_material()
    prev = render_preview(os.path.join(SCRATCH, 'city_preview.png'), (46.0, 32.0, 52.0), (0.0, 3.0, -4.0), res=(640, 400), textured=True)
    return {'city': export_glb(os.path.join(OUT_DIR, 'city.glb'), with_textures=True), 'preview': prev}

def build_medieval():
    clear_scene()
    m = get_palette_mats(textured=True)
    def brazier(x, z, y0=0.0):
        add_box(x - 0.44, x + 0.44, y0, y0 + 1.25, z - 0.44, z + 0.44, m['wall_stone'], bevel=0.04)
        add_box(x - 0.56, x + 0.56, y0 + 1.25, y0 + 1.5, z - 0.56, z + 0.56, m['wall_cap'], bevel=0.04, no_shadow=True)
        add_cyl(x, y0 + 1.62, z, 0.42, 0.26, 0.24, 6, m['iron'], no_shadow=True)
        add_cone(x, y0 + 2.0, z, 0.25, 0.62, 5, m['flame'], no_shadow=True)
    def barricade(x1, x2, z1, z2):
        min_x, max_x = min(x1, x2), max(x1, x2)
        cz = (z1 + z2) * 0.5
        w = max_x - min_x
        n = max(2, round(w / 1.3) + 1)
        for i in range(n):
            px = min_x + 0.2 + (i / (n - 1)) * (w - 0.4)
            add_cyl(px, 0.84, cz, 0.14, 0.17, 1.68, 6, m['wood_dark'])
            add_cone(px, 1.88, cz, 0.15, 0.36, 6, m['wood_dark'], no_shadow=True)
        for py in (0.35, 0.85, 1.35):
            add_box(min_x + 0.04, max_x - 0.04, py - 0.16, py + 0.16, cz - 0.24, cz + 0.24, m['wood_med'], no_shadow=True)

    # Ocean, foam, cliffs & grass islands (Central dynamic bridge omitted so Crumbling Bridge mode works!)
    add_box(-95, 95, -5.8, -4.5, -95, 95, m['ocean'], no_shadow=True)
    add_box(-30, 30, -4.52, -4.4, -41.5, 41.5, m['foam'], no_shadow=True)
    for s in (-1, 1):
        add_box(-24, 24, -5.0, -0.35, 9 * s, 36 * s, m['cliff'], no_shadow=True)
        add_box(-24, 24, -0.35, 0.0, 9 * s, 36 * s, m['grass'], no_shadow=True)
        add_box(-25.8, 25.8, -4.45, -3.45, 36 * s, 38.4 * s, m['sand'], no_shadow=True)
        add_box(-25.8, -24, -4.45, -3.3, 9 * s, 36 * s, m['sand'], no_shadow=True)
        add_box(24, 25.8, -4.45, -3.3, 9 * s, 36 * s, m['sand'], no_shadow=True)
        add_box(-2.6, 2.6, -0.02, 0.02, 9 * s, 26 * s, m['stone_tile'], no_shadow=True)
        add_box(-21, 21, -0.02, 0.015, 14.5 * s, 17.2 * s, m['stone_tile'], no_shadow=True)
        for xs in (-1, 1):
            add_box(14.5 * xs, 19.2 * xs, -0.02, 0.015, 9 * s, 14.5 * s, m['stone_tile'], no_shadow=True)
    # Bridge piers (static decorative piers underneath dynamic bridge)
    for pz in (-6.8, 0, 6.8):
        add_box(-2.3, 2.3, -5.5, -0.8, pz - 0.6, pz + 0.6, m['cliff'], no_shadow=True)
    # Braziers & timber side walkways
    for s in (-1, 1):
        for xs in (-1, 1):
            brazier(3.5 * xs, 9.9 * s)
    for xs in (-1, 1):
        add_box(12.5 * xs, 20.5 * xs, -0.55, 0.0, -9, 9, m['wood_med'], no_shadow=True)
        for pz in (-6.8, 0, 6.8):
            for px in (13.1, 19.9):
                add_cyl(px * xs, -3.0, pz, 0.34, 0.42, 5.2, 6, m['wood_dark'], no_shadow=True)
        for s in (-1, 1):
            add_box(12.5 * xs, 12.95 * xs, 0, 0.9, 5.2 * s, 9 * s, m['wood_dark'], no_shadow=True)
        barricade(16.5 * xs, 20.5 * xs, -5.2, -4.2)
        barricade(12.8 * xs, 16.0 * xs, -0.5, 0.5)
        barricade(16.5 * xs, 20.5 * xs, 4.2, 5.2)
    # Twin Castles (Blue North / Red South)
    for s, t_mat in [(-1, m['blue_team']), (1, m['red_team'])]:
        add_box(-11, 11, 0, 3.4, 26 * s, 35 * s, m['wall_stone'], bevel=0.08)
        add_box(-11.18, 11.18, 3.16, 3.38, 25.9 * s, 35.14 * s, m['wall_cap'], no_shadow=True)
        add_box(-11, 11, 3.4, 4.35, 26 * s, 26.6 * s, m['wall_stone'], bevel=0.04)
        add_box(-11, 11, 3.4, 4.4, 34.4 * s, 35.0 * s, m['wall_stone'], bevel=0.04)
        for mx in (-9.4, -6.2, -3.0, 3.0, 6.2, 9.4):
            add_box(mx - 0.82, mx + 0.82, 4.35, 5.15, 25.9 * s, 26.7 * s, m['wall_cap'], bevel=0.05)
        # Gatehouse & iron portcullis arch
        add_box(-2.2, 2.2, 3.4, 4.95, 25.4 * s, 28.0 * s, m['wall_stone'], bevel=0.05)
        add_box(-3.6, 3.6, 4.55, 4.92, 25.3 * s, 26.3 * s, m['roof_dark'], bevel=0.05, no_shadow=True)
        add_box(-2.2, 2.2, 0, 3.6, 25.88 * s, 26.0 * s, m['iron'], no_shadow=True)
        add_arch_spandrel('x', 25.35 * s, 25.85 * s, 0.0, 2.2, 2.4, 3.6, m['wall_cap'], segs=6)
        add_box(-1.3, 1.3, 3.7, 4.6, 25.24 * s, 25.4 * s, t_mat, no_shadow=True)
        # Keep tower + spire
        add_box(-6.5, 6.5, 3.4, 7.8, 33.4 * s, 35.4 * s, m['wall_stone'], bevel=0.08)
        add_box(-6.7, 6.7, 7.75, 8.35, 33.25 * s, 35.55 * s, m['wall_cap'], no_shadow=True)
        for mx in (-5.2, -2.6, 0, 2.6, 5.2):
            add_box(mx - 0.65, mx + 0.65, 8.35, 9.05, 33.25 * s, 33.85 * s, m['wall_cap'], bevel=0.04, no_shadow=True)
        add_box(-2.5, 2.5, 7.8, 10.4, 33.6 * s, 35.5 * s, m['wall_stone'])
        add_cone(0, 12.0, 34.55 * s, 3.15, 3.4, 4, t_mat, no_shadow=True)
        for xs in (-1, 1):
            brazier(4.0 * xs, 25.1 * s)
            add_box(11 * xs, 15 * xs, 0, 3.4, 26 * s, 32 * s, m['wall_stone'], bevel=0.06)
            add_box(14.5 * xs, 15 * xs, 3.4, 4.35, 26 * s, 32 * s, m['wall_stone'])
            add_box(11 * xs, 14.5 * xs, 3.4, 4.35, 31.5 * s, 32 * s, m['wall_stone'])
            add_ramp(11 * xs, 15 * xs, 17 * s, 26 * s, 0, 3.4, 'z', s, m['stone_tile'], steps=10)
            tx, tz = 11.2 * xs, 33.8 * s
            add_cyl(tx, 4.6, tz, 2.15, 2.38, 9.2, 8, m['wall_stone'])
            add_cyl(tx, 9.4, tz, 2.58, 2.2, 0.85, 8, m['wall_cap'], no_shadow=True)
            add_cyl(tx, 9.85, tz, 2.68, 2.68, 0.25, 8, m['roof_dark'], no_shadow=True)
            add_cone(tx, 11.75, tz, 2.9, 4.3, 8, t_mat, no_shadow=True)
            add_cyl(tx, 14.25, tz, 0.08, 0.14, 1.1, 6, m['gold'], no_shadow=True)
    # Layered pines, sea stacks & stylized clouds
    for x, z, k in [(-21.8, -33.5, 1.18), (21.8, -33.5, 1.1), (-21.8, 33.5, 1.15), (21.8, 33.5, 1.2),
                    (-21.8, -13.5, 0.96), (21.8, -13.5, 1.02), (-21.8, 13.5, 1.04), (21.8, 13.5, 0.95)]:
        add_pine_tree(x, 0.0, z, k, m)
    for sx, sz, r, h in [(-52, -26, 4.8, 12), (54, -22, 5.4, 15), (-48, 38, 4.2, 10), (52, 36, 5, 13), (-18, -62, 5.8, 14), (24, -60, 4.4, 11)]:
        add_cyl(sx, -5.2 + h * 0.5, sz, r * 0.52, r, h, 7, m['cliff'], no_shadow=True)
        add_cone(sx, -5.2 + h + 0.9, sz, r * 0.55, 2, 7, m['grass_dark'], no_shadow=True)
    for cx, cy, cz, sx, sz in [(-32, 30, -38, 9, 5), (30, 33, -28, 10, 5), (-38, 32, 20, 8, 4.5), (36, 29, 30, 9, 4.5)]:
        add_box(cx - sx * 0.5, cx + sx * 0.5, cy, cy + 1.5, cz - sz * 0.5, cz + sz * 0.5, m['cloud'], bevel=0.35, no_shadow=True)

    join_by_material()
    prev = render_preview(os.path.join(SCRATCH, 'medieval_preview.png'), (20.0, 12.0, 12.0), (0.0, 3.8, -28.0), res=(640, 400), textured=True)
    return {'medieval': export_glb(os.path.join(OUT_DIR, 'medieval.glb'), with_textures=True), 'preview': prev}

result = {'crossfire': build_crossfire(), 'city': build_city(), 'medieval': build_medieval()}
