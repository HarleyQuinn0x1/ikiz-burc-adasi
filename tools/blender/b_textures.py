import os
import numpy as np
import bpy

TEX_CACHE = {}
NORM_CACHE = {}
NORM_GROUPS = {
    'plaster': 'plaster', 'terracotta': 'plaster', 'slate_wall': 'plaster',
    'sand': 'sand', 'dune': 'sand', 'ground_city': 'sand',
    'blue_steel': 'corrugated', 'blue_dark': 'corrugated', 'red_cont': 'corrugated', 'dumpster': 'corrugated', 'metal_deck': 'corrugated',
    'conc': 'conc', 'conc_dark': 'conc', 'conc_light': 'conc',
    'rock_red': 'canyon', 'rock_dark': 'canyon', 'rock_top': 'canyon',
    'grass': 'grass', 'grass_dark': 'grass',
    'wood_med': 'timber', 'wood_dark': 'timber', 'timber': 'timber',
    'crate': 'crate', 'mil_crate': 'crate',
    'stone_tile': 'tile', 'sand_tile': 'tile', 'sidewalk': 'tile', 'wall_cap': 'tile', 'trim': 'tile',
}
TEX_DIR = os.path.join(os.path.dirname(__file__), '_tex_cache')

def _hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)

def _periodic_value_noise(size, grid, rng):
    """Seamless tileable bilinear-interpolated value noise in [0, 1]."""
    base = rng.random((grid, grid)).astype(np.float32)
    coords = np.linspace(0, grid, size, endpoint=False, dtype=np.float32)
    ci = np.floor(coords).astype(np.int32)
    cf = coords - ci
    u = cf * cf * (3.0 - 2.0 * cf)
    ci1 = (ci + 1) % grid
    y0, y1 = ci[:, None], ci1[:, None]
    x0, x1 = ci[None, :], ci1[None, :]
    uy, ux = u[:, None], u[None, :]
    v00 = base[y0, x0]
    v10 = base[y0, x1]
    v01 = base[y1, x0]
    v11 = base[y1, x1]
    return (v00 * (1 - ux) + v10 * ux) * (1 - uy) + (v01 * (1 - ux) + v11 * ux) * uy

def _fbm(size, rng, octaves=(4, 8, 16, 32)):
    out = np.zeros((size, size), dtype=np.float32)
    amp, total = 0.5, 0.0
    for g in octaves:
        out += _periodic_value_noise(size, g, rng) * amp
        total += amp
        amp *= 0.5
    return out / max(total, 1e-6)

def _height_to_normal(h, strength=2.6):
    """Converts seamless heightmap [0,1] (y=0 bottom) to OpenGL tangent-space normal RGB [0,1]."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx, ny, nz = -dx, -dy, np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([(nx * inv_len) * 0.5 + 0.5, (ny * inv_len) * 0.5 + 0.5, (nz * inv_len) * 0.5 + 0.5], axis=-1)
    return np.clip(rgb, 0.0, 1.0)

def _mk_img(name, rgb, is_color=True):
    os.makedirs(TEX_DIR, exist_ok=True)
    existing = bpy.data.images.get(name)
    if existing is not None:
        bpy.data.images.remove(existing)
    h, w, _ = rgb.shape
    fpath = os.path.join(TEX_DIR, f'{name}.png')
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False, float_buffer=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb, 0.0, 1.0)
    # Write pixels as Python list/flat array, save to PNG, reload & pack so Blender 5.3 never packs zeros
    img.pixels.foreach_set(np.ascontiguousarray(rgba.ravel(), dtype=np.float32))
    img.filepath_raw = fpath
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    loaded = bpy.data.images.load(fpath, check_existing=False)
    loaded.name = name
    loaded.colorspace_settings.name = 'sRGB' if is_color else 'Non-Color'
    loaded.pack()
    return loaded

def _masonry(size, rows, cols, mortar_px, base_hex, mortar_hex, seed, jitter=0.14, norm_str=3.8, moss=False, grout_dip=0.55):
    rng = np.random.default_rng(seed)
    n_lo = _fbm(size, rng, (4, 8, 16, 32))
    n_hi = _fbm(size, rng, (16, 32, 64))
    y_idx = np.arange(size)[:, None]
    x_idx = np.arange(size)[None, :]
    row_h = size / rows
    col_w = size / cols
    r_id = np.floor(y_idx / row_h).astype(np.int32)
    row_local = (y_idx - r_id * row_h)
    offset = (r_id % 2) * (col_w * 0.5)
    x_shift = (x_idx + offset) % size
    c_id = np.floor(x_shift / col_w).astype(np.int32)
    col_local = x_shift - c_id * col_w

    # Slight organic mortar wobble
    wob = (n_lo - 0.5) * (mortar_px * 0.55)
    dy = np.minimum(row_local, row_h - row_local) + wob * 0.45
    dx = np.minimum(col_local, col_w - col_local) + wob * 0.45
    d_edge = np.minimum(dx, dy)
    block_mask = np.clip((d_edge - mortar_px * 0.5) / max(1.6, mortar_px * 0.7), 0.0, 1.0)

    # Per-block brightness & subtle hue shift
    block_lut = (rng.random((rows, cols)) - 0.5) * 2.0 * jitter
    block_warm = (rng.random((rows, cols)) - 0.5) * jitter * 0.45
    bv = block_lut[r_id % rows, c_id % cols]
    bw = block_warm[r_id % rows, c_id % cols]

    base = _hex_rgb(base_hex)[None, None, :]
    mortar = _hex_rgb(mortar_hex)[None, None, :]
    stone_col = base * (1.0 + bv[:, :, None] + (n_lo[:, :, None] - 0.5) * 0.16 + (n_hi[:, :, None] - 0.5) * 0.10)
    stone_col[:, :, 0] += bw * 0.45
    stone_col[:, :, 2] -= bw * 0.35

    # Chiseled bevel rim darken right next to mortar
    bevel_shadow = np.clip((d_edge - mortar_px * 0.5) / max(3.5, mortar_px * 1.8), 0.0, 1.0)
    stone_col *= (0.86 + 0.14 * bevel_shadow[:, :, None])
    mortar_col = mortar * (0.88 + 0.24 * n_hi[:, :, None])

    col = mortar_col * (1.0 - block_mask[:, :, None]) + stone_col * block_mask[:, :, None]

    # Optional subtle moss/weathering inside lower joints on medieval walls
    if moss:
        moss_mask = np.clip((1.0 - block_mask) * (n_lo - 0.48) * 3.2, 0.0, 0.65)
        moss_col = _hex_rgb('#466338')[None, None, :]
        col = col * (1.0 - moss_mask[:, :, None]) + moss_col * moss_mask[:, :, None]

    # Heightmap for deep realistic stone mortar & pitted surface
    h = (1.0 - grout_dip) + grout_dip * block_mask + (n_hi - 0.5) * 0.18 + (n_lo - 0.5) * 0.12
    h = np.clip(h, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, norm_str)

def _plaster(size, base_hex, seed, streak=0.07):
    rng = np.random.default_rng(seed)
    n1 = _fbm(size, rng, (2, 4, 8, 16))
    n2 = _fbm(size, rng, (16, 32, 64))
    n_streak = _periodic_value_noise(size, 16, rng)
    # Smear vertically for subtle rain/dust streaks
    vert = np.mean(np.stack([np.roll(n_streak, k, axis=0) for k in range(-6, 7, 2)], axis=0), axis=0)
    base = _hex_rgb(base_hex)[None, None, :]
    col = base * (0.90 + 0.18 * n1[:, :, None] + 0.08 * n2[:, :, None] - streak * (1.0 - vert[:, :, None]))
    # Subtle organic hairline plaster weathering (never wormy)
    cracks = np.abs(n1 - 0.50) < 0.004
    crack_m = (cracks & (n2 > 0.58)).astype(np.float32) * 0.08
    col *= (1.0 - crack_m[:, :, None])
    h = np.clip(0.55 + (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.28 - crack_m * 0.35, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 1.5)

def _sand(size, base_hex, seed):
    rng = np.random.default_rng(seed)
    n1 = _fbm(size, rng, (4, 8, 16))
    n2 = _fbm(size, rng, (32, 64))
    y = np.linspace(0, 2 * np.pi, size, endpoint=False)[:, None]
    x = np.linspace(0, 2 * np.pi, size, endpoint=False)[None, :]
    ripple = np.sin(y * 7.0 + np.sin(x * 2.0) * 0.8 + n1 * 2.2) * 0.5 + 0.5
    base = _hex_rgb(base_hex)[None, None, :]
    col = base * (0.92 + 0.09 * ripple[:, :, None] + 0.08 * (n2[:, :, None] - 0.5))
    h = np.clip(ripple * 0.55 + n2 * 0.35 + n1 * 0.1, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 1.4)

def _timber(size, base_hex, seed, planks=6):
    rng = np.random.default_rng(seed)
    n_grain = _periodic_value_noise(size, 32, rng)
    grain_v = np.mean(np.stack([np.roll(n_grain, k, axis=0) for k in range(-12, 13, 3)], axis=0), axis=0)
    n_fine = _fbm(size, rng, (8, 16, 32))
    pw = size / planks
    xi = np.arange(size)[None, :]
    yi = np.arange(size)[:, None]
    pid = np.floor(xi / pw).astype(np.int32)
    ploc = xi - pid * pw
    gap = np.clip((np.minimum(ploc, pw - ploc) - 1.5) / 2.0, 0.0, 1.0)
    plut = (rng.random(planks) - 0.5) * 0.22
    base = _hex_rgb(base_hex)[None, None, :]
    col = base * (0.92 + plut[pid % planks][:, :, None] + (grain_v[:, :, None] - 0.5) * 0.26 + (n_fine[:, :, None] - 0.5) * 0.08)
    col *= (0.38 + 0.62 * gap[:, :, None])
    # Subtle iron nail/strap bands near top & bottom
    strap = ((np.abs(yi - size * 0.16) < 6) | (np.abs(yi - size * 0.84) < 6)).astype(np.float32) * 0.55
    col = col * (1.0 - strap[:, :, None]) + _hex_rgb('#2b2f34')[None, None, :] * strap[:, :, None]
    h = np.clip(gap * 0.72 + grain_v * 0.22 + strap * 0.15, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 2.8)

def _crate(size, base_hex, trim_hex, seed):
    rng = np.random.default_rng(seed)
    base_col, _ = _timber(size, base_hex, seed, planks=5)
    b = int(size * 0.11)
    y = np.arange(size)[:, None]
    x = np.arange(size)[None, :]
    frame = ((x < b) | (x >= size - b) | (y < b) | (y >= size - b))
    diag = np.abs(x - y) < (b * 0.78)
    mask = (frame | diag).astype(np.float32)
    n_fine = _fbm(size, rng, (16, 32))
    tcol = _hex_rgb(trim_hex)[None, None, :] * (0.90 + 0.20 * n_fine[:, :, None])
    col = base_col * (1.0 - mask[:, :, None]) + tcol * mask[:, :, None]
    h = np.clip(0.32 + mask * 0.52 + (n_fine - 0.5) * 0.12, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 3.0)

def _canyon(size, base_hex, seed):
    rng = np.random.default_rng(seed)
    n1 = _fbm(size, rng, (2, 4, 8, 16))
    n2 = _fbm(size, rng, (16, 32, 64))
    y = np.linspace(0, 2 * np.pi, size, endpoint=False)[:, None]
    strata = (np.sin(y * 9.0 + n1 * 3.0) * 0.45 + np.sin(y * 23.0 + n1 * 1.4) * 0.30 + 0.5)
    strata = np.clip(strata, 0.0, 1.0)
    base = _hex_rgb(base_hex)[None, None, :]
    dark = base * 0.58
    light = np.clip(base * 1.24, 0.0, 1.0)
    col = dark * (1.0 - strata[:, :, None]) + light * strata[:, :, None]
    col *= (0.90 + 0.20 * n2[:, :, None])
    h = np.clip(strata * 0.65 + n2 * 0.35, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 3.4)

def _concrete(size, base_hex, seed):
    rng = np.random.default_rng(seed)
    n1 = _fbm(size, rng, (4, 8, 16, 32))
    n2 = _fbm(size, rng, (16, 32, 64))
    col, norm = _masonry(size, 4, 2, 3.0, base_hex, '#454846', seed, jitter=0.06, norm_str=2.2, grout_dip=0.35)
    # Subtle formwork tie holes
    y = np.arange(size)[:, None] % (size // 4)
    x = np.arange(size)[None, :] % (size // 2)
    holes = (((x - 14)**2 + (y - 14)**2 < 7) | ((x - (size // 2 - 14))**2 + (y - 14)**2 < 7)).astype(np.float32)
    col *= (1.0 - holes[:, :, None] * 0.45)
    return np.clip(col * (0.95 + 0.1 * n1[:, :, None]), 0.0, 1.0), norm

def _corrugated(size, base_hex, seed):
    rng = np.random.default_rng(seed)
    n = _fbm(size, rng, (8, 16, 32))
    x = np.linspace(0, 2 * np.pi, size, endpoint=False)[None, :]
    wave = np.sin(x * 16.0) * 0.5 + 0.5
    base = _hex_rgb(base_hex)[None, None, :]
    col = base * (0.76 + 0.36 * wave[:, :, None] + (n[:, :, None] - 0.5) * 0.12)
    h = np.clip(wave * 0.85 + n * 0.15, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 3.2)

def _asphalt(size, base_hex, seed):
    rng = np.random.default_rng(seed)
    n1 = _fbm(size, rng, (8, 16, 32, 64))
    n2 = _fbm(size, rng, (32, 64))
    base = _hex_rgb(base_hex)[None, None, :]
    col = base * (0.82 + 0.32 * n1[:, :, None] + 0.16 * (n2[:, :, None] - 0.5))
    cracks = (np.abs(n1 - 0.5) < 0.008) & (n2 > 0.45)
    cm = cracks.astype(np.float32) * 0.55
    col *= (1.0 - cm[:, :, None])
    h = np.clip(n2 * 0.55 + n1 * 0.35 - cm * 0.5, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 2.0)

def _grass(size, base_hex, seed):
    rng = np.random.default_rng(seed)
    n1 = _fbm(size, rng, (4, 8, 16))
    n2 = _fbm(size, rng, (32, 64))
    base = _hex_rgb(base_hex)[None, None, :]
    col = base * (0.80 + 0.34 * n1[:, :, None] + 0.16 * (n2[:, :, None] - 0.5))
    col[:, :, 0] += (n1 - 0.5) * 0.06
    h = np.clip(n2 * 0.65 + n1 * 0.35, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 1.5)

def _hazard(size, seed):
    y = np.arange(size)[:, None]
    x = np.arange(size)[None, :]
    stripe = (((x + y) // 32) % 2).astype(np.float32)
    rng = np.random.default_rng(seed)
    wear = _fbm(size, rng, (16, 32, 64))
    yel = _hex_rgb('#dfa82a')[None, None, :]
    blk = _hex_rgb('#25282c')[None, None, :]
    col = blk * (1.0 - stripe[:, :, None]) + yel * stripe[:, :, None]
    col *= (0.84 + 0.24 * wear[:, :, None])
    h = np.clip(0.5 + (wear - 0.5) * 0.25, 0.0, 1.0)
    return np.clip(col, 0.0, 1.0), _height_to_normal(h, 1.2)

def build_tex_pair(key, size=256):
    """Generates and caches (color_image, normal_image, uv_scale, normal_strength) per texture key."""
    if key in TEX_CACHE:
        c, n, uv, ns = TEX_CACHE[key]
        if c.name in bpy.data.images and n.name in bpy.data.images:
            return c, n, uv, ns
    specs = {
        # Medieval Castle & Courtyard
        'wall_stone':   (lambda: _masonry(size, 6, 4, 4.0, '#cfc4ad', '#5e5648', 101, jitter=0.16, norm_str=4.2, moss=True), 0.32, 1.15),
        'wall_cap':     (lambda: _masonry(size, 4, 4, 3.0, '#e6dcc5', '#7b7262', 102, jitter=0.10, norm_str=3.0), 0.34, 0.90),
        'cliff':        (lambda: _masonry(size, 5, 3, 5.0, '#968265', '#4b3f2e', 103, jitter=0.18, norm_str=4.4, moss=True), 0.26, 1.15),
        'stone_tile':   (lambda: _masonry(size, 4, 4, 3.0, '#d0c6b2', '#6a6254', 104, jitter=0.11, norm_str=3.0), 0.32, 0.90),
        'grass':        (lambda: _grass(size, '#63c44b', 105), 0.20, 0.65),
        'grass_dark':   (lambda: _grass(size, '#349436', 106), 0.20, 0.65),
        'wood_med':     (lambda: _timber(size, '#b87c42', 107, planks=6), 0.36, 0.95),
        'wood_dark':    (lambda: _timber(size, '#7a4b29', 108, planks=6), 0.36, 0.95),
        # Dust 2 Moroccan Sandstone, Plaster, Brick & Sand
        'sandstone':    (lambda: _masonry(size, 6, 4, 3.2, '#d5ba8a', '#8c724c', 201, jitter=0.12, norm_str=3.6), 0.34, 1.05),
        'trim':         (lambda: _masonry(size, 4, 4, 2.5, '#c2a476', '#7d6644', 202, jitter=0.09, norm_str=2.8), 0.38, 0.85),
        'sand_tile':    (lambda: _masonry(size, 4, 4, 2.8, '#e3cfa6', '#9e8860', 203, jitter=0.09, norm_str=2.6), 0.30, 0.80),
        'plaster':      (lambda: _plaster(size, '#ecdcbe', 204, streak=0.08), 0.26, 0.80),
        'terracotta':   (lambda: _plaster(size, '#cc906c', 205, streak=0.10), 0.26, 0.85),
        'brick':        (lambda: _masonry(size, 8, 4, 3.5, '#a84f38', '#cbb79c', 206, jitter=0.15, norm_str=4.2), 0.44, 1.15),
        'sand':         (lambda: _sand(size, '#dec89b', 207), 0.20, 0.70),
        'dune':         (lambda: _sand(size, '#d6bd90', 208), 0.10, 0.55),
        'timber':       (lambda: _timber(size, '#6e482b', 209, planks=6), 0.42, 1.05),
        'crate':        (lambda: _crate(size, '#b67d46', '#d8a66e', 210), 0.68, 1.05),
        'mil_crate':    (lambda: _crate(size, '#596b48', '#7c8e64', 211), 0.68, 1.05),
        'sandbag':      (lambda: _masonry(size, 5, 2, 5.0, '#d5bc92', '#6a583b', 212, jitter=0.10, norm_str=3.8, grout_dip=0.65), 0.55, 1.10),
        'blue_steel':   (lambda: _corrugated(size, '#285e91', 213), 0.36, 1.05),
        'blue_dark':    (lambda: _corrugated(size, '#1c4266', 214), 0.36, 1.05),
        'red_cont':     (lambda: _corrugated(size, '#9c3b32', 215), 0.36, 1.05),
        'dumpster':     (lambda: _corrugated(size, '#385c42', 216), 0.40, 0.90),
        # Crossfire Canyon & Industrial
        'rock_red':     (lambda: _canyon(size, '#b56a46', 301), 0.20, 1.15),
        'rock_dark':    (lambda: _canyon(size, '#864830', 302), 0.18, 1.15),
        'rock_top':     (lambda: _canyon(size, '#cc845c', 303), 0.20, 1.00),
        'conc':         (lambda: _concrete(size, '#b4b5ae', 304), 0.28, 0.95),
        'conc_dark':    (lambda: _concrete(size, '#757a77', 305), 0.28, 0.95),
        'conc_light':   (lambda: _concrete(size, '#cfcec7', 306), 0.28, 0.90),
        'metal_deck':   (lambda: _corrugated(size, '#7f8992', 307), 0.36, 0.95),
        'hazard':       (lambda: _hazard(size, 308), 0.45, 0.65),
        # Ruined City Coastal
        'asphalt':      (lambda: _asphalt(size, '#3f444c', 401), 0.22, 0.85),
        'sidewalk':     (lambda: _masonry(size, 4, 4, 2.8, '#cfc9bc', '#787368', 402, jitter=0.07, norm_str=2.5), 0.34, 0.80),
        'slate_wall':   (lambda: _plaster(size, '#8f9ea9', 403, streak=0.11), 0.26, 0.85),
        'ground_city':  (lambda: _sand(size, '#b0a082', 404), 0.18, 0.65),
    }
    if key not in specs:
        return None
    fn, uv_scale, norm_str = specs[key]
    c_rgb, n_rgb = fn()
    c_img = _mk_img(f'T_{key}_C', c_rgb, is_color=True)
    ng = NORM_GROUPS.get(key)
    if ng:
        cached_n = NORM_CACHE.get(ng)
        if cached_n is not None and cached_n.name in bpy.data.images:
            n_img = cached_n
        else:
            n_img = _mk_img(f'T_N_{ng}', n_rgb, is_color=False)
            NORM_CACHE[ng] = n_img
    else:
        n_img = _mk_img(f'T_{key}_N', n_rgb, is_color=False)
    TEX_CACHE[key] = (c_img, n_img, uv_scale, norm_str)
    return c_img, n_img, uv_scale, norm_str
