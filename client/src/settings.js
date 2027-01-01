const STORAGE_KEY = '101wars_prefs_v2';
const DEFAULTS = {
  sensitivity: 1.0, volume: 0.45, fov: 75, quality: 'high',
  chColor: '#ffffff', chThick: 2, chLen: 7, chGap: 4, chDot: true, chOutline: true,
  hat: 'none', skinBlue: 'j_asayis', skinRed: 'k_kamuflaj', skinFfa: 'j_asayis',
};

const CH_PRESETS = {
  classic: { chColor: '#ffffff', chThick: 2, chLen: 7, chGap: 4, chDot: true, chOutline: true },
  cspro: { chColor: '#00ff66', chThick: 2, chLen: 6, chGap: 3, chDot: false, chOutline: true },
  dot: { chColor: '#00e5ff', chThick: 4, chLen: 0, chGap: 0, chDot: true, chOutline: true },
};

const TEAM_SKIN_OPTIONS = {
  blue: [
    { value: 'j_asayis', label: 'Asayiş Üniforması' },
    { value: 'j_col', label: 'Çöl Kamuflajı' },
  ],
  red: [
    { value: 'k_kamuflaj', label: 'Yeşil Kamuflaj' },
    { value: 'k_harici', label: 'Harici Kıyafet' },
  ],
  ffa: [
    { value: 'j_asayis', label: 'Jandarma Asayiş' },
    { value: 'j_col', label: 'Jandarma Çöl Kamuflajı' },
    { value: 'k_kamuflaj', label: 'TSK Yeşil Kamuflaj' },
    { value: 'k_harici', label: 'TSK Harici Kıyafet' },
  ],
};

const clamp = (v, min, max, fb) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
};

function sanitize(p) {
  const hex = typeof p?.chColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.chColor) ? p.chColor.toLowerCase() : DEFAULTS.chColor;
  const chLenRaw = Math.round(clamp(p?.chLen, 0, 18, DEFAULTS.chLen));
  const chLen = chLenRaw === 0 ? 0 : Math.max(3, chLenRaw);
  const chDot = chLen === 0 ? true : (p?.chDot !== undefined ? Boolean(p.chDot) : DEFAULTS.chDot);
  const quality = p?.quality === 'low' || p?.quality === 'medium' ? p.quality : 'high';
  return {
    sensitivity: Math.round(clamp(p?.sensitivity, 0.1, 4.0, DEFAULTS.sensitivity) * 100) / 100,
    volume: clamp(p?.volume, 0, 1, DEFAULTS.volume),
    fov: Math.round(clamp(p?.fov, 65, 100, DEFAULTS.fov)),
    quality,
    chColor: hex,
    chThick: Math.round(clamp(p?.chThick, 1, 6, DEFAULTS.chThick)),
    chLen,
    chGap: Math.round(clamp(p?.chGap, 0, 16, DEFAULTS.chGap)),
    chDot,
    chOutline: p?.chOutline !== undefined ? Boolean(p.chOutline) : DEFAULTS.chOutline,
    hat: typeof p?.hat === 'string' ? p.hat : DEFAULTS.hat,
    skinBlue: typeof p?.skinBlue === 'string' ? p.skinBlue : DEFAULTS.skinBlue,
    skinRed: typeof p?.skinRed === 'string' ? p.skinRed : DEFAULTS.skinRed,
    skinFfa: typeof p?.skinFfa === 'string' ? p.skinFfa : DEFAULTS.skinFfa,
  };
}

/** Persistent Settings, Custom Crosshair & team-specific military uniform/headgear controller. */
export function createSettings(player, audio, ui, onCosmeticsChange, onQualityChange) {
  let prefs = { ...DEFAULTS };
  let activeTeam = 'blue';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) prefs = sanitize({ ...DEFAULTS, ...JSON.parse(raw) });
  } catch {}

  const $ = (id) => document.getElementById(id);
  const modal = $('screen-settings');
  const sensInput = $('set-sens'), sensNum = $('set-sens-num'), sensVal = $('set-sens-val');
  const volInput = $('set-vol'), volVal = $('set-vol-val');
  const fovInput = $('set-fov'), fovVal = $('set-fov-val'), qualitySel = $('set-quality');
  const hatSel = $('setting-hat'), skinSel = $('setting-skin');
  const chPreview = $('ch-preview-rig'), chColorInput = $('set-ch-color'), chColorVal = $('set-ch-color-val');
  const chThickInput = $('set-ch-thick'), chThickVal = $('set-ch-thick-val');
  const chLenInput = $('set-ch-len'), chLenVal = $('set-ch-len-val');
  const chGapInput = $('set-ch-gap'), chGapVal = $('set-ch-gap-val');
  const chDotInput = $('set-ch-dot'), chOutlineInput = $('set-ch-outline');
  const swatches = Array.from(document.querySelectorAll('.ch-swatch'));
  const presetBtns = Array.from(document.querySelectorAll('[data-ch-preset]'));

  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {} };
  const getSkinKey = (team) => (team === 'red' ? 'skinRed' : team === 'ffa' ? 'skinFfa' : 'skinBlue');

  function syncTeamSkins(team = 'blue') {
    activeTeam = team === 'red' || team === 'ffa' ? team : 'blue';
    const opts = TEAM_SKIN_OPTIONS[activeTeam];
    const key = getSkinKey(activeTeam);
    if (!opts.some((o) => o.value === prefs[key])) prefs[key] = opts[0].value;
    if (skinSel) {
      const sig = opts.map((o) => o.value).join(',');
      if (skinSel.dataset.sig !== sig) {
        skinSel.innerHTML = opts.map((o) => `<option value="${o.value}">${o.label}</option>`).join('');
        skinSel.dataset.sig = sig;
      }
      skinSel.value = prefs[key];
    }
    return { hat: prefs.hat || 'none', skin: prefs[key] };
  }

  function apply() {
    prefs = sanitize(prefs);
    player?.setSensitivity?.(prefs.sensitivity);
    player?.setBaseFov?.(prefs.fov);
    audio?.setVolume?.(prefs.volume);
    ui?.setAudioVolume?.(prefs.volume);
    ui?.setCrosshairStyle?.({
      color: prefs.chColor, thick: prefs.chThick, len: prefs.chLen,
      gap: prefs.chGap, dot: prefs.chDot, outline: prefs.chOutline,
    });
    if (chPreview) {
      chPreview.style.setProperty('--ch-color', prefs.chColor);
      chPreview.style.setProperty('--ch-thick', `${prefs.chThick}px`);
      chPreview.style.setProperty('--ch-len', `${prefs.chLen}px`);
      chPreview.style.setProperty('--spread', `${prefs.chGap}px`);
      chPreview.classList.toggle('no-dot', !prefs.chDot);
      chPreview.classList.toggle('no-outline', !prefs.chOutline);
    }
    if (sensInput) sensInput.value = String(prefs.sensitivity);
    if (sensNum && document.activeElement !== sensNum) sensNum.value = prefs.sensitivity.toFixed(2);
    if (sensVal) sensVal.textContent = `${prefs.sensitivity.toFixed(2)}x`;
    if (volInput) volInput.value = String(Math.round(prefs.volume * 100));
    if (volVal) volVal.textContent = `%${Math.round(prefs.volume * 100)}`;
    if (fovInput) fovInput.value = String(prefs.fov);
    if (fovVal) fovVal.textContent = `${prefs.fov}°`;
    if (qualitySel) qualitySel.value = prefs.quality;
    onQualityChange?.(prefs.quality);
    if (chColorInput) chColorInput.value = prefs.chColor;
    if (chColorVal) chColorVal.textContent = prefs.chColor.toUpperCase();
    for (const sw of swatches) sw.classList.toggle('active', (sw.dataset.color || '').toLowerCase() === prefs.chColor);
    if (chThickInput) chThickInput.value = String(prefs.chThick);
    if (chThickVal) chThickVal.textContent = `${prefs.chThick}px`;
    if (chLenInput) chLenInput.value = String(prefs.chLen);
    if (chLenVal) chLenVal.textContent = `${prefs.chLen}px`;
    if (chGapInput) chGapInput.value = String(prefs.chGap);
    if (chGapVal) chGapVal.textContent = `${prefs.chGap}px`;
    if (chDotInput) chDotInput.checked = prefs.chDot;
    if (chOutlineInput) chOutlineInput.checked = prefs.chOutline;
    if (hatSel) hatSel.value = prefs.hat;
    syncTeamSkins(activeTeam);
  }

  const open = () => { apply(); modal?.classList.remove('hidden'); };
  const close = () => { modal?.classList.add('hidden'); };

  sensInput?.addEventListener('input', () => { prefs.sensitivity = parseFloat(sensInput.value) || 1.0; apply(); save(); });
  sensNum?.addEventListener('change', () => { prefs.sensitivity = parseFloat(sensNum.value) || 1.0; apply(); sensNum.value = prefs.sensitivity.toFixed(2); save(); });
  volInput?.addEventListener('input', () => { prefs.volume = (parseFloat(volInput.value) || 0) / 100; apply(); save(); });
  fovInput?.addEventListener('input', () => { prefs.fov = parseInt(fovInput.value, 10) || 75; apply(); save(); });
  qualitySel?.addEventListener('change', () => { prefs.quality = qualitySel.value; apply(); save(); });

  for (const sw of swatches) sw.addEventListener('click', () => { prefs.chColor = sw.dataset.color || '#ffffff'; apply(); save(); });
  chColorInput?.addEventListener('input', () => { prefs.chColor = chColorInput.value || '#ffffff'; apply(); save(); });
  chThickInput?.addEventListener('input', () => { prefs.chThick = parseInt(chThickInput.value, 10) || 2; apply(); save(); });
  chLenInput?.addEventListener('input', () => { prefs.chLen = parseInt(chLenInput.value, 10) || 7; apply(); save(); });
  chGapInput?.addEventListener('input', () => { prefs.chGap = parseInt(chGapInput.value, 10); apply(); save(); });
  chDotInput?.addEventListener('change', () => { prefs.chDot = chDotInput.checked; apply(); save(); });
  chOutlineInput?.addEventListener('change', () => { prefs.chOutline = chOutlineInput.checked; apply(); save(); });

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      const preset = CH_PRESETS[btn.dataset.chPreset];
      if (!preset) return;
      prefs = { ...prefs, ...preset };
      apply(); save();
    });
  }

  $('btn-settings-reset')?.addEventListener('click', () => {
    prefs = { ...DEFAULTS, hat: prefs.hat, skinBlue: prefs.skinBlue, skinRed: prefs.skinRed, skinFfa: prefs.skinFfa };
    apply(); save();
  });
  $('btn-settings-close')?.addEventListener('click', close);
  modal?.addEventListener('click', (e) => { if (e.target === modal) close(); });
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && modal && !modal.classList.contains('hidden')) close(); });

  for (const id of ['btn-open-settings-entry', 'btn-open-settings-lobby', 'btn-open-settings-pause']) {
    $(id)?.addEventListener('click', open);
  }

  const emitCos = () => {
    prefs.hat = hatSel?.value || 'none';
    const key = getSkinKey(activeTeam);
    if (skinSel?.value) prefs[key] = skinSel.value;
    save();
    onCosmeticsChange?.(prefs.hat, prefs[key]);
  };
  hatSel?.addEventListener('change', emitCos);
  skinSel?.addEventListener('change', emitCos);

  apply();
  return {
    syncTeamSkins,
    applyCosmeticsToServer: (team = activeTeam) => {
      const { hat, skin } = syncTeamSkins(team);
      onCosmeticsChange?.(hat, skin);
    },
  };
}
