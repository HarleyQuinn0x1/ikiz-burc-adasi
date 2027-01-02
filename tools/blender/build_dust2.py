import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from b_common import (
    clear_scene, get_palette_mats, add_box, add_ramp, add_cyl, add_cone,
    add_arch_spandrel, add_crate, add_barrel, add_sculpted_car, add_palm_tree,
    add_wire, join_by_material, export_glb, render_preview,
)

OUT = r'c:\Users\Ömer\Desktop\AI\medieval-fps\client\public\maps\dust2.glb'
SCRATCH = r'C:\Users\Ömer\.gemini\antigravity\brain\1ba08e3a-4ce4-4cc0-84b0-2b78a23d7a35\scratch'

CELL = 6.0
X0 = -51.0
Z0 = -48.0
gx = lambda c: X0 + c * CELL
gz = lambda r: Z0 + r * CELL

def main():
    clear_scene()
    m = get_palette_mats(textured=True)

    def gb(c1, c2, y1, y2, r1, r2, mat, **kw):
        return add_box(gx(c1), gx(c2), y1, y2, gz(r1), gz(r2), mat, **kw)

    def gf(c1, c2, r1, r2, y_top, mat=None, y_bot=-2.0):
        return gb(c1, c2, y_bot, y_top, r1, r2, mat or m['sand'], no_shadow=True)

    def gr(c1, c2, r1, r2, y_lo, y_hi, axis, direction, mat=None, skirt=True, steps=0):
        return add_ramp(gx(c1), gx(c2), gz(r1), gz(r2), y_lo, y_hi, axis, direction, mat or m['sand_tile'],
                        skirt_mat=(m['sandstone'] if skirt else None), steps=steps, no_shadow=True)

    def cornice(c1, c2, y, r1, r2):
        add_box(gx(c1) - 0.16, gx(c2) + 0.16, y, y + 0.28, gz(r1) - 0.16, gz(r2) + 0.16, m['trim'], bevel=0.05, no_shadow=True)
        add_box(gx(c1) - 0.08, gx(c2) + 0.08, y + 0.28, y + 0.44, gz(r1) - 0.08, gz(r2) + 0.08, m['white_trim'], no_shadow=True)

    def bldg(c1, c2, y1, y2, r1, r2, mat):
        gb(c1, c2, y1, y2, r1, r2, mat, bevel=0.06)
        cornice(c1, c2, y2, r1, r2)

    def win_facade(c1, c2, y_base, r_pos, s):
        span = abs(c2 - c1)
        count = max(1, min(3, int(span / 0.85)))
        for i in range(count):
            cx = gx(c1 + ((i + 0.5) / count) * (c2 - c1))
            cz = gz(r_pos)
            add_box(cx - 0.65, cx + 0.65, y_base, y_base + 1.48, cz + s * 0.01, cz + s * 0.12, m['glass'], no_shadow=True)
            add_box(cx - 0.94, cx - 0.65, y_base, y_base + 1.48, cz + s * 0.01, cz + s * 0.15, m['shutter'], bevel=0.02, no_shadow=True)
            add_box(cx + 0.65, cx + 0.94, y_base, y_base + 1.48, cz + s * 0.01, cz + s * 0.15, m['shutter'], bevel=0.02, no_shadow=True)
            add_box(cx - 1.05, cx + 1.05, y_base - 0.18, y_base, cz, cz + s * 0.30, m['trim'], bevel=0.03, no_shadow=True)
            if i == count // 2:
                add_box(cx - 1.28, cx + 1.28, y_base - 0.22, y_base - 0.04, cz, cz + s * 0.72, m['trim'], bevel=0.03, no_shadow=True)
                add_box(cx - 1.28, cx + 1.28, y_base + 0.72, y_base + 0.80, cz + s * 0.64, cz + s * 0.72, m['iron'], no_shadow=True)
                for px in (-1.18, -0.4, 0.4, 1.18):
                    add_box(cx + px - 0.035, cx + px + 0.035, y_base - 0.04, y_base + 0.72, cz + s * 0.65, cz + s * 0.71, m['iron'], no_shadow=True)

    def side_win(x_pos, s, y_base, r1, r2):
        count = max(1, min(3, int(abs(r2 - r1) / 0.88)))
        for i in range(count):
            cz = gz(r1 + ((i + 0.5) / count) * (r2 - r1))
            add_box(x_pos + s * 0.01, x_pos + s * 0.12, y_base, y_base + 1.42, cz - 0.62, cz + 0.62, m['glass'], no_shadow=True)
            add_box(x_pos + s * 0.01, x_pos + s * 0.15, y_base, y_base + 1.42, cz - 0.90, cz - 0.62, m['shutter'], bevel=0.02, no_shadow=True)
            add_box(x_pos + s * 0.01, x_pos + s * 0.15, y_base, y_base + 1.42, cz + 0.62, cz + 0.90, m['shutter'], bevel=0.02, no_shadow=True)
            add_box(x_pos, x_pos + s * 0.28, y_base - 0.18, y_base, cz - 0.96, cz + 0.96, m['trim'], bevel=0.03, no_shadow=True)

    def stencil(cx, y, cz, letter, rot_y=0.0):
        g_objs = []
        def sb(px, py, w, h):
            # Build in local coords around (cx, y, cz)
            dx = px * math.cos(rot_y)
            dz = -px * math.sin(rot_y)
            add_box(cx + dx - w * 0.5 * abs(math.cos(rot_y)) - 0.03, cx + dx + w * 0.5 * abs(math.cos(rot_y)) + 0.03,
                    y + py - h * 0.5, y + py + h * 0.5,
                    cz + dz - w * 0.5 * abs(math.sin(rot_y)) - 0.03, cz + dz + w * 0.5 * abs(math.sin(rot_y)) + 0.03,
                    m['stencil_red'], no_shadow=True)
        if letter == 'A':
            sb(-0.55, 0, 0.28, 1.9); sb(0.55, 0, 0.28, 1.9); sb(0, 0.82, 1.32, 0.28); sb(0, -0.05, 1.12, 0.24)
        else:
            sb(-0.5, 0, 0.28, 1.9); sb(0.05, 0.82, 1.08, 0.24); sb(0.05, 0, 1.08, 0.24); sb(0.05, -0.82, 1.08, 0.24)
            sb(0.52, 0.42, 0.24, 0.82); sb(0.52, -0.42, 0.24, 0.82)

    # ── T SPAWN, T PLAT, T RAMP & OUTSIDE TUNNELS (v26 zero-hole exact) ──
    gf(4.5, 10.6, 14.3, 16.4, 3.6, m['sand_tile'])
    gb(6.9, 7.3, 3.6, 4.42, 14.22, 14.42, m['trim'], bevel=0.04)
    gb(8.3, 8.6, 3.6, 4.42, 14.22, 14.42, m['trim'], bevel=0.04)
    gf(2.3, 4.5, 12.2, 16.0, 3.6, m['sand_tile'])
    gf(4.5, 5.5, 12.2, 14.3, 3.6, m['sand_tile'])
    gf(0.8, 2.3, 14.5, 16.0, 3.6, m['sand_tile'])
    gr(0.8, 2.3, 11.8, 14.5, 2.0, 3.6, 'z', 1, m['sand'])
    gf(0.8, 2.3, 9.2, 11.8, 2.0)
    gf(2.3, 4.8, 9.2, 12.2, 2.0)
    gf(2.3, 3.8, 8.0, 9.2, 2.0, m['sand_tile'])

    # ── SUICIDE, TOP MID, RIGHT SIDE MID, MID SLOPE & ARCHED MID DOORS ──
    gf(7.3, 8.3, 11.2, 14.3, 2.1)
    gf(7.3, 10.2, 9.8, 11.2, 2.1)
    gf(6.5, 7.3, 9.6, 11.1, 2.1)
    gr(7.3, 8.5, 5.8, 9.8, 0.3, 2.1, 'z', 1, m['sand'])
    gf(7.3, 8.5, 5.3, 5.8, 0.3, m['sand_tile'])
    gr(7.3, 8.5, 4.8, 5.3, 0.0, 0.3, 'z', 1, m['sand'])
    add_box(-7.2, -6.3, 0.3, 8.8, -15.3, -14.1, m['sandstone'], bevel=0.05)
    add_box(-0.9, 0.0, 0.3, 8.8, -15.3, -14.1, m['sandstone'], bevel=0.05)
    add_box(-7.2, 0.0, 4.5, 8.8, -15.3, -14.1, m['sandstone'], bevel=0.05)
    cornice(7.3, 8.5, 8.8, 5.45, 5.65)
    # Offset double timber Mid Doors w/ iron straps (exact 1.00m sniper crack at x=-3.8)
    for lx1, lx2, lz1, lz2 in [(-6.3, -4.3, -14.6, -14.2), (-3.3, -0.9, -16.1, -15.7)]:
        add_box(lx1, lx2, 0.3, 4.5, lz1, lz2, m['timber'], bevel=0.03)
        for ry in (0.95, 2.35, 3.75):
            add_box(lx1 - 0.02, lx2 + 0.02, ry - 0.07, ry + 0.07, lz1 - 0.04, lz2 + 0.04, m['iron'], no_shadow=True)
    # Mid West wall + Real semicircular Lower Tunnels archway
    gb(7.2, 7.35, 0.3, 8.6, 6.9, 9.6, m['sandstone'])
    gb(7.2, 7.35, 4.2, 8.6, 6.0, 6.9, m['sandstone'])
    gb(7.2, 7.35, 0.0, 8.6, 5.65, 6.0, m['sandstone'])
    add_arch_spandrel('z', gx(7.2), gx(7.35), gz(6.45), 2.7, 2.6, 4.25, m['trim'], segs=6)

    # ── UPPER & LOWER B TUNNELS (Vaulted arches + glow strips) ──
    gf(1.0, 5.5, 6.8, 8.0, 2.0, m['sand_tile'])
    gf(1.3, 2.5, 4.6, 6.8, 2.0, m['sand_tile'])
    gr(1.3, 2.5, 4.2, 4.6, 1.6, 2.0, 'z', 1, m['sand_tile'])
    gb(2.55, 3.05, 2.0, 5.4, 7.15, 7.65, m['sandstone'], bevel=0.08)
    gr(4.6, 5.5, 6.0, 6.8, 1.35, 2.0, 'z', 1, m['sand_tile'], steps=5)
    gr(5.5, 7.3, 6.0, 6.9, 0.65, 1.35, 'x', -1, m['sand_tile'])
    gb(0.8, 1.0, 2.0, 5.8, 6.8, 8.0, m['sandstone'])
    gb(2.5, 4.65, 2.0, 5.8, 6.65, 6.82, m['sandstone'])
    gb(0.8, 5.55, 5.4, 5.9, 6.8, 8.05, m['trim'])
    gb(1.2, 2.72, 5.4, 5.9, 4.6, 6.85, m['trim'])
    gb(2.3, 3.8, 5.4, 5.9, 8.0, 9.2, m['trim'])
    gb(4.55, 7.3, 4.6, 5.2, 5.95, 6.95, m['trim'])
    add_arch_spandrel('x', gz(8.0), gz(9.2), gx(3.05), 4.5, 3.6, 5.8, m['trim'], segs=7)
    add_arch_spandrel('x', gz(4.55), gz(4.78), gx(1.9), 3.6, 3.4, 5.45, m['trim'], segs=6)
    for cx in (1.8, 3.3, 4.8):
        add_box(gx(cx) - 0.36, gx(cx) + 0.36, 5.05, 5.4, gz(6.85), gz(7.95), m['sandstone'], bevel=0.05, no_shadow=True)
        add_box(gx(cx) + 1.8, gx(cx) + 2.9, 5.26, 5.4, gz(7.32), gz(7.48), m['lamp_glow'], no_shadow=True)
    add_box(gx(6.1), gx(6.6), 4.46, 4.6, gz(6.36), gz(6.54), m['lamp_glow'], no_shadow=True)

    # ── BOMBSITE B, B PLAT, BACK PLAT, B WINDOW & B DOORS (v26 zero-hole exact) ──
    gf(0.8, 1.3, 4.2, 4.6, 1.6); gf(0.8, 1.9, 3.4, 4.2, 1.6); gf(1.9, 2.7, 2.8, 4.2, 1.6)
    gf(2.5, 4.5, 4.2, 4.6, 1.6); gf(2.2, 4.5, 0.3, 1.5, 1.6); gf(2.7, 4.5, 1.5, 4.2, 1.6)
    gf(4.45, 4.65, 0.3, 4.6, 1.6, m['sand_tile']); gf(2.5, 3.6, 4.6, 5.6, 1.6)
    gf(0.8, 2.7, 1.5, 2.8, 2.4, m['sand_tile']); gf(0.8, 2.2, 0.3, 1.5, 2.4, m['sand_tile'])
    gr(0.8, 1.9, 2.8, 3.4, 1.6, 2.4, 'z', -1, m['sand_tile'])
    gb(4.45, 4.65, 1.6, 8.2, 0.3, 1.75, m['sandstone'])
    gb(4.45, 4.65, 1.6, 2.6, 1.75, 2.35, m['sandstone'])
    gb(4.45, 4.65, 4.6, 8.2, 1.75, 2.35, m['sandstone'])
    gb(4.45, 4.65, 1.6, 8.2, 2.35, 3.35, m['sandstone'])
    gb(4.45, 4.65, 4.6, 8.2, 3.35, 4.05, m['sandstone'])
    gb(4.45, 4.65, 1.6, 8.2, 4.05, 4.6, m['sandstone'])
    add_arch_spandrel('z', gx(4.45), gx(4.65), gz(3.7), 2.1, 3.6, 4.65, m['trim'], segs=6)
    add_box(gx(4.65), gx(4.92), 1.6, 4.6, gz(3.38), gz(3.43), m['timber'], rot_y=-0.45, no_shadow=True)
    add_box(gx(4.65), gx(4.92), 1.6, 4.6, gz(3.97), gz(4.02), m['timber'], rot_y=0.45, no_shadow=True)

    # ── MID-TO-B PLAZA, CT MID, HIKO & CT SPAWN (v26 zero-hole exact) ──
    gf(4.65, 6.1, 1.5, 4.6, 1.6)
    gr(6.1, 7.1, 2.3, 4.6, 0.0, 1.6, 'x', -1, m['sand'])
    gf(7.1, 8.8, 2.3, 4.8, 0.0, m['sand_tile'])
    gf(8.5, 9.4, 4.5, 5.2, 0.0, m['sand_tile'])
    gf(8.8, 12.1, 2.3, 4.6, 0.0, m['sand_tile'])
    gf(12.1, 13.6, 3.0, 3.6, 0.0, m['sand_tile'])
    gr(12.1, 13.6, 3.6, 4.6, 0.0, 1.4, 'x', 1, m['sand_tile'])

    # ── CATWALK, A SHORT, STAIRS & OVERPASS WITH FULL WEST WALL (v26) ──
    gr(8.5, 9.3, 9.2, 10.0, 2.1, 2.4, 'z', -1, m['sand_tile'])
    gf(8.5, 9.3, 6.0, 9.2, 2.4, m['sand_tile'])
    gb(8.48, 8.58, 2.4, 3.25, 7.1, 9.3, m['trim'], bevel=0.03)
    gb(8.48, 8.58, 2.4, 3.25, 6.0, 6.35, m['trim'], bevel=0.03)
    gf(9.3, 11.2, 6.0, 6.9, 2.4, m['sand_tile'])
    gr(10.1, 11.2, 4.6, 6.0, 2.4, 3.2, 'z', -1, m['sand_tile'], steps=7)
    gb(10.1, 11.2, 2.95, 3.20, 2.2, 4.6, m['sand_tile'])
    gb(10.1, 10.35, 0.0, 2.95, 2.15, 2.35, m['sandstone'])
    gb(10.95, 11.2, 0.0, 2.95, 2.15, 2.35, m['sandstone'])
    gb(10.1, 11.2, 0.0, 2.95, 4.55, 4.75, m['sandstone'])
    gb(10.1, 11.2, -2.0, 2.35, 4.75, 6.0, m['sandstone'])
    # Full-height West wall on A Short Overpass (blocks CT Mid / B-crossing / Suicide)
    gb(9.95, 10.18, 2.95, 8.4, 2.3, 4.5, m['plaster'], bevel=0.04)
    cornice(9.95, 10.18, 8.4, 2.3, 4.5)
    gb(9.90, 9.96, 2.95, 3.32, 2.3, 4.5, m['trim'], no_shadow=True)
    # Arch spandrel at CT Spawn underpass openings (Y=2.1..2.95)
    add_arch_spandrel('z', gx(10.05), gx(10.22), gz(3.4), 6.2, 2.15, 2.96, m['trim'], segs=7)
    gb(11.08, 11.2, 3.2, 4.05, 3.9, 4.6, m['trim'], bevel=0.03)
    gf(10.1, 11.5, 1.5, 2.2, 3.2, m['sand_tile'])
    gb(11.2, 11.5, 2.95, 3.20, 2.2, 3.0, m['sand_tile'])

    # ── BOMBSITE A, A RAMP, A CROSS & A CAR ──
    gf(11.5, 14.8, 1.5, 3.0, 3.2, m['sand_tile'])
    gf(13.5, 16.0, 0.3, 1.5, 3.2, m['sand_tile'])
    gf(14.8, 16.0, 1.5, 1.8, 3.2, m['sand_tile'])
    gr(14.8, 16.0, 1.8, 3.9, 1.4, 3.2, 'z', -1, m['sand_tile'])
    gf(13.6, 14.8, 3.0, 3.9, 1.4)
    gf(13.6, 16.0, 3.9, 5.0, 1.4)
    gf(16.0, 16.4, 4.3, 5.5, 1.4)
    gb(11.5, 14.8, 0.0, 3.2, 2.92, 3.02, m['sandstone'])
    gb(11.2, 11.5, 0.0, 3.2, 2.2, 2.95, m['sandstone'])

    # ── OUTSIDE LONG, LONG DOORS (2 SETS), BLUE, SIDE PIT, PIT, PIT PLAT & A LONG ──
    gr(10.2, 12.8, 12.4, 14.3, 2.1, 3.6, 'z', 1, m['sand'])
    gf(10.2, 12.8, 11.2, 12.4, 2.1)
    gf(10.2, 11.2, 10.5, 11.2, 2.1)
    gf(11.2, 13.1, 9.4, 11.2, 2.1, m['sand_tile'])
    gb(11.1, 11.3, 2.1, 5.9, 9.4, 11.2, m['sandstone'])
    gb(12.95, 13.15, 2.1, 5.9, 9.4, 11.2, m['sandstone'])
    for r_w in (11.05, 9.3):
        gb(11.1, 11.65, 2.1, 5.9, r_w, r_w + 0.2, m['plaster'])
        gb(12.55, 13.15, 2.1, 5.9, r_w, r_w + 0.2, m['plaster'])
        gb(11.65, 12.55, 4.9, 5.9, r_w, r_w + 0.2, m['sandstone'])
        add_arch_spandrel('x', gz(r_w), gz(r_w + 0.2), gx(12.1), 2.7, 3.8, 4.95, m['trim'], segs=6)
    gb(11.05, 13.2, 5.4, 5.95, 9.25, 11.3, m['trim'], bevel=0.05)
    add_box(gx(12.05), gx(12.15), 5.2, 5.4, gz(10.1), gz(10.5), m['lamp_glow'], no_shadow=True)
    for r_door in (9.35, 11.18):
        add_box(gx(11.68), gx(11.74), 2.1, 4.9, gz(r_door) - 0.55, gz(r_door) + 0.55, m['timber'], rot_y=0.5, no_shadow=True)
        add_box(gx(12.46), gx(12.52), 2.1, 4.9, gz(r_door) - 0.55, gz(r_door) + 0.55, m['timber'], rot_y=-0.5, no_shadow=True)
    gr(11.2, 13.1, 8.8, 9.4, 1.4, 2.1, 'z', 1, m['sand'])
    gf(11.2, 13.1, 7.7, 8.8, 1.4)
    gf(13.1, 14.4, 7.7, 9.4, 1.4)
    gf(14.2, 16.0, 5.0, 8.5, 1.4)
    gf(14.2, 15.7, 8.5, 8.8, 1.4)
    gf(13.1, 14.4, 9.4, 11.8, 1.4)
    gr(14.4, 15.7, 8.8, 10.8, -0.5, 1.4, 'z', -1, m['sand'])
    gf(14.4, 15.7, 10.8, 11.8, -0.5)
    gr(15.7, 16.6, 8.5, 9.3, 1.4, 1.7, 'z', 1, m['sand_tile'])
    gf(15.7, 16.6, 9.3, 11.8, 1.7, m['sand_tile'])

    # ── SOLID INTERIOR BUILDINGS & PERIMETER (v26 zero-hole exact) ──
    bldg(8.3, 10.2, 2.0, 9.6, 11.2, 14.3, m['plaster'])
    bldg(4.8, 6.5, 1.6, 9.0, 8.0, 12.2, m['sandstone'])
    bldg(5.5, 7.3, 1.6, 9.2, 11.1, 14.3, m['terracotta'])
    bldg(6.5, 7.3, 0.3, 8.6, 6.9, 9.6, m['plaster'])
    bldg(5.5, 6.5, 0.0, 8.6, 6.9, 8.0, m['sandstone'])
    bldg(4.65, 7.3, 0.0, 8.6, 4.6, 6.0, m['sandstone'])
    bldg(3.6, 4.65, 1.6, 8.4, 4.6, 6.8, m['terracotta'])
    bldg(2.5, 3.6, 1.6, 8.0, 5.6, 6.8, m['sandstone'])
    bldg(2.45, 2.72, 1.6, 8.0, 4.6, 5.6, m['sandstone'])
    bldg(0.8, 1.3, 1.6, 8.0, 4.6, 6.8, m['sandstone'])
    bldg(0.8, 2.3, 2.0, 8.2, 8.0, 9.2, m['sandstone'])
    bldg(3.8, 4.8, 2.0, 8.2, 8.0, 9.2, m['sandstone'])
    bldg(9.3, 11.2, 1.4, 9.2, 6.9, 9.8, m['plaster'])
    bldg(10.2, 11.2, 1.4, 8.6, 9.4, 10.5, m['sandstone'])
    bldg(11.2, 14.2, 0.0, 9.0, 4.6, 7.7, m['plaster'])
    bldg(9.4, 10.1, 0.0, 8.2, 4.5, 6.0, m['sandstone'])
    bldg(8.5, 9.4, 0.0, 8.2, 5.2, 6.0, m['sandstone'])
    bldg(4.5, 6.1, 0.0, 8.8, 0.3, 1.5, m['sandstone'])
    bldg(6.1, 10.1, 0.0, 9.4, 0.3, 2.3, m['plaster'])
    bldg(10.1, 13.5, 0.0, 9.4, 0.3, 1.5, m['terracotta'])
    bldg(0.0, 0.8, -2.0, 10.6, 0.0, 16.8, m['sandstone'])
    bldg(0.0, 17.0, -2.0, 10.6, -0.4, 0.3, m['sandstone'])
    bldg(0.0, 17.0, -2.0, 10.6, 16.4, 17.0, m['sandstone'])
    bldg(16.0, 17.0, -2.0, 10.6, 0.0, 4.3, m['sandstone'])
    bldg(16.4, 17.0, -2.0, 10.6, 4.3, 5.5, m['sandstone'])
    bldg(16.0, 17.0, -2.0, 10.6, 5.5, 8.5, m['sandstone'])
    bldg(16.6, 17.0, -2.0, 10.6, 8.5, 11.8, m['sandstone'])
    bldg(13.1, 17.0, -2.0, 10.2, 11.8, 12.6, m['sandstone'])
    bldg(12.8, 17.0, -2.0, 10.2, 12.4, 16.8, m['plaster'])
    bldg(10.6, 12.8, 2.0, 9.4, 14.3, 16.8, m['terracotta'])
    bldg(0.8, 4.5, 2.0, 9.2, 16.0, 16.8, m['sandstone'])
    gb(12.8, 13.1, 1.4, 9.0, 11.2, 12.4, m['sandstone'])

    # ── ALL 40 CALLOUT PROPS & SCULPTED DETAILS ──
    # Blue ribbed shipping container
    bx1, bx2, bz1, bz2 = gx(11.65), gx(13.05), gz(7.75), gz(8.32)
    add_box(bx1, bx2, 1.4, 4.18, bz1, bz2, m['blue_steel'], bevel=0.06)
    add_box(bx1 - 0.06, bx2 + 0.06, 4.02, 4.24, bz1 - 0.05, bz2 + 0.05, m['blue_dark'], no_shadow=True)
    add_box(bx1 - 0.06, bx2 + 0.06, 1.4, 1.56, bz1 - 0.05, bz2 + 0.05, m['blue_dark'], no_shadow=True)
    rx = bx1 + 0.35
    while rx < bx2 - 0.15:
        add_box(rx - 0.07, rx + 0.07, 1.56, 4.02, bz2, bz2 + 0.09, m['blue_dark'], no_shadow=True)
        add_box(rx - 0.07, rx + 0.07, 1.56, 4.02, bz1 - 0.09, bz1, m['blue_dark'], no_shadow=True)
        rx += 0.68
    add_sculpted_car(gx(15.95), 1.4, gz(4.95), True, m['car_tan'], m)   # A Car
    add_sculpted_car(gx(3.2), 1.6, gz(4.3), False, m['car_slate'], m)   # B Car
    # Short Boost dumpsters
    gb(11.25, 11.95, 0.0, 1.15, 3.52, 3.88, m['dumpster'], bevel=0.05)
    gb(11.25, 11.95, 0.0, 2.15, 3.12, 3.50, m['dumpster'], bevel=0.05)
    # Scaffolding outside B Window
    gb(4.7, 5.6, 2.25, 2.45, 1.55, 2.10, m['timber'], bevel=0.03)
    gr(5.6, 6.1, 1.55, 2.10, 1.6, 2.45, 'x', -1, m['timber'], skirt=False)
    for sx in (gx(4.74), gx(5.15), gx(5.56)):
        for sz in (gz(1.58), gz(2.07)):
            add_cyl(sx, 2.45, sz, 0.045, 0.045, 1.7, 6, m['iron'], no_shadow=True)
    # T Plat brick stacks
    gb(2.6, 3.15, 3.6, 4.72, 12.32, 12.78, m['brick'], bevel=0.04)
    gb(3.4, 3.9, 3.6, 4.95, 12.32, 12.75, m['brick'], bevel=0.04)
    gb(4.35, 4.85, 3.6, 4.62, 12.32, 12.78, m['brick'], bevel=0.04)
    # Palm telephone mast + anchored cables
    pmx, pmz = gx(8.42), gz(8.95)
    add_cyl(pmx, 5.9, pmz, 0.11, 0.17, 7.6, 6, m['palm_trunk'])
    add_box(pmx - 1.15, pmx + 1.15, 8.8, 8.95, pmz - 0.08, pmz + 0.08, m['timber'], no_shadow=True)
    add_box(pmx - 0.9, pmx + 0.9, 8.2, 8.33, pmz - 0.07, pmz + 0.07, m['timber'], no_shadow=True)
    for ox in (-0.95, 0.0, 0.95):
        add_cyl(pmx + ox, 9.05, pmz, 0.06, 0.06, 0.16, 6, m['white_trim'], no_shadow=True)
    add_wire((pmx - 0.9, 8.9, pmz), (gx(7.25), 8.2, gz(9.2)), m['iron'])
    add_wire((pmx + 0.9, 8.9, pmz), (gx(9.32), 8.8, gz(7.5)), m['iron'])
    add_wire((pmx, 8.25, pmz), (gx(8.35), 8.25, gz(11.22)), m['iron'])
    add_palm_tree(gx(0.35), 2.0, gz(10.8), 6.4, m)
    add_palm_tree(gx(13.8), 1.4, gz(12.8), 6.8, m)
    add_palm_tree(gx(7.8), 0.0, gz(1.2), 6.6, m)
    # Xbox + step crate
    add_crate(gx(8.22), 0.65, gz(6.69), 1.85, 1.2, 1.85, m['crate'], m)
    gb(8.02, 8.38, 0.65, 1.22, 6.88, 7.22, m['mil_crate'], bevel=0.04)
    # B Site props
    for i in range(6):
        add_cyl(gx(0.95), 2.7, gz(2.65 + i * 0.3), 0.045, 0.045, 2.2, 6, m['iron'], no_shadow=True)
    gb(0.92, 0.98, 1.6, 3.8, 2.62, 4.2, m['fence_dark'], no_shadow=True)
    gb(2.45, 3.05, 1.6, 3.15, 2.65, 3.20, m['crate'], bevel=0.05)
    gb(3.25, 3.85, 1.6, 2.95, 1.65, 2.25, m['crate'], bevel=0.05)
    gb(3.32, 3.82, 2.95, 4.10, 1.72, 2.20, m['mil_crate'], bevel=0.05)
    gb(4.10, 4.44, 1.6, 2.35, 1.80, 2.28, m['crate'], bevel=0.04)
    gb(4.66, 4.95, 1.6, 2.35, 2.10, 2.38, m['crate'], bevel=0.04)
    gb(4.95, 5.38, 1.6, 2.85, 3.92, 4.44, m['crate'], bevel=0.04)
    gb(5.38, 5.68, 1.6, 2.45, 4.02, 4.46, m['mil_crate'], bevel=0.04)
    stencil(gx(4.42), 3.2, gz(2.75), 'B', -math.pi * 0.5)
    # A Site props
    gb(12.15, 12.75, 3.2, 4.65, 1.55, 2.22, m['crate'], bevel=0.05)
    gb(12.22, 12.68, 4.65, 5.62, 1.62, 2.16, m['mil_crate'], bevel=0.05)
    gb(13.45, 14.08, 3.2, 4.92, 2.25, 2.82, m['crate'], bevel=0.05)
    gb(13.52, 13.98, 3.2, 4.25, 1.82, 2.25, m['mil_crate'], bevel=0.05)
    stencil(gx(13.4), 5.1, gz(0.36), 'A', 0.0)
    for bc, br, bm_mat in [(14.15, 1.32, m['blue_steel']), (14.32, 1.46, m['dumpster']), (14.8, 1.32, m['blue_dark']), (14.98, 1.48, m['dumpster'])]:
        add_barrel(gx(bc), 3.2, gz(br), bm_mat, m)
    gb(13.95, 15.2, 3.2, 4.6, 1.16, 1.22, m['fence_dark'], no_shadow=True)
    gb(12.22, 12.88, 0.0, 0.95, 3.04, 3.46, m['mil_crate'], bevel=0.04)
    gb(14.28, 14.42, 1.4, 2.38, 9.6, 11.8, m['brick'], bevel=0.03)
    # Tactical crates & awnings
    for cx, cy, cz, s, mt in [
        (gx(1.55), 2.0, gz(7.4), 1.35, m['crate']), (gx(3.95), 2.0, gz(7.55), 1.25, m['mil_crate']),
        (gx(10.85), 2.1, gz(11.9), 1.3, m['crate']), (gx(11.2), 2.1, gz(11.55), 0.95, m['sandbag']),
        (gx(7.55), 0.0, gz(3.1), 1.1, m['sandbag']), (gx(6.85), 2.1, gz(10.1), 1.2, m['crate']),
    ]:
        add_crate(cx, cy, cz, s, s, s, mt, m)
    add_box(gx(11.4), gx(12.9), 4.7, 5.2, gz(9.18), gz(9.4), m['awning'], rot_x=0.34, no_shadow=True)
    add_box(gx(11.4), gx(12.9), 4.7, 5.2, gz(11.2), gz(11.42), m['awning'], rot_x=-0.34, no_shadow=True)
    # Moroccan balconies & shutters
    win_facade(8.4, 10.1, 5.8, 14.3, 1); win_facade(8.4, 10.1, 5.8, 11.2, -1)
    side_win(gx(8.3), -1, 5.8, 11.5, 14.0); side_win(gx(10.2), 1, 5.8, 11.5, 14.0)
    win_facade(11.4, 14.0, 5.6, 4.6, -1); side_win(gx(14.2), 1, 5.4, 4.9, 7.4)
    win_facade(6.4, 9.8, 5.6, 2.3, 1); win_facade(4.9, 6.3, 5.4, 8.0, -1)
    win_facade(10.3, 13.3, 5.8, 1.5, 1); win_facade(4.8, 7.8, 5.6, 16.4, -1)

    # Desert plane & distant Kasbah minarets/domes
    add_box(-160, 160, -3.5, -2.1, -160, 160, m['dune'], no_shadow=True)
    for bx, bz, bw, bh, bd in [
        (-64, -36, 14, 18, 16), (-34, -68, 18, 16, 14), (10, -72, 22, 18, 14), (52, -64, 18, 19, 16),
        (68, -12, 16, 17, 20), (64, 34, 16, 16, 18), (-68, 24, 14, 18, 18), (0, 72, 28, 15, 14),
    ]:
        add_box(bx - bw * 0.5, bx + bw * 0.5, -2.1, bh, bz - bd * 0.5, bz + bd * 0.5, m['distant'], no_shadow=True)
        if abs(bx) > 32 or bz < -64:
            add_cyl(bx, bh + 1.8, bz, 0.25, bw * 0.24, 3.6, 8, m['white_trim'], no_shadow=True)
    for mx, mz, mh in [(-48, -66, 27), (38, -70, 29), (66, 6, 25)]:
        add_box(mx - 1.7, mx + 1.7, -2.1, mh, mz - 1.7, mz + 1.7, m['distant'], no_shadow=True)
        add_box(mx - 2.1, mx + 2.1, mh - 1.2, mh + 0.4, mz - 2.1, mz + 2.1, m['white_trim'], no_shadow=True)
        add_cyl(mx, mh + 2.4, mz, 0.16, 1.5, 4.4, 8, m['white_trim'], no_shadow=True)

    join_by_material()
    prev = render_preview(os.path.join(SCRATCH, 'dust2_preview.png'), (62.0, 56.0, 62.0), (0.0, 2.0, -4.0), res=(720, 460), textured=True)
    prev_tun = render_preview(os.path.join(SCRATCH, 'dust2_btunnel_preview.png'), (-39.5, 3.6, -4.0), (-38.0, 2.8, -24.0), res=(640, 400), textured=True)
    exp = export_glb(OUT, with_textures=True)
    return {'dust2': exp, 'preview': prev, 'btunnel': prev_tun}

result = main()
