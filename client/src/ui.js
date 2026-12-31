import { createCsHud } from './csHud.js';

const WEAPON_ICONS = { sword: '⚔️', spear: '🔱', javelin: '🔱', bow: '🏹', crossbow: '🎯', major_bat: '⚾', awp: '🎯', smg: '🔫', pistol: '🔫', he: '💣', flash: '⚡', cannon: '💣', log: '🪵', barrel: '🛢️', burn: '🔥', deflect: '⚡', pit: '🌊' };
const MODE_LABELS = {
  FFA: 'FFA (Serbest)', TDM_2V2: '2v2 TDM', TDM_3V3: '3v3 TDM',
  DUEL_1V1: '1v1 Düello', DUEL_2V2: '2v2 Düello', DUEL_3V3: '3v3 Düello',
  CTF_1V1: '1v1 Bayrak', CTF_2V2: '2v2 Bayrak', CTF_3V3: '3v3 Bayrak',
};
const esc = (s) =>
  String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createUI(callbacks) {
  const $ = (id) => document.getElementById(id);
  const hudEl = $('hud'), fpsEl = $('fps-counter');
  const dmgVignetteEl = $('damage-vignette'), dmgLayerEl = $('damage-numbers-layer');
  const healthCardEl = document.querySelector('.health-card'), hpDeltaPopEl = $('hp-delta-pop');
  const healthTrailEl = $('health-bar-trail'), healthFillEl = $('health-bar-fill'), healthValueEl = $('health-value');
  const shieldCardEl = document.querySelector('.shield-card'), shieldFillEl = $('shield-bar-fill'), shieldValueEl = $('shield-value');
  const spawnProtectPillEl = $('spawn-protect-pill'), cannonPromptEl = $('cannon-prompt'), crownPillEl = $('crown-pill');
  const gadgetSmokeEl = $('gadget-smoke'), gadgetPaviseEl = $('gadget-pavise');
  const freezeCamEl = $('freeze-cam'), fcKillerEl = $('fc-killer'), fcCaptionEl = $('fc-caption');
  const staminaFillEl = $('stamina-bar-fill'), staminaValueEl = $('stamina-value');
  const crosshairEl = $('crosshair'), hitmarkerEl = $('hitmarker');
  const weaponMeterEl = $('weapon-meter'), weaponMeterLabelEl = $('weapon-meter-label'), weaponMeterFillEl = $('weapon-meter-fill');
  const combatBannerEl = $('combat-banner'), roundBannerEl = $('round-banner'), spectatorBannerEl = $('spectator-banner');
  const respawnToastEl = $('respawn-toast'), killFeedEl = $('kill-feed');
  const weaponSlots = Array.from(document.querySelectorAll('#weapon-bar .weapon-slot'));

  const matchHudEl = $('match-hud'), mhBlueEl = $('mh-blue-score'), mhRedEl = $('mh-red-score');
  const mhModeEl = $('mh-mode'), mhRoundEl = $('mh-round'), ctfHudEl = $('ctf-hud'), ctfBlueEl = $('ctf-blue'), ctfRedEl = $('ctf-red');
  const scoreboardEl = $('scoreboard'), scoreboardRowsEl = $('scoreboard-rows'), moCardsEl = $('mo-cards');

  const screenEntry = $('screen-entry'), screenLobby = $('screen-lobby'), overlayEl = $('overlay'), screenMatchOver = $('screen-match-over');
  const connBadge = $('conn-badge'), nickInput = $('nick-input'), roomCodeInput = $('room-code-input'), entryError = $('entry-error');
  const lobbyCodeEl = $('lobby-code'), lobbyError = $('lobby-error');
  const settingGame = $('setting-game'), settingMode = $('setting-mode'), settingBridge = $('setting-bridge'), settingFF = $('setting-ff'), settingWeapon = $('setting-weapon');
  const soloBridgeSel = $('solo-bridge'), tabMed = $('game-tab-medieval'), tabCs = $('game-tab-cs'), csHud = createCsHud();
  let selectedGame = 'medieval', csVolCb = null;
  const lobbyTeamsEl = $('lobby-teams'), lobbyFfaEl = $('lobby-ffa'), rosterBlue = $('roster-blue'), rosterRed = $('roster-red');
  const btnReady = $('btn-ready'), btnStart = $('btn-start-match'), btnRematch = $('btn-rematch');

  let frameCount = 0, lastFpsSample = performance.now();
  let lastHpText = '', lastShieldText = '', lastStText = '', lastExhausted = false, lastSpread = -1, lastSlot = -2, lastMeterMode = '';
  let activeScreen = 'entry';
  let toastTimer = null, hitmarkerTimer = null, bannerTimer = null, roundTimer = null;
  let dmgHitTimer = null, hpCardTimer = null, shieldCardTimer = null, hpDeltaTimer = null, dmgPoolIdx = 0;

  // Pre-allocated pool of 12 RPG floating damage number DOM nodes
  const dmgPool = [];
  if (dmgLayerEl) {
    for (let i = 0; i < 12; i++) {
      const el = document.createElement('div');
      el.className = 'dmg-float';
      dmgLayerEl.appendChild(el);
      dmgPool.push(el);
    }
  }

  function setScreen(name) {
    activeScreen = name;
    screenEntry.classList.toggle('hidden', name !== 'entry'); screenLobby.classList.toggle('hidden', name !== 'lobby');
    screenMatchOver.classList.toggle('hidden', name !== 'matchOver'); matchHudEl.classList.toggle('hidden', name !== 'playing');
    if (name !== 'playing') {
      overlayEl.classList.add('hidden'); crosshairEl.classList.remove('visible'); scoreboardEl.classList.add('hidden');
      spectatorBannerEl.classList.remove('visible'); hudEl?.classList.remove('spectating'); dmgVignetteEl?.classList.remove('hit', 'low-hp');
      spawnProtectPillEl?.classList.add('hidden'); spawnProtectPillEl?.classList.remove('visible'); healthCardEl?.classList.remove('protected');
      cannonPromptEl?.classList.add('hidden'); cannonPromptEl?.classList.remove('visible', 'cooling');
      ctfHudEl?.classList.add('hidden'); crownPillEl?.classList.add('hidden'); freezeCamEl?.classList.add('hidden'); csHud.reset();
      combatBannerEl?.classList.remove('visible', 'parry'); roundBannerEl?.classList.remove('visible');
    }
    hudEl?.classList.toggle('in-showcase', name === 'matchOver'); hudEl?.classList.toggle('in-menu', name === 'entry' || name === 'lobby');
  }

  const isBotTest = Boolean(callbacks.isBotTest);
  const botTestBar = $('bot-test-bar');
  if (isBotTest && botTestBar) botTestBar.classList.remove('hidden');

  const getNick = () => nickInput.value.trim() || 'Şövalye';
  $('btn-create-room').addEventListener('click', () => { entryError.textContent = ''; callbacks.onCreateRoom?.(getNick()); });
  $('btn-join-room').addEventListener('click', () => {
    const code = roomCodeInput.value.trim().toUpperCase();
    const valid = isBotTest ? /^(?:\d{4}|TEST)$/.test(code) : /^\d{4}$/.test(code);
    if (!valid) { entryError.textContent = '4 haneli geçerli oda kodu girin.'; return; }
    entryError.textContent = ''; callbacks.onJoinRoom?.(code, getNick());
  });
  $('btn-bot-create')?.addEventListener('click', () => { entryError.textContent = ''; callbacks.onBotCreateTest?.(getNick()); });
  $('btn-bot-join')?.addEventListener('click', () => { entryError.textContent = ''; callbacks.onJoinRoom?.('TEST', getNick()); });
  const setGameType = (t) => {
    selectedGame = t === 'cs' ? 'cs' : 'medieval'; const isCs = selectedGame === 'cs';
    tabMed?.classList.toggle('active', !isCs); tabCs?.classList.toggle('active', isCs); hudEl?.classList.toggle('cs-mode', isCs);
    if (soloBridgeSel) soloBridgeSel.style.visibility = isCs ? 'hidden' : 'visible';
    if (settingBridge?.parentElement) settingBridge.parentElement.style.display = isCs ? 'none' : '';
    if (settingGame) settingGame.value = selectedGame;
    const opts = settingWeapon?.options;
    if (opts?.length >= 3) { opts[1].text = isCs ? 'Sadece AWP' : 'Sadece Yakın Dövüş'; opts[2].text = isCs ? 'Sadece Tabanca' : 'Sadece Ok-Arbalet'; }
  };
  tabMed?.addEventListener('click', () => { setGameType('medieval'); callbacks.onSelectGame?.('medieval'); });
  tabCs?.addEventListener('click', () => { setGameType('cs'); callbacks.onSelectGame?.('cs'); });
  $('btn-solo').addEventListener('click', () => { setScreen('playing'); matchHudEl.classList.add('hidden'); callbacks.onSoloStart?.(soloBridgeSel?.value === 'true', selectedGame); });
  $('btn-copy-code').addEventListener('click', () => navigator.clipboard?.writeText(lobbyCodeEl.textContent).catch(() => {}));
  $('btn-leave-room').addEventListener('click', () => { callbacks.onLeaveRoom?.(); setScreen('entry'); });
  settingGame?.addEventListener('change', () => { setGameType(settingGame.value); callbacks.onUpdateSettings?.({ gameType: settingGame.value }); });
  settingMode.addEventListener('change', () => callbacks.onUpdateSettings?.({ mode: settingMode.value }));
  settingBridge?.addEventListener('change', () => callbacks.onUpdateSettings?.({ crumblingBridge: settingBridge.value === 'true' }));
  settingFF.addEventListener('change', () => callbacks.onUpdateSettings?.({ friendlyFire: settingFF.value === 'true' }));
  settingWeapon.addEventListener('change', () => callbacks.onUpdateSettings?.({ weaponMode: settingWeapon.value }));
  $('btn-join-blue').addEventListener('click', () => callbacks.onSwitchTeam?.('blue')); $('btn-join-red').addEventListener('click', () => callbacks.onSwitchTeam?.('red'));
  btnReady.addEventListener('click', () => callbacks.onToggleReady?.()); btnStart.addEventListener('click', () => { lobbyError.textContent = ''; callbacks.onStartMatch?.(); });
  $('play-btn').addEventListener('click', () => callbacks.onResumeClick?.()); overlayEl.addEventListener('click', (e) => { if (e.target === overlayEl) callbacks.onResumeClick?.(); });
  $('btn-pause-menu').addEventListener('click', () => callbacks.onReturnMenu?.()); btnRematch.addEventListener('click', () => callbacks.onRematch?.()); $('btn-return-lobby').addEventListener('click', () => callbacks.onReturnLobby?.());

  function updateFPS(nowMs) {
    frameCount += 1;
    const elapsed = nowMs - lastFpsSample;
    if (elapsed >= 250) {
      fpsEl.textContent = `FPS: ${Math.round((frameCount * 1000) / elapsed)}`;
      frameCount = 0; lastFpsSample = nowMs;
    }
  }

  function updateVitals(hp, maxHp, st, maxSt, exhausted) {
    const ch = Math.max(0, Math.min(maxHp, hp));
    const ht = `${Math.round(ch)} / ${maxHp}`;
    if (ht !== lastHpText) {
      const pct = `${(ch / maxHp) * 100}%`;
      healthFillEl.style.width = pct;
      if (healthTrailEl) healthTrailEl.style.width = pct;
      healthValueEl.textContent = ht;
      lastHpText = ht;
    }
    if (dmgVignetteEl) dmgVignetteEl.classList.toggle('low-hp', activeScreen === 'playing' && ch > 0 && ch <= 35);
    const cs = Math.max(0, Math.min(maxSt, st)), stt = `${Math.round(cs)}`;
    if (stt !== lastStText) { staminaFillEl.style.width = `${(cs / maxSt) * 100}%`; staminaValueEl.textContent = stt; lastStText = stt; }
    if (exhausted !== lastExhausted) { staminaFillEl.classList.toggle('exhausted', exhausted); lastExhausted = exhausted; }
  }

  function updateShield(shield, maxShield = 50) {
    const c = Math.max(0, Math.min(maxShield, shield));
    const t = `${Math.round(c)} / ${maxShield}`;
    if (t !== lastShieldText) {
      if (shieldFillEl) shieldFillEl.style.width = `${(c / maxShield) * 100}%`;
      if (shieldValueEl) shieldValueEl.textContent = t;
      lastShieldText = t;
    }
  }

  function triggerShieldGain(amount) {
    if (shieldCardEl) {
      shieldCardEl.classList.remove('gained');
      void shieldCardEl.offsetWidth;
      shieldCardEl.classList.add('gained');
      if (shieldCardTimer) clearTimeout(shieldCardTimer);
      shieldCardTimer = window.setTimeout(() => shieldCardEl.classList.remove('gained'), 420);
    }
    if (hpDeltaPopEl) {
      hpDeltaPopEl.textContent = `+${Math.round(amount)}`;
      hpDeltaPopEl.className = 'heal';
      if (hpDeltaTimer) clearTimeout(hpDeltaTimer);
      hpDeltaTimer = window.setTimeout(() => { hpDeltaPopEl.className = ''; }, 950);
    }
  }

  function setSpawnProtect(active, sec = 0) {
    const on = Boolean(active) && activeScreen === 'playing';
    if (spawnProtectPillEl) {
      spawnProtectPillEl.classList.toggle('hidden', !on);
      spawnProtectPillEl.classList.toggle('visible', on);
      if (on) spawnProtectPillEl.textContent = `DOĞUŞ KORUMASI ${sec > 0 ? sec.toFixed(1) + 's' : ''}`.trim();
    }
    healthCardEl?.classList.toggle('protected', on);
  }

  function setCannonPrompt(text, ready = true) {
    if (!cannonPromptEl) return;
    if (!text || activeScreen !== 'playing') {
      cannonPromptEl.classList.add('hidden');
      cannonPromptEl.classList.remove('visible', 'cooling');
      return;
    }
    cannonPromptEl.textContent = text;
    cannonPromptEl.classList.remove('hidden');
    cannonPromptEl.classList.add('visible');
    cannonPromptEl.classList.toggle('cooling', !ready);
  }

  function spawnDamageNumber(x, y, amount, variant = 'normal') {
    if (!dmgPool.length) return;
    const el = dmgPool[dmgPoolIdx++ % dmgPool.length];
    const jx = (Math.random() - 0.5) * 18, jy = (Math.random() - 0.5) * 10;
    el.className = `dmg-float ${variant}`;
    el.textContent = variant === 'heal' ? `+${Math.round(amount)}` : `-${Math.round(amount)}${variant === 'crit' ? '!' : ''}`;
    el.style.left = `${x + jx}px`; el.style.top = `${y + jy}px`;
    void el.offsetWidth;
    el.classList.add('active');
  }

  function triggerSelfDamage(amount, newHp) {
    if (dmgVignetteEl) {
      dmgVignetteEl.classList.add('hit');
      if (dmgHitTimer) clearTimeout(dmgHitTimer);
      dmgHitTimer = window.setTimeout(() => dmgVignetteEl.classList.remove('hit'), 260);
      dmgVignetteEl.classList.toggle('low-hp', newHp > 0 && newHp <= 35);
    }
    if (healthCardEl) {
      healthCardEl.classList.remove('damaged', 'healed');
      void healthCardEl.offsetWidth;
      healthCardEl.classList.add('damaged');
      if (hpCardTimer) clearTimeout(hpCardTimer);
      hpCardTimer = window.setTimeout(() => healthCardEl.classList.remove('damaged'), 280);
    }
    if (hpDeltaPopEl) {
      hpDeltaPopEl.textContent = `-${Math.round(amount)}`;
      hpDeltaPopEl.className = 'dmg';
      if (hpDeltaTimer) clearTimeout(hpDeltaTimer);
      hpDeltaTimer = window.setTimeout(() => { hpDeltaPopEl.className = ''; }, 900);
    }
  }

  function triggerSelfHeal(amount, newHp) {
    if (dmgVignetteEl) dmgVignetteEl.classList.toggle('low-hp', newHp > 0 && newHp <= 35);
    if (healthCardEl) {
      healthCardEl.classList.remove('damaged', 'healed');
      void healthCardEl.offsetWidth;
      healthCardEl.classList.add('healed');
      if (hpCardTimer) clearTimeout(hpCardTimer);
      hpCardTimer = window.setTimeout(() => healthCardEl.classList.remove('healed'), 420);
    }
    if (hpDeltaPopEl) {
      hpDeltaPopEl.textContent = `+${Math.round(amount)}`;
      hpDeltaPopEl.className = 'heal';
      if (hpDeltaTimer) clearTimeout(hpDeltaTimer);
      hpDeltaTimer = window.setTimeout(() => { hpDeltaPopEl.className = ''; }, 950);
    }
  }

  function setPointerLocked(locked) {
    if (activeScreen !== 'playing') return;
    if (isBotTest) {
      overlayEl.classList.toggle('hidden', true);
      crosshairEl.classList.add('visible');
      return;
    }
    overlayEl.classList.toggle('hidden', locked);
    crosshairEl.classList.toggle('visible', locked);
  }

  function setPauseVisible(visible) {
    if (activeScreen !== 'playing') return;
    overlayEl.classList.toggle('hidden', !visible);
    crosshairEl.classList.toggle('visible', !visible);
  }

  function setConnectionStatus(online) {
    connBadge.textContent = online ? 'Sunucu Bağlı' : 'Sunucu Çevrimdışı';
    connBadge.className = `conn-badge ${online ? 'online' : 'offline'}`;
  }

  function showLobby(room, selfId) {
    setScreen('lobby'); lobbyCodeEl.textContent = room.code; lobbyError.textContent = '';
    const isHost = room.hostId === selfId, isTeam = room.settings.mode !== 'FFA';
    settingMode.value = room.settings.mode; settingFF.value = String(Boolean(room.settings.friendlyFire));
    settingWeapon.value = room.settings.weaponMode;
    if (settingBridge) { settingBridge.value = String(Boolean(room.settings.crumblingBridge)); settingBridge.disabled = !isHost; }
    if (settingGame) { settingGame.value = room.settings.gameType || 'medieval'; settingGame.disabled = !isHost; }
    setGameType(room.settings.gameType || 'medieval');
    settingMode.disabled = !isHost; settingFF.disabled = !isHost; settingWeapon.disabled = !isHost;
    lobbyTeamsEl.classList.toggle('hidden', !isTeam); lobbyFfaEl.classList.toggle('hidden', isTeam);
    const rowHtml = (p) => `<div class="roster-item"><span><span class="roster-dot" style="background:${p.color}"></span>${esc(p.name)}${p.id === room.hostId ? ' 👑' : ''}${p.epithet ? ` <span class="lobby-epithet">${esc(p.epithet)}</span>` : ''}</span>${p.ready ? '<span class="badge-ready">Hazır</span>' : '<span class="badge-wait">Bekliyor</span>'}</div>`;
    if (isTeam) {
      rosterBlue.innerHTML = room.players.filter((p) => p.team === 'blue').map(rowHtml).join('') || '<div class="badge-wait">Boş</div>';
      rosterRed.innerHTML = room.players.filter((p) => p.team === 'red').map(rowHtml).join('') || '<div class="badge-wait">Boş</div>';
    } else lobbyFfaEl.innerHTML = room.players.map(rowHtml).join('');
    const me = room.players.find((p) => p.id === selfId);
    btnReady.textContent = me?.ready ? 'Hazır İptal' : 'Hazır Ver';
    btnReady.classList.toggle('hidden', isHost); btnStart.classList.toggle('hidden', !isHost);
  }

  function enterMatchUI(room) {
    killFeedEl.innerHTML = ''; setScreen('playing');
    document.activeElement?.blur?.();
    if (isBotTest) { overlayEl.classList.add('hidden'); crosshairEl.classList.add('visible'); }
    else {
      const locked = Boolean(document.pointerLockElement);
      overlayEl.classList.toggle('hidden', locked);
      crosshairEl.classList.toggle('visible', locked);
    }
    mhModeEl.textContent = MODE_LABELS[room.settings.mode] || room.settings.mode;
    mhBlueEl.textContent = String(room.scores?.blue ?? 0); mhRedEl.textContent = String(room.scores?.red ?? 0);
    mhRoundEl.textContent = room.settings.mode.startsWith('DUEL_') ? `Raund ${room.round || 1}` : '';
  }

  function updateMatchHUD(snap) {
    mhModeEl.textContent = MODE_LABELS[snap.mode] || snap.mode;
    mhBlueEl.textContent = String(snap.scores?.blue ?? 0); mhRedEl.textContent = String(snap.scores?.red ?? 0);
    mhRoundEl.textContent = snap.mode?.startsWith('DUEL_') ? `Raund ${snap.round || 1}` : '';
  }

  function updateScoreboard(players, mode, selfId) {
    const sorted = [...players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    const tl = (p) => mode === 'FFA' ? 'FFA' : p.team === 'blue' ? 'Jandarma' : 'TSK Kara';
    scoreboardRowsEl.innerHTML = sorted.map((p) => `<div class="sb-row ${p.id === selfId ? 'self' : ''}"><span><span class="roster-dot" style="background:${p.color}"></span>${esc(p.name)}</span><span>${tl(p)}</span><span>${p.kills}</span><span>${p.deaths}</span><span>${p.ping}ms</span></div>`).join('');
  }

  function updateCtfHUD(flags) {
    if (!ctfHudEl) return;
    if (!flags || activeScreen !== 'playing') { ctfHudEl.classList.add('hidden'); return; }
    ctfHudEl.classList.remove('hidden');
    const lbl = (f) => (f?.state === 'carried' ? 'Taşınıyor!' : f?.state === 'dropped' ? 'Düştü!' : 'Üste');
    if (ctfBlueEl) ctfBlueEl.textContent = `🚩 Jandarma: ${lbl(flags.blue)}`;
    if (ctfRedEl) ctfRedEl.textContent = `🚩 TSK: ${lbl(flags.red)}`;
  }

  function setSpearCooldown(sec) {
    const label = weaponSlots[1]?.querySelector('span');
    if (label) label.textContent = sec > 0 ? `Mızrak (${Math.ceil(sec)}s)` : 'Mızrak';
    weaponSlots[1]?.classList.toggle('cooldown', sec > 0);
  }

  function setDuelMode(isDuel) { shieldCardEl?.classList.toggle('hidden', Boolean(isDuel)); }
  function setCrownBadge(active) { crownPillEl?.classList.toggle('hidden', !active || activeScreen !== 'playing'); }
  function updateGadgets(smokeCd, paviseCd) {
    if (gadgetSmokeEl) {
      const s = Math.ceil(smokeCd || 0);
      gadgetSmokeEl.classList.toggle('cooling', s > 0);
      const sp = gadgetSmokeEl.querySelector('span'); if (sp) sp.textContent = s > 0 ? `Sis (${s}s)` : 'Sis';
    }
    if (gadgetPaviseEl) {
      const p = Math.ceil(paviseCd || 0);
      gadgetPaviseEl.classList.toggle('cooling', p > 0);
      const sp = gadgetPaviseEl.querySelector('span'); if (sp) sp.textContent = p > 0 ? `Siper (${p}s)` : 'Siper';
    }
  }
  function showFreezeCam(killerName, caption) {
    if (!freezeCamEl) return;
    hudEl?.classList.add('in-freezecam'); freezeCamEl.classList.remove('hidden', 'flash-done'); void freezeCamEl.offsetWidth; freezeCamEl.classList.add('flash-done');
    if (fcKillerEl) fcKillerEl.textContent = killerName || 'Düşman'; if (fcCaptionEl) fcCaptionEl.textContent = caption || 'Fotoğrafın çekildi!';
  }
  function hideFreezeCam() { hudEl?.classList.remove('in-freezecam'); freezeCamEl?.classList.add('hidden'); }

  function addKillFeed(data) {
    const icon = WEAPON_ICONS[data.weapon] || '⚔️';
    const kc = data.killerTeam === 'blue' ? 'kf-blue' : data.killerTeam === 'red' ? 'kf-red' : '';
    const vc = data.victimTeam === 'blue' ? 'kf-blue' : data.victimTeam === 'red' ? 'kf-red' : '';
    const item = document.createElement('div');
    item.className = `kf-item${data.funnyText ? ' funny' : ''}${data.headshot ? ' headshot' : ''}`;
    if (data.funnyText) item.innerHTML = `<span class="kf-icon">${icon}</span><span>${esc(data.funnyText)}</span>`;
    else item.innerHTML = data.killerName ? `<span class="${kc}">${esc(data.killerName)}</span><span class="kf-icon">${icon}</span><span class="${vc}">${esc(data.victimName)}</span>` : `<span class="kf-icon">🌊</span><span class="${vc}">${esc(data.victimName)}</span>`;
    killFeedEl.prepend(item);
    while (killFeedEl.children.length > 5) killFeedEl.lastChild.remove();
    window.setTimeout(() => item.remove(), 7000);
  }

  function showMatchOver(data, isHost) {
    setScreen('matchOver');
    $('mo-winner').textContent = data.winnerLabel || 'MAÇ BİTTİ';
    $('mo-score').textContent = data.mode === 'FFA' ? 'K/D Sıralaması — İlk 4' : `Jandarma ${data.scores?.blue ?? 0} — ${data.scores?.red ?? 0} TSK Kara`;
    const top4 = Array.isArray(data.top4) && data.top4.length ? data.top4 : [];
    const accent = (t) => (t === 'blue' ? '#3b82f6' : t === 'red' ? '#ef4444' : '#f59e0b');
    if (moCardsEl) {
      moCardsEl.innerHTML = top4.map((p, i) => `
        <div class="cs-card ${i === 0 ? 'mvp' : ''}" style="--card-accent:${p.color || accent(p.team)}">
          <div class="cs-card-top"><span class="cs-rank">#${i + 1}</span><span class="cs-kd">${p.kd.toFixed(2)} <small>K/D</small></span></div>
          <div class="cs-stats"><span>${p.kills}K / ${p.deaths}D</span><span>%${p.hsPct} HS</span></div>
          <div class="cs-name">${esc(p.name)}</div>
          <div class="cs-title">${esc(p.title)}</div>
        </div>`).join('');
    }
    btnRematch.classList.toggle('hidden', !isHost);
  }

  return {
    updateFPS, updateVitals, updateShield, triggerShieldGain, setSpawnProtect, setCannonPrompt,
    updateCtfHUD, setSpearCooldown, setDuelMode, setCrownBadge, updateGadgets, showFreezeCam, hideFreezeCam,
    setGameType, getSelectedGame: () => selectedGame, setCsAudioVolHook: (fn) => { csVolCb = fn; }, setAudioVolume: (v) => csVolCb?.(v),
    setCsScope: (on) => csHud.setScope(on, activeScreen === 'playing'),
    triggerCsFlash: (s) => csHud.triggerFlash(s),
    updateCsHud: (st) => csHud.update(st),
    setPointerLocked, setPauseVisible, setConnectionStatus,
    getActiveScreen: () => activeScreen, showEntry: () => setScreen('entry'),
    showLobby, enterMatchUI, updateMatchHUD, updateScoreboard, addKillFeed, showMatchOver,
    spawnDamageNumber, triggerSelfDamage, triggerSelfHeal,
    setEntryError: (m) => { entryError.textContent = m || ''; }, setLobbyError: (m) => { lobbyError.textContent = m || ''; },
    setScoreboardVisible: (v) => { if (activeScreen === 'playing') scoreboardEl.classList.toggle('hidden', !v); },
    setSpectatorBanner: (v) => { const a = Boolean(v); spectatorBannerEl.classList.toggle('visible', a); hudEl?.classList.toggle('spectating', a); if (a) dmgVignetteEl?.classList.remove('hit', 'low-hp'); },
    setRoundBanner: (t, ms = 2000) => { if (roundTimer) clearTimeout(roundTimer); if (!t) { roundBannerEl.classList.remove('visible'); return; } roundBannerEl.textContent = t; roundBannerEl.classList.add('visible'); roundTimer = window.setTimeout(() => roundBannerEl.classList.remove('visible'), ms); },
    setCrosshairSpread: (px) => { if (px !== lastSpread) { crosshairEl.style.setProperty('--spread', `${px}px`); lastSpread = px; } },
    setActiveWeapon: (idx) => { if (idx === lastSlot) return; lastSlot = idx; weaponSlots.forEach((el, i) => el.classList.toggle('active', i === idx)); },
    setAllowedWeapons: (slots) => { weaponSlots.forEach((el, i) => el.classList.toggle('disabled', !slots.includes(i))); },
    setOwnedWeapons: (slots) => { weaponSlots.forEach((el, i) => el.classList.toggle('unowned', !slots.includes(i))); },
    setWeaponMeter: (label, ratio, mode) => {
      if (mode === 'hidden') { if (lastMeterMode !== 'hidden') { weaponMeterEl.classList.remove('visible', 'parry', 'bow', 'bow-low', 'reload', 'fire'); lastMeterMode = 'hidden'; } return; }
      if (mode !== lastMeterMode) { weaponMeterEl.classList.remove('parry', 'bow', 'bow-low', 'reload', 'fire'); weaponMeterEl.classList.add('visible', mode); lastMeterMode = mode; }
      weaponMeterLabelEl.textContent = label; weaponMeterFillEl.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    },
    flashHitmarker: (isParry = false) => { hitmarkerEl.classList.toggle('parry', isParry); hitmarkerEl.classList.add('visible'); if (hitmarkerTimer) clearTimeout(hitmarkerTimer); hitmarkerTimer = window.setTimeout(() => hitmarkerEl.classList.remove('visible', 'parry'), isParry ? 240 : 120); },
    showCombatBanner: (text, isParry = false) => { combatBannerEl.textContent = text; combatBannerEl.classList.toggle('parry', isParry); combatBannerEl.classList.add('visible'); if (bannerTimer) clearTimeout(bannerTimer); bannerTimer = window.setTimeout(() => combatBannerEl.classList.remove('visible', 'parry'), 1100); },
    showRespawnNotice: () => { respawnToastEl.classList.add('visible'); if (toastTimer) clearTimeout(toastTimer); toastTimer = window.setTimeout(() => respawnToastEl.classList.remove('visible'), 2200); },
  };
}
