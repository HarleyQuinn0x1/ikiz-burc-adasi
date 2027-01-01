const SHOP_SECTIONS = [
  {
    title: 'SİLAHLAR',
    items: [
      { id: 'knife', name: 'Bıçak', price: 0, slot: 0, dmg: 42, spd: 95, desc: 'Ücretsiz' },
      { id: 'pistol', name: 'Tabanca', price: 600, slot: 1, dmg: 40, spd: 72, desc: 'Yarı Oto' },
      { id: 'smg', name: 'SMG', price: 1350, slot: 2, dmg: 22, spd: 92, desc: 'Hızlı Seri' },
      { id: 'rifle', name: 'Tüfek (AK)', price: 2900, slot: 3, dmg: 68, spd: 76, desc: 'Kafadan Tek' },
      { id: 'awp', name: 'AWP Sniper', price: 4750, slot: 4, dmg: 100, spd: 28, desc: 'Dürbünlü' },
    ],
  },
  {
    title: 'KALKAN & MİĞFER',
    items: [
      { id: 'armor_light', name: 'Hafif Kalkan', price: 650, shield: 50, dmg: 50, spd: 100, desc: '+50 Kalkan' },
      { id: 'armor_heavy', name: 'Ağır Kalkan', price: 1000, shield: 100, helmet: true, dmg: 100, spd: 90, desc: '+100 / -%30 Kafa' },
    ],
  },
  {
    title: 'TAKTİK BOMBALAR',
    items: [
      { id: 'smoke', name: 'Sis Bombası', price: 300, nade: 'smoke', slot: 7, max: 1, dmg: 10, spd: 75, desc: '10sn Duman' },
      { id: 'flash', name: 'Flashbang', price: 250, nade: 'flash', slot: 6, max: 2, dmg: 20, spd: 80, desc: 'Kör Etme (x2)' },
      { id: 'he', name: 'Patlayıcı (HE)', price: 400, nade: 'he', slot: 5, max: 1, dmg: 85, spd: 70, desc: 'Alan Hasarı' },
    ],
  },
];

const PHASE_LABELS = {
  KNIFE_ROUND: 'BIÇAK TURU',
  SIDE_SELECT: 'TARAF SEÇİMİ',
  FREEZE_TIME: 'HAZIRLIK (B)',
  LIVE: 'CANLI',
  ROUND_END: 'TUR BİTTİ',
  HALFTIME_SWAP: 'DEVRE ARASI',
  MATCH_END: 'MAÇ BİTTİ',
};

const fmtMoney = (m) => `$${Math.max(0, Math.round(m || 0)).toLocaleString('en-US')}`;
const fmtTime = (ms) => {
  const s = Math.max(0, Math.ceil((ms || 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Controls CS Buy Menu (`B`), 15s Side Select overlay, Top Competitive HUD & green `$Para` display. */
export function createCsShopUI({ player, csWeapons, csAudio, ui, getNetwork, isBotTest, csArena }) {
  const $ = (id) => document.getElementById(id);
  const topHudEl = $('cs-top-hud'), topJEl = $('cs-top-j'), topKEl = $('cs-top-k');
  const topRoundEl = $('cs-top-round'), topPhaseEl = $('cs-top-phase'), topTimerEl = $('cs-top-timer');
  const moneyPillEl = $('cs-money-pill'), moneyValEl = $('cs-money-val'), helmetIconEl = $('cs-helmet-tag');
  const buyEl = $('cs-buy-menu'), buyMoneyEl = $('cs-buy-money'), buyHintEl = $('cs-buy-hint'), buyGridEl = $('cs-buy-grid');
  const sideEl = $('cs-side-select'), sideTimerEl = $('cs-ss-timer'), sideStatusEl = $('cs-ss-status');
  const btnJandarma = $('btn-pick-jandarma'), btnKaraci = $('btn-pick-karaci');
  const votesJEl = $('ss-votes-j'), votesKEl = $('ss-votes-k');

  let buyOpen = false, csModeActive = false, soloMode = false;
  let money = 800, helmet = false, canBuyNow = true, lastPhase = '';
  let csState = null, myTeam = 'blue', myId = null;
  let shopBuilt = false, lastMoneyStr = '', lastHelmet = null, lastTopSig = '', lastSideSig = '', lastBuyHint = '';
  const cardRefs = [];

  function renderMoney() {
    const ms = fmtMoney(money);
    if (ms !== lastMoneyStr) {
      lastMoneyStr = ms;
      if (moneyValEl) moneyValEl.textContent = ms;
      if (buyMoneyEl) buyMoneyEl.textContent = ms;
    }
    if (helmet !== lastHelmet) { lastHelmet = helmet; helmetIconEl?.classList.toggle('hidden', !helmet); }
  }

  function isItemOwned(it) {
    const owned = new Set(csWeapons.getOwnedSlots?.() || [0]);
    const nades = csWeapons.getNades?.() || { he: 0, flash: 0, smoke: 0 };
    if (it.id === 'knife') return true;
    if (it.nade) return (nades[it.nade] || 0) >= it.max;
    if (it.id === 'armor_light') return (player.getShield?.() || 0) >= 50;
    if (it.id === 'armor_heavy') return (player.getShield?.() || 0) >= 100 && helmet;
    return owned.has(it.slot);
  }

  function buildShopCards() {
    if (!buyGridEl || shopBuilt) return;
    shopBuilt = true;
    buyGridEl.innerHTML = SHOP_SECTIONS.map((sec) => `
      <div class="cs-buy-sec">
        <div class="cs-buy-sec-title">${sec.title}</div>
        <div class="cs-buy-cards">
          ${sec.items.map((it) => `<button type="button" class="cs-item" data-item="${it.id}">
              <div class="cs-item-head"><span>${it.name}</span><strong class="cs-item-price"></strong></div>
              <div class="cs-item-desc">${it.desc}</div>
              <div class="cs-stat-row"><small>GÜÇ</small><div class="cs-stat-bar"><i style="width:${it.dmg}%"></i></div></div>
              <div class="cs-stat-row"><small>HIZ</small><div class="cs-stat-bar spd"><i style="width:${it.spd}%"></i></div></div>
            </button>`).join('')}
        </div>
      </div>`).join('');
    const allItems = SHOP_SECTIONS.flatMap((s) => s.items);
    buyGridEl.querySelectorAll('.cs-item').forEach((btn, i) => {
      const it = allItems[i];
      btn.addEventListener('click', () => buyItem(it.id));
      cardRefs.push({ it, btn, priceEl: btn.querySelector('.cs-item-price'), sig: '' });
    });
  }

  function renderShop() {
    if (!buyGridEl) return;
    buildShopCards();
    const locked = !canBuyNow;
    const hint = locked ? 'Satın Alma Kapalı (Sadece Hazırlık / İlk 15sn Spawn)' : 'B veya ESC ile kapat';
    if (buyHintEl && hint !== lastBuyHint) { lastBuyHint = hint; buyHintEl.textContent = hint; buyHintEl.classList.toggle('locked', locked); }
    for (let i = 0; i < cardRefs.length; i++) {
      const c = cardRefs[i], owned = isItemOwned(c.it), afford = money >= c.it.price, dis = locked || owned || !afford;
      const sig = `${owned ? 1 : 0}|${afford ? 1 : 0}|${dis ? 1 : 0}`;
      if (sig === c.sig) continue;
      c.sig = sig;
      c.btn.disabled = dis;
      c.btn.classList.toggle('owned', owned);
      c.btn.classList.toggle('poor', !afford && !owned);
      c.priceEl.textContent = owned ? 'MEVCUT' : fmtMoney(c.it.price);
      c.priceEl.classList.toggle('tag-own', owned);
    }
  }

  async function buyItem(itemId) {
    const all = SHOP_SECTIONS.flatMap((s) => s.items);
    const it = all.find((x) => x.id === itemId);
    if (!it || !canBuyNow || isItemOwned(it) || money < it.price) return;
    csAudio?.unlock?.();
    const net = getNetwork?.();
    if (!soloMode && net?.isInMatch?.()) {
      const res = await net.sendCsBuy(itemId);
      if (res?.ok) {
        money = res.money; helmet = Boolean(res.helmet);
        player.setMaxShield?.(100); player.setShield?.(res.shield || 0);
        csWeapons.syncInventory({ ownedSlots: res.ownedSlots, csNades: res.csNades, weaponSlot: res.weaponSlot, refillAmmo: it.slot >= 1 && it.slot <= 4 });
        csAudio?.playBuySound?.(); renderMoney(); renderShop();
      }
      return;
    }
    // Solo CS Training local purchase
    money -= it.price;
    const owned = new Set(csWeapons.getOwnedSlots());
    const nades = csWeapons.getNades();
    let nextSlot = null;
    if (it.nade) { nades[it.nade] = (nades[it.nade] || 0) + 1; owned.add(it.slot); }
    else if (it.id === 'armor_light') { player.setMaxShield?.(100); player.setShield?.(Math.max(player.getShield(), 50)); }
    else if (it.id === 'armor_heavy') { player.setMaxShield?.(100); player.setShield?.(100); helmet = true; }
    else { owned.add(it.slot); nextSlot = it.slot; }
    csWeapons.syncInventory({ ownedSlots: Array.from(owned), csNades: nades, weaponSlot: nextSlot, refillAmmo: it.slot >= 1 && it.slot <= 4 });
    csAudio?.playBuySound?.(); renderMoney(); renderShop();
  }

  function openBuyMenu() {
    if (!csModeActive || ui.getActiveScreen() !== 'playing' || player.isSpectator?.()) return;
    if (!soloMode && csState && !['FREEZE_TIME', 'LIVE'].includes(csState.phase)) return;
    buyOpen = true; buyEl?.classList.remove('hidden'); csWeapons.setCombatBlocked?.(true);
    if (document.pointerLockElement) document.exitPointerLock?.();
    renderMoney(); renderShop();
  }

  function closeBuyMenu(relock = true) {
    if (!buyOpen) return;
    buyOpen = false; buyEl?.classList.add('hidden');
    csWeapons.setCombatBlocked?.(player.isFrozen?.() || false);
    if (relock && !isBotTest && ui.getActiveScreen() === 'playing' && !sideEl?.classList.contains('active')) {
      player.requestLock?.();
    }
  }

  function toggleBuyMenu() { if (buyOpen) closeBuyMenu(true); else openBuyMenu(); }

  $('btn-cs-buy-close')?.addEventListener('click', () => closeBuyMenu(true));
  btnJandarma?.addEventListener('click', () => { csAudio?.unlock?.(); getNetwork?.()?.sendCsSideVote?.('jandarma'); });
  btnKaraci?.addEventListener('click', () => { csAudio?.unlock?.(); getNetwork?.()?.sendCsSideVote?.('karaci'); });

  function updateSideSelectUI() {
    const active = csModeActive && csState?.phase === 'SIDE_SELECT' && ui.getActiveScreen() === 'playing';
    if (!active) {
      const wasActive = lastSideSig && lastSideSig !== 'off';
      if (lastSideSig !== 'off') { lastSideSig = 'off'; sideEl?.classList.add('hidden'); sideEl?.classList.remove('active'); }
      if (wasActive && !isBotTest && ui.getActiveScreen() === 'playing' && !player.isLocked?.() && !buyOpen) {
        player.requestLock?.();
      }
      return;
    }
    const isWinner = myTeam && csState.knifeWinnerTeam === myTeam;
    const votes = Object.values(csState.sideVotes || {});
    const vj = votes.filter((v) => v === 'jandarma').length, vk = votes.filter((v) => v === 'karaci').length;
    const sec = Math.max(0, Math.ceil((csState.timeLeftMs || 0) / 1000));
    const sig = `${isWinner ? 1 : 0}|${vj}|${vk}|${sec}`;
    if (lastSideSig === sig) return;
    const wasOff = lastSideSig === 'off' || !lastSideSig;
    lastSideSig = sig;
    if (wasOff) { sideEl?.classList.remove('hidden'); sideEl?.classList.add('active'); closeBuyMenu(false); if (document.pointerLockElement) document.exitPointerLock?.(); }
    if (btnJandarma) btnJandarma.disabled = !isWinner;
    if (btnKaraci) btnKaraci.disabled = !isWinner;
    if (votesJEl) votesJEl.textContent = `${vj} oy`;
    if (votesKEl) votesKEl.textContent = `${vk} oy`;
    if (sideTimerEl) sideTimerEl.textContent = `${sec}s`;
    if (sideStatusEl) {
      sideStatusEl.textContent = isWinner
        ? 'BIÇAK TURUNU KAZANDINIZ! Başlangıç tarafını seçin:'
        : 'Rakip takım bıçak turunu kazandı, taraf seçimi bekleniyor...';
    }
  }

  function updateTopHud(scores) {
    const show = csModeActive && !soloMode && Boolean(csState) && ui.getActiveScreen() === 'playing';
    const showMoney = csModeActive && ui.getActiveScreen() === 'playing';
    topHudEl?.classList.toggle('hidden', !show);
    moneyPillEl?.classList.toggle('hidden', !showMoney);
    if (!show) { lastTopSig = ''; return; }
    const tm = csState.timeLeftMs > 0 ? fmtTime(csState.timeLeftMs) : '--:--';
    const sig = `${scores?.blue ?? 0}|${scores?.red ?? 0}|${csState.phase}|${csState.round || 1}|${tm}`;
    if (sig === lastTopSig) return;
    lastTopSig = sig;
    if (topJEl) topJEl.textContent = String(scores?.blue ?? 0);
    if (topKEl) topKEl.textContent = String(scores?.red ?? 0);
    if (topRoundEl) topRoundEl.textContent = csState.phase === 'KNIFE_ROUND' ? 'BIÇAK' : `TUR ${csState.round || 1}/${csState.maxRounds || 12}`;
    if (topPhaseEl) topPhaseEl.textContent = PHASE_LABELS[csState.phase] || csState.phase;
    if (topTimerEl) topTimerEl.textContent = tm;
  }

  function applyCsSnapshot({ cs, scores, me, selfId }) {
    if (!cs) { csState = null; canBuyNow = true; player.setFrozen?.(false); csWeapons.setCombatBlocked?.(false); topHudEl?.classList.add('hidden'); sideEl?.classList.add('hidden'); moneyPillEl?.classList.toggle('hidden', !(csModeActive && soloMode && ui.getActiveScreen() === 'playing')); return; }
    csState = cs; if (selfId) myId = selfId; if (me?.team) myTeam = me.team;
    if (me) {
      if (typeof me.money === 'number') money = me.money;
      helmet = Boolean(me.helmet);
      const inSpawn = csArena?.isInBuyZone
        ? csArena.isInBuyZone(myTeam, player.state.position)
        : (myTeam === 'blue' ? player.state.position.z <= -33.0 : player.state.position.z >= 33.0);
      canBuyNow = Boolean(me.alive) && (cs.phase === 'FREEZE_TIME' || (cs.phase === 'LIVE' && (cs.buyWindowLeftMs || 0) > 0 && inSpawn));
    }
    const frozen = ['SIDE_SELECT', 'FREEZE_TIME', 'HALFTIME_SWAP'].includes(cs.phase);
    player.setFrozen?.(frozen);
    player.setMaxShield?.(100);
    csWeapons.setCombatBlocked?.(frozen || buyOpen || cs.phase === 'SIDE_SELECT' || cs.phase === 'HALFTIME_SWAP');
    if (cs.phase !== lastPhase) {
      if (cs.phase === 'KNIFE_ROUND') ui.setRoundBanner?.('🔪 BIÇAK TURU — Kazanan tarafı seçer!', 2800);
      else if (cs.phase === 'FREEZE_TIME') ui.setRoundBanner?.(`Tur ${cs.round} • Hazırlık! [B] Satın Al`, 2400);
      else if (cs.phase === 'LIVE') ui.setRoundBanner?.('🔥 TUR BAŞLADI!', 1400);
      else if (cs.phase === 'HALFTIME_SWAP') { ui.setRoundBanner?.('🔄 DEVRE ARASI — Takımlar Yer Değiştirdi! ($800)', 3600); closeBuyMenu(false); }
      lastPhase = cs.phase;
    }
    renderMoney(); updateTopHud(scores); updateSideSelectUI();
    if (buyOpen) renderShop();
  }

  function enterSoloCs() {
    csModeActive = true; soloMode = true; csState = null; money = 10000; helmet = false; canBuyNow = true; lastPhase = ''; lastTopSig = ''; lastSideSig = '';
    player.setMaxShield?.(100); player.setFrozen?.(false); csWeapons.setCombatBlocked?.(false);
    renderMoney(); topHudEl?.classList.add('hidden'); sideEl?.classList.add('hidden');
    moneyPillEl?.classList.remove('hidden');
  }

  function setOnlineCsActive(on) {
    csModeActive = Boolean(on); soloMode = false; lastPhase = ''; lastTopSig = ''; lastSideSig = '';
    closeBuyMenu(false);
    if (!on) {
      csState = null;
      csWeapons.setCombatBlocked?.(false); player.setFrozen?.(false); player.setMaxShield?.(50);
      topHudEl?.classList.add('hidden'); sideEl?.classList.add('hidden'); moneyPillEl?.classList.add('hidden');
    }
  }

  function onRoundEnd(data) {
    const won = data?.winnerTeam === myTeam;
    csAudio?.playRoundFanfare?.(won);
    const label = data?.winnerTeam === 'blue' ? 'JANDARMA TURU ALDI!' : 'KARACI TURU ALDI!';
    const rsn = data?.reason === 'time' ? ' (Süre Doldu)' : '';
    ui.setRoundBanner?.(`${label}${rsn}`, 3600);
    if (data?.moneyMap && myId && typeof data.moneyMap[myId] === 'number') money = data.moneyMap[myId];
    renderMoney();
  }

  function onInvSync(inv) {
    if (!inv) return;
    money = inv.money ?? money; helmet = Boolean(inv.helmet);
    player.setMaxShield?.(100); player.setShield?.(inv.shield || 0);
    csWeapons.syncInventory({ ownedSlots: inv.ownedSlots, csNades: inv.csNades, weaponSlot: inv.weaponSlot, refillAmmo: inv.itemId && ['pistol', 'smg', 'rifle', 'awp'].includes(inv.itemId) });
    renderMoney(); if (buyOpen) renderShop();
  }

  return {
    toggleBuyMenu, closeBuyMenu, isBuyOpen: () => buyOpen,
    enterSoloCs, setOnlineCsActive, applyCsSnapshot, onRoundEnd, onInvSync,
    onSideVotes: (d) => { if (csState && d?.sideVotes) { csState.sideVotes = d.sideVotes; if (d.cs) csState.timeLeftMs = d.cs.timeLeftMs; updateSideSelectUI(); } },
  };
}
