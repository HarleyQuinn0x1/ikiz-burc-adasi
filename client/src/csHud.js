/** Dedicated 101 CS HUD overlay controller (Redmatch 2 AWP scope, Flashbang whiteout, 8-slot bar). */
export function createCsHud() {
  const $ = (id) => document.getElementById(id);
  const hudEl = $('hud');
  const csScopeEl = $('cs-scope'), csFlashEl = $('cs-flash-overlay');
  const csGunEl = $('cs-gun-name'), csAmmoEl = $('cs-ammo-text'), csRelEl = $('cs-reload-hint');
  const csSlots = Array.from(document.querySelectorAll('#cs-weapon-bar .cs-slot'));
  let flashFadeTimer = null;

  function reset() {
    csScopeEl?.classList.add('hidden');
    hudEl?.classList.remove('scoped');
    if (csFlashEl) csFlashEl.style.opacity = '0';
  }

  function setScope(on, isPlaying = true) {
    const a = Boolean(on) && isPlaying;
    csScopeEl?.classList.toggle('hidden', !a);
    hudEl?.classList.toggle('scoped', a);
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
    if (csGunEl) csGunEl.textContent = st.name || '';
    if (csAmmoEl) csAmmoEl.textContent = st.res !== null ? `${st.mag} / ${st.res}` : `${st.mag}`;
    if (csRelEl) csRelEl.textContent = st.reloading ? 'DOLDURULUYOR...' : (st.res !== null && st.mag <= 0 ? '[R] DOLDUR' : '');
    const owned = new Set(st.owned || [0]);
    const lbls = ['Bıçak', 'Tabanca', 'SMG', 'Tüfek', 'AWP', `HE (${st.nades?.he ?? 0})`, `Flaş (${st.nades?.flash ?? 0})`, `Sis (${st.nades?.smoke ?? 0})`];
    csSlots.forEach((el, i) => {
      const sp = el.querySelector('span');
      if (sp) sp.textContent = lbls[i];
      el.classList.toggle('active', i === st.activeSlot);
      el.classList.toggle('unowned', !owned.has(i));
      el.classList.toggle('empty', i >= 5 && (st.nades?.[['he', 'flash', 'smoke'][i - 5]] ?? 0) <= 0);
    });
  }

  return { reset, setScope, triggerFlash, update };
}
