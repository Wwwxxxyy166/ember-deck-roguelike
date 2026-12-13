// Ember Deck — a complete roguelike deckbuilder run in the browser.
// Branching room map -> turn-based card combat vs telegraphed enemy intents ->
// card rewards, rest sites, treasure, elites, a boss, and a run-end summary.
// Static files only, zero network requests, seeded RNG.
import { makeRng, seedFromUrl } from './rng.js';
import { CARDS, STARTER_DECK, REWARD_POOL, cardCost, cardFx, cardText, cardName } from './cards.js';
import { ENEMIES, BATTLE_GROUPS, ELITE_GROUPS, enemyArt, playerArt, intentLabel } from './enemies.js';

const app = document.getElementById('app');
const RELICS = [
  { id: 'blood', name: 'Burning Blood', icon: '🩸', desc: 'Heal 6 HP after each combat.' },
  { id: 'anchor', name: 'Anchor', icon: '⚓', desc: 'Start each combat with 10 Block.' },
  { id: 'vajra', name: 'Vajra', icon: '🔱', desc: 'Start each combat with 1 Strength.' },
  { id: 'lantern', name: 'Lantern', icon: '🏮', desc: 'Gain 1 extra Energy on turn 1.' },
  { id: 'coin', name: 'Old Coin', icon: '🪙', desc: 'Gain 25% more Gold.' },
  { id: 'feather', name: 'Phoenix Feather', icon: '🪶', desc: 'Rest sites heal 15 extra HP.' },
];
let rng = makeRng(1);
let uid = 1;
let S = null;

const inst = (id, up = false) => ({ uid: uid++, id, up });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hasRelic = (id) => S.relics.some((r) => r.id === id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- run / map
function genMap() {
  const templates = [
    ['battle', 'battle', 'battle'],
    ['battle', 'treasure', 'battle'],
    ['battle', 'elite', 'rest'],
    ['treasure', 'battle', 'elite'],
    ['elite', 'battle', 'rest'],
    ['rest', 'battle', 'rest'],
  ];
  const rows = templates.map((types, r) =>
    rng.shuffle(types).map((type, c) => ({ r, c, type, next: [] })));
  rows.push([{ r: 6, c: 1, type: 'boss', next: [] }]);
  for (let r = 0; r < 6; r++) {
    for (const node of rows[r]) {
      if (r === 5) { node.next = [1]; continue; }
      const opts = [node.c - 1, node.c, node.c + 1].filter((c) => c >= 0 && c <= 2);
      node.next = opts.filter((c) => c === node.c || rng.next() < 0.55);
      if (!node.next.length) node.next = [node.c];
    }
    // guarantee every node in the next row is reachable from somewhere
    if (r < 5) for (let c = 0; c <= 2; c++) {
      if (!rows[r].some((n) => n.next.includes(c))) {
        const from = rows[r][Math.max(0, Math.min(2, c + rng.int(-1, 1)))];
        from.next = [...new Set([...from.next, c])].sort();
      }
    }
  }
  return rows;
}

function newRun(seed) {
  rng = makeRng(seed);
  uid = 1;
  S = {
    screen: 'map', seed, hp: 72, maxHp: 72, gold: 99,
    deck: STARTER_DECK.map((id) => inst(id)),
    relics: [RELICS[0]], map: genMap(), current: null, completed: new Set(),
    stats: { turns: 0, cards: 0, damage: 0, kills: 0, floors: 0 },
    combat: null, reward: null, log: 'Choose a room to begin the climb.',
    showDeck: false, victory: false,
  };
  render();
}

function reachable() {
  if (!S.current) return S.map[0].map((n) => `0,${n.c}`);
  const cur = S.map[S.current.r].find((n) => n.c === S.current.c);
  return cur.next.map((c) => `${S.current.r + 1},${c}`);
}
const floorNum = () => (S.current ? S.current.r + 1 : 0);

function enterNode(r, c) {
  if (!reachable().includes(`${r},${c}`)) return;
  const node = S.map[r].find((n) => n.c === c);
  S.current = { r, c };
  S.completed.add(`${r},${c}`);
  S.stats.floors = Math.max(S.stats.floors, r + 1);
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') startCombat(node.type);
  else if (node.type === 'rest') { S.screen = 'rest'; S.log = 'A quiet campfire. Rest, or hone a card?'; render(); }
  else { // treasure
    const relic = gainRelic();
    const gold = gainGold(rng.int(35, 60));
    S.reward = { treasure: true, relic, gold };
    S.screen = 'treasure'; render();
  }
}
function gainGold(n) { const g = hasRelic('coin') ? Math.round(n * 1.25) : n; S.gold += g; return g; }
function gainRelic() {
  const pool = RELICS.filter((r) => !hasRelic(r.id));
  if (!pool.length) return null;
  const relic = rng.pick(pool);
  S.relics.push(relic);
  return relic;
}

// ---------------------------------------------------------------- combat
function makeEnemy(kind) {
  const d = ENEMIES[kind];
  const hp = rng.int(d.hp[0], d.hp[1]);
  return { uid: uid++, kind, name: d.name, hp, maxHp: hp, block: 0, strength: 0,
           vuln: 0, weak: 0, poison: 0, intentIdx: 0, intent: d.pattern[0] };
}
function startCombat(type) {
  const group = type === 'boss' ? ['tyrant']
    : type === 'elite' ? rng.pick(ELITE_GROUPS)
    : rng.pick(BATTLE_GROUPS);
  const scale = 1 + floorNum() * 0.04;
  const enemies = group.map(makeEnemy);
  for (const e of enemies) { e.hp = e.maxHp = Math.round(e.hp * scale); }
  S.combat = {
    type, enemies, hand: [], draw: rng.shuffle(S.deck.slice()), discard: [], exhaust: [],
    energy: 3, maxEnergy: 3, block: hasRelic('anchor') ? 10 : 0,
    strength: hasRelic('vajra') ? 1 : 0, vuln: 0, weak: 0, powers: [],
    selected: null, busy: false, turn: 0,
  };
  S.screen = 'combat';
  S.log = type === 'boss' ? 'The Pyre Tyrant rises from the ash!' : 'Enemies approach — watch their intents!';
  startPlayerTurn(true);
}
function drawCards(n) {
  const C = S.combat;
  for (let i = 0; i < n; i++) {
    if (!C.draw.length) {
      if (!C.discard.length) return;
      C.draw = rng.shuffle(C.discard); C.discard = [];
    }
    if (C.hand.length < 10) C.hand.push(C.draw.pop());
  }
}
function startPlayerTurn(first = false) {
  const C = S.combat;
  C.turn++; S.stats.turns++;
  if (!first) C.block = 0;
  for (const p of C.powers) {
    if (p.id === 'ember_skin') C.block += p.amount;
    if (p.id === 'pyre_form') C.strength += p.amount;
  }
  C.energy = C.maxEnergy + (first && hasRelic('lantern') ? 1 : 0);
  drawCards(5);
  render();
}
function damageEnemy(e, raw) {
  let dmg = raw + S.combat.strength;
  if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(e.block, dmg);
  e.block -= blocked;
  const dealt = dmg - blocked;
  e.hp -= dealt;
  S.stats.damage += dmg;
  return { dmg, blocked, dealt };
}
function damagePlayer(raw, weakApplied) {
  const C = S.combat;
  let dmg = weakApplied ? Math.floor(raw * 0.75) : raw;
  if (C.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(C.block, dmg);
  C.block -= blocked;
  S.hp -= dmg - blocked;
  return { dmg, blocked, dealt: dmg - blocked };
}
function floatNum(selector, text, cls = '') {
  const el = app.querySelector(selector);
  if (!el) return;
  const s = document.createElement('span');
  s.className = 'floatnum ' + cls;
  s.textContent = text;
  s.style.left = '46%'; s.style.top = '26%';
  el.appendChild(s);
  setTimeout(() => s.remove(), 1100);
}
function hitFx(selector, text, cls) {
  const el = app.querySelector(selector);
  if (el) { el.classList.remove('shake', 'flash'); void el.offsetWidth; el.classList.add('shake', 'flash'); }
  floatNum(selector, text, cls);
}

async function playCard(cardUid, targetUid = null) {
  const C = S.combat;
  if (!C || C.busy) return;
  const idx = C.hand.findIndex((c) => c.uid === cardUid);
  if (idx < 0) return;
  const card = C.hand[idx];
  const def = CARDS[card.id];
  const cost = cardCost(card);
  if (cost > C.energy) { S.log = `Not enough Energy for ${def.name}.`; render(); return; }
  const alive = C.enemies.filter((e) => e.hp > 0);
  if (def.target === 'enemy' && !targetUid) {
    if (alive.length > 1 && C.selected !== cardUid) {
      C.selected = cardUid;
      S.log = `Choose a target for ${def.name} (Esc to cancel).`;
      render(); return;
    }
    targetUid = alive[0]?.uid;
  }
  C.busy = true; C.selected = null;
  C.energy -= cost;
  C.hand.splice(idx, 1);
  S.stats.cards++;
  const fx = cardFx(card);
  const targets = def.target === 'all' ? alive
    : def.target === 'enemy' ? alive.filter((e) => e.uid === targetUid) : [];
  S.log = `You play ${cardName(card)}.`;
  render();
  for (const e of targets) {
    const hits = fx.hits || 1;
    for (let h = 0; h < hits && e.hp > 0; h++) {
      if (fx.dmg) {
        const r = damageEnemy(e, fx.dmg);
        render();
        hitFx(`[data-enemy="${e.uid}"]`, r.dealt > 0 ? `-${r.dealt}` : 'Blocked', r.dealt > 0 ? '' : 'blocked');
        await sleep(300);
      }
    }
    if (fx.vuln) e.vuln += fx.vuln;
    if (fx.weak) e.weak += fx.weak;
    if (fx.poison) e.poison += fx.poison;
    if (e.hp <= 0 && !e.counted) { e.counted = true; S.stats.kills++; S.log = `${e.name} crumbles to ash!`; }
  }
  if (fx.block) C.block += fx.block;
  if (fx.doubleBlock) C.block *= 2;
  if (fx.strength) C.strength += fx.strength;
  if (fx.energy) C.energy += fx.energy;
  if (fx.heal) { S.hp = Math.min(S.maxHp, S.hp + fx.heal); }
  if (fx.selfDmg) S.hp -= fx.selfDmg;
  if (fx.power) C.powers.push({ id: fx.power, amount: fx.amount });
  if (fx.draw) drawCards(fx.draw);
  (fx.exhaust || def.type === 'power' ? C.exhaust : C.discard).push(card);
  C.enemies = C.enemies.filter((e) => e.hp > 0);
  C.busy = false;
  if (S.hp <= 0) return endRun(false);
  if (!C.enemies.length) return winCombat();
  render();
}

async function endTurn() {
  const C = S.combat;
  if (!C || C.busy) return;
  C.busy = true; C.selected = null;
  C.discard.push(...C.hand); C.hand = [];
  S.log = 'Enemy turn…';
  render();
  await sleep(420);
  for (const e of C.enemies) {
    if (e.poison > 0) {
      e.hp -= e.poison; e.poison--;
      render(); hitFx(`[data-enemy="${e.uid}"]`, '☠ poison', 'heal');
      await sleep(380);
      if (e.hp <= 0) { if (!e.counted) { e.counted = true; S.stats.kills++; } continue; }
    }
    const it = e.intent;
    e.block = 0;
    if (it.k === 'attack') {
      const hits = it.hits || 1;
      for (let h = 0; h < hits; h++) {
        const r = damagePlayer(it.v + e.strength, e.weak > 0);
        S.log = `${e.name} attacks for ${r.dmg}${r.blocked ? ` (${r.blocked} blocked)` : ''}!`;
        render();
        hitFx('#player', r.dealt > 0 ? `-${r.dealt}` : 'Blocked', r.dealt > 0 ? 'hurt' : 'blocked');
        await sleep(420);
        if (S.hp <= 0) return endRun(false);
      }
    } else if (it.k === 'defend') {
      e.block += it.v; S.log = `${e.name} braces behind ${it.v} Block.`;
      render(); floatNum(`[data-enemy="${e.uid}"]`, `🛡 ${it.v}`, 'blocked'); await sleep(380);
    } else if (it.k === 'buff') {
      e.strength += it.v; S.log = `${e.name} grows stronger (+${it.v} Strength)!`;
      render(); floatNum(`[data-enemy="${e.uid}"]`, `⬆ +${it.v} Str`, 'heal'); await sleep(380);
    } else {
      if (rng.next() < 0.5) C.weak += it.v; else C.vuln += it.v;
      S.log = `${e.name} curses you!`;
      render(); floatNum('#player', '☠ Cursed', 'hurt'); await sleep(380);
    }
    const pat = ENEMIES[e.kind].pattern;
    e.intentIdx = (e.intentIdx + 1) % pat.length;
    e.intent = pat[e.intentIdx];
    if (e.vuln > 0) e.vuln--;
    if (e.weak > 0) e.weak--;
  }
  C.enemies = C.enemies.filter((e) => e.hp > 0);
  if (C.vuln > 0) C.vuln--;
  if (C.weak > 0) C.weak--;
  C.busy = false;
  if (!C.enemies.length) return winCombat();
  S.log = 'Your turn. Spend your Energy wisely.';
  startPlayerTurn();
}

function rewardChoices() {
  const byRarity = { common: [], uncommon: [], rare: [] };
  for (const id of REWARD_POOL) byRarity[CARDS[id].rarity].push(id);
  const picks = new Set();
  while (picks.size < 3) {
    const roll = rng.next();
    const tier = roll < 0.13 ? 'rare' : roll < 0.5 ? 'uncommon' : 'common';
    picks.add(rng.pick(byRarity[tier]));
  }
  return [...picks].map((id) => inst(id));
}
function winCombat() {
  const type = S.combat.type;
  if (hasRelic('blood')) S.hp = Math.min(S.maxHp, S.hp + 6);
  if (type === 'boss') return endRun(true);
  const gold = gainGold(type === 'elite' ? rng.int(45, 70) : rng.int(18, 34));
  const relic = type === 'elite' ? gainRelic() : null;
  S.reward = { cards: rewardChoices(), gold, relic, elite: type === 'elite' };
  S.combat = null;
  S.screen = 'reward';
  render();
}
function endRun(victory) {
  S.victory = victory;
  S.screen = 'end';
  S.combat = null;
  render();
}

// ---------------------------------------------------------------- rendering
function header() {
  const hpPct = Math.max(0, (S.hp / S.maxHp) * 100);
  return `<header>
    <div class="logo">🔥 EMBER <span>DECK</span></div>
    <div class="hstat">❤ <div class="hpbar"><i style="width:${hpPct}%"></i></div> <b>${Math.max(0, S.hp)}/${S.maxHp}</b></div>
    <div class="hstat">🪙 <b>${S.gold}</b> gold</div>
    <div class="hstat">🗺 Floor <b>${floorNum()}/7</b></div>
    <button class="hbtn" data-action="deck">🂠 Deck (${S.deck.length})</button>
    <div class="relics">${S.relics.map((r) => `<span class="relic" title="${esc(r.name)} — ${esc(r.desc)}">${r.icon}</span>`).join('')}</div>
    <button class="hbtn" data-action="newrun">↻ New Run</button>
  </header>`;
}
function backdrop() {
  let dots = '';
  const r = makeRng(42);
  for (let i = 0; i < 26; i++) {
    const size = 2 + r.next() * 4;
    dots += `<span class="ember-dot" style="left:${r.next() * 100}%;bottom:${r.next() * 18}%;width:${size}px;height:${size}px;animation-duration:${5 + r.next() * 7}s;animation-delay:${-r.next() * 8}s"></span>`;
  }
  return `<svg class="mountains" viewBox="0 0 1280 300" preserveAspectRatio="none">
    <path d="M0 300 L140 120 L260 210 L420 60 L560 190 L720 90 L880 220 L1040 80 L1180 190 L1280 130 L1280 300Z" fill="#1a0f1e"/>
    <path d="M0 300 L200 190 L380 260 L600 160 L820 260 L1020 180 L1280 260 L1280 300Z" fill="#120a12"/>
  </svg>${dots}`;
}
function cardHtml(card, opts = {}) {
  const d = CARDS[card.id];
  const cost = cardCost(card);
  const unaffordable = opts.energy !== undefined && cost > opts.energy;
  const rot = opts.rot || 0;
  return `<div class="card ${d.type} ${unaffordable ? 'unaffordable' : ''} ${opts.selected ? 'selected' : ''}"
    style="transform:rotate(${rot}deg) translateY(${Math.abs(rot) * 2.2}px);z-index:${opts.z || 1}"
    ${opts.action ? `data-action="${opts.action}" data-uid="${card.uid}"` : ''} title="${esc(cardName(card))}">
    <div class="cost">${cost}</div>
    ${opts.key ? `<div class="key">${opts.key}</div>` : ''}
    <h3>${esc(cardName(card))}</h3>
    <div class="artbox" style="background:${d.hue}">${d.icon}</div>
    <div class="type">${d.type.toUpperCase()}</div>
    <p>${esc(cardText(card))}</p>
    <div class="rarity r-${d.rarity}">◆ ${d.rarity.toUpperCase()} ◆</div>
  </div>`;
}
function statusChips(o) {
  const chips = [];
  if (o.strength) chips.push(`<span class="status">💪 ${o.strength} Str</span>`);
  if (o.vuln) chips.push(`<span class="status">💥 ${o.vuln} Vuln</span>`);
  if (o.weak) chips.push(`<span class="status">🌀 ${o.weak} Weak</span>`);
  if (o.poison) chips.push(`<span class="status">☠ ${o.poison} Poison</span>`);
  return chips.length ? `<div class="statusrow">${chips.join('')}</div>` : '<div class="statusrow"></div>';
}

function combatScreen() {
  const C = S.combat;
  const spots = { 1: [63], 2: [50, 74], 3: [42, 63, 84] }[C.enemies.length] || [63];
  const targeting = C.selected !== null;
  const enemies = C.enemies.map((e, i) => {
    const it = intentLabel(e.intent, e.strength);
    const w = e.kind === 'tyrant' ? 255 : e.kind === 'golem' || e.kind === 'wraith' ? 228 : 202;
    return `<div class="fighter enemy ${targeting ? 'targetable' : ''}" data-enemy="${e.uid}" data-action="enemy" data-uid="${e.uid}"
      style="left:${spots[i]}%;margin-left:-100px;width:200px">
      <div class="intent ${it.cls}">${it.icon} ${it.text}</div>
      ${enemyArt(e.kind, w)}<div class="shadow"></div>
      <div class="nameplate">${esc(e.name)}</div>
      <div class="ehp"><i style="width:${Math.max(0, (e.hp / e.maxHp) * 100)}%"></i><span>${e.hp}/${e.maxHp}</span></div>
      ${e.block ? `<div class="blockchip">🛡 ${e.block} Block</div>` : ''}
      ${statusChips(e)}
    </div>`;
  }).join('');
  const mid = (C.hand.length - 1) / 2;
  const hand = C.hand.map((card, i) => cardHtml(card, {
    energy: C.energy, rot: (i - mid) * 4.5, z: i + 1, key: i + 1,
    action: 'card', selected: C.selected === card.uid,
  })).join('');
  const orbs = Array.from({ length: Math.max(C.maxEnergy, C.energy) }, (_, i) =>
    `<span class="orb ${i < C.energy ? '' : 'off'}"></span>`).join('');
  return `<main><div class="stage">
      <div class="fighter" id="player" style="width:200px">
        ${playerArt(190)}<div class="shadow"></div>
        <div class="nameplate">The Ember Knight</div>
        <div class="ehp"><i style="width:${Math.max(0, (S.hp / S.maxHp) * 100)}%"></i><span>${Math.max(0, S.hp)}/${S.maxHp}</span></div>
        ${C.block ? `<div class="blockchip">🛡 ${C.block} Block</div>` : ''}
        ${statusChips(C)}
      </div>
      ${enemies}
    </div>
    <div id="log">${esc(S.log)}</div>
    <div class="handbar">
      <div class="pile" id="drawpile"><div class="stack">🂠</div><label>Draw pile<br><b>${C.draw.length}</b> cards</label></div>
      <div class="energy"><div class="orbs">${orbs}</div><div class="enum">${C.energy}/${C.maxEnergy}</div><small>ENERGY</small></div>
      <div class="hand">${hand || '<div class="sub">No cards in hand</div>'}</div>
      <button id="endturn" data-action="endturn" ${C.busy ? 'disabled' : ''}>END TURN ▸</button>
      <div class="pile" id="discardpile"><div class="stack">🂠</div><label>Discard<br><b>${C.discard.length}</b> cards</label></div>
    </div></main>`;
}

const NODE_ICON = { battle: '⚔', elite: '💀', rest: '🔥', treasure: '🎁', boss: '👑' };
const NODE_LABEL = { battle: 'Battle', elite: 'Elite', rest: 'Rest', treasure: 'Treasure', boss: 'BOSS' };
function mapScreen() {
  const reach = reachable();
  const pos = (n) => n.type === 'boss' ? { x: 50, y: 4.5 } : { x: 18 + n.c * 32, y: 91 - n.r * 13.8 };
  let lines = '';
  for (const row of S.map) for (const n of row) for (const c of n.next) {
    const a = pos(n); const b = pos(S.map[n.r + 1].find((m) => m.c === c));
    const hot = S.current && S.current.r === n.r && S.current.c === n.c;
    lines += `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%" stroke="${hot ? '#f2b544' : 'rgba(220,190,150,.4)'}" stroke-width="${hot ? 4 : 2.5}" stroke-dasharray="7 6"/>`;
  }
  const nodes = S.map.flat().map((n) => {
    const p = pos(n);
    const key = `${n.r},${n.c}`;
    const cls = ['node', n.type === 'boss' ? 'boss' : '',
      reach.includes(key) ? 'reachable' : '',
      S.completed.has(key) ? 'done' : '',
      S.current && S.current.r === n.r && S.current.c === n.c ? 'current' : ''].join(' ');
    return `<div class="${cls}" style="left:${p.x}%;top:${p.y}%"
      ${reach.includes(key) ? `data-action="node" data-r="${n.r}" data-c="${n.c}"` : ''}
      title="${NODE_LABEL[n.type]}">${S.completed.has(key) && !(S.current && S.current.r === n.r && S.current.c === n.c) ? '✓' : NODE_ICON[n.type]}<small>${NODE_LABEL[n.type]}</small></div>`;
  }).join('');
  return `<main><div class="screen" style="justify-content:flex-start;padding-top:14px">
    <h2 class="title">🗺 Choose Your Path</h2>
    <div class="sub">Climb seven floors to the Pyre Tyrant. Glowing rooms are reachable — every route trades safety for power.</div>
    <div id="mapwrap"><svg>${lines}</svg>${nodes}</div>
    <div class="legend"><span>⚔ Battle</span><span>💀 Elite (relic)</span><span>🔥 Rest / upgrade</span><span>🎁 Treasure</span><span>👑 Boss</span></div>
  </div></main>`;
}

function rewardScreen() {
  const R = S.reward;
  return `<main><div class="screen">
    <h2 class="title">🏆 Victory!</h2>
    <div class="goldline">+${R.gold} gold${R.relic ? ` &nbsp;·&nbsp; Relic: ${R.relic.icon} ${esc(R.relic.name)}` : ''}</div>
    <div class="sub">Choose a card to add to your deck (${S.deck.length} cards), or skip to keep it lean.</div>
    <div class="choices">${R.cards.map((c) => cardHtml(c, { action: 'reward' })).join('')}</div>
    <button class="ghostbtn" data-action="skip">Skip — take no card</button>
  </div></main>`;
}
function restScreen() {
  const heal = Math.round(S.maxHp * 0.3) + (hasRelic('feather') ? 15 : 0);
  if (S.upgrading) {
    return `<main><div class="screen">
      <h2 class="title">🔨 Upgrade a Card</h2>
      <div class="sub">Choose one card to permanently improve.</div>
      <div class="upgrid">${S.deck.filter((c) => !c.up).map((c) => cardHtml(c, { action: 'upgrade' })).join('')}</div>
      <button class="ghostbtn" data-action="restback">← Back</button>
    </div></main>`;
  }
  return `<main><div class="screen">
    <h2 class="title">🔥 Campfire Rest</h2>
    <div style="font-size:110px;line-height:1;filter:drop-shadow(0 14px 26px rgba(255,110,30,.65))">🏕</div>
    <div class="sub">The ash settles. You are at <b>${S.hp}/${S.maxHp} HP</b> with a deck of ${S.deck.length} cards. Choose one:</div>
    <div class="choices">
      <button class="bigbtn" data-action="heal">😴 Rest — heal ${heal} HP</button>
      <button class="bigbtn" data-action="toupgrade">🔨 Upgrade a card</button>
    </div>
  </div></main>`;
}
function treasureScreen() {
  const R = S.reward;
  return `<main><div class="screen">
    <h2 class="title">🎁 Treasure!</h2>
    <div style="font-size:120px;line-height:1;filter:drop-shadow(0 16px 30px rgba(242,181,68,.6))">🧰</div>
    <div class="goldline">+${R.gold} gold${R.relic ? ` &nbsp;·&nbsp; ${R.relic.icon} ${esc(R.relic.name)} — ${esc(R.relic.desc)}` : ''}</div>
    <button class="bigbtn" data-action="continue">Continue ▸</button>
  </div></main>`;
}
function endScreen() {
  const st = S.stats;
  const deckChips = S.deck.map((c) =>
    `<span class="chip ${c.up ? 'up' : ''}">${CARDS[c.id].icon} ${esc(cardName(c))}</span>`).join('');
  return `<main><div class="screen">
    <h2 class="title" style="font-size:54px">${S.victory ? '👑 The Pyre Tyrant Falls!' : '💀 The Ember Fades…'}</h2>
    <div class="sub">${S.victory
      ? 'You climbed the ash-choked tower, forged a deck from fire and blood, and snuffed the Tyrant\'s flame. The ember is yours.'
      : `Your run ends on floor ${floorNum()} of 7. The tower keeps its secrets — this time.`}</div>
    <div class="stats">
      <div class="stat"><b>${st.floors}/7</b><span>FLOORS</span></div>
      <div class="stat"><b>${st.turns}</b><span>TURNS</span></div>
      <div class="stat"><b>${st.cards}</b><span>CARDS PLAYED</span></div>
      <div class="stat"><b>${st.damage}</b><span>DAMAGE DEALT</span></div>
      <div class="stat"><b>${st.kills}</b><span>ENEMIES SLAIN</span></div>
      <div class="stat"><b>${S.gold}</b><span>GOLD</span></div>
      <div class="stat"><b>${Math.max(0, S.hp)}/${S.maxHp}</b><span>FINAL HP</span></div>
      <div class="stat"><b>${S.deck.length}</b><span>DECK SIZE</span></div>
    </div>
    <div class="sub" style="margin-bottom:-6px">Final deck ${S.relics.length ? `· Relics: ${S.relics.map((r) => r.icon + ' ' + esc(r.name)).join(', ')}` : ''}</div>
    <div class="deckgrid">${deckChips}</div>
    <button class="bigbtn" data-action="newrun">↻ New Run</button>
  </div></main>`;
}
function titleScreen() {
  return `<main><div class="screen">
    <h1 class="big">🔥 EMBER DECK</h1>
    <div class="sub">A roguelike deckbuilder. Climb a branching map of battles, elites, campfires and treasure;
      spend <b>3 Energy</b> a turn on attacks, skills and powers; read each enemy's <b>intent</b> before it strikes;
      draft a stronger deck after every victory — and face the Pyre Tyrant on floor 7.</div>
    <div style="display:flex;gap:44px;align-items:flex-end">${playerArt(150)}${enemyArt('imp', 130)}${enemyArt('tyrant', 165)}</div>
    <button class="bigbtn" data-action="newrun">⚔ Begin the Climb</button>
    <div class="legend"><span>🖱 Click a card, then a target</span><span>⌨ 1–9 play cards</span><span>E / Space end turn</span><span>Esc cancel</span></div>
  </div></main>`;
}
function deckOverlay() {
  if (!S.showDeck) return '';
  return `<div style="position:absolute;inset:0;z-index:80;background:rgba(8,4,8,.82);display:flex;align-items:center;justify-content:center" data-action="deck">
    <div class="panel" style="max-width:920px;max-height:88vh;overflow:auto">
      <h2 class="title" style="font-size:30px">🂠 Your Deck (${S.deck.length})</h2>
      <div class="upgrid">${S.deck.map((c) => cardHtml(c)).join('')}</div>
      <div class="sub">Click anywhere to close.</div>
    </div></div>`;
}
function render() {
  const screens = { combat: combatScreen, map: mapScreen, reward: rewardScreen,
                    rest: restScreen, treasure: treasureScreen, end: endScreen, title: titleScreen };
  app.innerHTML = backdrop() + header() + (screens[S.screen] || titleScreen)() + deckOverlay();
}

// ---------------------------------------------------------------- input
app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'newrun') { S.upgrading = false; newRun(seedFromUrl()); }
  else if (a === 'deck') { S.showDeck = !S.showDeck; render(); }
  else if (a === 'node') enterNode(+el.dataset.r, +el.dataset.c);
  else if (a === 'card') playCard(+el.dataset.uid);
  else if (a === 'enemy' && S.combat?.selected) playCard(S.combat.selected, +el.dataset.uid);
  else if (a === 'endturn') endTurn();
  else if (a === 'reward') {
    const card = S.reward.cards.find((c) => c.uid === +el.dataset.uid);
    if (card) S.deck.push(card);
    S.screen = 'map'; S.log = 'Choose your next room.'; render();
  }
  else if (a === 'skip' || a === 'continue') { S.screen = 'map'; render(); }
  else if (a === 'heal') {
    const heal = Math.round(S.maxHp * 0.3) + (hasRelic('feather') ? 15 : 0);
    S.hp = Math.min(S.maxHp, S.hp + heal);
    S.screen = 'map'; render();
  }
  else if (a === 'toupgrade') { S.upgrading = true; render(); }
  else if (a === 'restback') { S.upgrading = false; render(); }
  else if (a === 'upgrade') {
    const card = S.deck.find((c) => c.uid === +el.dataset.uid);
    if (card) card.up = true;
    S.upgrading = false; S.screen = 'map'; render();
  }
});
document.addEventListener('keydown', (ev) => {
  if (!S || S.screen !== 'combat' || !S.combat) return;
  if (ev.key === 'Escape') { S.combat.selected = null; render(); }
  else if (ev.key === 'e' || ev.key === 'E' || ev.key === ' ') { ev.preventDefault(); endTurn(); }
  else if (/^[1-9]$/.test(ev.key)) {
    const card = S.combat.hand[+ev.key - 1];
    if (card) playCard(card.uid);
  }
});

// ---------------------------------------------------------------- screenshot staging
function stageBase() {
  newRun(7);
  S.hp = 58; S.gold = 87;
  S.deck.push(inst('flame_wave'), inst('inflame'), inst('quick_slash'), inst('uppercut', true));
  S.relics.push(RELICS[3]);
  S.current = { r: 2, c: 1 };
  S.completed = new Set(['0,1', '1,1', '2,1']);
  S.stats = { turns: 14, cards: 41, damage: 268, kills: 6, floors: 3 };
}
function stageShot(name) {
  stageBase();
  if (name === 'cover') {
    const imp = makeEnemy('imp'); imp.hp = 24; imp.maxHp = 30; imp.intent = { k: 'attack', v: 9 };
    const knight = makeEnemy('knight'); knight.hp = 41; knight.maxHp = 49; knight.block = 6;
    knight.vuln = 2; knight.intent = { k: 'defend', v: 12 };
    S.combat = {
      type: 'battle', enemies: [imp, knight],
      hand: [inst('strike'), inst('flame_wave'), inst('inflame'), inst('defend'), inst('uppercut')],
      draw: S.deck.slice(0, 7), discard: S.deck.slice(7, 10), exhaust: [],
      energy: 3, maxEnergy: 3, block: 8, strength: 1, vuln: 0, weak: 0, powers: [],
      selected: null, busy: false, turn: 3,
    };
    S.screen = 'combat';
    S.log = 'Turn 3 — the Imp lunges for 9. Block, burn, or strike first?';
  } else if (name === 'map') {
    S.screen = 'map';
  } else if (name === 'reward') {
    S.reward = { cards: [inst('immolate'), inst('inflame'), inst('bludgeon')], gold: 32, relic: null };
    S.screen = 'reward';
  } else if (name === 'end') {
    S.current = { r: 6, c: 1 };
    S.completed = new Set(['0,1', '1,1', '2,1', '3,2', '4,1', '5,1', '6,1']);
    S.hp = 34; S.gold = 214;
    S.deck.push(inst('immolate'), inst('ember_skin'), inst('venom_needle'));
    S.relics.push(RELICS[2]);
    S.stats = { turns: 38, cards: 112, damage: 914, kills: 17, floors: 7 };
    S.victory = true;
    S.screen = 'end';
  }
  render();
}

// ---------------------------------------------------------------- boot
const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
else {
  rng = makeRng(seedFromUrl());
  uid = 1;
  S = { screen: 'title', hp: 72, maxHp: 72, gold: 99, deck: STARTER_DECK.map((id) => inst(id)),
        relics: [RELICS[0]], map: genMap(), current: null, completed: new Set(),
        stats: { turns: 0, cards: 0, damage: 0, kills: 0, floors: 0 },
        combat: null, reward: null, log: '', showDeck: false, victory: false };
  render();
}
