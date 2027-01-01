/** Dedicated 101 CS HUD overlay controller (Redmatch 2 AWP scope, Flashbang whiteout, 8-slot bar). */
export function createCsHud() {
  const $ = (id) => document.getElementById(id);
  const hudEl = $('hud');
  const csScopeEl = $('cs-scope'), csFlashEl = $('cs-flash-overlay');
  const csGunEl = $('cs-gun-name'), csAmmoEl = $('cs-ammo-text'), csRelEl = $('cs-reload-hint');
  const csSlots = Array.from(document.querySelectorAll('#cs-weapon-bar .cs-slot'));
  const csSlotLabels = csSlots.map((el) => el.querySelector('span'));
  const BASE_LABELS = ['Bıçak', 'Tabanca', 'SMG', 'Tüfek', 'AWP'];
  let flashFadeTimer = null, lastSig = '', lastSx = '', lastSy = '', lastSb = '';

  function resetScopeMotion() {
    if (!csScopeEl) return;
    if (lastSx !== '0.0px') { lastSx = '0.0px'; csScopeEl.style.setProperty('--scope-x', lastSx); }
    if (lastSy !== '0.0px') { lastSy = '0.0px'; csScopeEl.style.setProperty('--scope-y', lastSy); }
    if (lastSb !== '0.0px') { lastSb = '0.0px'; csScopeEl.style.setProperty('--scope-blur', lastSb); }
  }

  function updateScopeMotion(xPx = 0, yPx = 0, blurPx = 0) {
    if (!csScopeEl) return;
    const sx = `${(Math.round(xPx * 2) / 2).toFixed(1)}px`;
    const sy = `${(Math.round(yPx * 2) / 2).toFixed(1)}px`;
    const sb = `${(Math.round(Math.max(0, blurPx) * 5) / 5).toFixed(1)}px`;
    if (sx !== lastSx) { lastSx = sx; csScopeEl.style.setProperty('--scope-x', sx); }
    if (sy !== lastSy) { lastSy = sy; csScopeEl.style.setProperty('--scope-y', sy); }
    if (sb !== lastSb) { lastSb = sb; csScopeEl.style.setProperty('--scope-blur', sb); }
  }

  function reset() {
    csScopeEl?.classList.add('hidden');
    hudEl?.classList.remove('scoped');
    resetScopeMotion();
    if (csFlashEl) csFlashEl.style.opacity = '0';
  }

  function setScope(on, isPlaying = true) {
    const a = Boolean(on) && isPlaying;
    csScopeEl?.classList.toggle('hidden', !a);
    hudEl?.classList.toggle('scoped', a);
    if (!a) resetScopeMotion();
  }

  function triggerFlash(s) {
    if (!csFlashEl) return;
    if (flashFadeTimer) clearTimeout(flashFadeTimer);
    const v = Math.max(0, Math.min(1, s || 0));
    csFlashEl.style.transition = 'none';
    csFlashEl.style.opacity = String(v);
    if (v > 0.02) {
      void csFlashEl.offsetWidth;
      flashFadeTimer = window.setTimeout(() => {
        csFlashEl.style.transition = `opacity ${0.9 + v * 2.2}s ease-out`;
        csFlashEl.style.opacity = '0';
      }, 180 + v * 900);
    }
  }

  function update(st) {
    if (!st) return;
    const he = st.nades?.he ?? 0, fl = st.nades?.flash ?? 0, sm = st.nades?.smoke ?? 0;
    const ownMask = (st.owned || [0]).reduce((m, s) => m | (1 << s), 0);
    const sig = `${st.activeSlot}|${st.name}|${st.mag}|${st.res}|${st.reloading ? 1 : 0}|${he}|${fl}|${sm}|${ownMask}`;
    if (sig === lastSig) return;
    lastSig = sig;
    if (csGunEl) csGunEl.textContent = st.name || '';
    if (csAmmoEl) csAmmoEl.textContent = st.res !== null ? `${st.mag} / ${st.res}` : `${st.mag}`;
    if (csRelEl) csRelEl.textContent = st.reloading ? 'DOLDURULUYOR...' : (st.res !== null && st.mag <= 0 ? '[R] DOLDUR' : '');
    for (let i = 0; i < csSlots.length; i++) {
      const sp = csSlotLabels[i];
      if (sp) sp.textContent = i < 5 ? BASE_LABELS[i] : i === 5 ? `HE (${he})` : i === 6 ? `Flaş (${fl})` : `Sis (${sm})`;
      const el = csSlots[i];
      el.classList.toggle('active', i === st.activeSlot);
      el.classList.toggle('unowned', (ownMask & (1 << i)) === 0);
      el.classList.toggle('empty', (i === 5 && he <= 0) || (i === 6 && fl <= 0) || (i === 7 && sm <= 0));
    }
  }

  return { reset, setScope, updateScopeMotion, triggerFlash, update };
}
