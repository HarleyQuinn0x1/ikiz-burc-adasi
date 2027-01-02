import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

def to_b(x, y, z):
    """Three.js (X East, Y Up, Z South) -> Blender (X East, Y North=-Z, Z Up=Y).
    Exports back identically via glTF export_yup=True."""
    return (float(x), float(-z), float(y))

def clear_scene():
    """Safely clears scene datablocks WITHOUT read_factory_settings (keeps MCP alive)."""
    if bpy.context.active_object and bpy.context.active_object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)
    for cam in list(bpy.data.cameras):
        if cam.users == 0:
            bpy.data.cameras.remove(cam)
    for lgt in list(bpy.data.lights):
        if lgt.users == 0:
            bpy.data.lights.remove(lgt)

def _hex_rgba(h):
    h = h.lstrip('#')
    def srgb_to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0)

def _make_mat(name, hex_col, rough=0.85, metal=0.04, emit=None, emit_str=0.0, alpha=1.0, tex_key=None):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    m.diffuse_color = _hex_rgba(hex_col)
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    # Remove any old texture nodes before wiring fresh ones
    for n in [x for x in nt.nodes if x.type in ('TEX_IMAGE', 'NORMAL_MAP')]:
        nt.nodes.remove(n)
    if bsdf:
        if 'Base Color' in bsdf.inputs:
            bsdf.inputs['Base Color'].default_value = (1.0, 1.0, 1.0, 1.0) if tex_key else _hex_rgba(hex_col)
        if 'Roughness' in bsdf.inputs:
            bsdf.inputs['Roughness'].default_value = rough
        if 'Metallic' in bsdf.inputs:
            bsdf.inputs['Metallic'].default_value = metal
        if emit and 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = _hex_rgba(emit)
            if 'Emission Strength' in bsdf.inputs:
                bsdf.inputs['Emission Strength'].default_value = emit_str
        if alpha < 1.0 and 'Alpha' in bsdf.inputs:
            bsdf.inputs['Alpha'].default_value = alpha
        if tex_key:
            from b_textures import build_tex_pair
            res = build_tex_pair(tex_key)
            if res is not None:
                c_img, n_img, uv_scale, norm_str = res
                m['uv_scale'] = float(uv_scale)
                tc = nt.nodes.new('ShaderNodeTexImage')
                tc.image = c_img
                nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
                tn = nt.nodes.new('ShaderNodeTexImage')
                tn.image = n_img
                nm = nt.nodes.new('ShaderNodeNormalMap')
                nm.inputs['Strength'].default_value = float(norm_str)
                nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
                nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
                nt.nodes.active = tc
    if alpha < 1.0 and hasattr(m, 'blend_method'):
        m.blend_method = 'BLEND'
    return m

def get_palette_mats(textured=False):
    """Unified cohesive stylized low-poly PBR material palette (optional baked Color+Normal maps)."""
    tex_keys = {
        'sand', 'sand_tile', 'sandstone', 'plaster', 'terracotta', 'trim', 'timber', 'crate', 'mil_crate',
        'brick', 'sandbag', 'blue_steel', 'blue_dark', 'red_cont', 'dumpster', 'dune',
        'rock_red', 'rock_dark', 'rock_top', 'conc', 'conc_dark', 'conc_light', 'metal_deck', 'hazard',
        'asphalt', 'sidewalk', 'slate_wall', 'ground_city',
        'grass', 'grass_dark', 'cliff', 'stone_tile', 'wall_stone', 'wall_cap', 'wood_med', 'wood_dark',
    }
    specs = {
        # Dust 2 / Mediterranean Sandstone
        'sand':         ('#dec89b', 0.94, 0.02, None, 0.0, 1.0),
        'sand_tile':    ('#e6d2ab', 0.90, 0.02, None, 0.0, 1.0),
        'sandstone':    ('#d4b888', 0.88, 0.02, None, 0.0, 1.0),
        'plaster':      ('#eedfc2', 0.88, 0.02, None, 0.0, 1.0),
        'terracotta':   ('#cc9270', 0.88, 0.02, None, 0.0, 1.0),
        'trim':         ('#bfa274', 0.86, 0.02, None, 0.0, 1.0),
        'white_trim':   ('#f4efe4', 0.86, 0.02, None, 0.0, 1.0),
        'timber':       ('#6e482b', 0.82, 0.08, None, 0.0, 1.0),
        'crate':        ('#c89a64', 0.84, 0.04, None, 0.0, 1.0),
        'mil_crate':    ('#687854', 0.84, 0.06, None, 0.0, 1.0),
        'brick':        ('#a6523c', 0.92, 0.02, None, 0.0, 1.0),
        'sandbag':      ('#d9c298', 0.95, 0.02, None, 0.0, 1.0),
        'blue_steel':   ('#285e91', 0.56, 0.45, None, 0.0, 1.0),
        'blue_dark':    ('#1c4266', 0.62, 0.48, None, 0.0, 1.0),
        'red_cont':     ('#9e3c32', 0.60, 0.36, None, 0.0, 1.0),
        'dumpster':     ('#365940', 0.72, 0.32, None, 0.0, 1.0),
        'shutter':      ('#54829c', 0.78, 0.08, None, 0.0, 1.0),
        'iron':         ('#32363b', 0.52, 0.72, None, 0.0, 1.0),
        'fence_dark':   ('#2f353c', 0.66, 0.52, None, 0.0, 0.72),
        'car_tan':      ('#a28764', 0.58, 0.35, None, 0.0, 1.0),
        'car_slate':    ('#4e6878', 0.58, 0.35, None, 0.0, 1.0),
        'car_red':      ('#8c3c36', 0.58, 0.35, None, 0.0, 1.0),
        'glass':        ('#203340', 0.16, 0.55, None, 0.0, 1.0),
        'tire':         ('#1c1e22', 0.94, 0.04, None, 0.0, 1.0),
        'palm_trunk':   ('#7a5838', 0.92, 0.02, None, 0.0, 1.0),
        'palm_leaf':    ('#497336', 0.86, 0.02, None, 0.0, 1.0),
        'stencil_red':  ('#a62c24', 0.80, 0.02, None, 0.0, 1.0),
        'lamp_glow':    ('#ffe6b5', 0.35, 0.00, '#ffd080', 1.4, 1.0),
        'awning':       ('#b35c3e', 0.90, 0.02, None, 0.0, 1.0),
        'distant':      ('#cbb28e', 0.96, 0.00, None, 0.0, 1.0),
        'dune':         ('#d8bf94', 0.96, 0.00, None, 0.0, 1.0),
        # Crossfire Canyon & Industrial
        'rock_red':     ('#b36846', 0.96, 0.02, None, 0.0, 1.0),
        'rock_dark':    ('#864830', 0.97, 0.02, None, 0.0, 1.0),
        'rock_top':     ('#c8825a', 0.95, 0.02, None, 0.0, 1.0),
        'conc':         ('#b4b5ae', 0.88, 0.05, None, 0.0, 1.0),
        'conc_dark':    ('#767b78', 0.90, 0.08, None, 0.0, 1.0),
        'conc_light':   ('#cfcec7', 0.86, 0.04, None, 0.0, 1.0),
        'metal_deck':   ('#828c94', 0.60, 0.42, None, 0.0, 1.0),
        'hazard':       ('#d9a428', 0.72, 0.14, None, 0.0, 1.0),
        'heli_yellow':  ('#e0b034', 0.76, 0.05, None, 0.0, 1.0),
        'nuke_red':     ('#df2a2a', 0.28, 0.15, '#cc1818', 1.6, 1.0),
        'screen_green': ('#38c07a', 0.30, 0.05, '#20a058', 1.0, 1.0),
        'screen_amber': ('#eb9c2e', 0.30, 0.05, '#c46818', 1.0, 1.0),
        'dish_white':   ('#e2e4de', 0.60, 0.24, None, 0.0, 1.0),
        # Ruined City Coastal
        'asphalt':      ('#3d424a', 0.90, 0.04, None, 0.0, 1.0),
        'sidewalk':     ('#cfc9bc', 0.88, 0.03, None, 0.0, 1.0),
        'slate_wall':   ('#94a2ad', 0.88, 0.05, None, 0.0, 1.0),
        'lane_yellow':  ('#ecd47c', 0.84, 0.02, None, 0.0, 1.0),
        'rust':         ('#754b36', 0.76, 0.48, None, 0.0, 1.0),
        'ground_city':  ('#b0a082', 0.94, 0.02, None, 0.0, 1.0),
        # Medieval Island
        'grass':        ('#64c84c', 0.88, 0.02, None, 0.0, 1.0),
        'grass_dark':   ('#349436', 0.88, 0.02, None, 0.0, 1.0),
        'ocean':        ('#147ab8', 0.22, 0.18, '#083a5c', 0.22, 1.0),
        'foam':         ('#9eeef0', 0.58, 0.04, '#4fd0dc', 0.20, 1.0),
        'cliff':        ('#9c886c', 0.94, 0.02, None, 0.0, 1.0),
        'stone_tile':   ('#cfc6b4', 0.86, 0.04, None, 0.0, 1.0),
        'wall_stone':   ('#d4cab4', 0.88, 0.03, None, 0.0, 1.0),
        'wall_cap':     ('#ece2cc', 0.80, 0.03, None, 0.0, 1.0),
        'wood_med':     ('#b87c42', 0.82, 0.04, None, 0.0, 1.0),
        'wood_dark':    ('#7d4c28', 0.86, 0.04, None, 0.0, 1.0),
        'pine':         ('#1f8852', 0.84, 0.02, None, 0.0, 1.0),
        'pine_top':     ('#32b268', 0.82, 0.02, None, 0.0, 1.0),
        'blue_team':    ('#296cb5', 0.56, 0.10, '#164078', 0.20, 1.0),
        'red_team':     ('#d63838', 0.56, 0.10, '#781414', 0.20, 1.0),
        'flame':        ('#ffa01c', 0.30, 0.00, '#ff5c00', 1.6, 1.0),
        'cloud':        ('#f8fcff', 0.95, 0.00, '#d8f0ff', 0.30, 1.0),
        'roof_dark':    ('#38404a', 0.70, 0.25, None, 0.0, 1.0),
        # Weapons & Characters
        'gold':         ('#e6b842', 0.22, 0.90, '#4a3000', 0.12, 1.0),
        'steel':        ('#d6e2f0', 0.22, 0.90, None, 0.0, 1.0),
        'steel_edge':   ('#f4f9ff', 0.12, 0.96, '#26384a', 0.15, 1.0),
        'gunmetal':     ('#495664', 0.28, 0.86, None, 0.0, 1.0),
        'dark_metal':   ('#1f252e', 0.42, 0.74, None, 0.0, 1.0),
        'polymer':      ('#282e36', 0.82, 0.08, None, 0.0, 1.0),
        'wood_gun':     ('#9e5e2e', 0.76, 0.04, None, 0.0, 1.0),
        'leather':      ('#442c1a', 0.88, 0.02, None, 0.0, 1.0),
        'olive':        ('#4d6140', 0.78, 0.08, None, 0.0, 1.0),
        'bone':         ('#ebe0c8', 0.65, 0.04, None, 0.0, 1.0),
        'cloth_white':  ('#eef2f6', 0.82, 0.02, None, 0.0, 1.0),
        'skin_tan':     ('#c89c78', 0.78, 0.02, None, 0.0, 1.0),
        'vest_dark':    ('#232c38', 0.78, 0.18, None, 0.0, 1.0),
        'optic_glow':   ('#38bdf8', 0.12, 0.25, '#0284c7', 1.1, 0.85),
        'sight_green':  ('#4ade80', 0.20, 0.00, '#22c55e', 1.8, 1.0),
        'sight_red':    ('#ff3b3b', 0.15, 0.00, '#ff1818', 2.0, 1.0),
        'flash_silver': ('#d4dce6', 0.36, 0.62, None, 0.0, 1.0),
        'smoke_grey':   ('#52606e', 0.64, 0.34, None, 0.0, 1.0),
        'crimson':      ('#c82c2c', 0.62, 0.08, None, 0.0, 1.0),
    }
    return {k: _make_mat('M_' + k, *v, tex_key=(k if (textured and k in tex_keys) else None)) for k, v in specs.items()}

def _finalize_bm(bm, name, mat, no_shadow=False, collection=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if len(mesh.polygons):
        mesh.polygons.foreach_set('use_smooth', [False] * len(mesh.polygons))
    mesh.update()
    if mat:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(('NO_SHADOW_' if no_shadow else '') + name, mesh)
    (collection or bpy.context.scene.collection).objects.link(obj)
    obj['no_shadow'] = bool(no_shadow)
    return obj

def add_box(x1, x2, y1, y2, z1, z2, mat, bevel=0.0, rot_y=0.0, rot_x=0.0, rot_z=0.0, no_shadow=False, name='Box'):
    min_x, max_x = min(x1, x2), max(x1, x2)
    min_y, max_y = min(y1, y2), max(y1, y2)
    min_z, max_z = min(z1, z2), max(z1, z2)
    dx, dy, dz = max_x - min_x, max_y - min_y, max_z - min_z
    if dx <= 1e-4 or dy <= 1e-4 or dz <= 1e-4:
        return None
    bm = bmesh.new()
    # In Blender: X = dx, Y = dz (Three Z), Z = dy (Three Y)
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((dx, dz, dy, 1.0)))
    if bevel > 0.0:
        bw = min(bevel, dx * 0.22, dy * 0.22, dz * 0.22)
        if bw > 0.002:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bw, segments=1, affect='EDGES', clamp_overlap=True)
    if rot_x or rot_y or rot_z:
        # Three.js rotX -> Blender rotX, Three.js rotY -> Blender rotZ, Three.js rotZ -> Blender -rotY
        m = Matrix.Rotation(rot_y, 4, 'Z') @ Matrix.Rotation(-rot_z, 4, 'Y') @ Matrix.Rotation(rot_x, 4, 'X')
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    cx, cy, cz = to_b((min_x + max_x) * 0.5, (min_y + max_y) * 0.5, (min_z + max_z) * 0.5)
    bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=bm.verts)
    return _finalize_bm(bm, name, mat, no_shadow=no_shadow)

def add_ramp(x1, x2, z1, z2, y_low, y_high, axis, direction, mat, skirt_mat=None, steps=0, no_shadow=True, name='Ramp'):
    min_x, max_x = min(x1, x2), max(x1, x2)
    min_z, max_z = min(z1, z2), max(z1, z2)
    th = 0.26
    if steps > 0:
        # Stepped low-poly visual stairs seated cleanly along slope
        for i in range(steps):
            t0, t1 = i / steps, (i + 1) / steps
            ty = y_low + (t0 + t1) * 0.5 * (y_high - y_low)
            if axis == 'z':
                za = max_z - t0 * (max_z - min_z) if direction == -1 else min_z + t0 * (max_z - min_z)
                zb = max_z - t1 * (max_z - min_z) if direction == -1 else min_z + t1 * (max_z - min_z)
                add_box(min_x, max_x, y_low - 0.15 if skirt_mat else ty - 0.25, ty, za, zb, mat, bevel=0.02, no_shadow=no_shadow, name=name)
            else:
                xa = max_x - t0 * (max_x - min_x) if direction == -1 else min_x + t0 * (max_x - min_x)
                xb = max_x - t1 * (max_x - min_x) if direction == -1 else min_x + t1 * (max_x - min_x)
                add_box(xa, xb, y_low - 0.15 if skirt_mat else ty - 0.25, ty, min_z, max_z, mat, bevel=0.02, no_shadow=no_shadow, name=name)
        return
    # Exact wedge / sloped slab
    if axis == 'z':
        y_n = y_high if direction == -1 else y_low
        y_s = y_low if direction == -1 else y_high
        pts_top = [(min_x, y_n, min_z), (max_x, y_n, min_z), (max_x, y_s, max_z), (min_x, y_s, max_z)]
    else:
        y_w = y_high if direction == -1 else y_low
        y_e = y_low if direction == -1 else y_high
        pts_top = [(min_x, y_w, min_z), (max_x, y_e, min_z), (max_x, y_e, max_z), (min_x, y_w, max_z)]
    y_bot = -1.9 if skirt_mat else None
    bm = bmesh.new()
    vt = [bm.verts.new(to_b(*p)) for p in pts_top]
    vb = [bm.verts.new(to_b(p[0], y_bot if y_bot is not None else p[1] - th, p[2])) for p in pts_top]
    bm.faces.new(vt)
    bm.faces.new(list(reversed(vb)))
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new([vt[i], vb[i], vb[j], vt[j]])
    return _finalize_bm(bm, name, mat, no_shadow=no_shadow)

def add_cyl(x, y, z, r_top, r_bot, h, segs, mat, rot_x=0.0, rot_y=0.0, rot_z=0.0, no_shadow=False, name='Cyl'):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h)
    if rot_x or rot_y or rot_z:
        m = Matrix.Rotation(rot_y, 4, 'Z') @ Matrix.Rotation(-rot_z, 4, 'Y') @ Matrix.Rotation(rot_x, 4, 'X')
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    bmesh.ops.translate(bm, vec=to_b(x, y, z), verts=bm.verts)
    return _finalize_bm(bm, name, mat, no_shadow=no_shadow)

def add_cone(x, y, z, r, h, segs, mat, rot_x=0.0, rot_y=0.0, rot_z=0.0, no_shadow=False, name='Cone'):
    return add_cyl(x, y, z, 0.0, r, h, segs, mat, rot_x=rot_x, rot_y=rot_y, rot_z=rot_z, no_shadow=no_shadow, name=name)

def add_arch_spandrel(axis, f1, f2, c_mid, half_w, y_spring, y_top, mat, segs=6):
    """Creates a clean faceted Moroccan/medieval semicircular archway spandrel between [y_spring, y_top]."""
    bm = bmesh.new()
    f_lo, f_hi = min(f1, f2), max(f1, f2)
    r = half_w
    arch_h = min(r * 0.85, max(0.3, (y_top - y_spring) * 0.85))
    def mk_v(a, y, f):
        if axis == 'x':
            return bm.verts.new(to_b(a, y, f))
        return bm.verts.new(to_b(f, y, a))
    # Build two side spandrels meeting at top-center
    for i in range(segs):
        t0 = math.pi * (i / segs)
        t1 = math.pi * ((i + 1) / segs)
        a0 = c_mid - math.cos(t0) * r
        y0 = y_spring + math.sin(t0) * arch_h
        a1 = c_mid - math.cos(t1) * r
        y1 = y_spring + math.sin(t1) * arch_h
        va0f, va1f = mk_v(a0, y0, f_lo), mk_v(a1, y1, f_lo)
        va0b, va1b = mk_v(a0, y0, f_hi), mk_v(a1, y1, f_hi)
        ta0f, ta1f = mk_v(a0, y_top, f_lo), mk_v(a1, y_top, f_lo)
        ta0b, ta1b = mk_v(a0, y_top, f_hi), mk_v(a1, y_top, f_hi)
        bm.faces.new([va0f, va1f, ta1f, ta0f])
        bm.faces.new([va1b, va0b, ta0b, ta1b])
        bm.faces.new([va0f, va0b, va1b, va1f])
        bm.faces.new([ta0f, ta1f, ta1b, ta0b])
    return _finalize_bm(bm, 'Arch', mat)

def add_crate(x, y, z, sx, sy, sz, mat, mats, bevel=0.04):
    hx, hz = sx * 0.5, sz * 0.5
    add_box(x - hx, x + hx, y, y + sy, z - hz, z + hz, mat, bevel=bevel)
    add_box(x - hx - 0.03, x + hx + 0.03, y + sy - 0.13, y + sy - 0.02, z - hz - 0.03, z + hz + 0.03, mats['trim'], no_shadow=True)
    add_box(x - hx - 0.03, x + hx + 0.03, y + 0.02, y + 0.12, z - hz - 0.03, z + hz + 0.03, mats['timber'], no_shadow=True)

def add_barrel(x, y, z, mat, mats, h=1.06, r=0.35):
    add_cyl(x, y + h * 0.5, z, r, r, h, 8, mat)
    for ry in (0.12, h * 0.5, h - 0.08):
        add_cyl(x, y + ry, z, r + 0.025, r + 0.025, 0.06, 8, mats['iron'], no_shadow=True)

def add_sculpted_car(cx, y, cz, along_z, body_mat, mats):
    """Low-poly sculpted sedan with sloped windshield, wheel arches, bumpers, lights & 4 tires."""
    hw = 1.12 if along_z else 2.25
    hd = 2.25 if along_z else 1.12
    # Lower chassis
    add_box(cx - hw, cx + hw, y + 0.24, y + 0.86, cz - hd, cz + hd, body_mat, bevel=0.10)
    # Cabin (tapered bevel for low-poly windshield silhouette)
    cw = 0.96 if along_z else 1.18
    cd = 1.18 if along_z else 0.96
    add_box(cx - cw, cx + cw, y + 0.82, y + 1.54, cz - cd, cz + cd, body_mat, bevel=0.18)
    # Dark glass wrap
    gw = 0.92 if along_z else 1.06
    gd = 1.06 if along_z else 0.92
    add_box(cx - gw, cx + gw, y + 0.96, y + 1.42, cz - gd, cz + gd, mats['glass'], bevel=0.04, no_shadow=True)
    # Bumpers & lights
    if along_z:
        for s in (-1, 1):
            add_box(cx - hw - 0.03, cx + hw + 0.03, y + 0.20, y + 0.42, cz + s * (hd - 0.14), cz + s * (hd + 0.08), mats['iron'], bevel=0.04, no_shadow=True)
            lmat = mats['lamp_glow'] if s == -1 else mats['stencil_red']
            for ox in (-0.72, 0.72):
                add_box(cx + ox - 0.18, cx + ox + 0.18, y + 0.56, y + 0.72, cz + s * (hd - 0.03), cz + s * (hd + 0.04), lmat, no_shadow=True)
        wheels = [(-hw - 0.02, -1.42), (hw + 0.02, -1.42), (-hw - 0.02, 1.42), (hw + 0.02, 1.42)]
    else:
        for s in (-1, 1):
            add_box(cx + s * (hw - 0.14), cx + s * (hw + 0.08), y + 0.20, y + 0.42, cz - hd - 0.03, cz + hd + 0.03, mats['iron'], bevel=0.04, no_shadow=True)
            lmat = mats['lamp_glow'] if s == -1 else mats['stencil_red']
            for oz in (-0.72, 0.72):
                add_box(cx + s * (hw - 0.03), cx + s * (hw + 0.04), y + 0.56, y + 0.72, cz + oz - 0.18, cz + oz + 0.18, lmat, no_shadow=True)
        wheels = [(-1.42, -hd - 0.02), (1.42, -hd - 0.02), (-1.42, hd + 0.02), (1.42, hd + 0.02)]
    for ox, oz in wheels:
        rx, rz = (0.0, math.pi * 0.5) if along_z else (math.pi * 0.5, 0.0)
        add_cyl(cx + ox, y + 0.36, cz + oz, 0.36, 0.36, 0.26, 8, mats['tire'], rot_x=rx, rot_z=rz, no_shadow=True)
        add_cyl(cx + ox + (0.02 if ox > 0 else -0.02 if along_z else 0), y + 0.36, cz + oz + (0.02 if oz > 0 else -0.02 if not along_z else 0), 0.17, 0.17, 0.27, 6, mats['steel'], rot_x=rx, rot_z=rz, no_shadow=True)

def add_palm_tree(x, y, z, h, mats):
    segs = 4
    cur_x, cur_y = x, y
    for i in range(segs):
        sh = h / segs
        r1 = 0.28 * (1 - i * 0.16)
        r2 = 0.28 * (1 - (i + 1) * 0.16)
        nx = cur_x + 0.14 * (1 if i % 2 == 0 else -0.3)
        add_cyl((cur_x + nx) * 0.5, cur_y + sh * 0.5, z, r2, r1, sh + 0.12, 6, mats['palm_trunk'], rot_z=-0.06)
        cur_x, cur_y = nx, cur_y + sh
    # Layered arched fronds
    for tier, (n, tilt, flen, fy) in enumerate([(7, 0.25, 2.7, 0.0), (5, -0.35, 1.9, 0.3)]):
        for i in range(n):
            a = (i / n) * math.pi * 2 + tier * 0.4
            dx, dz = math.sin(a), math.cos(a)
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((0.48, 0.08, flen, 1.0)))
            bmesh.ops.transform(bm, matrix=Matrix.Translation((0, flen * 0.46, -0.18)) @ Matrix.Rotation(-tilt, 4, 'X'), verts=bm.verts)
            bmesh.ops.transform(bm, matrix=Matrix.Rotation(a, 4, 'Z'), verts=bm.verts)
            bmesh.ops.translate(bm, vec=to_b(cur_x, cur_y + fy, z), verts=bm.verts)
            _finalize_bm(bm, 'Frond', mats['palm_leaf'], no_shadow=(tier == 1))

def add_pine_tree(x, y, z, s, mats):
    add_cyl(x, y + 0.78 * s, z, 0.18 * s, 0.28 * s, 1.56 * s, 6, mats['wood_dark'])
    add_cone(x, y + 2.05 * s, z, 1.25 * s, 2.15 * s, 7, mats['pine'])
    add_cone(x, y + 3.15 * s, z, 0.94 * s, 1.85 * s, 7, mats['pine_top'], no_shadow=True)
    add_cone(x, y + 4.10 * s, z, 0.56 * s, 1.25 * s, 6, mats['pine_top'], no_shadow=True)

def add_wire(p1, p2, mat):
    v1 = Vector(to_b(*p1))
    v2 = Vector(to_b(*p2))
    d = v2 - v1
    length = d.length
    if length < 1e-3:
        return None
    mid = (v1 + v2) * 0.5
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((0.036, length, 0.036, 1.0)))
    rot = d.normalized().to_track_quat('Y', 'Z').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(mid) @ rot, verts=bm.verts)
    return _finalize_bm(bm, 'Wire', mat, no_shadow=True)

def join_by_material(prefix=''):
    """Joins all mesh objects sharing (mat.name, no_shadow) into 1 draw call per group."""
    buckets = {}
    for obj in list(bpy.data.objects):
        if obj.type != 'MESH' or not obj.data.materials:
            continue
        mat = obj.data.materials[0]
        ns = bool(obj.get('no_shadow', False)) or obj.name.startswith('NO_SHADOW_')
        key = (mat.name, ns)
        buckets.setdefault(key, []).append(obj)
    out = []
    bpy.ops.object.select_all(action='DESELECT')
    for (mname, ns), objs in buckets.items():
        if len(objs) == 1:
            o = objs[0]
            o.name = f"{'NO_SHADOW_' if ns else ''}{prefix}{mname}"
            out.append(o)
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        res = bpy.context.view_layer.objects.active
        res.name = f"{'NO_SHADOW_' if ns else ''}{prefix}{mname}"
        out.append(res)
    bpy.ops.object.select_all(action='DESELECT')
    return out

def join_subset(objs, name):
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    res = bpy.context.view_layer.objects.active
    res.name = name
    bpy.ops.object.select_all(action='DESELECT')
    return res

def apply_world_box_uvs(meshes):
    """Triangulates n-gons and applies uniform world-space tri-planar box UVs per polygon."""
    for obj in meshes:
        if obj.type != 'MESH' or not obj.data.polygons:
            continue
        mesh = obj.data
        bm_tri = bmesh.new()
        bm_tri.from_mesh(mesh)
        bmesh.ops.triangulate(bm_tri, faces=bm_tri.faces)
        bm_tri.to_mesh(mesh)
        bm_tri.free()
        mesh.update()
        uv_layer = mesh.uv_layers.active or mesh.uv_layers.new(name='UVMap')
        mw = obj.matrix_world
        nm = mw.to_3x3()
        mats = mesh.materials
        scales = [float(mt.get('uv_scale', 0.30)) if mt else 0.30 for mt in mats]
        for poly in mesh.polygons:
            sc = scales[poly.material_index] if poly.material_index < len(scales) else 0.30
            wn = (nm @ poly.normal).normalized()
            ax, ay, az = abs(wn.x), abs(wn.y), abs(wn.z)
            for li in poly.loop_indices:
                v = mw @ mesh.vertices[mesh.loops[li].vertex_index].co
                if az >= ax and az >= ay:
                    uv_layer.data[li].uv = (v.x * sc, v.y * sc)
                elif ax >= ay:
                    uv_layer.data[li].uv = (v.y * sc, v.z * sc)
                else:
                    uv_layer.data[li].uv = (v.x * sc, v.z * sc)
        mesh.update()

def export_glb(filepath, with_textures=False):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if with_textures:
        apply_world_box_uvs(meshes)
    for o in meshes:
        o.select_set(True)
    kwargs = dict(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=with_textures,
    )
    if with_textures:
        kwargs['export_tangents'] = True
        kwargs['export_image_format'] = 'WEBP'
        kwargs['export_image_quality'] = 76
    bpy.ops.export_scene.gltf(**kwargs)
    tris = sum(sum(max(1, len(p.vertices) - 2) for p in o.data.polygons) for o in meshes)
    size = os.path.getsize(filepath) if os.path.exists(filepath) else 0
    bpy.ops.object.select_all(action='DESELECT')
    return {'file': filepath, 'bytes': size, 'objects': len(meshes), 'tris': tris}

def render_preview(filepath, cam_pos, target, res=(640, 400), textured=False):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    if textured:
        apply_world_box_uvs([o for o in bpy.data.objects if o.type == 'MESH'])
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = filepath
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'TEXTURE' if textured else 'MATERIAL'
    scene.display.shading.show_cavity = True
    scene.display.shading.show_object_outline = False

    cam_data = bpy.data.cameras.new('TempPreviewCam')
    cam_data.lens = 28.0
    cam_data.clip_end = 400.0
    cam_obj = bpy.data.objects.new('TempPreviewCam', cam_data)
    scene.collection.objects.link(cam_obj)
    cp = Vector(to_b(*cam_pos))
    tp = Vector(to_b(*target))
    cam_obj.location = cp
    cam_obj.rotation_euler = (tp - cp).to_track_quat('-Z', 'Y').to_euler()
    prev_cam = scene.camera
    scene.camera = cam_obj
    bpy.ops.render.render(write_still=True)
    scene.camera = prev_cam
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data)
    return filepath
