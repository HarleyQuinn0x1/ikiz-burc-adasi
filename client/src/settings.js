const STORAGE_KEY = '101wars_prefs_v2';
const DEFAULTS = { sensitivity: 1.0, volume: 0.45, fov: 75, hat: 'none', skinBlue: 'j_asayis', skinRed: 'k_kamuflaj', skinFfa: 'j_asayis' };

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

/** Persistent Settings & team-specific military uniform/headgear controller. */
export function createSettings(player, audio, ui, onCosmeticsChange) {
  let prefs = { ...DEFAULTS };
  let activeTeam = 'blue';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) prefs = { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {}

  const $ = (id) => document.getElementById(id);
  const modal = $('screen-settings');
  const sensInput = $('set-sens'), sensVal = $('set-sens-val');
  const volInput = $('set-vol'), volVal = $('set-vol-val');
  const fovInput = $('set-fov'), fovVal = $('set-fov-val');
  const hatSel = $('setting-hat'), skinSel = $('setting-skin');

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
    player?.setSensitivity?.(prefs.sensitivity);
    player?.setBaseFov?.(prefs.fov);
    audio?.setVolume?.(prefs.volume);
    ui?.setAudioVolume?.(prefs.volume);
    if (sensInput) sensInput.value = String(prefs.sensitivity);
    if (sensVal) sensVal.textContent = `${Number(prefs.sensitivity).toFixed(2)}x`;
    if (volInput) volInput.value = String(Math.round(prefs.volume * 100));
    if (volVal) volVal.textContent = `%${Math.round(prefs.volume * 100)}`;
    if (fovInput) fovInput.value = String(prefs.fov);
    if (fovVal) fovVal.textContent = `${prefs.fov}°`;
    if (hatSel) hatSel.value = prefs.hat;
    syncTeamSkins(activeTeam);
  }

  const open = () => { if (modal) modal.classList.remove('hidden'); };
  const close = () => { if (modal) modal.classList.add('hidden'); };

  sensInput?.addEventListener('input', () => { prefs.sensitivity = parseFloat(sensInput.value) || 1.0; apply(); save(); });
  volInput?.addEventListener('input', () => { prefs.volume = (parseFloat(volInput.value) || 0) / 100; apply(); save(); });
  fovInput?.addEventListener('input', () => { prefs.fov = parseInt(fovInput.value, 10) || 75; apply(); save(); });
  $('btn-settings-reset')?.addEventListener('click', () => {
    prefs = { ...DEFAULTS, hat: prefs.hat, skinBlue: prefs.skinBlue, skinRed: prefs.skinRed, skinFfa: prefs.skinFfa };
    apply(); save();
  });
  $('btn-settings-close')?.addEventListener('click', close);
  modal?.addEventListener('click', (e) => { if (e.target === modal) close(); });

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
    open, close, syncTeamSkins,
    getPrefs: () => ({ ...prefs }),
    applyCosmeticsToServer: (team = activeTeam) => {
      const { hat, skin } = syncTeamSkins(team);
      onCosmeticsChange?.(hat, skin);
    },
  };
}
