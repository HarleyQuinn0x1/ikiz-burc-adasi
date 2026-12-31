const STORAGE_KEY = '101wars_prefs_v1';
const DEFAULTS = { sensitivity: 1.0, volume: 0.45, fov: 75, hat: 'none', cape: 'none' };

/** Persistent Settings modal controller (Mouse Sensitivity, Volume, FOV & Cosmetics). */
export function createSettings(player, audio, ui, onCosmeticsChange) {
  let prefs = { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) prefs = { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {}

  const $ = (id) => document.getElementById(id);
  const modal = $('screen-settings');
  const sensInput = $('set-sens'), sensVal = $('set-sens-val');
  const volInput = $('set-vol'), volVal = $('set-vol-val');
  const fovInput = $('set-fov'), fovVal = $('set-fov-val');
  const hatSel = $('setting-hat'), capeSel = $('setting-cape');

  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {}
  };

  function apply() {
    player?.setSensitivity?.(prefs.sensitivity);
    player?.setBaseFov?.(prefs.fov);
    audio?.setVolume?.(prefs.volume);
    if (sensInput) sensInput.value = String(prefs.sensitivity);
    if (sensVal) sensVal.textContent = `${Number(prefs.sensitivity).toFixed(2)}x`;
    if (volInput) volInput.value = String(Math.round(prefs.volume * 100));
    if (volVal) volVal.textContent = `%${Math.round(prefs.volume * 100)}`;
    if (fovInput) fovInput.value = String(prefs.fov);
    if (fovVal) fovVal.textContent = `${prefs.fov}°`;
    if (hatSel) hatSel.value = prefs.hat;
    if (capeSel) capeSel.value = prefs.cape;
  }

  const open = () => { if (modal) modal.classList.remove('hidden'); };
  const close = () => { if (modal) modal.classList.add('hidden'); };

  sensInput?.addEventListener('input', () => { prefs.sensitivity = parseFloat(sensInput.value) || 1.0; apply(); save(); });
  volInput?.addEventListener('input', () => { prefs.volume = (parseFloat(volInput.value) || 0) / 100; apply(); save(); });
  fovInput?.addEventListener('input', () => { prefs.fov = parseInt(fovInput.value, 10) || 75; apply(); save(); });
  $('btn-settings-reset')?.addEventListener('click', () => { prefs = { ...DEFAULTS, hat: prefs.hat, cape: prefs.cape }; apply(); save(); });
  $('btn-settings-close')?.addEventListener('click', close);
  modal?.addEventListener('click', (e) => { if (e.target === modal) close(); });

  for (const id of ['btn-open-settings-entry', 'btn-open-settings-lobby', 'btn-open-settings-pause']) {
    $(id)?.addEventListener('click', open);
  }

  const emitCos = () => {
    prefs.hat = hatSel?.value || 'none';
    prefs.cape = capeSel?.value || 'none';
    save();
    onCosmeticsChange?.(prefs.hat, prefs.cape);
  };
  hatSel?.addEventListener('change', emitCos);
  capeSel?.addEventListener('change', emitCos);

  apply();
  return { open, close, getPrefs: () => ({ ...prefs }), applyCosmeticsToServer: () => onCosmeticsChange?.(prefs.hat, prefs.cape) };
}
