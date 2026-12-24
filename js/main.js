// Interface controller: screens, map input, HUD, notices, saving and portal hooks.
import { PLANETS, getPlanet, WORLD_TOOLS, BUILDINGS, RESEARCH, SITE_TYPES, PERSONAS, SKIRMISH_MODES, TUTORIAL_LESSONS } from './campaign.js';
import {
  newCampaign, loadCampaign, saveCampaign, isUnlocked, UPGRADES, CIVS, ABILITIES, upgradeCost,
  buyUpgrade, playerLoadout, cleanName, nextWorld, playTarget, completeLesson, TUTORIAL_REWARD, computeRewards, applyVictory, applyDefeat, assistLevel, starsFor,
  slotOf, latestSave, dailyChallenge, shopItem, ownsItem, buyItem, creditAd,
} from './progression.js';
import {
  createBattle, step, spawnPlayer, canSpawnAt, playerAttack, playerDropship, playerBuild,
  playerResearch, useAbility, abilityReady, ABILITY_ENERGY, DROPSHIP_COST, canDropship, currentObjective, playerRetreat, expeditionPlan,
  condProgress, battleResult, serialize, deserialize, analyzeDefeat, TICK, PLAYER,
  tutorialStep, tutorialSteps, tutorialUnlocked, skipTutorial, revivePlayer, reinforce, playerBuildShip, playerMoveFleet, buildPreview, playerStrike,
} from './sim/engine.js';
import { SHIP_COST } from './sim/ships.js';
import { CONTINENTS } from './world/continents.js';
import { STRIKES, strikeSource, strikeRadius, bombPoint, domeRadius } from './sim/strikes.js';
import { sigilURL } from './art/sigils.js';
import { loadArt, hasArt, artURL } from './art/hd.js';
import { SHOP_STRIKES } from './sim/strikes.js';
import {
  config, world, maxTroops, regen, income, buildCost, siteOwner, isShielded, isPowered, countSites,
  eventPhase, tileDefense, attackFronts, sitesOf, borders, graceLeft, upgradeCost as levelUpCost, mapScale, bastionRadius,
  EXILE, capitalOf, homeCapital,
} from './sim/core.js';
import { isAllied, attitude, requestAlliance, gift, betray, isTraitor } from './sim/diplomacy.js';
import { planRoute } from './sim/path.js';
import { rateLimiter } from './battlefx.js';
import { keyAction, keyLabel, panKeys, loadLayout, blockBrowserKey } from './keys.js';
import { MapRenderer, fmt } from './render.js';
import { THEMES, TERRAIN, THEME_IDS, isLand } from './world/themes.js';
import { iconURL, spriteCanvas, mixHex } from './art/sprites.js';
import { sfx, setSound, setAdMute, setPortalMute, setHidden, setVolumes, unlockAudio, playMusic, setAmbience, setBattleIntensity } from './audio.js';
import {
  initPlatform, platformActive, platformStorage, setAdHandlers, loadingStart, loadingStop,
  gameplayStart, gameplayStop, happytime, midgameAd, rewardedAd, onAudioSettings,
} from './platform.js';

const $ = sel => document.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

let storage = null;
let campaign = null;
let battle = null;
let renderer = null;
let ratio = 0.35; // big enough that a first attack fills an area, not a thin spike
let lastConquered = 0;
let paused = false;
let speed = 1;
let adPlaying = false;
let battlesEnded = 0;
let armed = null; // { kind: 'build'|'ability'|'dropship'|'ship', id }
let hoverTile = -1;
let inspectTile = -1;
let seenTips = new Set();
let seenAttacks = new Set();
let lastFrame = 0, accumulator = 0, lastSave = 0, lastHud = 0;
let endTimer = 0;
let inspectorClosed = false;
let skirmishSeed = 1 + Math.floor(Math.random() * 99999);

const EVENT_TEXT = {
  eruption: { name: 'Eruption', start: 'Eruption! Every magma vent pays out a burst of minerals to its owner.' },
  storm: { name: 'Whiteout', start: 'Whiteout! Attacks launched now lose a quarter of their troops to the cold.', warn: 'A whiteout is coming. Launch attacks now or wait until it passes.' },
  bloom: { name: 'Spore bloom', start: 'Spore bloom! Every hub owner gains a burst of troops.' },
  surge: { name: 'Grid surge', start: 'Grid surge! Powered defenses are 50% stronger until it ends.' },
  eclipse: { name: 'Eclipse', start: 'Eclipse! The Citadel and bastions lose most of their defense. Strike now!', warn: 'An eclipse is coming. Build up your army and strike the Citadel when it begins.' },
};
const PROFILE_TEXT = {
  passive: 'Relaxed. Expands slowly and rarely attacks you. A safe place to learn.',
  cautious: 'Cautious. Keeps a large reserve, builds bastions and strikes back when attacked.',
  aggressive: 'Aggressive. Expands fast on two fronts and is fed by its network hubs.',
  tactical: 'Tactical. Guards its relays and factories and strikes whoever empties their army.',
  mastermind: 'Coordinated. Attacks on one front per command node and times its moves to the eclipse.',
};
const REASONS = {
  notOwned: 'Buy it in the Void Bazaar first.',
  noHive: 'Build a Launch Hive first (T).',
  hiveLevel: 'That strike needs a higher-level Launch Hive: use the Launch Hive tool on yours to upgrade it.',
  reloading: 'Your Launch Hive is still reloading.',
  noPath: 'There is no way through: allied or shielded land blocks every route.',
  water: 'Troops cannot land on water.',
  allied: 'You are allied with them. Break the alliance first (right-click or long-press their land).',
  enemyRefuses: 'They are at war with you and will not deal.',
  traitor: 'Nobody trusts a traitor. Wait until your traitor mark fades.',
  locked: 'Teammates cannot be betrayed.',
  notAllied: 'You are not allied with them.',
  notBordering: 'You do not border them yet. Conquer the nations in between, or reach a coast and sail.',
  noCoast: 'You hold no coast to launch an expedition from.',
  noTroops: 'Not enough troops. Raise the attack ratio or wait for your army to regrow.',
  fronts: 'Too many attacks at once. Wait for one to finish.',
  shielded: 'Shielded! Capture the network hubs first.',
  own: 'That land is already yours.',
  minerals: 'Not enough minerals.',
  energy: 'Not enough energy.',
  exotic: 'Not enough exotic matter.',
  cooldown: 'Still recharging.',
  locked: 'Unlock this ability in the Void Bazaar.',
  terrain: 'Build on your own flat land (not mountains, rivers or volcanoes).',
  crowded: 'Too close to your capital or another building: pick open land a little further away.',
  maxLevel: 'That building is already at its highest level (3).',
  coast: 'Starports must be built within 3 tiles of the coast.',
  noStarport: 'Build a Starport first: battleships are launched from one.',
  noSea: 'That Starport has no open sea nearby for a battleship.',
  noShips: 'You have no battleships.',
  target: 'Aim at a rival\'s land.',
  notStarted: 'Choose your landing site first.',
  invalid: 'You cannot do that there.',
};

function show(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  // Menus play the menu theme; battles their world's theme and ambience.
  if (name !== 'battle') { playMusic('menu'); setAmbience(null); }
  if (name === 'title') renderTitle();
  if (name === 'campaign') renderCampaign();
  if (name === 'upgrades') renderUpgrades();
  if (name === 'skirmish') renderSkirmish();
  if (name === 'tutorial') renderTutorial();
}

const persist = () => { if (campaign) saveCampaign(storage, campaign); };

function confirmBox(text, yes = 'Confirm', no = 'Cancel') {
  return new Promise(resolve => {
    $('#confirm-text').textContent = text;
    $('#confirm-yes').textContent = yes;
    $('#confirm-no').textContent = no;
    $('#confirm-yes').classList.toggle('danger', yes === 'Confirm');
    $('#modal-confirm').classList.remove('hidden');
    const done = v => { $('#modal-confirm').classList.add('hidden'); resolve(v); };
    $('#confirm-yes').onclick = () => done(true);
    $('#confirm-no').onclick = () => done(false);
  });
}

function applyIcons(root = document) {
  root.querySelectorAll('img[data-icon]').forEach(img => { if (!img.src) img.src = iconURL(img.dataset.icon, 3); });
}

const spriteIcons = new Map();
function spriteIcon(type) {
  if (hasArt(type)) return artURL(type, '#3fd0ff', 160);
  if (!spriteIcons.has(type)) {
    const spr = spriteCanvas(type, '#3fd0ff');
    const c = document.createElement('canvas');
    const s = 3;
    c.width = spr.width * s; c.height = spr.height * s;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(spr, 0, 0, c.width, c.height);
    spriteIcons.set(type, c.toDataURL());
  }
  return spriteIcons.get(type);
}

// The five campaign worlds, rendered in 3D side by side (tools/art3d/title.cjs).
const ORBS = ['vulkara', 'cryonis', 'xythera', 'mycelion', 'noctyra'];
const orbSheet = document.createElement('img');
orbSheet.src = 'assets/art/planets.webp';
function orbCanvas(theme) {
  const c = document.createElement('canvas');
  c.width = c.height = 240;
  const draw = () => c.getContext('2d').drawImage(orbSheet, Math.max(0, ORBS.indexOf(theme)) * 240, 0, 240, 240, 0, 0, 240, 240);
  if (orbSheet.complete && orbSheet.naturalWidth) draw(); else orbSheet.addEventListener('load', draw, { once: true });
  return c;
}

// ---------- Menus ----------

function hasProgress() {
  return !!campaign && (!!latestSave(campaign) || campaign.totalEarned > 0 || Object.values(campaign.planets).some(p => p.attempts > 0));
}

function renderTitle() {
  $('#cores-title').textContent = campaign ? campaign.cores : 0;
  // One big Play button: one click back into the action.
  const b = latestSave(campaign), t = playTarget(campaign);
  $('#btn-play').textContent = t.kind === 'resume' ? `Continue: ${battleName(b)} ${fmtTime(b.time)}` : t.kind === 'world' ? `Play: ${getPlanet(t.id).name}` : t.saved ? 'Play: Tutorial' : 'Play';
  // A save Play does not lead to (a harder world) stays one click away.
  $('#btn-resume-title').classList.toggle('hidden', !t.saved);
  if (t.saved) $('#btn-resume-title').textContent = `Continue: ${battleName(b)} ${fmtTime(b.time)}`;
  $('#btn-new').classList.toggle('hidden', !hasProgress());
  if (document.activeElement !== $('#player-name')) $('#player-name').value = campaign?.settings.name || 'Commander';
}

const battleName = b => (b.configId === 'tutorial' ? `Tutorial: lesson ${b.lesson}` : b.configId === 'skirmish' ? `Skirmish${b.mode && b.mode !== 'classic' ? ` (${SKIRMISH_MODES[b.mode].name})` : ''}: ${THEMES[b.theme].name}` : getPlanet(b.configId).name);

function renderCampaign() {
  $('#cores-campaign').textContent = campaign.cores;
  $('#sel-difficulty').value = campaign.settings.difficulty;
  const saved = campaign.saves.campaign;
  $('#btn-resume-campaign').classList.toggle('hidden', !saved);
  if (saved) $('#btn-resume-campaign').textContent = `Resume ${battleName(saved)} (${fmtTime(saved.time)})`;
  const list = $('#planet-list');
  list.innerHTML = '';
  PLANETS.forEach((p, i) => {
    const rec = campaign.planets[p.id];
    const unlocked = isUnlocked(campaign, i);
    const li = document.createElement('li');
    const next = PLANETS.find(x => !campaign.planets[x.id].completed) === p;
    li.className = 'planet panel' + (unlocked ? '' : ' locked') + (rec.completed ? ' done' : '') + (next ? ' next' : '');
    const objs = `${rec.objectives.length}/${p.objectives.length} objectives`;
    const status = rec.completed ? `Conquered · best ${fmtTime(rec.bestTime)}<br>${objs}`
      : rec.attempts ? `${rec.defeats} defeat${rec.defeats === 1 ? '' : 's'} · ${objs}` : esc(p.title);
    const pips = '<span class="pip on"></span>'.repeat(p.difficulty) + '<span class="pip"></span>'.repeat(5 - p.difficulty);
    // Every card shows its stars (empty until conquered) and a clear mark once won.
    li.innerHTML = `${next ? '<span class="next-badge">Next</span>' : ''}<span class="step" title="Recommended order">#${i + 1}</span>${starRow(rec.completed ? rec.stars || 1 : 0)}<h3>${esc(p.name)}</h3>${rec.completed ? '<div class="conquered">&#10003; Conquered</div>' : ''}<div class="lesson">${esc(p.lesson)}</div>
      <div class="difficulty" aria-label="Difficulty ${p.difficulty} of 5" title="Difficulty ${p.difficulty} of 5">${pips}</div><div class="status">${status}</div>
      <button class="btn ${unlocked && !rec.completed ? 'primary' : ''}" ${unlocked ? '' : 'disabled'}>${rec.completed ? 'Replay' : 'Invade'}</button>`;
    li.insertBefore(orbCanvas(p.theme), li.querySelector('h3'));
    li.querySelector('button').onclick = () => launch({ configId: p.id });
    list.appendChild(li);
  });
}

// Today's daily challenge card on the skirmish screen.
function renderDaily() {
  const d = dailyChallenge();
  const won = campaign.daily.date === d.date && campaign.daily.won;
  $('#daily').innerHTML = `<div class="daily-info"><small>DAILY CHALLENGE · ${d.date}</small><b>${esc(THEMES[d.theme].name)} · ${esc(SKIRMISH_MODES[d.mode].name)}</b><p>${esc(SKIRMISH_MODES[d.mode].desc)} Everyone plays the same world today.</p></div><button class="btn ${won ? '' : 'primary'}">${won ? '&#10003; Won today · Play again' : 'Play today\'s world'}</button>`;
  $('#daily').appendChild(orbCanvas(d.theme, 48));
  $('#daily button').onclick = () => launch({ configId: 'skirmish', theme: d.theme, worldSeed: d.seed, mode: d.mode, daily: d.date });
}

function renderSkirmish() {
  renderDaily();
  $('#skirmish-seed').value = skirmishSeed;
  const sel = $('#skirmish-mode');
  if (!sel.options.length) {
    sel.innerHTML = Object.entries(SKIRMISH_MODES).map(([id, m]) => `<option value="${id}">${esc(m.name)}</option>`).join('');
    sel.onchange = () => { $('#skirmish-mode-desc').textContent = SKIRMISH_MODES[sel.value].desc; };
  }
  $('#skirmish-mode-desc').textContent = SKIRMISH_MODES[sel.value].desc;
  $('#skirmish-difficulty').value = campaign.settings.difficulty;
  const mapSel = $('#skirmish-map'), own = mapSel.value === 'own';
  mapSel.onchange = renderSkirmish;
  $('#skirmish-seed').closest('.field').classList.toggle('hidden', own);
  const list = $('#skirmish-list');
  list.innerHTML = '';
  for (const theme of THEME_IDS) {
    const li = document.createElement('li');
    li.className = 'planet panel';
    li.innerHTML = `<h3>${esc(THEMES[theme].name)}</h3><div class="lesson">${own ? `${CONTINENTS[theme].lands.length} continents` : `Random ${esc(getPlanet(theme)?.name || '')} world`}</div><button class="btn primary">${own ? 'Play' : 'Generate &amp; play'}</button>`;
    li.insertBefore(orbCanvas(theme), li.querySelector('h3'));
    li.querySelector('button').onclick = () => launch({ configId: 'skirmish', theme, worldSeed: Number($('#skirmish-seed').value) || 1, mode: $('#skirmish-mode').value, map: $('#skirmish-map').value === 'own' });
    list.appendChild(li);
  }
}

function renderTutorial() {
  if (!campaign) { campaign = newCampaign(); persist(); }
  const done = campaign.tutorial.done;
  $('#tutorial-progress').textContent = `${done.length}/${TUTORIAL_LESSONS.length}${campaign.tutorial.rewarded ? ' · bonus earned' : ` · +${TUTORIAL_REWARD.cores} coins for all`}`;
  const list = $('#lesson-list');
  list.innerHTML = '';
  for (const L of TUTORIAL_LESSONS) {
    const li = document.createElement('li');
    li.className = 'panel' + (done.includes(L.id) ? ' done' : '');
    const next = !done.includes(L.id) && TUTORIAL_LESSONS.find(x => !done.includes(x.id)) === L;
    const saved = campaign.saves.tutorial?.lesson === L.id ? campaign.saves.tutorial : null;
    li.innerHTML = `<span class="mark">${done.includes(L.id) ? '&#10003;' : L.id}</span><div class="info"><b>${L.id}. ${esc(L.name)}</b><p>${esc(L.desc)}</p></div><button class="btn ${next || saved ? 'primary' : ''}">${saved ? `Resume ${fmtTime(saved.time)}` : done.includes(L.id) ? 'Replay' : 'Play'}</button>`;
    li.querySelector('button').onclick = () => (saved ? resumeBattle(saved) : startTutorial(L.id));
    list.appendChild(li);
  }
}

// Lessons land at once: the very first launch drops straight into play.
function startTutorial(lesson) {
  sfx.click();
  battle = createBattle('tutorial', playerLoadout(campaign), { lesson, seed: 77 + lesson, autoSpawn: true });
  enterBattle();
}

const adsLive = () => platformActive();
// Buttons shared by every shop card: coins, or ads (with progress).
function shopButtons(li, id, after) {
  const it = shopItem(id), row = document.createElement('div');
  row.className = 'shop-row';
  const buy = document.createElement('button');
  buy.className = 'btn small coin-btn' + (campaign.cores >= it.coins ? ' primary' : '');
  buy.innerHTML = `<img src="${iconURL('coin', 3)}" alt="">${it.coins}`;
  buy.setAttribute('aria-label', `Buy ${it.name} for ${it.coins} coins`);
  buy.disabled = campaign.cores < it.coins;
  buy.onclick = () => { if (buyItem(campaign, id)) { sfx.fanfare(); persist(); after(true); } };
  const ad = document.createElement('button');
  ad.className = 'btn small ad-btn';
  ad.innerHTML = `${AD_MARK}${campaign.ads[id] || 0}/${it.ads} ads`;
  ad.disabled = !adsLive();
  ad.dataset.tip = adsLive() ? `Watch ${it.ads} short videos to unlock it for free. Your progress is kept.` : 'Free unlocks by video ad work on CrazyGames.';
  ad.onclick = async () => { ad.disabled = true; if (await rewardedAd()) { const got = creditAd(campaign, id); persist(); if (got) sfx.fanfare(); else sfx.objective(); after(got); } else { ad.disabled = false; toast('No ad available right now.', 'bad', 2200); } };
  row.append(buy, ad);
  li.appendChild(row);
}
function renderWeapons(sel, after) {
  const ul = $(sel);
  ul.innerHTML = '';
  for (const id of [...SHOP_STRIKES, 'strike', 'emp', 'rally']) {
    const s = STRIKES[id], u = UPGRADES.find(x => x.id === id), own = ownsItem(campaign, id), li = document.createElement('li');
    li.className = 'card panel' + (own ? ' owned' : '');
    li.innerHTML = `<div class="card-art"><img src="${iconURL(`t_${id}`, 5)}" alt=""></div><div class="card-text"><h4>${esc(shopItem(id).name)}</h4><small class="tagk">${s ? (s.orbital ? 'Orbital strike' : `Missile · Launch Hive ${'I'.repeat(s.level)}`) : 'Power'}</small><p>${esc(s ? s.desc : u.desc.replace(/^Ability: (.)/, (_, c) => c.toUpperCase()))}</p></div>`;
    if (own) li.insertAdjacentHTML('beforeend', '<div class="shop-row"><b class="have">&#10003; Yours</b></div>');
    else shopButtons(li, id, got => after(got, id));
    ul.appendChild(li);
  }
}
function openBazaar() {
  paused = true;
  $('#cores-battle').textContent = campaign.cores;
  renderWeapons('#weapon-list-battle', (got, id) => {
    const f = battle.factions[PLAYER];
    if (got) { if (STRIKES[id]) f.arsenal = [...new Set([...(f.arsenal || []), id])]; else f.abilities = [...new Set([...f.abilities, id])]; buildToolbar(); updateHud(true); }
    openBazaar();
  });
  $('#overlay-bazaar').classList.remove('hidden');
}

function renderUpgrades() {
  renderWeapons('#weapon-list', renderUpgrades);
  $('#cores-upgrades').textContent = campaign.cores;
  const ul = $('#upgrade-list');
  ul.innerHTML = '';
  for (const u of UPGRADES) {
    if (ABILITIES[u.id]) continue; // sold with the weapons
    const lvl = campaign.upgrades[u.id];
    const cost = upgradeCost(campaign, u.id);
    const li = document.createElement('li');
    li.className = 'card panel';
    li.innerHTML = `<h4>${esc(u.name)} <span class="pips">${u.costs.map((_, i) => `<i class="pip ${i < lvl ? 'on' : ''}"></i>`).join('')}</span></h4><p>${esc(u.desc)}</p>`;
    const btn = document.createElement('button');
    btn.className = 'btn small';
    if (cost === null) { btn.textContent = 'Maxed'; btn.disabled = true; } else { btn.textContent = `${lvl ? 'Upgrade' : 'Acquire'} · ${cost}`; btn.disabled = campaign.cores < cost; }
    btn.onclick = () => { if (buyUpgrade(campaign, u.id)) { sfx.build(); persist(); renderUpgrades(); } };
    li.appendChild(btn);
    ul.appendChild(li);
  }
  const cl = $('#civ-list');
  cl.innerHTML = '';
  for (const c of CIVS) {
    const owned = campaign.civsUnlocked.includes(c.id);
    const li = document.createElement('li');
    li.className = 'card panel' + (campaign.civ === c.id ? ' selected' : '') + (owned ? ' owned' : '');
    li.innerHTML = `<div class="card-art alien">${[0, 1, 2].map(k => `<img class="f${k}" src="${hasArt(`a_${c.id}_${k}`) ? artURL(`a_${c.id}_${k}`, c.color, 200) : iconURL('troops', 3)}" alt="">`).join('')}</div><div class="card-text"><h4>${esc(c.name)}</h4><small class="tagk">${esc(c.kind)}</small><p>${esc(c.desc)}</p><ul class="buffs">${c.buffs.map(b => `<li class="${/^-/.test(b) ? 'down' : ''}">${esc(b)}</li>`).join('')}</ul></div>`;
    if (campaign.civ === c.id) li.insertAdjacentHTML('beforeend', '<div class="shop-row"><b class="have">&#9733; Your army</b></div>');
    else if (owned) { const btn = document.createElement('button'); btn.className = 'btn small primary'; btn.textContent = 'Use this species'; btn.onclick = () => { campaign.civ = c.id; sfx.click(); persist(); renderUpgrades(); }; li.appendChild(btn); }
    else shopButtons(li, c.id, got => { if (got) { campaign.civ = c.id; persist(); } renderUpgrades(); });
    cl.appendChild(li);
  }
}

// Worlds start straight away. The mission (victory goals, enemy, field notes)
// lives in the in-battle Mission panel (the ? button), not a screen to pass.
async function launch(ref, fromResults = false) {
  // Only a save of the same mode is replaced (one slot each for campaign,
  // tutorial and skirmish).
  const slot = slotOf(ref.configId), saved = campaign.saves[slot];
  if (saved && !(await confirmBox(`Abandon your saved battle (${battleName(saved)})?`))) return;
  campaign.saves[slot] = null;
  beginBattle(ref, fromResults);
}

// Rewarded ads are marked with a video sign and say the exact reward.
const AD_MARK = '<span class="ad-mark" aria-label="Video ad">&#9654;</span>';

// Reinforcements: once per battle, +50% troops after a rewarded ad. Offered
// from 30 s in, while playing on the portal.
function updateReinforce() {
  const btn = $('#btn-reinforce');
  const show = !!battle && platformActive() && battle.status === 'playing' && !battle.reinforced && battle.time > 30 && !config(battle).tutorialWorld;
  btn.classList.toggle('hidden', !show);
  if (show) btn.innerHTML = `${AD_MARK} +${fmt(battle.factions[PLAYER].troops * 0.5)} troops`;
}
async function watchReinforce() {
  const btn = $('#btn-reinforce');
  btn.disabled = true;
  const ok = await rewardedAd();
  btn.disabled = false;
  if (!ok || !battle) { toast('No ad available right now.', 'bad', 2200); return; }
  const add = reinforce(battle);
  if (add) { toast(`Reinforcements landed: +${fmt(add)} troops.`, 'good', 3000); sfx.capture(); }
}

// ---------- Battle lifecycle ----------

// A midgame ad plays only between battles, when the player moves on from a
// results screen (Next world, Retry, Replay): never mid-battle or from menus.
async function beginBattle(ref, fromResults = false) {
  if (fromResults && battlesEnded > 0) await midgameAd();
  // The planets are big: say where we are going while the world is built.
  const theme = ref.theme || getPlanet(ref.configId)?.theme, load = $('#world-load');
  if (theme) {
    const own = ref.configId !== 'skirmish' || ref.map, names = own && CONTINENTS[theme] ? CONTINENTS[theme].lands.map(l => l[0]).join(' · ') : 'Uncharted world';
    $('#world-load-text').innerHTML = `<small>APPROACHING</small><b>${esc(getPlanet(theme)?.name || THEMES[theme].name)}</b><span>${esc(names)}</span>`;
    load.classList.remove('hidden');
    await new Promise(ok => setTimeout(ok, 60)); // let it paint first
  }
  try { startBattle(ref); } finally { load.classList.add('hidden'); }
}

function startBattle(ref) {
  const rec = campaign.planets[ref.configId];
  if (rec) rec.attempts += 1;
  battle = createBattle(ref.configId, playerLoadout(campaign), {
    difficulty: campaign.settings.difficulty,
    assist: rec ? assistLevel(campaign, ref.configId) : 0,
    seed: Date.now() & 0x7fffffff,
    theme: ref.theme, worldSeed: ref.worldSeed, mode: ref.mode, packed: true, map: ref.configId !== 'skirmish' || !!ref.map, autoSpawn: !!ref.land,
    // The training steps run until the planet has been cleared once
    // (a short version for players who finished the standalone tutorial).
    tutorial: rec?.completed ? false : campaign.tutorial.done.length >= TUTORIAL_REWARD.lessons ? 'short' : true,
  });
  if (ref.daily) battle.daily = ref.daily;
  enterBattle();
}

function enterBattle() {
  playMusic(battle.theme);
  setAmbience(battle.theme);
  seenTips = new Set(battle.objectivesDone);
  seenAttacks = new Set(battle.attacks.map(a => a.id));
  armed = null; hoverTile = -1; inspectTile = -1; paused = false; speed = 1; endTimer = 0;
  ['#overlay-pause', '#overlay-help', '#overlay-research', '#objectives', '#banner'].forEach(s => $(s).classList.add('hidden'));
  lastConquered = battle.stats.conquered;
  lastMassing.clear(); intents = [];
  $('#toasts').innerHTML = ''; $('#log-list').innerHTML = '';
  document.querySelectorAll('#speeds button').forEach(b => b.classList.toggle('on', b.dataset.speed === '1'));
  $('#log').classList.toggle('closed', smallScreen());
  const cfg = config(battle);
  const idx = PLANETS.indexOf(cfg);
  $('#hud-planet').textContent = cfg.skirmish ? `Skirmish · ${THEMES[battle.theme].name}` : cfg.name;
  $('#hud-sub').textContent = cfg.lessonId ? `Lesson ${cfg.lessonId}: ${cfg.lesson}` : `${idx >= 0 ? `World ${idx + 1}/5 · ` : ''}${cfg.lesson} · ${battle.difficulty}`;
  $('#board').classList.toggle('hidden', smallScreen() || !battle.packed);
  buildToolbar();
  show('battle');
  $('#empire').classList.remove('collapsed');
  renderer.attach(battle, campaign.settings.simple);
  renderer.setSimple(campaign.settings.simple);
  resize();
  renderer.fit();
  updateHud(true);
  saveBattle();
  if (battle.status === 'spawn') toast(`<b>${esc(cfg.name)}</b> — choose your landing site.`, 'tip', 5000);
}

function saveBattle() {
  if (!battle || (battle.status !== 'playing' && battle.status !== 'spawn')) return;
  const slot = slotOf(battle.configId);
  campaign.saves[slot] = serialize(battle);
  campaign.lastSlot = slot;
  persist();
  lastSave = performance.now();
}

function resumeBattle(save = latestSave(campaign)) {
  const restored = save && deserialize(save);
  if (!restored) { if (save) campaign.saves[slotOf(save.configId)] = null; persist(); toast('That saved battle could not be restored.', 'bad'); show('campaign'); return; }
  battle = restored;
  enterBattle();
  toast('Battle resumed.', 'good');
}

const starRow = (n, max = 3) => `<span class="stars" aria-label="${n} of ${max} stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(max - n)}</span></span>`;

// Land share over time for every civilization, as a small pixel chart.
function landChart(state) {
  const hist = state.history || [];
  const cvs = document.createElement('canvas');
  const d = Math.max(1, Math.round(window.devicePixelRatio || 1));
  const W = 480, H = 150;
  cvs.width = W * d; cvs.height = H * d;
  cvs.className = 'land-chart';
  const ctx = cvs.getContext('2d');
  ctx.scale(d, d);
  ctx.fillStyle = '#0d0b18'; ctx.fillRect(0, 0, W, H);
  const land = world(state).landCount;
  const pad = { l: 34, r: 8, t: 8, b: 18 };
  const cw = W - pad.l - pad.r, ch = H - pad.t - pad.b;
  let top = 0;
  for (const row of hist) for (const v of row) top = Math.max(top, v / land);
  top = Math.max(0.1, Math.ceil(top * 10) / 10);
  ctx.font = '10px "Silkscreen", monospace'; ctx.fillStyle = '#8f88b0'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let k = 0; k <= 2; k++) {
    const y = pad.t + ch - (ch * k) / 2;
    ctx.fillStyle = '#231f3a'; ctx.fillRect(pad.l, Math.round(y), cw, 1);
    ctx.fillStyle = '#8f88b0'; ctx.fillText(`${Math.round((top * 100 * k) / 2)}%`, pad.l - 4, y);
  }
  ctx.textAlign = 'left'; ctx.fillText('0:00', pad.l, H - 8);
  ctx.textAlign = 'right'; ctx.fillText(fmtTime(Math.max(0, (hist.length - 1) * (state.packed ? 15 : 5))), W - pad.r, H - 8);
  if (hist.length < 2) return cvs;
  const n = hist[0].length;
  // Draw nations first, then the main enemy, then you on top.
  const order = [...Array(n).keys()].filter(i => state.factions[i]).sort((a, b) => {
    const rank = f => (f.id === PLAYER ? 2 : f.kind === 'enemy' ? 1 : 0);
    return rank(state.factions[a]) - rank(state.factions[b]);
  });
  for (const i of order) {
    const f = state.factions[i];
    const lw = f.id === PLAYER ? 3 : f.kind === 'enemy' ? 2 : 1;
    ctx.fillStyle = f.kind === 'nation' ? mixHex(f.color, '#0d0b18', 0.45) : f.color;
    for (let k = 0; k < hist.length; k++) {
      const x = pad.l + Math.round((k / (hist.length - 1)) * (cw - lw));
      const y = pad.t + ch - Math.round(((hist[k][i] || 0) / land / top) * ch);
      const y2 = k + 1 < hist.length ? pad.t + ch - Math.round(((hist[k + 1][i] || 0) / land / top) * ch) : y;
      const x2 = k + 1 < hist.length ? pad.l + Math.round(((k + 1) / (hist.length - 1)) * (cw - lw)) : x + lw;
      ctx.fillRect(x, Math.min(y, y2), Math.max(lw, x2 - x), Math.abs(y2 - y) + lw);
    }
  }
  return cvs;
}

function battleStats(state, result) {
  const items = [
    ['Time', fmtTime(result.time)],
    ['Peak land', `${((result.peakTiles / world(state).landCount) * 100).toFixed(1)}%`],
    ['Battles won', result.battlesWon],
    ['Enemies defeated', result.defeated],
    ['Attacks repelled', result.repelled],
  ];
  return `<div class="stat-grid">${items.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
}

function endTutorialLesson() {
  const cfg = config(battle);
  const won = battle.status === 'won';
  const lesson = cfg.lessonId;
  const body = $('#debrief-body');
  $('#debrief-icon').src = iconURL(won ? 'victory' : 'defeat', 4);
  $('#btn-debrief-replay').classList.remove('hidden');
  $('#btn-debrief-replay').onclick = () => startTutorial(lesson);
  if (won) {
    const bonus = completeLesson(campaign, lesson);
    campaign.saves.tutorial = null;
    persist();
    $('#debrief-title').textContent = `Lesson ${lesson} complete`;
    $('#debrief-sub').textContent = `${cfg.lesson} · ${campaign.tutorial.done.length}/${TUTORIAL_LESSONS.length} lessons done`;
    body.innerHTML = `<ul class="bullets">${cfg.tutorial.map(s => `<li>${esc(s.label)}</li>`).join('')}</ul>
      ${bonus ? `<p class="reward-ad">Every lesson done: <b>+${bonus} coins</b>. Spend them on Void Bazaar.</p>` : ''}`;
    const nextLesson = TUTORIAL_LESSONS.find(L => !campaign.tutorial.done.includes(L.id));
    // A new player goes from the first lesson straight into the first world;
    // the other lessons stay one click away.
    const newPlayer = !PLANETS.some(p => campaign.planets[p.id].attempts > 0);
    if (newPlayer || !nextLesson) {
      $('#btn-debrief-primary').textContent = `Play: ${PLANETS[0].name}`;
      $('#btn-debrief-primary').onclick = () => launch({ configId: PLANETS[0].id }, true);
    } else {
      $('#btn-debrief-primary').textContent = `Next: ${nextLesson.name}`;
      $('#btn-debrief-primary').onclick = () => startTutorial(nextLesson.id);
    }
  } else {
    campaign.saves.tutorial = null;
    persist();
    $('#debrief-title').textContent = 'Lesson not finished';
    $('#debrief-sub').textContent = cfg.lesson;
    body.innerHTML = '<p class="note">Try the lesson again: nobody attacks you, so take your time.</p>';
    $('#btn-debrief-primary').textContent = 'Try again';
    $('#btn-debrief-primary').onclick = () => startTutorial(lesson);
  }
  $('#btn-debrief-secondary').textContent = 'More lessons';
  $('#btn-debrief-secondary').onclick = () => show('tutorial');
  battle = null;
  show('debrief');
}

function endBattle() {
  gameplayStop();
  if (config(battle).tutorialWorld) { endTutorialLesson(); return; }
  const cfg = config(battle);
  const won = battle.status === 'won';
  const body = $('#debrief-body');
  const result = battleResult(battle);
  const chart = landChart(battle);
  const replayRef = cfg.skirmish ? { configId: 'skirmish', theme: battle.theme, worldSeed: battle.seed, mode: battle.mode, map: battle.map } : { configId: cfg.id };
  $('#btn-debrief-replay').onclick = () => launch(replayRef, true);
  $('#debrief-icon').src = iconURL(won ? 'victory' : 'defeat', 4);
  if (won) {
    const stars = starsFor(cfg, result);
    const rewards = computeRewards(campaign, cfg, result);
    applyVictory(campaign, cfg, result, rewards);
    if (battle.daily) campaign.daily = { date: battle.daily, won: true };
    persist();
    happytime();
    const idx = PLANETS.indexOf(cfg);
    const next = idx >= 0 ? nextWorld(campaign, cfg.id) : null;
    $('#debrief-title').textContent = `${cfg.skirmish ? 'World' : cfg.name} conquered`;
    $('#debrief-sub').textContent = `${cfg.lesson} · ${fmtTime(result.time)}`;
    const bonus = rewards.total; // the rewarded ad doubles the cores
    body.innerHTML = `<div class="star-box">${starRow(stars.count)}<div class="star-marks">${stars.marks.map(m => `<span class="${m.got ? 'got' : ''}">${m.got ? '★' : '☆'} ${esc(m.label)}</span>`).join('')}</div></div>
      ${battleStats(battle, result)}<div class="chart-slot"></div>
      <table class="reward-table">${rewards.lines.map(l => `<tr><td>${esc(l.label)}</td><td>+${l.value}</td></tr>`).join('')}
      <tr class="total"><td>Coins earned</td><td>+${rewards.total}</td></tr></table>
      ${platformActive() && bonus > 0 ? `<p class="reward-ad"><button id="btn-reward-ad" class="btn ad-btn">${AD_MARK} Double your coins: +${bonus}</button></p>` : ''}
      <h3>Skills proven</h3><ul class="bullets">${cfg.lessons.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      ${next ? `<div class="next-world panel"><div class="next-orb"></div><div><small>NEXT WORLD</small><b>${esc(next.name)}: ${esc(next.title)}</b><p>${esc(next.lesson)}. ${esc(next.tagline)}</p></div></div>` : ''}`;
    if (next) body.querySelector('.next-orb').appendChild(orbCanvas(next.theme, 56));
    const adBtn = $('#btn-reward-ad');
    if (adBtn) adBtn.onclick = async () => {
      adBtn.disabled = true;
      if (await rewardedAd()) { campaign.cores += bonus; campaign.totalEarned += bonus; persist(); adBtn.textContent = `Doubled: +${bonus} coins added`; }
      else adBtn.textContent = 'No ad available right now';
    };
    $('#btn-debrief-primary').textContent = next ? `Next: ${next.name}` : cfg.skirmish ? 'New skirmish' : 'Campaign';
    $('#btn-debrief-primary').onclick = () => (next ? launch({ configId: next.id }, true) : show(cfg.skirmish ? 'skirmish' : 'campaign'));
    $('#btn-debrief-secondary').textContent = 'Void Bazaar';
    $('#btn-debrief-secondary').onclick = () => show('upgrades');
  } else {
    const tips = analyzeDefeat(battle);
    // One revive per battle, after a rewarded ad (portal only).
    const lost = battle, canRevive = platformActive() && !battle.revived && battle.sites.some(x => x.id === 'player-capital');
    const coins = applyDefeat(campaign, cfg, result);
    persist();
    const assist = cfg.skirmish ? 0 : assistLevel(campaign, cfg.id);
    $('#debrief-title').textContent = 'Your civilization has fallen';
    $('#debrief-sub').textContent = `${cfg.skirmish ? 'Skirmish' : cfg.name} · ${fmtTime(battle.time)} · ${cfg.lesson}`;
    body.innerHTML = `<div class="payout"><img src="${iconURL('coin', 5)}" alt=""><div><b>+${coins} coins</b><span>You finished #${result.rank} of ${result.of}. Outlive more rivals to earn more.</span></div><button id="btn-debrief-shop" class="btn">Void Bazaar</button></div>${battleStats(battle, result)}<div class="chart-slot"></div><h3>What went wrong</h3><ul class="bullets">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <h3>This world tests</h3><ul class="bullets">${cfg.lessons.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      ${assist ? `<p class="assist">Adaptive assist ${assist}/3 active for your next attempt.</p>` : ''}
      ${canRevive ? `<p class="reward-ad"><button id="btn-revive-ad" class="btn ad-btn">${AD_MARK} Revive at your capital with half an army</button></p>` : ''}`;
    const reviveBtn = $('#btn-revive-ad');
    if (reviveBtn) reviveBtn.onclick = async () => {
      reviveBtn.disabled = true;
      if (await rewardedAd() && revivePlayer(lost)) {
        if (campaign.planets[cfg.id]) campaign.planets[cfg.id].defeats = Math.max(0, campaign.planets[cfg.id].defeats - 1);
        battle = lost;
        enterBattle();
        toast('Revived: you landed again at your capital.', 'good', 3000);
      } else reviveBtn.textContent = 'No ad available right now';
    };
    const ref = { configId: battle.configId, theme: battle.theme, worldSeed: battle.seed, mode: battle.mode, map: battle.map };
    $('#btn-debrief-primary').textContent = 'Retry';
    $('#btn-debrief-primary').onclick = () => beginBattle(ref, true);
    $('#btn-debrief-secondary').textContent = cfg.skirmish ? 'Skirmish menu' : 'Campaign';
    $('#btn-debrief-secondary').onclick = () => show(cfg.skirmish ? 'skirmish' : 'campaign');
  }
  body.querySelector('.chart-slot')?.appendChild(chart);
  const shopBtn = $('#btn-debrief-shop');
  if (shopBtn) shopBtn.onclick = () => show('upgrades');
  $('#btn-debrief-replay').classList.toggle('hidden', won === false);
  battle = null;
  battlesEnded++;
  show('debrief');
}

// ---------- HUD ----------

// One transient layer at a time (spec U2): a toast waits while the training
// card, the controls card or the opened battle list is on screen, and only one
// toast shows at once. Waiting toasts keep their order; old ones drop out.
const toastQueue = [];
const transientBusy = () => ['#controls-help'].some(s => !$(s).classList.contains('hidden'));
function toast(html, kind = '', ms = 4200) {
  const box = $('#toasts');
  const live = [...box.children].filter(c => !c.classList.contains('out'));
  if (live.some(c => c.innerHTML === html) || toastQueue.some(t => t.html === html)) return;
  // An error answers what the player just did: it never waits in the queue
  // (a failed drop or click must say why at once), it replaces the toast shown.
  if (kind === 'bad') for (const c of live) c.classList.add('out');
  else if (live.length || (battle && transientBusy())) {
    toastQueue.push({ html, kind, ms });
    while (toastQueue.length > 3) toastQueue.shift();
    return;
  }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = html;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); flushToasts(); }, 300); }, ms);
}
// The war log: who fell to whom, what was launched, what was hit.
function news(html, kind = '') {
  const el = document.createElement('div');
  el.className = 'news ' + kind;
  el.innerHTML = html;
  const list = $('#log-list');
  list.prepend(el);
  while (list.children.length > 7) list.lastChild.remove();
}
const smallScreen = () => window.innerWidth < 1000 || window.innerHeight < 560;
const fname = id => (id ? (id === PLAYER ? 'You' : `<b style="color:${battle.factions[id].color}">${esc(battle.factions[id].name)}</b>`) : 'Raiders');

function flushToasts() {
  // A card that opens over a showing toast wins: the toast fades out.
  if (battle && transientBusy()) for (const c of $('#toasts').children) if (!c.classList.contains('bad')) c.classList.add('out');
  if (!toastQueue.length || (battle && transientBusy()) || [...$('#toasts').children].some(c => !c.classList.contains('out'))) return;
  const t = toastQueue.shift();
  toast(t.html, t.kind, Math.min(t.ms, 3500));
}

// Big centre-screen announcement for milestones such as a captured capital.
let bannerTimer = 0;
function banner(title, sub = '', major = false) {
  const el = $('#banner');
  el.innerHTML = `${esc(title.toUpperCase())}${sub ? `<small>${esc(sub)}</small>` : ''}`;
  el.classList.toggle('major', major);
  el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

// A short golden pulse over the whole screen: a capital fell to you.
function pulse() {
  const el = $('#pulse');
  el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
}

// The goal shown in the HUD chip, and how far along it is (0..1).
function currentGoal() {
  const cfg = config(battle);
  const tut = battle.status === 'playing' ? tutorialStep(battle) : null;
  if (tut) {
    const n = tutorialSteps(battle).length;
    return { label: tut.label, frac: n ? battle.tutorial / n : 0 };
  }
  const cur = currentObjective(battle);
  if (cur) return { label: cur.label, frac: cur.type === 'tiles' ? Math.min(1, battle.factions[PLAYER].tiles / cur.n) : 0 };
  const conds = cfg.victory.conds.map((c, i) => ({ c, pr: condProgress(battle, c, i) }));
  const next = conds.find(x => !x.pr.done);
  const frac = Math.max(...conds.map(x => (x.pr.done ? 1 : x.pr.frac || 0)), 0);
  return { label: next ? next.c.label + (next.pr.text || '') : '', frac };
}

// Where the current goal is on the map (for the edge arrow): the tutorial
// step's site, else the objective's highlighted site type (nearest one not
// yet yours), else the first unfinished capture goal.
function goalTarget() {
  if (!battle || battle.status !== 'playing') return null;
  const mine = s => battle.owner[s.y * battle.w + s.x] === PLAYER;
  const tut = tutorialStep(battle);
  if (tut?.point?.startsWith('site:')) {
    const s = battle.sites.find(x => x.id === tut.point.slice(5));
    return s && !mine(s) ? { x: s.x, y: s.y, name: s.name } : null;
  }
  const cur = currentObjective(battle);
  if (cur?.highlight) {
    const cap = capitalOf(battle, PLAYER) || homeCapital(battle, PLAYER);
    const list = battle.sites.filter(x => x.type === cur.highlight && !mine(x));
    if (cap && list.length) {
      const s = list.reduce((a, b) => (Math.hypot(a.x - cap.x, a.y - cap.y) <= Math.hypot(b.x - cap.x, b.y - cap.y) ? a : b));
      return { x: s.x, y: s.y, name: s.name };
    }
  }
  for (const c of config(battle).victory.conds) {
    const s = c.site && battle.sites.find(x => x.id === c.site);
    if (s && !mine(s)) return { x: s.x, y: s.y, name: s.name };
  }
  return null;
}

// A goal or training step is done: flash the chip; a finished goal also gets
// the big banner with the next goal (spec G3).
function goalDone(title) {
  const chip = $('#obj-toggle');
  chip.classList.remove('done'); void chip.offsetWidth; chip.classList.add('done');
  if (title) { const next = currentGoal().label; banner(title, next ? `Next: ${next}` : ''); }
}

function tip(key, text) {
  if (!campaign.settings.tips || seenTips.has(key)) return;
  // The training card already explains things step by step.
  if (battle && tutorialStep(battle)?.waitFor && !key.startsWith('warn-')) return;
  seenTips.add(key);
  toast(esc(text), 'tip', 6000);
}

// Tools come in three groups. With more than a handful available, only one
// group shows at a time behind tabs (fewer buttons in view); hotkeys and the
// tutorial switch tabs by themselves.
const TOOL_GROUPS = [['empire', 'Command'], ['economy', 'Colony'], ['military', 'Defenses'], ['fleet', 'Voyages'], ['strikes', 'Arsenal']];
let toolTab = 'economy';

function toolGroups() {
  const f = battle.factions[PLAYER];
  const ability = id => ({ kind: 'ability', id, key: ABILITIES[id].key, label: { strike: 'Orbital', rally: 'Muster', emp: 'EMP' }[id], icon: iconURL(`t_${id}`, 2), locked: !f.abilities.includes(id) });
  const building = id => ({ kind: 'build', id, key: BUILDINGS[id].key, label: { spire: 'Spire', silo: 'Launch Hive', dome: 'Shield Dome' }[id] || BUILDINGS[id].name, icon: spriteIcon(id) });
  const groups = {
    empire: [
      { kind: 'research', id: 'research', key: 'R', label: 'Research', icon: iconURL('t_research', 2) },
      ...(f.abilities.includes('rally') ? [ability('rally')] : []),
    ],
    economy: ['habitat', 'extractor', 'starport', 'spire'].map(building),
    military: ['bastion', 'dome'].map(building),
    fleet: [
      { kind: 'dropship', id: 'dropship', key: '6', label: 'Dropship', icon: iconURL('t_dropship', 2) },
      { kind: 'ship', id: 'ship', key: '0', label: 'Battleship', icon: iconURL('t_ship', 2) },
    ],
    strikes: [
      building('silo'),
      ...Object.entries(STRIKES).filter(([id, s]) => !s.shop || (f.arsenal || []).includes(id)).map(([id, s]) => ({ kind: 'weapon', id, key: s.key, label: s.label, icon: iconURL(`t_${id}`, 2) })),
      ...['strike', 'emp'].filter(id => f.abilities.includes(id)).map(ability),
      ...(config(battle).tutorialWorld ? [] : [{ kind: 'bazaar', id: 'bazaar', key: 'I', label: 'Bazaar', icon: iconURL('shop', 2) }]),
    ],
  };
  // Only this world's tools (spec U4).
  for (const k of Object.keys(groups)) groups[k] = groups[k].filter(t => worldHasTool(t.id));
  return groups;
}

// Show the tab holding a tool (for hotkeys and tutorial pointers).
function showToolTab(id) {
  if (!battle) return;
  const groups = toolGroups();
  const g = Object.keys(groups).find(k => groups[k].some(t => t.id === id));
  if (g && g !== toolTab && $('#toolbar').classList.contains('tabbed')) { toolTab = g; buildToolbar(); }
}

let toolbarWidth = 0;
function buildToolbar() {
  const bar = $('#toolbar');
  const groups = toolGroups();
  const total = Object.values(groups).reduce((n, g) => n + g.length, 0);
  // Everything on one bar when it fits, else one group at a time behind tabs.
  const tabbed = total > 5 && total * 65 + 230 > window.innerWidth;
  toolbarWidth = window.innerWidth;
  bar.innerHTML = '';
  bar.classList.toggle('tabbed', tabbed);
  let shown;
  if (tabbed) {
    if (!groups[toolTab]?.length) toolTab = (TOOL_GROUPS.find(([k]) => groups[k].length && k !== 'empire') || TOOL_GROUPS[0])[0];
    const tabs = document.createElement('div');
    tabs.className = 'tool-tabs';
    for (const [k, name] of TOOL_GROUPS) {
      if (!groups[k].length) continue;
      const t = document.createElement('button');
      t.className = 'btn tool-tab' + (k === toolTab ? ' on' : '');
      t.textContent = name;
      t.dataset.tip = `${name}: ${groups[k].map(x => x.label).join(', ')}`;
      t.onclick = () => { sfx.click(); toolTab = k; buildToolbar(); updateHud(true); };
      tabs.appendChild(t);
    }
    bar.appendChild(tabs);
    shown = groups[toolTab];
  } else {
    shown = [];
    for (const [k, name] of TOOL_GROUPS) if (groups[k].length) shown.push({ head: k, name }, ...groups[k]);
  }
  let holder = bar;
  for (const t of shown) {
    if (t.head) {
      const g = document.createElement('div');
      g.className = 'tool-group g-' + t.head;
      g.innerHTML = `<span class="tool-head">${t.name}</span><div class="tool-row"></div>`;
      bar.appendChild(g); holder = g.lastChild;
      continue;
    }
    const b = document.createElement('button');
    b.className = 'btn tool' + (t.locked ? ' locked' : '');
    b.dataset.kind = t.kind; b.dataset.id = t.id;
    b.dataset.tipFn = 'tool';
    b.setAttribute('aria-label', t.kind === 'build' ? `${BUILDINGS[t.id].name}: ${BUILDINGS[t.id].desc}` : t.label);
    b.innerHTML = `<span class="key">${t.key}</span><img src="${t.icon}" alt="" draggable="false"><span class="label">${esc(t.label)}</span><span class="cost"></span>${t.kind === 'ability' || t.kind === 'weapon' ? '<span class="cd"></span>' : ''}<img class="lockmark" src="${iconURL('lock', 2)}" alt="">`;
    b.onclick = () => {
      if (performance.now() - dragEndedAt <= 350) return;
      const why = battle && toolUnlocked(t.kind, t.id) ? toolBlockReason(t.kind, t.id) : '';
      if (why) { sfx.error(); toast(esc(why), 'bad', 2200); return; }
      activateTool(t.kind, t.id);
    };
    if (t.kind === 'build') b.addEventListener('pointerdown', e => { if (!toolBlockReason('build', t.id)) startDrag(e, t.id); });
    holder.appendChild(b);
  }
}

// ---------- Drag-and-drop building ----------
// Press a building in the toolbar and drag it onto the map: a ghost follows
// the pointer, green where it can go and red (with the reason) where it
// cannot. Dropping on your own building of the same type upgrades it.
// Backspace or X, or dropping back on the toolbar, cancels (never Escape: it
// leaves fullscreen). Hotkeys + click still work.
let drag = null;      // { type, pid, x0, y0, cx, cy, active, touch, tile, preview }
let dragEndedAt = 0;

function startDrag(e, type) {
  if (!battle || battle.status !== 'playing' || e.button > 0) return;
  drag = { type, pid: e.pointerId, x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, active: false, touch: e.pointerType !== 'mouse', tile: -1, preview: null };
}

function updateDrag() {
  if (!drag?.active) return;
  const el = document.elementFromPoint(drag.cx, drag.cy);
  if (el !== $('#canvas')) { drag.tile = -1; drag.preview = null; return; }
  const r = $('#canvas').getBoundingClientRect();
  // On touch, the ghost floats above the finger so it stays visible.
  const lift = drag.touch ? 36 : 0;
  drag.tile = renderer.screenToTile(drag.cx - r.left, drag.cy - r.top - lift);
  drag.preview = drag.tile >= 0 ? buildPreview(battle, drag.type, drag.tile) : null;
}

// While a finger drags a building near the screen edge, the map slides.
// It only starts once the finger has been well inside the map, so leaving
// the toolbar never scrolls by accident.
function dragAutoPan(dt) {
  if (!drag?.active || !drag.touch) return;
  const r = $('#canvas').getBoundingClientRect(), m = 48, v = 420 * dt;
  const bottom = Math.min(r.bottom, $('#toolbar').getBoundingClientRect().top);
  let dx = 0, dy = 0;
  if (drag.cx < r.left + m) dx = v; else if (drag.cx > r.right - m) dx = -v;
  if (drag.cy < r.top + m) dy = v; else if (drag.cy > bottom - m && drag.cy < bottom) dy = -v;
  if (!dx && !dy) { drag.inside = true; return; }
  if (drag.inside) { renderer.panBy(dx, dy); updateDrag(); }
}

function endDrag(e, cancel = false) {
  const d = drag;
  drag = null;
  if (!d || !d.active) return;
  dragEndedAt = performance.now();
  if (cancel || !battle) return;
  const overBar = document.elementFromPoint(e.clientX, e.clientY)?.closest('#toolbar');
  if (overBar || d.tile < 0) { toast('Building cancelled.', 'tip', 1400); return; }
  const res = playerBuild(battle, d.type, d.tile);
  if (!res.ok) { sfx.error(); toast(REASONS[res.reason] || 'You cannot build there.', 'bad', 2600); }
}

function ghostLabel(p, type) {
  if (!p) return '';
  if (p.ok) return p.upgrade ? `Upgrade to level ${p.level} · ${fmt(p.cost)}` : `${BUILDINGS[type].name} · ${fmt(p.cost)}`;
  if (p.reason === 'maxLevel') return 'Already level 3';
  if (p.reason === 'minerals') return `Need ${fmt(p.cost)} minerals`;
  return { terrain: 'Only on your own flat land', crowded: 'Too close: move a little further out', coast: 'Must be near the coast' }[p.reason] || 'Cannot build here';
}

function bindDrag() {
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.cx = e.clientX; drag.cy = e.clientY;
    if (!drag.active && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) {
      if (!toolUnlocked('build', drag.type)) { drag = null; return; }
      drag.active = true;
      armed = null;
      clearTimeout(pressTimer);
      hideTooltip();
    }
    updateDrag();
  });
  document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) endDrag(e); });
  document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) endDrag(e, true); });
}

// Campaign worlds show a growing set of tools; everything else shows them all.
function worldHasTool(id) {
  const cfg = battle && config(battle);
  const list = cfg && (cfg.tools || WORLD_TOOLS[cfg.id]);
  // What you bought goes with you to every world.
  if (id === 'bazaar' || STRIKES[id]?.shop || (ABILITIES[id] && battle.factions[PLAYER].abilities.includes(id))) return !cfg?.tutorialWorld || !!ABILITIES[id];
  if (cfg && STRIKES[id] && !list?.includes(id) && list) return false;
  return (!list || list.includes(id)) && toolRevealed(id);
}

// Every mission starts with a few tools; the rest appear once they become
// useful, and stay (kept in the save). Tutorial lessons show everything.
const ALWAYS_TOOLS = ['habitat', 'extractor', 'strike'];
const TOOL_NAMES = { dropship: 'Expedition', ship: 'Battleship', research: 'Research' };
function toolUseful(id) {
  const f = battle.factions[PLAYER];
  const mine = battle.buildings.filter(b => battle.owner[b.y * battle.w + b.x] === PLAYER);
  switch (id) {
    case 'starport': case 'dropship': return canDropship(battle);
    case 'bastion': return graceLeft(battle) <= 0 || Object.keys(f.attackedBy).length > 0 || battle.factions.some(o => o && o.alive && o.id !== PLAYER && borders(battle, PLAYER, o.id));
    case 'spire': return mine.length >= 2;
    case 'research': return f.exotic > 0 || mine.some(b => b.type === 'spire');
    case 'ship': return mine.some(b => b.type === 'starport');
    case 'rally': case 'emp': return f.abilities.includes(id) && f.energy >= ABILITY_ENERGY[id];
    default: return true;
  }
}
function toolRevealed(id) {
  // Packed battles show the world's whole arsenal from the start, padlocks and
  // all: something to grow into.
  if (battle?.packed) return true;
  if (!battle || config(battle).tutorialWorld || ALWAYS_TOOLS.includes(id)) return true;
  return (battle.revealedTools || []).includes(id);
}
// Called with the HUD refresh: reveal tools that just became useful.
function revealTools() {
  if (!battle || battle.packed || battle.status !== 'playing' || config(battle).tutorialWorld) return;
  const cfg = config(battle), list = cfg.tools || WORLD_TOOLS[cfg.id];
  const fresh = [...Object.keys(BUILDINGS), 'dropship', 'ship', 'research', ...Object.keys(ABILITIES)]
    .filter(id => !ALWAYS_TOOLS.includes(id) && (!list || list.includes(id)) && !(battle.revealedTools || []).includes(id) && toolUseful(id));
  if (!fresh.length) return;
  battle.revealedTools = [...(battle.revealedTools || []), ...fresh];
  buildToolbar();
  const id = fresh[0], name = BUILDINGS[id]?.name || ABILITIES[id]?.name || TOOL_NAMES[id] || id;
  showToolTab(id);
  document.querySelector(`.tool[data-id="${id}"]`)?.classList.add('glow');
  setTimeout(() => document.querySelector(`.tool[data-id="${id}"]`)?.classList.remove('glow'), 4000);
  toast(`New tool: <b>${esc(name)}</b>${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}. Hover it to see what it does.`, 'good', 3500);
}

function toolUnlocked(kind, id) {
  if (!worldHasTool(id)) return false;
  const open = tutorialUnlocked(battle);
  if (!open || kind === 'bazaar') return true;
  if (kind === 'ability' && !battle.factions[PLAYER].abilities.includes(id)) return false;
  return open.has(kind === 'build' ? id : kind === 'ability' ? 'abilities' : kind);
}

function activateTool(kind, id) {
  if (!battle) return;
  showToolTab(id);
  if (!toolUnlocked(kind, id)) { sfx.error(); toast('That unlocks later in the tutorial.', 'bad', 2000); return; }
  sfx.click();
  if (kind === 'research') { openResearch(); return; }
  if (kind === 'bazaar') { openBazaar(); return; }
  if (kind === 'ability' && !battle.factions[PLAYER].abilities.includes(id)) { toast(REASONS.locked, 'bad', 2500); return; }
  if (armed && armed.kind === kind && armed.id === id) { armed = null; return; }
  armed = { kind, id };
  const hints = {
    weapon: `${STRIKES[id]?.name}: pick a target anywhere on the planet.`,
    build: touchFirst() ? `Tap your land to build a ${BUILDINGS[id]?.name}. Tap the tool again to cancel.` : `Click your land to build a ${BUILDINGS[id]?.name}. Right-click or ${keyLabel('KeyX')} to cancel.`,
    ship: 'Click the sea (or any spot) to build a battleship at your nearest Starport and send it there.',
    dropship: canDropship(battle) ? 'Click land anywhere to send an expedition from your nearest coast.' : 'You need land on a coast to launch expeditions.',
    ability: { strike: 'Click enemy land to bombard it.', rally: 'Click anywhere to muster troops.', emp: 'Click near enemy hubs, relays, defenses or buildings.' }[id],
  };
  toast(hints[kind], 'tip', 2600);
}

const hasPort = () => battle.buildings.some(b => b.type === 'starport' && battle.owner[b.y * battle.w + b.x] === PLAYER);

function updateToolbar() {
  const f = battle.factions[PLAYER];
  // On narrow screens the bar scrolls sideways: fade its edge while more tools hide there.
  const bar = $('#toolbar');
  bar.classList.toggle('more-right', bar.scrollWidth - bar.scrollLeft - bar.clientWidth > 4);
  bar.classList.toggle('more-left', bar.scrollLeft > 4);
  const open = tutorialUnlocked(battle);
  // During training, tools stay greyed out with a lock until a step introduces
  // them, and Energy and Exotic stay hidden until they matter.
  $('#st-energy').closest('.stat').classList.toggle('hidden', !!open && !open.has('energy'));
  $('#st-exotic').closest('.stat').classList.toggle('hidden', !!open && !open.has('exotic'));
  document.querySelectorAll('.tool').forEach(b => {
    const { kind, id } = b.dataset;
    const trainingLock = !!open && !toolUnlocked(kind, id) && !(kind === 'ability' && !f.abilities.includes(id));
    b.classList.toggle('tut-locked', trainingLock);
    if (trainingLock) { b.querySelector('.cost').textContent = ''; return; }
    const cost = b.querySelector('.cost');
    b.classList.toggle('armed', !!armed && armed.kind === kind && armed.id === id);
    if (kind === 'build') cost.textContent = fmt(buildCost(battle, PLAYER, id));
    else if (kind === 'dropship') cost.textContent = DROPSHIP_COST;
    else if (kind === 'ship') cost.textContent = SHIP_COST.minerals;
    else if (kind === 'research') { cost.textContent = fmt(f.exotic); }
    else if (kind === 'weapon') {
      const src = strikeSource(battle, PLAYER, id, 0, 0), locked = src.reason === 'noHive' || src.reason === 'hiveLevel';
      b.classList.toggle('locked', locked);
      cost.textContent = locked ? `Hive ${'I'.repeat(STRIKES[id].level)}` : src.left ? `${Math.ceil(src.left)}s` : fmt(STRIKES[id].minerals);
      b.querySelector('.cd').style.width = `${locked ? 0 : 100 * (1 - (src.left || 0) / STRIKES[id].reload)}%`;
    }
    else if (kind === 'ability') {
      cost.textContent = `${ABILITY_ENERGY[id]}E`;
      if (!f.abilities.includes(id)) return;
      const total = ABILITIES[id].cooldown * (f.cooldown || 1);
      const left = Math.max(0, battle.cooldowns[id] - battle.time);
      b.querySelector('.cd').style.width = `${100 * (1 - left / total)}%`;
    }
    setOff(b, !!toolBlockReason(kind, id));
    b.classList.toggle('ready', (kind === 'build' || kind === 'weapon') && !b.classList.contains('off'));
  });
}

// Unaffordable tools stay hoverable (a disabled button gets no mouse events),
// so the tooltip can say why: they are greyed with a class instead.
function setOff(b, off) {
  b.classList.toggle('off', off);
  b.setAttribute('aria-disabled', off ? 'true' : 'false');
}

// Why a tool cannot be used right now, or '' if it can.
function toolBlockReason(kind, id) {
  const f = battle.factions[PLAYER];
  const need = (n, what, have) => `Need ${fmt(n)} ${what} (you have ${fmt(have)}).`;
  if (kind === 'build') { const c = buildCost(battle, PLAYER, id); return f.minerals < c ? need(c, 'minerals', f.minerals) : ''; }
  if (kind === 'weapon') {
    const s = STRIKES[id], src = strikeSource(battle, PLAYER, id, 0, 0);
    if (src.reason === 'reloading') return `Reloading: ready in ${Math.ceil(src.left)} s.`;
    if (src.reason === 'hiveLevel') return `Needs a level ${s.level} Launch Hive. Use the Launch Hive tool on yours to upgrade it.`;
    if (src.reason) return REASONS[src.reason];
    return f.minerals < s.minerals ? need(s.minerals, 'minerals', f.minerals) : f.energy < s.energy ? need(s.energy, 'energy', f.energy) : '';
  }
  if (kind === 'dropship') return !canDropship(battle) ? 'You hold no coast to launch from.' : f.minerals < DROPSHIP_COST ? need(DROPSHIP_COST, 'minerals', f.minerals) : '';
  if (kind === 'ship') return !hasPort() ? 'Build a Starport first.' : f.minerals < SHIP_COST.minerals ? need(SHIP_COST.minerals, 'minerals', f.minerals) : f.energy < SHIP_COST.energy ? need(SHIP_COST.energy, 'energy', f.energy) : '';
  if (kind === 'ability' && f.abilities.includes(id) && !abilityReady(battle, id)) {
    const left = Math.ceil(Math.max(0, battle.cooldowns[id] - battle.time));
    return left > 0 ? `Recharging: ready in ${left} s.` : need(ABILITY_ENERGY[id], 'energy', f.energy);
  }
  return '';
}

function openResearch() {
  paused = true;
  const f = battle.factions[PLAYER];
  const list = $('#research-list');
  list.innerHTML = '';
  for (const [id, r] of Object.entries(RESEARCH)) {
    const done = f.research.includes(id);
    const card = document.createElement('div');
    card.className = 'card panel';
    card.innerHTML = `<div style="flex:1"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p></div>`;
    const btn = document.createElement('button');
    btn.className = 'btn small';
    btn.textContent = done ? 'Researched' : `${r.cost} exotic`;
    btn.disabled = done || f.exotic < r.cost;
    btn.onclick = () => { const res = playerResearch(battle, id); if (res.ok) { sfx.build(); openResearch(); } };
    card.appendChild(btn);
    list.appendChild(card);
  }
  $('#overlay-research').classList.remove('hidden');
}

let objKey = '';
function updateObjectives() {
  const cfg = config(battle);
  const cur = currentObjective(battle);
  const conds = cfg.victory.conds.map((c, i) => ({ c, pr: condProgress(battle, c, i) }));
  // One line and one bar: the goal to do now and how far along it is.
  const goal = currentGoal();
  $('#hud-objective').textContent = battle.status === 'spawn' ? 'Choose your landing site' : goal.label;
  $('#obj-count').textContent = cfg.objectives.length ? `${battle.objectivesDone.length}/${cfg.objectives.length}` : '';
  $('#hud-progress').style.width = `${Math.min(100, goal.frac * 100).toFixed(1)}%`;
  const parts = conds.map(({ c, pr }) => `<div class="obj ${pr.done ? 'done' : ''}"><span class="mark">${pr.done ? '&#10003;' : '&#9733;'}</span><span>${esc(c.label)}${pr.text || ''}${pr.holding ? ' · holding' : ''}</span></div>`);
  parts.push('<div class="obj-sep"></div>');
  for (const o of cfg.objectives) {
    const done = battle.objectivesDone.includes(o.id);
    parts.push(`<div class="obj ${done ? 'done' : cur && cur.id === o.id ? '' : 'pending'}"><span class="mark">${done ? '&#10003;' : cur && cur.id === o.id ? '&#9656;' : '&#9675;'}</span><span>${esc(o.label)}<br><small class="note">${esc(o.tip)}</small></span><span class="rw">+${o.reward}</span></div>`);
  }
  const html = parts.join('');
  if (html !== objKey) { objKey = html; $('#objectives').innerHTML = html; }
}

// ---------- Tooltips ----------
// Anything with data-tip (static text) or data-tip-fn (live content) gets a
// tooltip that follows the pointer. Map tiles get one too. On touch screens a
// long press (450 ms) shows it and swallows the tap.

let tipSource = null;       // the element (or 'map') the tooltip describes
let tipXY = { x: 0, y: 0 };
let swallowClick = false;
let pressTimer = 0;
const LONG_PRESS = 450;

const STAT_TIPS = {
  troops: f => `<b>Troops</b><br>Your army: one pool for attacks and defence. The cap (${fmt(maxTroops(battle, f))}) grows with land and Habitats. Regrows +${fmt(regen(battle, f))}/s, fastest when well below the cap.${f.troops > maxTroops(battle, f) ? '<br><span class="warn">Over the cap: growth pauses until you spend the extra troops.</span>' : ''}`,
  minerals: f => `<b>Minerals</b><br>Spend on buildings and expeditions. +${income(battle, f).minerals.toFixed(1)}/s from your land, Extractors and vents.`,
  energy: f => `<b>Energy</b><br>Powers abilities (7, 8, 9). +${income(battle, f).energy.toFixed(1)}/s from vents and other sites.`,
  exotic: f => `<b>Exotic matter</b><br>Spend on research (R). +${income(battle, f).exotic.toFixed(1)}/s from Research Spires.`,
  land: f => `<b>Land</b><br>${fmt(f.tiles)} tiles, ${((f.tiles / world(battle).landCount) * 100).toFixed(1)}% of the planet. More land means a higher troop cap and more minerals.`,
  ratio: f => `<b>Invasion force</b><br>Share of your army each click commits: now ${fmt(f.troops * ratio)} troops. They fight until none are left or the nation is fully conquered. <kbd>${keyLabel('BracketLeft')}</kbd> <kbd>${keyLabel('BracketRight')}</kbd> adjust it.`,
};

// The tool tooltip below its headline (see TIP_FNS.tool).
function toolTipBody(kind, id, f) {
  if (kind === 'build') {
    const b = BUILDINGS[id], c = buildCost(battle, PLAYER, id);
    return `<b>${esc(b.name)}</b> <kbd>${b.key}</kbd><br>${esc(b.desc)}<br><span class="${f.minerals >= c ? 'ok' : 'no'}">Cost ${fmt(c)} minerals</span> (you have ${fmt(f.minerals)}). Each one you own costs more.<br><span class="dim">Use it on one of your own ${esc(b.name)}s to upgrade it (up to level 3).</span>`;
  }
  if (kind === 'bazaar') return '<b>Void Bazaar</b> <kbd>I</kbd><br>More missiles, orbital strikes and powers, for coins or ads. The battle waits while you shop.';
  if (kind === 'weapon') {
    const s = STRIKES[id];
    return `<b>${esc(s.name)}</b> <kbd>${s.key}</kbd><br>${esc(s.desc)}<br>Cost ${s.minerals} minerals${s.energy ? ` + ${s.energy} energy` : ''}. ${s.orbital ? `Recharge ${s.reload} s. Fired from orbit: no Launch Hive needed.` : `Reload ${s.reload} s. Launch Hive level ${s.level}.`}<br><span class="dim">Scorched land belongs to no one: march in before your rival does. Shield Domes can shoot strikes down.</span>`;
  }
  if (kind === 'dropship') return `<b>Expedition</b> <kbd>6</kbd><br>Send your attack ratio of troops to land anywhere, even across the sea. Launches from your fastest coast; each Starport level makes it 40% faster.${canDropship(battle) ? '' : ' <span class="no">You hold no coast.</span>'}<br>Cost ${DROPSHIP_COST} minerals. Clicking land on another continent sends one automatically.`;
  if (kind === 'ship') {
    const n = battle.ships.filter(x => x.owner === PLAYER).length;
    return `<b>Battleship</b> <kbd>0</kbd><br>Built at your Starport nearest the spot you click, then sails there by sea. Every few seconds it shells enemy coast in range, fights enemy ships and cuts down passing enemy expeditions.${hasPort() ? '' : ' <span class="no">Build a Starport first.</span>'}<br>Cost ${SHIP_COST.minerals} minerals + ${SHIP_COST.energy} energy. You have ${n}. Right-click the sea to move your fleet.`;
  }
  if (kind === 'research') return `<b>Research</b> <kbd>R</kbd><br>Spend exotic matter on upgrades that last this battle. You have ${fmt(f.exotic)} exotic.`;
  const a = ABILITIES[id], u = UPGRADES.find(x => x.id === id);
  const owned = f.abilities.includes(id);
  return `<b>${esc(a.name)}</b> <kbd>${a.key}</kbd><br>${esc(u.desc.replace(/^Ability: (.)/, (_, c) => c.toUpperCase()))}<br>Cooldown ${Math.round(a.cooldown * (f.cooldown || 1))}s.${owned ? '' : ' <span class="no">Unlock it in Void Bazaar.</span>'}`;
}

const TIP_FNS = {
  tool(el) {
    const { kind, id } = el.dataset;
    const f = battle.factions[PLAYER];
    if (!toolUnlocked(kind, id) && !(kind === 'ability' && !f.abilities.includes(id))) {
      const name = kind === 'build' ? BUILDINGS[id].name : kind === 'weapon' ? STRIKES[id].name : kind === 'ability' ? ABILITIES[id].name : kind === 'dropship' ? 'Expedition' : kind === 'ship' ? 'Battleship' : 'Research';
      return `<b>${esc(name)}</b><br><span class="no">Locked: the tutorial unlocks it in a later step.</span>`;
    }
    // Greyed out? Say why first.
    const why = toolBlockReason(kind, id);
    return (why ? `<span class="no">${esc(why)}</span><br>` : '') + toolTipBody(kind, id, f);
  },
  stat(el) { return STAT_TIPS[el.dataset.stat](battle.factions[PLAYER]); },
  // The empire row keeps only Troops, Land and the ratio; the rest is here.
  resources() {
    const f = battle.factions[PLAYER], inc = income(battle, f);
    const open = tutorialUnlocked(battle);
    const rows = [`<b>Your empire</b>`, `Troops ${fmt(f.troops)} / ${fmt(maxTroops(battle, f))} · +${fmt(regen(battle, f))}/s`, `Land ${fmt(f.tiles)} tiles (${((f.tiles / world(battle).landCount) * 100).toFixed(1)}%)`, `Minerals ${fmt(f.minerals)} · +${inc.minerals.toFixed(1)}/s`];
    if (!open || open.has('energy')) rows.push(`Energy ${fmt(f.energy)} · +${inc.energy.toFixed(1)}/s`);
    if (!open || open.has('exotic')) rows.push(`Exotic ${fmt(f.exotic)} · +${inc.exotic.toFixed(1)}/s`);
    return rows.join('<br>');
  },
  exile() {
    const f = battle.factions[PLAYER], home = homeCapital(battle, PLAYER);
    const holder = home ? battle.factions[battle.owner[home.y * battle.w + home.x]] : null;
    const pct = k => `${Math.round((1 - k) * 100)}%`;
    return `<b>Capital lost</b><br>${holder ? `${esc(holder.name)} holds ${esc(home.name)}. ` : ''}Until you retake it: troop growth −${pct(EXILE.growth)}, income −${pct(EXILE.income)}, troop cap −${pct(EXILE.cap)}, one attack front fewer.<br>${f.seat ? 'Your provisional capital keeps your supply lines together. If it falls too, you are in disarray again.' : `Disarray: no capital at all, so all your land counts as cut off. A provisional capital is set up in ${Math.max(0, Math.ceil(f.exile.seatAt - battle.time))} s.`}<br><span class="dim">You are defeated only when you lose all your land.</span>`;
  },
  event() {
    const ev = eventPhase(battle);
    return ev.type ? `<b>${esc(EVENT_TEXT[ev.type].name)}</b><br>${esc(EVENT_TEXT[ev.type].start)}` : '';
  },
};

function tipHtml(el) {
  if (el.dataset.tipFn) return battle && TIP_FNS[el.dataset.tipFn] ? TIP_FNS[el.dataset.tipFn](el) : '';
  return esc(el.dataset.tip || '');
}

// What a map tile is: owner and personality, terrain cost and defence, nearby site or building.
function tileTip(i) {
  const w = world(battle);
  const t = w.terrain[i];
  const x = i % battle.w, y = (i - x) / battle.w;
  const o = battle.owner[i];
  const f = o ? battle.factions[o] : null;
  const names = THEMES[battle.theme].names;
  const ter = TERRAIN[t];
  const parts = [];
  if (f) {
    const p = persona(f);
    const att = o !== PLAYER && attitude(battle, o);
    parts.push(`<b style="color:${f.color}">${esc(o === PLAYER ? 'Your empire' : f.name)}</b>${f.tier ? ` <span class="warn" title="Strength">${'&#9670;'.repeat(f.tier)}</span><span class="dim">${'&#9671;'.repeat(5 - f.tier)}</span>` : ''}${p ? ` · ${esc(p.name)}` : ''}<br>${fmt(f.tiles)} tiles · ${fmt(f.troops)} troops`);
    if (p) parts.push(`<span class="dim">${esc(p.desc)}</span>`);
    if (att) parts.push(`Attitude to you: <span class="${att.cls}">${esc(att.label)}</span>${att.label === 'At war' || att.label === 'Teammate' ? '' : ` (trust ${att.trust})`}`);
  } else if (isLand(t)) parts.push('<b>Unclaimed wilderness</b>');
  if (isLand(t)) {
    const cont = (w.continents || []).find(c => c.id === w.comp[i]);
    parts.push(`${esc(names[ter.id])}${cont ? ` on ${esc(cont.name)}` : ''}: attack cost ×${ter.cost} · defence ×${tileDefense(battle, i).toFixed(2)}`);
  }
  else parts.push(`<b>${esc(names[ter.id])}</b><br>Water. Cross it with an expedition (6) from any of your coasts.`);
  const site = battle.sites.find(s => Math.abs(s.x - x) <= 2 && Math.abs(s.y - y) <= 2);
  if (site) parts.push(`<b>${esc(site.name)}</b>: ${esc(SITE_TYPES[site.type].desc)}`);
  const bld = battle.buildings.find(b => Math.abs(b.x - x) <= 2 && Math.abs(b.y - y) <= 2);
  if (bld) {
    const lvl = bld.level || 1;
    parts.push(`<b>${esc(BUILDINGS[bld.type].name)}</b> · level ${lvl}/3: ${esc(BUILDINGS[bld.type].desc)}`);
    if (armed?.kind === 'build' && armed.id === bld.type && o === PLAYER) {
      parts.push(lvl >= 3 ? '<span class="no">Already at the highest level.</span>' : `<span class="ok">Click to upgrade to level ${lvl + 1} for ${fmt(levelUpCost(bld, battle))} minerals.</span>`);
    }
  }
  if (battle.status === 'playing' && isLand(t) && o !== PLAYER && !armed) {
    const near = borders(battle, PLAYER, o);
    const sea = !near && routeTile === i && routeKind === 'sea';
    if (sea) parts.push(`<span class="ok">Across the sea: click to send an expedition of ${fmt(battle.factions[PLAYER].troops * ratio)} troops.</span><br><span class="dim">${routeEta ? `Arrives in ${Math.ceil(routeEta)} s. ` : ''}Costs ${DROPSHIP_COST} minerals.</span>`);
    else parts.push(`<span class="ok">Click to ${near ? 'attack' : 'march there'} with ${fmt(battle.factions[PLAYER].troops * ratio)} troops.</span>${near ? '' : '<br><span class="dim">The dotted line shows the route.</span>'}`);
  }
  return parts.join('<br>');
}

function showTooltip(html, x, y) {
  const el = $('#tooltip');
  if (!html) { hideTooltip(); return; }
  if (el.innerHTML !== html) el.innerHTML = html;
  el.classList.remove('hidden');
  placeTooltip(x, y);
}

// Map tooltips open near the screen edge away from the cursor, inside the
// free map area, so they never cover what you point at (spec U3).
function placeMapTooltip(x, y) {
  tipXY = { x, y };
  const el = $('#tooltip'), r = el.getBoundingClientRect();
  const scr = window.getComputedStyle($('#screen-battle'));
  const top = parseFloat(scr.getPropertyValue('--hud-top')) || 60;
  // In a top corner on the far side from the cursor, never next to it (that
  // is where you are about to click), below the battles chip or the
  // reinforcements button when they show.
  const right = x < window.innerWidth / 2;
  const below = sel => { const e = $(sel); return e && !e.classList.contains('hidden') && e.offsetParent ? e.getBoundingClientRect().bottom + 4 : 0; };
  const t = Math.max(top + 4, right ? below('.hud-status') : Math.max(below('#btn-reinforce'), below('#board')));
  el.style.left = `${Math.round(right ? window.innerWidth - r.width - 6 : 6)}px`;
  el.style.top = `${Math.round(t)}px`;
}

function placeTooltip(x, y) {
  if (tipSource === 'map') { placeMapTooltip(x, y); return; }
  tipXY = { x, y };
  const el = $('#tooltip');
  const r = el.getBoundingClientRect();
  let left = x + 12, top = y + 12;
  if (left + r.width > window.innerWidth - 4) left = x - 12 - r.width;
  if (top + r.height > window.innerHeight - 4) top = y - 12 - r.height;
  el.style.left = `${Math.max(4, Math.round(left))}px`;
  el.style.top = `${Math.max(4, Math.round(top))}px`;
}

function hideTooltip() {
  $('#tooltip').classList.add('hidden');
  tipSource = null;
}

// Called with the HUD refresh so costs, rates and the hovered tile stay live.
// Tooltips appear only after the pointer has rested 500 ms, and never while
// dragging, building or attacking.
const TIP_DELAY = 500;
let lastMoveAt = 0, lastPressAt = 0, mapPressed = false, tipTimer = 0;
const tipReady = () => {
  const now = performance.now();
  return now - lastMoveAt >= TIP_DELAY && now - lastPressAt >= 800 && !mapPressed && !drag?.active && !gesture?.moved;
};
function refreshTooltip() {
  if (!tipReady()) {
    if (tipSource === 'map') $('#tooltip').classList.add('hidden');
    return;
  }
  if (tipSource && tipSource !== 'map') {
    if (!tipSource.isConnected || tipSource.closest('.hidden')) hideTooltip();
    else showTooltip(tipHtml(tipSource), tipXY.x, tipXY.y);
  } else if (tipSource === 'map') {
    if (hoverTile >= 0 && battle && battle.status !== 'spawn') showTooltip(tileTip(hoverTile), tipXY.x, tipXY.y);
    else hideTooltip();
  }
}
const scheduleTip = () => { clearTimeout(tipTimer); tipTimer = setTimeout(refreshTooltip, TIP_DELAY + 20); };

function initTooltips() {
  // Native title tooltips would double up with ours.
  document.querySelectorAll('[title]').forEach(el => {
    el.dataset.tip = el.title;
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.title);
    el.removeAttribute('title');
  });
  const tipTarget = e => e.target.closest?.('[data-tip], [data-tip-fn]');
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = tipTarget(e);
    lastMoveAt = performance.now();
    if (el) { if (tipSource !== el) $('#tooltip').classList.add('hidden'); tipSource = el; tipXY = { x: e.clientX, y: e.clientY }; scheduleTip(); }
    else if (e.target.id === 'canvas' && battle) { tipSource = 'map'; $('#tooltip').classList.add('hidden'); scheduleTip(); }
    else if (tipSource) hideTooltip();
  });
  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    // The battle screen can appear under a resting cursor without a pointerover.
    if (!tipSource && e.target.id === 'canvas' && battle) tipSource = 'map';
    // Left the element the card describes (even without a pointerover): close it.
    if (tipSource && tipSource !== 'map' && !tipSource.contains(e.target)) { hideTooltip(); if (e.target.id === 'canvas' && battle) tipSource = 'map'; }
    lastMoveAt = performance.now();
    tipXY = { x: e.clientX, y: e.clientY };
    if (tipSource === 'map') { $('#tooltip').classList.add('hidden'); scheduleTip(); }
    else if (tipSource) { if (!$('#tooltip').classList.contains('hidden')) placeTooltip(e.clientX, e.clientY); else scheduleTip(); }
  });
  // Pressing on the map (to attack or drag) hides it until the pointer rests again.
  $('#canvas').addEventListener('pointerdown', () => { mapPressed = true; lastPressAt = performance.now(); $('#tooltip').classList.add('hidden'); }, true);
  window.addEventListener('pointerup', () => { if (mapPressed) { mapPressed = false; lastPressAt = performance.now(); scheduleTip(); } }, true);
  document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hideTooltip(); });
  // Touch: long press shows the tooltip and swallows the tap that follows.
  document.addEventListener('pointerdown', e => {
    if (!$('#tooltip').classList.contains('hidden') && e.pointerType === 'touch') hideTooltip();
    if (e.pointerType !== 'touch') return;
    const el = tipTarget(e);
    if (!el) return;
    const { clientX: x, clientY: y } = e;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { tipSource = el; swallowClick = true; showTooltip(tipHtml(el), x, y - 40); }, LONG_PRESS);
  }, true);
  const cancelPress = () => clearTimeout(pressTimer);
  document.addEventListener('pointerup', cancelPress, true);
  document.addEventListener('pointercancel', cancelPress, true);
  document.addEventListener('click', e => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault(); e.stopPropagation();
  }, true);
}

// ---------- Route preview ----------
// Hovering land you don't border shows the route a click would march along.
let routeTile = -1, routeAt = 0, routePath = null, routeKind = null, routeEta = 0;
function updateRoutePreview() {
  if (!battle || battle.status !== 'playing' || armed || hoverTile < 0 || tipSource !== 'map') { routePath = null; return; }
  const i = hoverTile, o = battle.owner[i];
  if (o === PLAYER || !isLand(world(battle).terrain[i]) || borders(battle, PLAYER, o)) { routePath = null; routeTile = -1; return; }
  const now = performance.now();
  if (i === routeTile || now - routeAt < 250) return;
  routeTile = i; routeAt = now;
  const r = battle.packed ? (canDropship(battle) ? { kind: 'sea' } : null) : planRoute(battle, PLAYER, i);
  routePath = r && r.kind === 'land' ? r.path : null;
  routeKind = r ? r.kind : null;
  routeEta = r && r.kind === 'sea' ? expeditionPlan(battle, PLAYER, i)?.eta || 0 : 0;
}

// A small chip by the cursor while hovering land across the sea: what a click
// there costs (an expedition), before any tooltip delay.
function updateCursorChip() {
  const el = $('#cursor-chip');
  const show = battle && battle.status === 'playing' && !armed && !drag?.active && routeKind === 'sea' && routeTile === hoverTile && hoverTile >= 0 && tipSource === 'map' && !mapPressed;
  el.classList.toggle('hidden', !show);
  if (!show) return;
  el.textContent = `Expedition · ${DROPSHIP_COST} minerals${routeEta ? ` · ${Math.ceil(routeEta)} s` : ''}`;
  el.style.left = `${tipXY.x + 14}px`; el.style.top = `${tipXY.y + 16}px`;
}

// ---------- Radial menu ----------
// Right-click (or long-press on touch) a spot on the map: Attack, Expedition,
// Build, diplomacy (Ally, send troops or minerals, Betray) and Info.

function radialItems(i) {
  const o = battle.owner[i], t = world(battle).terrain[i];
  const f = o ? battle.factions[o] : null;
  const land = isLand(t);
  const allied = !!(o && o !== PLAYER && isAllied(battle, PLAYER, o));
  const items = [];
  if (battle.status !== 'playing') return items;
  const act = (kind, id) => () => { armed = kind ? { kind, id } : null; clickTile(i); armed = null; };
  if (land && o !== PLAYER && !allied) items.push({ icon: iconURL('attack', 3), label: 'Attack', act: act(null) });
  if (land && o !== PLAYER && !allied && canDropship(battle) && toolUnlocked('dropship', 'dropship')) items.push({ icon: iconURL('fleet', 3), label: 'Expedition', act: act('dropship', 'dropship') });
  if (!land && battle.ships.some(s => s.owner === PLAYER)) items.push({ icon: iconURL('ship', 3), label: 'Move fleet', act: () => { const r = playerMoveFleet(battle, i); if (!r.ok) toast(REASONS[r.reason] || 'No sea route there.', 'bad', 2500); } });
  if (o === PLAYER) {
    for (const [id, b] of Object.entries(BUILDINGS)) {
      if (!toolUnlocked('build', id)) continue;
      items.push({ icon: spriteIcon(id), label: `${b.name.split(' ')[0]} ${fmt(buildCost(battle, PLAYER, id))}`, act: act('build', id) });
    }
  }
  if (f && o !== PLAYER && f.kind !== 'enemy' && attitude(battle, o).label !== 'At war') {
    if (!allied) {
      items.push({ icon: iconURL('crown', 3), label: 'Ally', act: () => {
        const r = requestAlliance(battle, o);
        if (!r.ok) toast(r.reason === 'refused' ? `${esc(f.name)} declined. They need ${r.need} more trust: gifts help.` : REASONS[r.reason] || 'They refused.', 'bad', 3500);
      } });
    }
    const me = battle.factions[PLAYER];
    items.push({ icon: iconURL('troops', 3), label: `Send ${fmt(me.troops * 0.1)}`, act: () => gift(battle, o, 'troops', me.troops * 0.1) });
    items.push({ icon: iconURL('minerals', 3), label: 'Send 100', act: () => { const r = gift(battle, o, 'minerals', 100); if (!r.ok) toast(REASONS[r.reason] || 'Not enough minerals.', 'bad', 2500); } });
    if (allied && attitude(battle, o).label !== 'Teammate') {
      items.push({ icon: iconURL('enemy', 3), label: 'Betray', act: async () => { if (await confirmBox(`Break your alliance with ${f.name}? Every nation will trust you less.`)) betray(battle, o); } });
    }
  }
  items.push({ icon: iconURL('map', 3), label: 'Info', act: () => { inspectTile = i; inspectorClosed = false; } });
  return items;
}

function openRadial(i, cx, cy) {
  if (!battle || battle.status !== 'playing') return;
  const items = radialItems(i);
  const el = $('#radial');
  const o = battle.owner[i];
  const title = o ? (o === PLAYER ? 'Your land' : battle.factions[o].name) : isLand(world(battle).terrain[i]) ? 'Wilderness' : 'Sea';
  const R = items.length > 6 ? 78 : 64;
  el.innerHTML = `<div class="rcenter">${esc(title)}${isTraitor(battle) ? '<br><small class="no">traitor</small>' : ''}</div>` + items.map((it, k) => {
    const a = -Math.PI / 2 + (k / items.length) * Math.PI * 2;
    return `<button class="ritem" data-k="${k}" style="left:${Math.round(Math.cos(a) * R)}px;top:${Math.round(Math.sin(a) * R)}px"><img src="${it.icon}" alt=""><span>${esc(it.label)}</span></button>`;
  }).join('');
  const m = R + 40;
  el.style.left = `${Math.max(m, Math.min(window.innerWidth - m, cx))}px`;
  el.style.top = `${Math.max(m, Math.min(window.innerHeight - m, cy))}px`;
  el.classList.remove('hidden');
  el.onpointerdown = e => {
    e.stopPropagation();
    const b = e.target.closest('.ritem');
    if (!b) return;
    closeRadial();
    sfx.click();
    items[Number(b.dataset.k)].act();
  };
  hideTooltip();
}

function closeRadial() {
  $('#radial').classList.add('hidden');
}

// ---------- Battle panel ----------
// One row per battle you are in: your troops vs theirs, biggest first.
// Rows for your attacks have a Retreat button; attacks on you are marked
// Incoming. Finished battles flash their result, then fade out.

let finishedBattles = [];
let battlesKey = '';

function battleGroups() {
  const groups = new Map();
  for (const a of battle.attacks) {
    if (a.attacker !== PLAYER && a.target !== PLAYER) continue;
    const out = a.attacker === PLAYER;
    const key = out ? `out${a.target}` : `in${a.attacker}`;
    if (!groups.has(key)) groups.set(key, { key, out, other: out ? a.target : a.attacker, mine: 0, theirs: 0, attacks: [] });
    const g = groups.get(key);
    if (out) g.mine += a.troops; else g.theirs += a.troops;
    g.attacks.push(a);
  }
  const me = battle.factions[PLAYER];
  for (const g of groups.values()) {
    if (g.out) g.theirs = g.other ? battle.factions[g.other].troops : null;
    else g.mine = me.troops;
  }
  return [...groups.values()].sort((a, b) => (b.mine + (b.theirs || 0)) - (a.mine + (a.theirs || 0)));
}

function battleFront(g) {
  let sx = 0, sy = 0, n = 0;
  for (const a of g.attacks) {
    if (a.lx !== undefined) { sx += a.lx; sy += a.ly; n++; } else if (a.focus != null) { sx += a.focus % battle.w; sy += Math.floor(a.focus / battle.w); n++; }
  }
  return n ? { x: sx / n, y: sy / n } : null;
}

function battleEnded(n) {
  const out = n.attacker === PLAYER;
  const other = out ? n.target : n.attacker;
  const name = other ? battle.factions[other].name : 'Wilderness';
  const key = out ? `out${other}` : `in${other}`;
  let text, cls;
  if (out) {
    text = n.retreat ? `Retreated from ${name}: ${fmt(n.returned)} came home` : n.won ? `${name} fully conquered: ${fmt(n.returned)} come home` : `All in on ${name}: took ${fmt(n.conquered)} land, killed ${fmt(n.killed)}`;
    cls = n.conquered > 0 && !n.retreat ? 'won' : 'lost';
    if (n.returned > 0 && n.x !== null) {
      // Only a sizeable return earns a floating number; small ones would clutter the map.
      if (n.returned >= Math.max(20, battle.factions[PLAYER].troops * 0.02)) renderer.pop(n.x, n.y, `+${fmt(n.returned)} returned`, '#7fe8ff');
      const cap = capitalOf(battle, PLAYER);
      if (cap) renderer.march(n.x, n.y, cap.x, cap.y, battle.factions[PLAYER].color, 5, battle.factions[PLAYER].species);
      const row = $('#st-troops').closest('.stat');
      row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash');
    }
  } else {
    text = n.repelled ? `${name}'s attack repelled` : `${name} took ground from you`;
    cls = n.repelled ? 'won' : 'lost';
  }
  finishedBattles = finishedBattles.filter(f => f.key !== key);
  finishedBattles.push({ key, text, cls, until: performance.now() + 3000 });
}

// Two soldiers trading blows in the battle row (CSS moves them).
const fighter = (f, side) => { const s = f.species || 'terran'; return hasArt(`a_${s}_0`) ? `<span class="fighter ${side}">${[0, 2].map(k => `<img class="p${k}" src="${artURL(`a_${s}_${k}`, f.color, 96)}" alt="">`).join('')}</span>` : ''; };

function updateBattles() {
  const box = $('#battles'), chip = $('#battles-chip');
  if (battle.status !== 'playing') { box.classList.add('hidden'); chip.classList.add('hidden'); return; }
  const groups = battleGroups();
  const now = performance.now();
  finishedBattles = finishedBattles.filter(f => f.until > now && !groups.some(g => g.key === f.key));
  const total = groups.length + finishedBattles.length;
  // A summary chip that opens the list (one transient layer at a time: the
  // list closes while a training card is up).
  chip.classList.add('hidden');
  chip.innerHTML = `<img class="vs" src="${iconURL('attack', 2)}" alt=""> ${groups.length} battle${groups.length === 1 ? '' : 's'}`;
  const show = total > 0;
  box.classList.toggle('hidden', !show);
  if (!show) return;
  const me = battle.factions[PLAYER];
  const rows = groups.slice(0, smallScreen() ? 2 : 4).map(g => {
    const f = g.other ? battle.factions[g.other] : null;
    const theirName = f ? f.name : 'Wilderness';
    const share = g.theirs === null ? 1 : g.mine / Math.max(1, g.mine + g.theirs);
    return `<div class="brow ${g.out ? 'out' : 'in'}" data-key="${g.key}">
      <div class="line"><span class="who" style="color:${me.color}">${esc(me.name)}</span><b>${fmt(g.mine)}</b><img class="vs" src="${iconURL('attack', 2)}" alt="vs"><b>${g.theirs === null ? '—' : fmt(g.theirs)}</b><span class="who" style="color:${f ? f.color : 'var(--muted)'}">${esc(theirName)}</span>${g.out ? `<button class="btn small retreat" data-retreat="${g.other}" data-tip="Recall this attack: survivors come home minus 25%.">Retreat</button>` : '<span class="tag">INCOMING</span>'}</div>
      ${f && !smallScreen() ? `<div class="clash">${fighter(me, 'l')}<i class="spark"></i>${fighter(f, 'r')}</div>` : ''}<div class="bbar"><i style="width:${(share * 100).toFixed(0)}%;background:${me.color}"></i></div></div>`;
  });
  const cut = smallScreen() ? 2 : 4;
  if (groups.length > cut) rows.push(`<div class="more">+${groups.length - cut} more</div>`);
  for (const f of finishedBattles) rows.push(`<div class="brow done ${f.cls}${f.until - now < 800 ? ' fade' : ''}">${esc(f.text)}</div>`);
  const html = rows.join('');
  // Only the numbers change most of the time: keep the fighters' animation running.
  const shape = html.replace(/<b>[^<]*<\/b>/g, '<b></b>').replace(/width:\d+%/g, '');
  if (shape !== battlesKey) { battlesKey = shape; box.innerHTML = html; } else if (box.innerHTML !== html) {
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const a = box.querySelectorAll('.line b, .bbar i'), b = tmp.querySelectorAll('.line b, .bbar i');
    a.forEach((el, k) => { if (!b[k]) return; if (el.tagName === 'B') { if (el.textContent !== b[k].textContent) el.textContent = b[k].textContent; } else el.style.cssText = b[k].style.cssText; });
  }
}

function initBattlePanel() {
  // pointerdown, not click: rows re-render several times a second.
  $('#battles').addEventListener('pointerdown', e => {
    if (!battle) return;
    const rb = e.target.closest('[data-retreat]');
    if (rb) {
      e.stopPropagation();
      const res = playerRetreat(battle, Number(rb.dataset.retreat));
      if (res.ok) sfx.click();
      return;
    }
    const row = e.target.closest('.brow[data-key]');
    if (!row) return;
    const g = battleGroups().find(x => x.key === row.dataset.key);
    const p = g && battleFront(g);
    if (p) { renderer.centerOn(p.x, p.y); sfx.click(); }
  });
  $('#log-toggle').onclick = () => { $('#log').classList.toggle('closed'); sfx.click(); };
  // Any press outside the radial menu closes it.
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#radial')) closeRadial(); }, true);
}

// ---------- Enemy intent ----------
// Scouting decides how much you see: the main enemy's attacks on you are
// always marked; independent nations' need scouting level 1. Level 1 adds
// attack sizes, level 3 live troop counts.

let intents = [];
const lastMassing = new Map();

function updateIntents() {
  const scout = battle.factions[PLAYER].scouting || 0;
  intents = [];
  for (const a of battle.attacks) {
    if (a.target !== PLAYER || !a.frontier) continue;
    const f = battle.factions[a.attacker];
    if (f.kind !== 'enemy' && scout < 1) continue;
    let sx = 0, sy = 0, n = 0;
    const front = a.frontier.v;
    for (let k = 0; k < front.length && n < 200; k++) {
      const i = front[k];
      if (battle.owner[i] !== PLAYER) continue;
      sx += i % battle.w; sy += Math.floor(i / battle.w); n++;
    }
    if (!n) continue;
    const x1 = sx / n, y1 = sy / n;
    let x0 = a.ox ?? f.sx / Math.max(1, f.tiles), y0 = a.oy ?? f.sy / Math.max(1, f.tiles);
    // Keep arrows short: they start a little way back inside the attacker's land.
    const len = Math.hypot(x1 - x0, y1 - y0), max = 24 * mapScale(battle);
    if (len > max) { x0 = x1 + ((x0 - x1) / len) * max; y0 = y1 + ((y0 - y1) / len) * max; }
    const troops = scout >= 3 ? a.troops : a.initial;
    intents.push({
      x0, y0, x1, y1, color: f.kind === 'enemy' ? '#ff4b3e' : mixHex(f.color, '#ff4b3e', 0.4),
      weight: Math.min(1.6, 0.7 + troops / (1500 * mapScale(battle) ** 2)), label: scout >= 1 ? fmt(troops) : '',
    });
  }
  // Massing warnings: a neighbour near its troop cap is about to strike.
  for (const f of battle.factions) {
    if (!f || f.id === PLAYER || !f.alive || !f.profile) continue;
    if (f.kind !== 'enemy' && scout < 2) continue;
    if (f.troops < maxTroops(battle, f) * 0.8 || !borders(battle, f.id, PLAYER)) continue;
    if (battle.time - (lastMassing.get(f.id) ?? -99) < 30) continue;
    lastMassing.set(f.id, battle.time);
    toast(`${esc(f.name)} is massing ${fmt(f.troops)} troops on your border.`, 'bad', 3500);
    sfx.alarm();
  }
}

function persona(f) {
  return f.persona && PERSONAS[f.persona];
}

// ---------- Training ----------

let tutPointer = null, tutPointerAt = 0, tutKey = '';

// Touch-first devices get tap pictures and no key caps.
const touchFirst = () => !!window.matchMedia?.('(pointer: coarse)').matches;

// One-time controls card: a drawing of the mouse (or finger) and keys. It
// fades out after the first attack and never comes back.
function controlsHtml() {
  const item = (icon, label) => `<span class="ctl"><img src="${iconURL(icon, 3)}" alt="">${label}</span>`;
  return touchFirst()
    ? item('hand', 'Tap: attack') + item('drag', 'Drag: move') + item('wheel', 'Pinch: zoom')
    : item('mouse', 'Click: attack') + item('drag', 'Drag: move') + item('wheel', 'Wheel: zoom') + '<span class="ctl"><kbd class="cap">1</kbd>–<kbd class="cap">5</kbd> build</span><span class="ctl"><kbd class="cap">␣</kbd> pause</span>';
}

function updateControlsHelp() {
  const el = $('#controls-help');
  // Never stacked with the training card: there, the controls are a row inside it.
  const inCard = !$('#tutorial').classList.contains('hidden');
  if (!campaign || campaign.settings.controlsSeen || battle.status !== 'playing' || inCard) {
    el.classList.add('hidden');
    if (campaign && !campaign.settings.controlsSeen && battle.flags.attacked) { campaign.settings.controlsSeen = true; persist(); $('#tutorial .tut-controls')?.remove(); }
    return;
  }
  if (battle.flags.attacked) {
    campaign.settings.controlsSeen = true; persist();
    el.classList.add('fade');
    setTimeout(() => el.classList.add('hidden'), 700);
    return;
  }
  if (!el.dataset.built) { el.dataset.built = '1'; el.innerHTML = controlsHtml(); }
  el.classList.remove('hidden', 'fade');
}

// One-line hints the first time a feature becomes useful (after the
// training has unlocked everything).
const HINTS = [
  { key: 'hint-extractor', when: (b, f) => f.minerals >= buildCost(b, PLAYER, 'extractor') * 1.6, text: () => `Spare minerals: drag an Extractor${touchFirst() ? '' : ' (2)'} for more income.` },
  { key: 'hint-defend', when: b => b.attacks.some(a => a.target === PLAYER && a.attacker && b.factions[a.attacker].kind !== 'player'), text: () => `Under attack! A Bastion${touchFirst() ? '' : ' (4)'} makes nearby land much harder to take.` },
  { key: 'hint-sea', when: b => b.time > 90 && canDropship(b), text: () => 'Click land across the sea to send an expedition.' },
  { key: 'hint-ability', when: (b, f) => f.abilities.length > 0 && f.energy >= Math.min(...f.abilities.map(id => ABILITY_ENERGY[id])), text: () => `Ability ready${touchFirst() ? ': tap Strike, Muster or Pulse.' : ': press 7, 8 or 9.'}` },
  { key: 'hint-research', when: (b, f) => f.exotic >= 40, text: () => `Research ready${touchFirst() ? ': tap Research.' : ': press R.'}` },
];
let hintAt = 0;
function contextHints() {
  if (!battle || battle.status !== 'playing' || config(battle).tutorialWorld || performance.now() - hintAt < 1000) return;
  hintAt = performance.now();
  const f = battle.factions[PLAYER];
  for (const h of HINTS) if (!seenTips.has(h.key) && toolUnlocked('build', 'extractor') && h.when(battle, f)) { tip(h.key, h.text()); return; }
}

function findPointer(step) {
  const st = battle, W = st.w;
  const cap = st.sites.find(s => s.id === 'player-capital');
  if (!step.point || !cap) return null;
  if (step.point.startsWith('site:')) {
    const what = step.point.slice(5);
    const list = st.sites.filter(s => (s.id === what || s.type === what) && siteOwner(st, s) !== PLAYER);
    list.sort((a, b) => Math.hypot(a.x - cap.x, a.y - cap.y) - Math.hypot(b.x - cap.x, b.y - cap.y));
    return list[0] ? { x: list[0].x, y: list[0].y } : null;
  }
  if (step.point !== 'frontier') return null;
  // Keep pointing at the same tile while it is still a valid target.
  const touches = i => st.owner[i - 1] === PLAYER || st.owner[i + 1] === PLAYER || st.owner[i - W] === PLAYER || st.owner[i + W] === PLAYER;
  const terrain = world(st).terrain;
  if (tutPointer) { const i = tutPointer.y * W + tutPointer.x; if (st.owner[i] !== PLAYER && touches(i)) return tutPointer; }
  // Otherwise unclaimed land on the border near the middle of the visible map
  // (never under a HUD panel), preferring cheap terrain.
  const r = $('#canvas').getBoundingClientRect(), ins = renderer.insets;
  const mid = renderer.screenToTileF((ins.left + r.width - ins.right) / 2, (ins.top + r.height - ins.bottom) / 2);
  const ax = (cap.x + mid.x) / 2, ay = (cap.y + mid.y) / 2;
  let best = -1, bd = Infinity;
  // On a packed world the first target is the weakest neighbour's border.
  let prey = 0;
  if (st.packed) prey = st.factions.filter(f => f && f.alive && f.id !== PLAYER && borders(st, PLAYER, f.id)).sort((a, b) => a.troops / a.tiles - b.troops / b.tiles)[0]?.id || 0;
  for (let y = 1; y < st.h - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (st.owner[i] !== prey || !isLand(terrain[i]) || !touches(i)) continue;
      const dd = Math.hypot(x - ax, y - ay) + (TERRAIN[terrain[i]].cost - 1) * 6;
      if (dd < bd) { bd = dd; best = i; }
    }
  }
  return best < 0 ? null : { x: best % W, y: Math.floor(best / W) };
}

function updateTutorial() {
  const card = $('#tutorial');
  const step = battle.status === 'playing' ? tutorialStep(battle) : null;
  document.querySelectorAll('.glow').forEach(el => el.classList.remove('glow'));
  if (!step) { if (!card.classList.contains('hidden')) { card.classList.add('hidden'); resize(); } tutPointer = null; return; }
  const steps = tutorialSteps(battle);
  const key = `${battle.tutorial}`;
  if (key !== tutKey) {
    tutKey = key;
    // One short line plus a picture: an animated mouse or finger, and the key caps.
    const icon = step.icon === 'click' && touchFirst() ? 'hand' : step.icon === 'click' ? 'mouse' : step.icon;
    const keys = touchFirst() ? [] : step.keys || [];
    const visual = icon || keys.length ? `<span class="tut-visual">${icon ? `<img class="tut-icon anim-${step.icon}" src="${iconURL(icon, 4)}" alt="">` : ''}${keys.map(k => `<kbd class="cap">${esc(k)}</kbd>`).join('')}</span>` : '';
    const text = touchFirst() ? step.text.replace(/^Click/, 'Tap').replace(/, then click/, ', then tap') : step.text;
    card.innerHTML = `<div class="tut-head"><span>TUTORIAL ${battle.tutorial + 1}/${steps.length}</span><button class="btn small ghost" id="btn-tut-skip" data-tip="Unlock every tool and stop the tutorial.">Skip</button></div><div class="tut-row">${visual}<p>${esc(text)}</p></div>${campaign && !campaign.settings.controlsSeen ? `<div class="tut-controls">${controlsHtml()}</div>` : ''}`;
    $('#btn-tut-skip').onclick = () => { skipTutorial(battle); sfx.click(); toast('Training skipped. Everything is unlocked; the field manual (?) has the details.', 'tip', 4000); updateHud(true); };
    card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
    tutPointer = null; tutPointerAt = 0;
  }
  if (card.classList.contains('hidden') || key !== card.dataset.laid) { card.classList.remove('hidden'); card.dataset.laid = key; resize(); }
  const now = performance.now();
  if (now - tutPointerAt > 1000) { tutPointerAt = now; tutPointer = findPointer(step); }
  const p = step.point || '';
  if (p.startsWith('el:')) document.querySelector(p.slice(3))?.classList.add('glow');
  if (p.startsWith('tool:')) { showToolTab(p.slice(5)); document.querySelector(`.tool[data-id="${p.slice(5)}"]`)?.classList.add('glow'); }
  if (p === 'ratio') {
    $('#ratio-box').classList.add('glow');
  }
}

function updateBoard() {
  $('#board').classList.toggle('waiting', battle.status === 'spawn');
  if ($('#board').classList.contains('hidden') || battle.status === 'spawn') return;
  const land = world(battle).landCount;
  const rows = battle.factions.filter(f => f && f.alive).sort((a, b) => b.tiles - a.tiles);
  const all = rows.length, meAt = rows.findIndex(f => f.id === PLAYER);
  rows.forEach((f, i) => { f.rank = i + 1; });
  const mine = rows[meAt];
  rows.length = Math.min(rows.length, 8);
  if (meAt >= 8) rows[7] = mine;
  $('#board').innerHTML = `<div class="board-head">Civilizations <span>${all} alive</span></div><table>${rows.map(f => `<tr class="${f.id === PLAYER ? 'me' : ''}"><td>${f.rank}</td><td><img class="sig" src="${sigilURL(f.id, f.color)}" alt="">${esc(f.id === PLAYER ? `${f.name} (you)` : f.name)}${persona(f) && !battle.packed ? `<small class="persona" data-tip="${esc(persona(f).desc)}">${esc(persona(f).name)}${f.id !== PLAYER && isAllied(battle, PLAYER, f.id) ? ' · <span class="ally">ally</span>' : ''}</small>` : ''}</td><td>${((f.tiles / land) * 100).toFixed(1)}%</td><td>${fmt(f.troops)}</td></tr>`).join('')}</table>`;
}

function updateInspector() {
  const el = $('#inspector');
  // Hovering shows a tooltip; the inspector is the pinned card for a clicked tile.
  const i = inspectTile;
  // One source of truth: while the hover tooltip describes another tile, the pinned card steps aside.
  const hoveringElsewhere = tipSource === 'map' && hoverTile >= 0 && hoverTile !== i;
  if (!battle || i < 0 || battle.status === 'spawn' || inspectorClosed || hoveringElsewhere) { el.classList.add('hidden'); return; }
  const w = world(battle);
  const t = w.terrain[i];
  const x = i % battle.w, y = (i - x) / battle.w;
  const o = battle.owner[i];
  const f = o ? battle.factions[o] : null;
  const me = battle.factions[PLAYER];
  const scout = me.scouting || 0;
  const names = THEMES[battle.theme].names;
  const site = battle.sites.find(s => Math.abs(s.x - x) <= 2 && Math.abs(s.y - y) <= 2);
  let html = `<h4>${f ? `<span class="sw" style="display:inline-block;width:10px;height:10px;background:${f.color}"></span>${esc(o === PLAYER ? 'Your empire' : f.name)}` : isLand(t) ? 'Unclaimed wilderness' : esc(names[TERRAIN[t].id])}</h4>`;
  if (f) {
    const attacking = battle.attacks.filter(a => a.attacker === o).reduce((s, a) => s + a.troops, 0);
    html += `<div class="row"><span>${o === PLAYER ? 'Civilization' : f.kind === 'enemy' ? 'Hostile civilization' : 'Independent nation'}</span><b>${fmt(f.tiles)} tiles</b></div>`;
    html += `<div class="row"><span>Troops</span><b>${fmt(f.troops)} / ${fmt(maxTroops(battle, f))}</b></div>`;
    if (persona(f)) html += `<div class="row"><span>Personality</span><b>${esc(persona(f).name)}</b></div><div class="note">${esc(persona(f).desc)}</div>`;
    if (o !== PLAYER && scout >= 1) {
      html += `<div class="row"><span>Garrison density</span><b>${(f.troops / Math.max(1, f.tiles)).toFixed(1)}/tile</b></div>`;
      html += `<div class="row"><span>Attacking troops</span><b style="color:#ff6b6b">${fmt(attacking)}</b></div>`;
    }
  }
  if (isLand(t)) {
    const def = tileDefense(battle, i);
    html += `<div class="row"><span>Terrain</span><b>${esc(names[TERRAIN[t].id])}</b></div>`;
    html += `<div class="row"><span>Defense here</span><b>×${def.toFixed(2)}</b></div>`;
  }
  if (site) {
    const so = siteOwner(battle, site);
    const st = SITE_TYPES[site.type];
    let extra = '';
    if (site.type === 'turret') extra = isPowered(battle, site) ? ' Powered.' : ' Unpowered.';
    if ((site.type === 'capital' || site.type === 'citadel') && isShielded(battle, site)) extra = ' SHIELDED.';
    html += `<div class="tags">${esc(site.name)} — ${esc(st.desc)}${extra}${so ? '' : ' (unclaimed)'}</div>`;
  }
  if (o !== PLAYER && isLand(t) && battle.status === 'playing') html += `<div class="tags">Click to attack with ${fmt(me.troops * ratio)} troops.</div>`;
  if (o === PLAYER) html += '<div class="tags">Your land. Drag a building here, or press 1–5.</div>';
  el.innerHTML = '<button class="close" aria-label="Close">x</button>' + html;
  el.querySelector('.close').onclick = () => { inspectTile = -1; inspectorClosed = true; el.classList.add('hidden'); };
  el.classList.remove('hidden');
}

function updateHud(force = false) {
  flushToasts();
  if (battle) setBattleIntensity(battle.attacks.filter(a => a.attacker === PLAYER || a.target === PLAYER).length);
  if (battle) { updateControlsHelp(); contextHints(); }
  const now = performance.now();
  if (!force && now - lastHud < 120) return;
  lastHud = now;
  revealTools();
  updateReinforce();
  renderer.insets = layoutHud();
  const f = battle.factions[PLAYER];
  const max = maxTroops(battle, f);
  const inc = income(battle, f);
  // Before landing there is no territory yet, so no meaningful cap to show.
  $('#st-troops').textContent = fmt(f.troops);
  // Over the cap (e.g. survivors coming home): shown in amber, growth pauses.
  $('#st-troops').classList.toggle('over', battle.status === 'playing' && f.troops > max);
  $('#st-troops-sub').textContent = `/${fmt(max)} +${fmt(regen(battle, f))}/s`;
  $('#st-minerals').textContent = fmt(f.minerals);
  $('#st-minerals-rate').textContent = `+${inc.minerals.toFixed(1)}/s`;
  $('#st-energy').textContent = fmt(f.energy);
  $('#st-energy-rate').textContent = `+${inc.energy.toFixed(1)}/s`;
  $('#st-exotic').textContent = fmt(f.exotic);
  $('#st-exotic-rate').textContent = `+${inc.exotic.toFixed(1)}/s`;
  $('#st-land').textContent = fmt(f.tiles);
  $('#st-land-share').textContent = `${((f.tiles / world(battle).landCount) * 100).toFixed(1)}%`;
  $('#ratio-label').textContent = `${Math.round(ratio * 100)}% · ${fmt(f.troops * ratio)}`;
  $('#hud-sigil').src = sigilURL(PLAYER, f.color);
  $('#hud-name').textContent = f.name;
  const live = battle.factions.filter(x => x && x.alive);
  $('#hud-rank').textContent = `#${1 + live.filter(x => x.tiles > f.tiles).length} of ${live.length}`;
  $('#hud-time').textContent = battle.status === 'spawn' ? `Landing ${Math.ceil(battle.spawnLeft)}s` : fmtTime(battle.time);
  // (The tutorial world is peaceful throughout: no countdown there.)
  const grace = battle.status === 'playing' && !config(battle).tutorialWorld ? graceLeft(battle) : 0;
  $('#hud-grace').classList.toggle('hidden', !grace);
  if (grace) $('#hud-grace').textContent = `Ceasefire ${fmtTime(Math.ceil(grace))}`;
  // Capital lost: a red chip until it is retaken.
  const ex = battle.factions[PLAYER].exile;
  $('#hud-exile').classList.toggle('hidden', !ex || battle.status !== 'playing');
  if (ex) $('#hud-exile').textContent = battle.factions[PLAYER].seat ? 'Capital lost · retake it' : `Disarray · new seat in ${Math.max(0, Math.ceil(ex.seatAt - battle.time))}s`;
  const ev = eventPhase(battle);
  const chip = $('#hud-event');
  if (ev.type && battle.status === 'playing') {
    const tx = EVENT_TEXT[ev.type];
    chip.classList.remove('hidden');
    chip.classList.toggle('alert', ev.active);
    chip.classList.toggle('warn', ev.warning);
    chip.textContent = ev.active ? `${tx.name.toUpperCase()} ${Math.ceil(ev.remaining)}s` : `${tx.name} in ${Math.ceil(ev.remaining)}s`;
    if (ev.warning && tx.warn) tip('warn-' + ev.type, tx.warn);
  } else chip.classList.add('hidden');
  const intel = $('#hud-intel');
  const enemy = battle.factions.find(x => x && x.kind === 'enemy');
  const cfg = config(battle);
  let text = '';
  if (cfg.id === 'mycelion') { const cap = battle.sites.find(s => s.id === 'enemy-capital'); text = `Swarm hubs: ${countSites(battle, 'hub', enemy.id)}/3 · Heart ${cap && isShielded(battle, cap) ? 'shielded' : 'EXPOSED'}`; }
  else if (cfg.id === 'xythera') text = `Powered defenses: ${sitesOf(battle, 'turret').filter(t => isPowered(battle, t) && siteOwner(battle, t) !== PLAYER).length}`;
  else if (cfg.id === 'noctyra') text = `Enemy fronts: ${enemy.alive ? attackFronts(battle, enemy) : 0}`;
  else if (cfg.id === 'cryonis') text = `Crystals held: ${countSites(battle, 'crystal', PLAYER)}/${sitesOf(battle, 'crystal').length}`;
  intel.classList.toggle('hidden', !text);
  intel.textContent = text;
  const sb = $('#spawn-banner');
  sb.classList.toggle('hidden', battle.status !== 'spawn');
  if (battle.status === 'spawn') sb.innerHTML = `CHOOSE YOUR LANDING SITE<small>Click open land on the main continent · auto-landing in ${Math.ceil(battle.spawnLeft)}s</small>`;
  if (battle.status === 'playing') updateIntents(); else intents = [];
  updateTutorial();
  updateBattles();
  refreshTooltip();
  updateObjectives();
  updateBoard();
  updateToolbar();
  updateInspector();
}

function processNotices() {
  const cfg = config(battle);
  for (const n of battle.notices.splice(0)) {
    switch (n.kind) {
      case 'site': {
        const s = battle.sites.find(x => x.id === n.site);
        if (!s) break;
        if (n.owner === PLAYER) {
          toast(`${esc(s.name)} captured.`, 'good');
          sfx.capture();
          renderer.burst(s.x, s.y, '#7ff0c8');
          renderer.pop(s.x, s.y - 2, s.name, '#7ff0c8');
          if (s.type === 'hub') tip('hub', 'Hub captured: the Swarm land around it is no longer nourished.');
          if (s.type === 'relay') tip('relay', 'Relay captured: the defenses it powered have gone dark.');
          if (s.type === 'command') tip('command', 'Command node taken: the Dominion loses an attack front.');
        } else if (n.prev === PLAYER) { toast(`${esc(s.name)} lost!`, 'bad'); sfx.lost(); }
        break;
      }
      case 'capitalFell': {
        const f = battle.factions[n.faction], by = battle.factions[n.by];
        renderer.ring(n.x, n.y, '#ff4b3e', 16); renderer.burst(n.x, n.y, '#ff9a3c', 24); renderer.burst(n.x, n.y, '#6a6070', 12);
        if (n.faction === PLAYER) {
          banner('Your capital has fallen', `${by ? by.name : 'The enemy'} took ${n.name}`, true);
          toast(`<b>Capital lost!</b> ${fmt(n.troops)} troops lost${n.loot ? ` and ${fmt(n.loot)} minerals plundered` : ''}. Growth, income and your troop cap are down until you retake it. A provisional capital is set up in ${EXILE.disarray} s.`, 'bad', 7000);
          sfx.lost(); renderer.shake(0.5, 5);
        } else if (n.by === PLAYER) {
          banner(`${n.name} captured`, `${f.name} is in disarray`, f.kind === 'enemy');
          pulse();
          if (n.loot) renderer.pop(n.x, n.y - 3, `+${fmt(n.loot)} minerals`, '#c9b8ff');
          sfx.fanfare(); renderer.ring(n.x, n.y, '#ffffff', 28); renderer.shake(0.3, 3);
        } else news(`${fname(f.id)} lost its capital to ${by ? fname(by.id) : 'raiders'}`);
        break;
      }
      case 'capitalRestored':
        renderer.ring(n.x, n.y, '#7ff0c8', 14);
        if (n.faction === PLAYER) { banner('Capital retaken', 'Your empire recovers', true); toast(`You retook ${esc(n.name)}: full growth, income and fronts are back.`, 'good', 4000); sfx.objective(); }
        else news(`${fname(n.faction)} retook its capital`);
        break;
      case 'seatFounded':
        if (n.faction === PLAYER) { renderer.ring(n.x, n.y, '#ffd25e', 10); toast('Provisional capital set up deep in your land: your supply lines hold again. Retake your capital to recover fully.', 'tip', 5000); }
        break;
      case 'seatLost':
        if (n.faction === PLAYER) { toast('Your provisional capital fell: disarray again until a new one is set up.', 'bad', 4000); sfx.alarm(); }
        break;
      case 'collapse': {
        const f = battle.factions[n.faction];
        if (n.faction === PLAYER || n.surrendered) break;
        const cap = battle.sites.find(s => s.faction === n.faction && (s.type === 'capital' || s.type === 'citadel'));
        if (n.by === PLAYER) {
          banner(`${cap ? cap.name : f.name} captured`, `${f.name} has collapsed`, f.kind === 'enemy');
          if (f.kind === 'enemy') sfx.fanfare(); else sfx.capture();
        } else toast(`${esc(f.name)} has collapsed.`);
        if (cap) {
          renderer.ring(cap.x, cap.y, '#ffd25e', 16); renderer.burst(cap.x, cap.y, '#ffd25e', 24);
          if (n.by === PLAYER) { renderer.ring(cap.x, cap.y, '#ffffff', 28); renderer.shake(0.3, 3); pulse(); }
        }
        break;
      }
      case 'repelled': toast(`Attack by ${esc(battle.factions[n.attacker].name)} repelled.`, 'good', 2600); break;
      case 'objective': {
        const o = cfg.objectives.find(x => x.id === n.id);
        goalDone('Goal complete'); sfx.objective();
        const cap = capitalOf(battle, PLAYER) || homeCapital(battle, PLAYER);
        if (cap) renderer.pop(cap.x, cap.y - 3, `+${o.reward} coins`, '#ffd25e');
        break;
      }
      case 'eventStart':
        toast(EVENT_TEXT[n.type].start, 'tip', 4500); sfx.alarm();
        if (n.type === 'eruption') {
          // The ground shakes and every vent and volcano throws up magma.
          sfx.rumble();
          renderer.shake(0.6, 4);
          for (const s of battle.sites.filter(x => x.type === 'vent')) { renderer.burst(s.x, s.y, '#ff7a1f', 18); renderer.burst(s.x, s.y, '#ffd25e', 8); }
        }
        break;
      case 'upgraded':
        if (n.owner !== PLAYER) break;
        sfx.build(); renderer.raise(n.id, performance.now()); renderer.ring(n.x, n.y, '#ffd25e', 7); renderer.burst(n.x, n.y, '#ffd25e', 10);
        renderer.pop(n.x, n.y, `-${fmt(n.cost)} minerals`, '#c9b8ff');
        toast(`${esc(BUILDINGS[n.building].name)} upgraded to level ${n.level}.`, 'good', 2500);
        break;
      case 'built':
        sfx.build(); renderer.raise(n.id, performance.now()); renderer.ring(n.x, n.y, '#3fd0ff', 5); renderer.burst(n.x, n.y, '#8a7a6a', 10);
        if (n.owner === PLAYER && n.cost) renderer.pop(n.x, n.y, `-${fmt(n.cost)} minerals`, '#c9b8ff');
        break;
      case 'tutorial': sfx.objective(); goalDone(tutorialStep(battle) ? '' : 'Tutorial complete'); break;
      case 'diplomacy': {
        const f = battle.factions[n.faction];
        if (n.kind === 'allied') { toast(`<b>${esc(f.name)}</b> accepted your alliance.`, 'good'); sfx.objective(); }
        else if (n.kind === 'gift') toast(`Sent ${fmt(n.amount)} ${n.what} to ${esc(f.name)}.`, 'good', 2200);
        else if (n.kind === 'betrayed') { toast(`You betrayed <b>${esc(f.name)}</b>. Every nation trusts you less, and you carry a traitor mark for 30 s.`, 'bad', 5000); sfx.lost(); }
        break;
      }
      case 'dropReturn': if (n.owner === PLAYER) toast('Expedition turned back: its target changed hands. The troops are coming home.', 'tip', 3000); break;
      case 'ended': battleEnded(n); break;
      case 'gain':
        if (n.res === 'troops' && !n.text.includes('vent') && armed?.id === 'rally') renderer.strikes.muster(n.x, n.y, battle.factions[PLAYER].color);
        renderer.pop(n.x, n.y - 2, n.text, { minerals: '#c9b8ff', troops: '#7fe8ff', energy: '#ffe066' }[n.res] || '#ffffff'); break;
      case 'research': toast(`Research complete: ${esc(RESEARCH[n.id].name)}.`, 'good'); break;
      case 'landed':
        if (n.owner === PLAYER) { toast('Expedition landed. Beachhead established.', 'good'); renderer.crashLanding(n.x, n.y, { small: true, color: battle.factions[PLAYER].color }); }
        break;
      case 'shipBuilt':
        if (n.owner === PLAYER) { sfx.build(); renderer.ring(n.x, n.y, '#3fd0ff', 5); }
        else news(`${fname(n.owner)} launched a battleship`, 'bad');
        break;
      case 'shell':
        renderer.shell(n.x0, n.y0, n.x, n.y);
        if (n.owner === PLAYER || n.target === PLAYER) sfx.thud();
        break;
      case 'sunk':
        renderer.burst(n.x, n.y, '#ff9a3c', 20); renderer.ring(n.x, n.y, '#ffd25e', 6);
        if (n.owner === PLAYER) { toast('One of your battleships was sunk.', 'bad', 2500); sfx.lost(); }
        else toast(`An enemy battleship went down.`, 'good', 2200);
        break;
      case 'dropFailed': if (n.owner === PLAYER) toast('The expedition was beaten back on landing. Send more troops.', 'bad'); break;
      case 'strike': renderer.strikes.beam(n.x, n.y, 7 * mapScale(battle)); sfx.blast(); break;
      case 'emp': renderer.strikes.emp(n.x, n.y, 10 * mapScale(battle)); sfx.zap(); break;
      case 'launch':
        if (n.owner === PLAYER) { sfx[['raid', 'abduct'].includes(n.strike) ? 'saucers' : ['lance', 'meteor'].includes(n.strike) ? 'nova' : 'launch'](); news(`${esc(STRIKES[n.strike].name)} launched at ${fname(n.target)}`, 'good'); }
        else if (n.target === PLAYER) { sfx.alarm(); banner('Incoming strike', `${battle.factions[n.owner].name} launched a ${STRIKES[n.strike].name}`); news(`${fname(n.owner)} fired a ${esc(STRIKES[n.strike].name)} at you!`, 'bad'); }
        break;
      case 'singularity': sfx.nova(); break;
      case 'blast':
        renderer.strikes.blast(n.strike, n.x, n.y, n.r);
        sfx[n.strike === 'nova' ? 'crash' : 'blast']();
        if (n.owner === PLAYER && n.killed >= 1) renderer.pop(n.x, n.y - 4, `-${fmt(n.killed)}${STRIKES[n.strike].hits || n.strike === 'raid' ? '' : ' troops'}`, '#ffd25e');
        if (n.mine >= 1) renderer.pop(n.x, n.y - 4, `-${fmt(n.mine)} troops`, '#ff6b5e');
        if (n.razed && n.owner === PLAYER) news(`${n.razed} enemy building${n.razed > 1 ? 's' : ''} destroyed`, 'good');
        break;
      case 'intercepted':
        renderer.strikes.zap(n.x, n.y, n.tx, n.ty, n.id); sfx.zap();
        if (n.by === PLAYER) { toast('Your Shield Dome shot down an incoming strike.', 'good', 2600); news('Shield Dome: strike shot down', 'good'); }
        else if (n.owner === PLAYER) toast(`${esc(battle.factions[n.by].name)}'s Shield Dome shot your strike down. It is recharging: strike again.`, 'bad', 3500);
        break;
      case 'losses':
        // Every fight shows what it costs them (gold) or you (red).
        if (n.target === PLAYER) renderer.pop(n.x, n.y - 2, `-${fmt(n.n)}`, '#ff6b5e');
        else renderer.pop(n.x, n.y - 2, `-${fmt(n.n)} ${battle.factions[n.target].name}`, '#ffd25e');
        break;
      case 'abducted':
        renderer.pop(n.x, n.y - 6, `+${fmt(n.troops)} abducted`, '#a8ff8a');
        news(`${fmt(n.troops)} troops abducted from ${fname(n.target)}`, 'good');
        break;
      case 'surrender':
        news(`${fname(n.faction)} surrendered to ${n.by === PLAYER ? 'you' : fname(n.by)}`, n.by === PLAYER ? 'good' : '');
        if (n.by === PLAYER) {
          banner(`${battle.factions[n.faction].name} surrenders`, `+${fmt(n.tiles)} land, +${fmt(n.spare)} troops`);
          renderer.ring(n.x, n.y, '#ffd25e', 40); renderer.ring(n.x, n.y, '#ffffff', 70); renderer.burst(n.x, n.y, '#ffd25e', 40); renderer.shake(0.3, 3); pulse(); sfx.fanfare();
        } else if (n.faction === PLAYER) sfx.lost();
        break;
      case 'capitalMoved':
        if (n.by === PLAYER) { toast(`<b>${esc(battle.factions[n.faction].name)}</b> lost its capital and a third of its army, but fights on. Take more land and it will surrender.`, 'good', 4200); renderer.ring(n.x, n.y, '#ffd25e', 20); sfx.capture(); }
        break;
      case 'start': {
        // Bring the camera in over the landing zone and crash-land the colony ship.
        // Glide in over the landing zone.
        // Default: 4 px per tile, 2 per texel. Phones start further out, so the
        // neighbours you can invade are on the screen.
        renderer.zoomTo(Math.max(renderer.target.zoom, (smallScreen() ? 2 : 4) * renderer.dpr));
        centerOnCapital();
        const cap = battle.sites.find(s => s.id === 'player-capital');
        if (cap) renderer.crashLanding(cap.x, cap.y, { owner: PLAYER, color: battle.factions[PLAYER].color });
        break;
      }
      default:
    }
  }
  // Incoming attacks (scouting level 2 warns about every launch).
  for (const a of battle.attacks) {
    if (seenAttacks.has(a.id)) continue;
    seenAttacks.add(a.id);
    if (a.target === PLAYER) {
      const f = battle.factions[a.attacker];
      // The battle panel shows it as an "Incoming" row; just sound the alarm.
      if ((battle.factions[PLAYER].scouting || 0) >= 2 || f.kind === 'enemy') sfx.alarm();
    }
  }
  const cur = currentObjective(battle);
  if (cur && battle.status === 'playing') tip(cur.id, cur.tip);
}

// ---------- Map input ----------

const pointers = new Map();
let gesture = null;

function canvasXY(e) {
  const r = $('#canvas').getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function onDown(e) {
  if (!battle) return;
  $('#canvas').setPointerCapture?.(e.pointerId);
  const p = canvasXY(e);
  pointers.set(e.pointerId, p);
  if (e.button === 2) {
    // Right-click: cancel a tool, or open the radial menu on that spot.
    if (armed) { armed = null; return; }
    const i = renderer.screenToTile(p.x, p.y);
    if (i >= 0) openRadial(i, e.clientX, e.clientY);
    return;
  }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { pinch: true, dist: Math.hypot(a.x - b.x, a.y - b.y), moved: true };
  } else {
    gesture = { x: p.x, y: p.y, lx: p.x, ly: p.y, t: performance.now(), moved: false, pinch: false, type: e.pointerType };
    if (e.pointerType === 'touch') {
      const g = gesture, cx = e.clientX, cy = e.clientY;
      // Long press on the map: the radial menu (with the tile's details).
      setTimeout(() => {
        if (gesture !== g || g.moved || pointers.size !== 1 || !battle || battle.status === 'spawn') return;
        const i = renderer.screenToTile(g.x, g.y);
        if (i < 0) return;
        g.longPress = true;
        tipSource = null;
        openRadial(i, cx, cy);
      }, LONG_PRESS);
    }
  }
}

function onMove(e) {
  if (!battle) return;
  const p = canvasXY(e);
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
  if (gesture?.pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // Pinch zooms in proportion to the gesture.
    if (gesture.dist > 0 && d > 0) renderer.zoomByFactor(d / gesture.dist, mid.x, mid.y);
    gesture.dist = d;
    return;
  }
  if (gesture && pointers.has(e.pointerId)) {
    const threshold = gesture.type === 'touch' ? 10 : 5;
    if (!gesture.moved && Math.hypot(p.x - gesture.x, p.y - gesture.y) > threshold) { gesture.moved = true; $('#canvas').classList.add('panning'); }
    if (gesture.moved) { renderer.panBy(p.x - gesture.lx, p.y - gesture.ly); gesture.lx = p.x; gesture.ly = p.y; }
    return;
  }
  if (e.pointerType === 'mouse') hoverTile = renderer.screenToTile(p.x, p.y);
}

function onUp(e) {
  if (!battle) return;
  const p = canvasXY(e);
  pointers.delete(e.pointerId);
  $('#canvas').classList.remove('panning');
  const g = gesture;
  if (pointers.size === 0) gesture = null;
  else if (g?.pinch && pointers.size === 1) {
    // One finger lifted after a pinch: the other goes on as a drag from where
    // it is now (without a start point the camera would end up nowhere).
    const [r] = pointers.values();
    gesture = { x: r.x, y: r.y, lx: r.x, ly: r.y, t: performance.now(), moved: true, pinch: false, type: g.type || 'touch' };
  }
  // A tap only counts when the finger did not move and no pinch happened:
  // panning the map never launches an attack by accident.
  if (!g || g.pinch || g.moved || g.longPress || e.button === 2 || performance.now() - g.t > 700) return;
  const i = renderer.screenToTile(p.x, p.y);
  lastPointerTouch = g.type === 'touch';
  if (i >= 0) clickTile(i);
  lastPointerTouch = false;
}

function clickTile(i) {
  inspectorClosed = false;
  const x = i % battle.w, y = (i - x) / battle.w;
  if (battle.status === 'spawn') {
    if (spawnPlayer(battle, x, y)) { sfx.capture(); renderer.ring(x, y, '#7ff0c8', 12); toast('Landing site chosen. Click again to move it, or wait for touchdown.', 'good', 2500); }
    else { sfx.error(); toast('Land on open ground on the main continent, away from other civilizations.', 'bad', 2500); }
    return;
  }
  if (battle.status !== 'playing') return;
  let res;
  if (armed?.kind === 'build') res = playerBuild(battle, armed.id, i);
  else if (armed?.kind === 'weapon') {
    res = playerStrike(battle, armed.id, i);
    if (res.ok) { const b = document.querySelector(`.tool[data-id="${armed.id}"]`); b?.classList.remove('fired'); void b?.offsetWidth; b?.classList.add('fired'); }
  }
  else if (armed?.kind === 'ability') res = useAbility(battle, armed.id, i);
  else if (armed?.kind === 'ship') { res = playerBuildShip(battle, i); if (res.ok) toast('Battleship launched. Right-click the sea to move your fleet.', 'good', 2500); }
  else if (armed?.kind === 'dropship') { res = playerDropship(battle, i, ratio); if (res.ok) { toast(`Expedition of ${fmt(res.sent)} troops launched: arrives in ${Math.ceil(res.eta)} s.`, 'good', 2500); sfx.attack(); } }
  // Your own land: a mouse click pins its card; a tap never does (one info
  // source at a time on small screens: long-press, then Info, to pin).
  else if (battle.owner[i] === PLAYER) { inspectTile = lastPointerTouch ? -1 : inspectTile === i ? -1 : i; if (!lastPointerTouch) sfx.click(); return; }
  else {
    // The first automatic expedition asks first (it costs minerals and sails
    // off with troops); after that the cursor chip says what a click does.
    if (!campaign.settings.expeditionAsked && (battle.packed ? !borders(battle, PLAYER, battle.owner[i]) && canDropship(battle) : planRoute(battle, PLAYER, i)?.kind === 'sea')) {
      campaign.settings.expeditionAsked = true; persist();
      confirmBox(`You do not border them. Clicking sends an expedition of ${fmt(battle.factions[PLAYER].troops * ratio)} troops for ${DROPSHIP_COST} minerals. Send it?`, 'Send expedition', 'Cancel')
        .then(ok => { if (ok && battle && battle.status === 'playing') clickTile(i); });
      return;
    }
    res = playerAttack(battle, i, ratio);
    if (res.ok && res.expedition) toast(`Across the sea: expedition of ${fmt(res.sent)} troops launched, arrives in ${Math.ceil(res.eta)} s.`, 'good', 3000);
    if (res.ok && res.reinforce) toast(`Reinforcements sailing to your beachhead: they attack on arrival in ${Math.ceil(res.eta)} s.`, 'good', 3000);
    if (res.ok) {
      renderer.strikes.lock(x, y);
      const cap = capitalOf(battle, PLAYER);
      if (cap && !res.expedition) { const to = nearestBorder(i) || { x, y }; renderer.march(cap.x, cap.y, to.x, to.y, battle.factions[PLAYER].color, 9, battle.factions[PLAYER].species); }
    }
    if (res.ok) { sfx.attack(); renderer.pop(x, y, `-${fmt(res.sent)}`, '#ffe9a8'); if (res.aim) renderer.aim(res.aim.x0, res.aim.y0, res.aim.x1, res.aim.y1, '#fff2a8'); tip('ratio', 'Troops regrow fastest when your army is well below its cap. Big attacks are not wasted.'); }
  }
  if (res && !res.ok) { sfx.error(); toast(REASONS[res.reason] || 'You cannot do that.', 'bad', 2600); }
  else if (res && res.ok && armed && armed.kind !== 'dropship') armed = null;
  else if (res && res.ok && armed?.kind === 'dropship') armed = null;
}

// Where the player's border comes closest to tile i (walkers march there).
function nearestBorder(i) {
  const W = battle.w, x = i % W, y = Math.floor(i / W), o = battle.owner;
  let best = null, bd = Infinity;
  for (let j = 0; j < o.length; j++) {
    if (o[j] !== PLAYER) continue;
    const jx = j % W, d = (jx - x) ** 2 + (Math.floor(j / W) - y) ** 2;
    if (d < bd) { bd = d; best = { x: jx, y: Math.floor(j / W) }; }
  }
  return best;
}

// What the armed strike or ability would hit under the cursor.
function strikeAim() {
  if (!armed || hoverTile < 0 || battle.status !== 'playing') return null;
  const x = hoverTile % battle.w, y = Math.floor(hoverTile / battle.w), o = battle.owner[hoverTile];
  const ok = !!o && o !== PLAYER && !isAllied(battle, PLAYER, o);
  if (armed.kind === 'ability' && armed.id !== 'rally') return { x, y, r: (armed.id === 'emp' ? 10 : 7) * mapScale(battle), ok: armed.id === 'emp' || ok };
  if (armed.kind !== 'weapon') return null;
  const from = strikeSource(battle, PLAYER, armed.id, x, y), src = from.hive, spread = STRIKES[armed.id].spread;
  const aim = { x, y, r: spread ? spread * mapScale(battle) : strikeRadius(battle, armed.id), ok: ok && !!(src || from.orbital), from: src, flat: armed.id === 'raid' };
  if (src && armed.id === 'raid') { const s = { x0: src.x, y0: src.y, x1: x, y1: y, dist: Math.max(1, Math.hypot(x - src.x, y - src.y)) }; aim.points = Array.from({ length: STRIKES.raid.bombs }, (_, k) => bombPoint(battle, s, k)); }
  return aim;
}

function dragGhost() {
  if (!drag?.active || drag.tile < 0 || !drag.preview) return null;
  const p = drag.preview, x = p.upgrade ? p.x : drag.tile % battle.w, y = p.upgrade ? p.y : Math.floor(drag.tile / battle.w);
  const level = p.upgrade ? p.level : 1;
  return {
    type: drag.type, x, y, level, ok: p.ok, label: ghostLabel(p, drag.type),
    radius: drag.type === 'bastion' ? bastionRadius(battle, { level }) : drag.type === 'dome' ? domeRadius(battle, { level }) : 0,
  };
}

function setRatio(r) {
  ratio = Math.max(0.05, Math.min(1, r));
  $('#ratio').value = Math.round(ratio * 100);
}

function togglePause(force) {
  if (!battle) return;
  paused = force ?? !paused;
  $('#overlay-pause').classList.toggle('hidden', !paused);
  if (paused) saveBattle();
}

function centerOnCapital() {
  const cap = capitalOf(battle, PLAYER) || homeCapital(battle, PLAYER);
  if (cap) renderer.centerOn(cap.x, cap.y);
}

function openHelp() {
  const cfg = config(battle);
  paused = true;
  const names = THEMES[battle.theme].names;
  const sitesHere = [...new Set(battle.sites.map(s => s.type))];
  $('#help-title').textContent = cfg.skirmish ? 'Mission' : `Mission: ${cfg.name}`;
  const idx = PLANETS.findIndex(p => p.id === cfg.id);
  const assist = idx >= 0 ? assistLevel(campaign, cfg.id) : 0;
  const enemy = cfg.enemy ? `<b style="color:${cfg.enemy.color}">${esc(cfg.enemy.name)}</b>: ${esc(PROFILE_TEXT[cfg.enemy.profile] || '')}${cfg.nations ? ` Plus ${cfg.nations.count} independent nations.` : ''}` : '';
  $('#help-body').innerHTML = `
    <p class="lesson-tag">${idx >= 0 ? `World ${idx + 1}/5 · ${esc(cfg.lesson)} · difficulty ${cfg.difficulty}/5` : esc(cfg.tagline || '')}</p>
    <h4>Victory</h4><ul>${cfg.victory.conds.map(c => `<li>${esc(c.label)}</li>`).join('')}<li>Defeat: lose all your land.</li></ul>
    ${enemy ? `<h4>Enemy</h4><p>${enemy}</p>` : ''}
    ${assist ? `<p class="note">Adaptive assist ${assist}/3: after your earlier defeats, enemy commanders here react a little slower.</p>` : ''}
    <h4>Field notes</h4><ul>${cfg.briefing.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
    <h4>Controls</h4><ul>
      <li>Click a neighbour to attack: your whole shared border pushes forward with your attack force until those troops run out.</li>
      <li>Drag or ${panKeys()} to pan the map. Mouse wheel, pinch or ${keyLabel('KeyQ')} / ${keyLabel('KeyE')} to zoom smoothly. C glides to your capital. Right-click or ${keyLabel('KeyX')} cancels a tool.</li>
      <li>Zoomed out, buildings show as badges with their level; zoom in to see them up close.</li>
      <li>1–5, T and Y build, F missile, G saucer raid, V singularity, 6 expedition, 0 battleship, R research, 7–9 abilities, Space pause, L leaderboard, O objectives.</li>
      <li>On touch screens, a drag never attacks: only a clean tap does.</li>
      <li>Oceans separate the continents. Click land across the sea to send an expedition from your nearest coast (Starports make them faster). Cut-off land grows troops at half rate.</li></ul>
    <h4>Capitals</h4><ul>
      <li>Take a nation's capital after it has lost 40% of its land and it surrenders everything to you. Take it earlier and it loses a third of its army and moves its capital. Empires (you and the main enemy) survive losing theirs, but it hurts: 40% of troops and half the minerals lost at once, then slower growth, less income, a lower troop cap and one attack front fewer until the capital is retaken.</li>
      <li>After ${EXILE.disarray} s of disarray, a provisional capital is set up deep in the remaining land. You are defeated only when you lose all your land.</li></ul>
    <h4>Terrain (attack cost · defense)</h4><ul>${['plains', 'wild', 'highland', 'mountain', 'river', 'volcano', 'ruins'].map(k => { const t = TERRAIN.find(x => x.id === k); return `<li>${esc(names[k])}: ×${t.cost} · ×${t.defense}</li>`; }).join('')}</ul>
    <h4>Sites on this world</h4><ul>${sitesHere.map(t => `<li><b>${esc(SITE_TYPES[t].label)}</b>: ${esc(SITE_TYPES[t].desc)}</li>`).join('')}</ul>`;
  $('#overlay-help').classList.remove('hidden');
}

// ---------- Settings ----------

function openSettings() {
  const s = campaign ? campaign.settings : newCampaign().settings;
  $('#set-sound').checked = s.sound; $('#set-tips').checked = s.tips; $('#set-labels').checked = s.labels;
  $('#set-simple').checked = s.simple; $('#set-motion').checked = s.motion; $('#set-color').value = s.playerColor;
  for (const k of ['master', 'music', 'sfx']) $(`#set-vol-${k}`).value = Math.round(s.volume[k] * 100);
  if (battle) paused = true;
  $('#overlay-settings').classList.remove('hidden');
}

function closeSettings() {
  if (!campaign) { campaign = newCampaign(); }
  const s = campaign.settings;
  s.sound = $('#set-sound').checked; s.tips = $('#set-tips').checked; s.labels = $('#set-labels').checked;
  s.simple = $('#set-simple').checked; s.motion = $('#set-motion').checked; s.playerColor = $('#set-color').value;
  for (const k of ['master', 'music', 'sfx']) s.volume[k] = Number($(`#set-vol-${k}`).value) / 100;
  setSound(s.sound);
  setVolumes(s.volume);
  persist();
  if (battle) {
    renderer.setSimple(s.simple);
    const col = playerLoadout(campaign).color;
    if (battle.factions[PLAYER].color !== col) { battle.factions[PLAYER].color = col; renderer.colors.clear(); renderer.attach(battle, s.simple); resize(); }
    paused = !$('#overlay-pause').classList.contains('hidden');
  }
  $('#overlay-settings').classList.add('hidden');
}

// ---------- Main loop ----------

// Dock panels around the measured top bar and toolbar so nothing overlaps,
// and tell the camera which strips of the window the HUD covers.
function layoutHud() {
  const scr = $('#screen-battle');
  const H = window.innerHeight;
  const top = Math.round($('#empire').getBoundingClientRect().bottom + 6);
  const right = Math.round($('.hud-status').getBoundingClientRect().bottom + 6);
  scr.style.setProperty('--right-top', `${Math.max(top, right)}px`);
  const bar = $('#toolbar');
  const bottom = bar.classList.contains('hidden') ? 8 : Math.round(H - $('.dock').getBoundingClientRect().top + 6);
  scr.style.setProperty('--hud-top', `${top}px`);
  scr.style.setProperty('--hud-bottom', `${bottom}px`);
  // On narrow screens the battle chip and panel sit below the training card.
  const tut = $('#tutorial');
  scr.classList.toggle('training', !tut.classList.contains('hidden'));
  const tutBottom = tut.classList.contains('hidden') ? top : Math.round(tut.getBoundingClientRect().bottom + 6);
  scr.style.setProperty('--below-tut', `${tutBottom}px`);
  const emp = $('#empire');
  const empRect = emp.getBoundingClientRect();
  void empRect; // the empire row now lives in the top bar
  scr.style.setProperty('--board-max', `${Math.max(120, H - bottom - top - 8)}px`);
  // The pinned inspector sits under the battle panel.
  const bat = $('#battles');
  void bat;
  scr.style.setProperty('--insp-top', `${Math.max(top, right)}px`);
  const insp = $('#inspector');
  const inspBottom = insp.classList.contains('hidden') ? top : insp.getBoundingClientRect().bottom + 6;
  scr.style.setProperty('--toast-max', `${Math.max(60, H - bottom - inspBottom)}px`);
  return { top, bottom, left: 0, right: 0 };
}

let lastPointerTouch = false;

// Fit the canvas to the window. Guards for phones: never size it to zero
// (retry next frame until layout is ready), and keep the backing store under
// about 4 million pixels so iOS Safari never refuses to draw it.
let resizeRetry = 0;
function resize() {
  if (!battle) return;
  const c = $('#canvas');
  const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
  if (!w || !h) { if (resizeRetry++ < 60) requestAnimationFrame(resize); return; }
  resizeRetry = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h)));
  renderer.resize(w, h, Math.max(1, dpr), layoutHud());
}

function syncGameplay() {
  const playing = !!battle && (battle.status === 'playing' || battle.status === 'spawn') && !paused && !adPlaying && !document.hidden;
  if (playing) gameplayStart(); else gameplayStop();
}

function frame(ts) {
  requestAnimationFrame(frame);
  syncGameplay();
  const dt = Math.min(0.25, (ts - (lastFrame || ts)) / 1000);
  lastFrame = ts;
  if (!battle) return;
  dragAutoPan(dt);
  if (drag?.active) updateDrag();
  if (!paused && !adPlaying && (battle.status === 'playing' || battle.status === 'spawn')) {
    accumulator += dt * speed;
    while (accumulator >= TICK) { step(battle, TICK); accumulator -= TICK; }
  }
  processNotices();
  // Soft ticks while your border advances.
  if (battle.stats.conquered > lastConquered && battle.attacks.some(a => a.attacker === PLAYER)) sfx.tick();
  lastConquered = battle.stats.conquered;
  if (battle.status === 'won' || battle.status === 'lost') {
    if (!endTimer) { endTimer = ts; sfx[battle.status === 'won' ? 'victory' : 'defeat'](); toast(battle.status === 'won' ? '<b>PLANET CONQUERED</b>' : '<b>YOUR CIVILIZATION HAS FALLEN</b>', battle.status === 'won' ? 'good' : 'bad', 2000); }
    if (battle.status === 'won' && Math.random() < 0.3) { const cap = battle.sites.find(s => s.id === 'enemy-capital'); if (cap) renderer.burst(cap.x + (Math.random() - 0.5) * 30, cap.y + (Math.random() - 0.5) * 20, ['#ffd25e', '#7ff0c8', '#ff6ad2'][Math.floor(Math.random() * 3)], 6); }
    if (ts - endTimer > 1800) { campaign.saves[slotOf(battle.configId)] = null; endBattle(); return; }
  }
  const s = campaign.settings;
  let spawnHover = null;
  if (battle.status === 'spawn' && hoverTile >= 0) { const x = hoverTile % battle.w, y = (hoverTile - x) / battle.w; spawnHover = { x, y, ok: canSpawnAt(battle, x, y) }; }
  const cur = currentObjective(battle);
  renderer.render({
    now: ts, dt, reducedMotion: s.motion, labels: s.labels, spawnHover,
    hoverOwner: hoverTile >= 0 ? battle.owner[hoverTile] : 0,
    hoverTile,
    goal: goalTarget(),
    inspectOwner: inspectTile >= 0 ? battle.owner[inspectTile] : 0,
    highlights: new Set(cur?.highlight ? [cur.highlight] : []),
    intents,
    route: (updateCursorChip(), drag?.active ? null : (updateRoutePreview(), routePath)),
    ghost: dragGhost(),
    aimStrike: strikeAim(), speed: paused || adPlaying ? 0 : speed,
    pointer: battle.status === 'playing' && !renderer.holdOwner && tutorialStep(battle) ? tutPointer : null,
  });
  updateHud();
  if (ts - lastSave > 5000) saveBattle();
}

// ---------- Wiring ----------

async function init() {
  const art = loadArt();
  await initPlatform();
  await art;
  loadingStart();
  storage = platformStorage();
  campaign = loadCampaign(storage) || null;
  // Battles saved before the packed worlds play by the old rules: drop them.
  if (campaign) for (const k of ['campaign', 'skirmish']) if (campaign.saves[k] && !campaign.saves[k].packed) campaign.saves[k] = null;
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (campaign && prefersReduced && !campaign.settings.motion) campaign.settings.motion = true;
  // Testing off the portal: ?coins=500 adds coins once per visit.
  const gift = platformActive() ? 0 : Math.min(5000, Number(new window.URLSearchParams(window.location.search).get('coins')) || 0);
  if (gift) { campaign = campaign || newCampaign(); campaign.cores += gift; }
  setSound(campaign ? campaign.settings.sound : true);
  if (campaign) setVolumes(campaign.settings.volume);
  onAudioSettings(setPortalMute);
  loadLayout(); // key hints in the player's own layout (ZQSD on AZERTY)
  // Browsers only start audio after a gesture: the first click or key does it.
  const unlock = () => { unlockAudio(); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  // Volume sliders apply as you drag them.
  for (const k of ['master', 'music', 'sfx']) $(`#set-vol-${k}`).addEventListener('input', e => setVolumes({ [k]: Number(e.target.value) / 100 }));
  setAdHandlers({
    pause: () => { adPlaying = true; setAdMute(true); },
    resume: () => { adPlaying = false; setAdMute(false); lastFrame = 0; },
  });
  renderer = new MapRenderer($('#canvas'));
  window.addEventListener('resize', () => { if (battle && window.innerWidth !== toolbarWidth) { buildToolbar(); updateHud(true); } });
  renderer.onImpact = small => (small ? sfx.thud() : sfx.crash());
  // Gunfire on the fronts you can see: at most 4 cracks a second.
  const skirmishOk = rateLimiter(4);
  renderer.onSkirmish = () => { if (skirmishOk(performance.now())) sfx.skirmish(); };
  applyIcons();
  initTooltips();
  initBattlePanel();
  $('#player-name').addEventListener('change', e => {
    if (!campaign) campaign = newCampaign();
    campaign.settings.name = cleanName(e.target.value);
    e.target.value = campaign.settings.name;
    persist();
  });

  document.querySelectorAll('[data-nav]').forEach(b => { b.onclick = () => { sfx.click(); show(b.dataset.nav); }; });
  document.querySelectorAll('[data-open="settings"]').forEach(b => { b.onclick = openSettings; });
  $('#btn-settings-close').onclick = closeSettings;
  $('#btn-play').onclick = () => {
    const t = playTarget(campaign);
    if (!campaign) { campaign = newCampaign(); persist(); }
    if (t.kind === 'resume') resumeBattle();
    else if (t.kind === 'tutorial') startTutorial(t.lesson);
    else launch({ configId: t.id });
  };
  $('#btn-resume-title').onclick = () => { sfx.click(); resumeBattle(); };
  $('#btn-reinforce').onclick = watchReinforce;
  $('#btn-continue').onclick = () => { if (!campaign) { campaign = newCampaign(); persist(); } sfx.click(); show('campaign'); };
  $('#btn-bazaar').onclick = () => { if (!campaign) { campaign = newCampaign(); persist(); } sfx.click(); $('#screen-upgrades [data-nav]').dataset.nav = 'title'; $('#screen-upgrades [data-nav]').textContent = '< Menu'; show('upgrades'); };
  $('#btn-bazaar-close').onclick = () => { $('#overlay-bazaar').classList.add('hidden'); resumeUnlessPaused(); };
  $('#btn-tutorial').onclick = () => show('tutorial');
  $('#btn-skirmish').onclick = () => { if (!campaign) { campaign = newCampaign(); persist(); } show('skirmish'); };
  $('#btn-skirmish-reroll').onclick = () => { skirmishSeed = 1 + Math.floor(Math.random() * 99999); $('#skirmish-seed').value = skirmishSeed; };
  $('#btn-new').onclick = async () => {
    if (!(await confirmBox('Start a new game? Your campaign progress, upgrades, coins and any saved battle will be lost.'))) return;
    const settings = campaign?.settings;
    campaign = newCampaign();
    if (settings) campaign.settings = settings; // keep sound, colour and accessibility choices
    persist();
    launch({ configId: PLANETS[0].id });
  };
  $('#btn-resume-campaign').onclick = () => resumeBattle(campaign.saves.campaign);
  $('#btn-upgrades').onclick = () => { $('#screen-upgrades [data-nav]').dataset.nav = 'campaign'; $('#screen-upgrades [data-nav]').textContent = '< Campaign'; show('upgrades'); };
  // One difficulty setting, offered on both the campaign and skirmish screens.
  for (const id of ['#sel-difficulty', '#skirmish-difficulty']) $(id).onchange = e => { campaign.settings.difficulty = e.target.value; persist(); };
  $('#btn-reset').onclick = async () => { if (await confirmBox('Reset the whole campaign? Every conquered world, upgrade and Stellar Core is lost. This cannot be undone.', 'Reset everything', 'Keep my campaign')) { campaign = newCampaign(); persist(); renderCampaign(); } };
  $('#btn-pause').onclick = () => togglePause();
  $('#btn-resume-battle').onclick = () => togglePause(false);
  $('#btn-restart').onclick = async () => {
    if (await confirmBox('Restart this world? Current battle progress will be lost.')) {
      const ref = { configId: battle.configId, theme: battle.theme, worldSeed: battle.seed, mode: battle.mode, map: battle.map };
      campaign.saves[slotOf(ref.configId)] = null;
      startBattle(ref);
    }
  };
  $('#btn-quit').onclick = () => { saveBattle(); const id = battle?.configId; battle = null; show(id === 'skirmish' ? 'title' : id === 'tutorial' ? 'tutorial' : 'campaign'); };
  $('#btn-help').onclick = openHelp;
  // Closing an overlay resumes the game, unless the pause menu is still open.
  const resumeUnlessPaused = () => { paused = !$('#overlay-pause').classList.contains('hidden'); };
  $('#btn-help-close').onclick = () => { $('#overlay-help').classList.add('hidden'); resumeUnlessPaused(); };
  $('#btn-research-close').onclick = () => { $('#overlay-research').classList.add('hidden'); resumeUnlessPaused(); };
  $('#speeds').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    // On a small screen only the current speed shows: tapping it cycles.
    const v = Number(b.dataset.speed);
    speed = v === speed ? (v % 3) + 1 : v;
    document.querySelectorAll('#speeds button').forEach(x => x.classList.toggle('on', Number(x.dataset.speed) === speed));
    sfx.click();
  };
  $('#btn-sound').onclick = () => { campaign.settings.sound = !campaign.settings.sound; setSound(campaign.settings.sound); $('#btn-sound img').src = iconURL(campaign.settings.sound ? 'sound' : 'mute', 3); persist(); };
  $('#btn-board').onclick = () => { $('#board').classList.toggle('hidden'); updateBoard(); };
  $('#obj-toggle').onclick = () => $('#objectives').classList.toggle('hidden');
  $('#empire-toggle').onclick = () => { $('#empire').classList.toggle('collapsed'); $('#empire-toggle').textContent = $('#empire').classList.contains('collapsed') ? '>' : '<'; resize(); };
  $('#ratio').oninput = e => setRatio(Number(e.target.value) / 100);
  if (campaign && !campaign.settings.sound) $('#btn-sound img').src = iconURL('mute', 3);

  bindDrag();
  const c = $('#canvas');
  c.addEventListener('pointerdown', onDown);
  c.addEventListener('pointermove', onMove);
  c.addEventListener('pointerup', onUp);
  c.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); gesture = null; });
  c.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hoverTile = -1; if (tipSource === 'map') hideTooltip(); } });
  c.addEventListener('contextmenu', e => e.preventDefault());
  // Each wheel tick zooms by a small percentage (trackpads give fine steps).
  c.addEventListener('wheel', e => {
    e.preventDefault();
    const p = canvasXY(e);
    const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    renderer.zoomByFactor(Math.pow(1.0015, -Math.max(-300, Math.min(300, dy))), p.x, p.y);
  }, { passive: false });

  window.addEventListener('keydown', e => { if (blockBrowserKey(e, document.fullscreenElement)) e.preventDefault(); }, true);
  // Keep the embedding page from scrolling on game keys.
  window.addEventListener('keydown', e => {
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault();
  });
  // Keys by position where it matters (see keys.js): AZERTY players get
  // ZQSD; Escape is never used, so it only leaves fullscreen.
  window.addEventListener('keydown', e => {
    if (!battle || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const act = keyAction(e);
    if (!act) return;
    switch (act.action) {
      case 'digit': {
        const b = Object.entries(BUILDINGS).find(([, v]) => v.key === act.digit);
        const a = Object.entries(ABILITIES).find(([, v]) => v.key === act.digit);
        if (b) activateTool('build', b[0]);
        else if (a) activateTool('ability', a[0]);
        else if (act.digit === '6') activateTool('dropship', 'dropship');
        else if (act.digit === '0') activateTool('ship', 'ship');
        break;
      }
      case 'research': activateTool('research', 'research'); break;
      case 'bazaar': if (!config(battle).tutorialWorld) openBazaar(); break;
      case 'tool': if (worldHasTool(act.id) && (!STRIKES[act.id]?.shop || battle.factions[PLAYER].arsenal?.includes(act.id))) activateTool(BUILDINGS[act.id] ? 'build' : 'weapon', act.id); break;
      case 'pause': togglePause(); break;
      case 'cancel': if (drag?.active) dragEndedAt = performance.now(); drag = null; armed = null; inspectTile = -1; closeRadial(); break;
      case 'board': $('#btn-board').click(); break;
      case 'objectives': $('#objectives').classList.toggle('hidden'); break;
      case 'capital': centerOnCapital(); break;
      case 'zoomIn': renderer.zoomBy(1); break;
      case 'zoomOut': renderer.zoomBy(-1); break;
      case 'panUp': renderer.panBy(0, 60); break;
      case 'panDown': renderer.panBy(0, -60); break;
      case 'panLeft': renderer.panBy(60, 0); break;
      case 'panRight': renderer.panBy(-60, 0); break;
      case 'ratioDown': setRatio(ratio - 0.05); break;
      case 'ratioUp': setRatio(ratio + 0.05); break;
      default:
    }
  });
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  window.visualViewport?.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { setHidden(document.hidden); if (document.hidden) saveBattle(); });
  window.addEventListener('pagehide', saveBattle);

  // The very first launch skips every menu: you crash-land on the first world,
  // crowded with rivals, and its three-step training starts at once.
  if (!campaign) { campaign = newCampaign(); persist(); startBattle({ configId: PLANETS[0].id, land: true }); } else show('title');
  // The menu appears only once its fonts have loaded, so no button moves
  // under the pointer after it shows (at most a short wait).
  Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1500))]).then(() => $('#screen-title').classList.add('ready'));
  requestAnimationFrame(frame);
  loadingStop();
  const boot = $('#boot');
  boot.classList.add('done');
  setTimeout(() => boot.remove(), 400);
}

// Hook for automated browser tests.
window.__planetConquest = {
  battle: () => battle,
  campaign: () => campaign,
  renderer: () => renderer,
  tileToCss: (x, y) => renderer.tileToCss(x, y),
  pointer: () => tutPointer,
  tipSource: () => (tipSource === 'map' ? 'map' : tipSource ? tipSource.id || tipSource.className : null),
  advance: seconds => { for (let k = 0; k < seconds / TICK && battle?.status === 'playing'; k++) step(battle, TICK); },
  drag: () => drag && { active: drag.active, tile: drag.tile, type: drag.type },
};

init();
