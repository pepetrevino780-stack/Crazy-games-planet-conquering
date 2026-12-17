// npm run validate — zod schemas + cross-references + banned words for everything in data/ (SPEC §21).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { z } from 'zod';
import {
  BANNED_PORTAL,
  CardFile,
  Chapters,
  City,
  Economy,
  Endings,
  LABEL_LIMIT,
  Npcs,
  RESULT_LIMIT,
  Office,
  Retention,
  Strings,
  TEXT_LIMIT,
} from '../src/content/schemas';
import { rawData } from '../src/content/raw';
import type { Card, Condition, Effect } from '../src/content/types';
import { EX_CREW } from '../src/sim/storylets/effects';

const DATA = join(import.meta.dirname, '..', 'data');
const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);

function readJson(rel: string): unknown {
  return JSON.parse(readFileSync(join(DATA, rel), 'utf8'));
}

function check<T>(rel: string, schema: z.ZodType<T>): void {
  const r = schema.safeParse(readJson(rel));
  if (!r.success)
    for (const i of r.error.issues.slice(0, 12)) err(`${rel}: ${i.path.join('.')} ${i.message}`);
}

// ---------- 1. schemas ----------
check('economy.json', Economy);
check('npcs.json', Npcs);
check('city.json', City);
check('chapters.json', Chapters);
check('endings.json', Endings);
check('retention.json', Retention);
check('office.json', Office);
check('strings/en.json', Strings);
check('strings/es.json', Strings);
const cardFiles = readdirSync(join(DATA, 'cards')).filter((f) => f.endsWith('.json'));
for (const f of cardFiles) check(`cards/${f}`, CardFile);

// ---------- 2. cross-references ----------
const raw = rawData();
const ids = {
  npc: new Set(raw.npcs.npcs.map((n) => n.id)),
  generated: new Set(Object.keys(raw.npcs.generated)),
  rival: new Set(raw.factions.rivals.map((r) => r.id)),
  faction: new Set(
    raw.factions.factions.map((f) => f.id as string).concat(raw.factions.rivals.map((r) => r.factionId)),
  ),
  business: new Set(raw.economy.businesses.map((b) => b.id)),
  place: new Set(raw.city.places.map((p) => p.id)),
  origin: new Set(raw.origins.origins.map((o) => o.id)),
  item: new Set([...raw.lifestyle.officeItems.map((i) => i.id), ...raw.lifestyle.luxury.map((l) => l.id)]),
  pet: new Set(raw.lifestyle.pets.map((p) => p.id)),
  tattoo: new Set(raw.lifestyle.appearance.storyTattoos),
  scar: new Set(raw.lifestyle.appearance.scars),
  ending: new Set(raw.endings.endings.map((e) => e.id)),
  role: new Set(raw.crew.roles.map((r) => r.id)),
  unlock: new Set([
    ...raw.economy.businesses.map((b) => b.id),
    ...Object.keys(raw.lifestyle.appearance.outfitParts),
    ...Object.keys(raw.lifestyle.appearance.accessories),
    ...raw.lifestyle.luxury.flatMap((l) => l.unlocks ?? []),
  ]),
};
const STATS = new Set([
  'cash',
  'income',
  'lifetime',
  'respect',
  'greed',
  'anxiety',
  'fear',
  'soldiers',
  'day',
  'crewSize',
  'blocks',
  'rank',
  'officeStage',
]);
const ADD_KEYS = new Set([
  'cash',
  'respect',
  'greed',
  'anxiety',
  'fear',
  'soldiers',
  'suspicion.cops',
  'suspicion.vice',
  'suspicion.da',
  'suspicion.feds',
]);

const cards: { card: Card; file: string }[] = [];
for (const f of cardFiles) {
  const data = readJson(`cards/${f}`) as { cards?: Card[] };
  for (const card of data.cards ?? []) cards.push({ card, file: f });
}
const cardIds = new Set<string>();
for (const { card, file } of cards) {
  if (cardIds.has(card.id)) err(`${file}: duplicate card id ${card.id}`);
  cardIds.add(card.id);
}

function ref(kind: keyof typeof ids, id: string, where: string): void {
  if (!ids[kind].has(id)) err(`${where}: unknown ${kind} "${id}"`);
}

function walkCondition(c: Condition | undefined, where: string): void {
  if (!c) return;
  const o = c as Record<string, unknown>;
  if ('all' in o || 'any' in o)
    return ((o.all ?? o.any) as Condition[]).forEach((x) => walkCondition(x, where));
  if ('not' in o) return walkCondition(o.not as Condition, where);
  if ('rival' in o) return ref('rival', o.rival as string, where);
  if ('npc' in o) return ref('npc', o.npc as string, where);
  if ('owns' in o) return ref('business', o.owns as string, where);
  if ('faction' in o) return (o.faction as string[]).forEach((f) => ref('faction', f, where));
  if ('origin' in o) return (o.origin as string[]).forEach((f) => ref('origin', f, where));
  if ('hasItem' in o) return ref('item', o.hasItem as string, where);
  if ('hasPet' in o) return ref('pet', o.hasPet as string, where);
  if ('stat' in o && (o.stat as string).startsWith('crew.'))
    return ref('role', (o.stat as string).slice(5), where);
  if ('stat' in o && !(o.stat as string).startsWith('suspicion.') && !STATS.has(o.stat as string))
    err(`${where}: unknown stat "${o.stat}"`);
}

const beatsSet = new Set<number>();
function walkEffects(list: readonly Effect[] | undefined, where: string): void {
  for (const e of list ?? []) {
    const o = e as Record<string, unknown>;
    if ('chance' in o) {
      walkEffects(o.then as Effect[], where);
      walkEffects(o.else as Effect[] | undefined, where);
      continue;
    }
    if ('add' in o && typeof o.add === 'object')
      for (const k of Object.keys(o.add as object))
        if (!ADD_KEYS.has(k)) err(`${where}: unknown add key "${k}"`);
    if ('rival' in o && 'add' in o && typeof o.add !== 'number')
      err(`${where}: rival effect "add" must be a number`);
    if ('npc' in o) {
      // "exCrew" is the ex-member a Let go follow-up is about: only their own visit knows who that is.
      if (o.npc !== EX_CREW) ref('npc', o.npc as string, where);
      else if (!exCrewCard) err(`${where}: npc "${EX_CREW}" outside a speaker "${EX_CREW}" card`);
      if ('rejoin' in o && o.npc !== EX_CREW) err(`${where}: rejoin is for npc "${EX_CREW}" only`);
    }
    if ('rival' in o) ref('rival', o.rival as string, where);
    if ('business' in o) ref('business', o.business as string, where);
    if ('unlock' in o) ref('unlock', o.unlock as string, where);
    if ('followUp' in o) {
      const id = (o.followUp as { card: string }).card;
      if (!cardIds.has(id)) err(`${where}: followUp to unknown card "${id}"`);
    }
    if ('setFaction' in o) ref('faction', o.setFaction as string, where);
    if ('unlockTattoo' in o) ref('tattoo', o.unlockTattoo as string, where);
    if ('addScar' in o) ref('scar', o.addScar as string, where);
    if ('ending' in o) ref('ending', o.ending as string, where);
    if ('beat' in o) beatsSet.add(o.beat as number);
    if ('news' in o) textChecks(o.news as { en: string; es?: string }, `${where} news`, 80, true);
  }
}

let portalCard = true;
let exCrewCard = false;
function textChecks(
  t: { en: string; es?: string } | undefined,
  where: string,
  limit: number,
  portal = portalCard,
): void {
  if (!t) return;
  if (t.en.length > limit) warn(`${where}: en text is ${t.en.length} chars (limit ${limit})`);
  if (!t.es) warn(`${where}: missing es`);
  if (portal) {
    for (const w of BANNED_PORTAL) {
      const re = new RegExp(`\\b${w}`, 'i');
      if (re.test(t.en) || (t.es && re.test(t.es))) err(`${where}: banned word "${w}" in portal12 text`);
    }
  }
}

for (const { card, file } of cards) {
  const where = `${file}:${card.id}`;
  portalCard = card.profiles.includes('portal12');
  exCrewCard = card.speaker === EX_CREW;
  if (card.speaker.startsWith('generic:')) ref('generated', card.speaker.slice(8), where);
  else if (!exCrewCard) ref('npc', card.speaker, where);
  if (exCrewCard && card.pool !== 'letgo') err(`${where}: speaker "${EX_CREW}" only in the letgo pool`);
  if (card.place) ref('place', card.place, where);
  if (card.pool === 'place' && !card.place) warn(`${where}: place pool card without a place`);
  walkCondition(card.when, where);
  textChecks(card.text, where, TEXT_LIMIT);
  if (/\{name\}/.test(card.text.en) && !card.speaker.startsWith('generic:') && !exCrewCard)
    warn(`${where}: {name} with a named speaker`);
  card.options.forEach((o, i) => {
    const w = `${where} option ${i + 1}`;
    const seen = o.effects.map((e) => JSON.stringify(e));
    if (new Set(seen).size !== seen.length) err(`${w}: duplicate effect`);
    if (o.effects.filter((e) => 'beat' in (e as object)).length > 1) err(`${w}: sets the beat twice`);
    walkCondition(o.requires, w);
    walkCondition(o.visibleWhen, w);
    walkEffects(o.effects, w);
    textChecks(o.label, w, LABEL_LIMIT);
    textChecks(o.result, w, RESULT_LIMIT);
  });
  walkEffects(card.onIgnore, `${where} onIgnore`);
  if (card.priority > 0 && card.options.every((o) => o.requires))
    err(`${where}: story card where every option has a requirement`);
}

{
  // "Call in a favor" is hidden on these: a typo would silently offer it on notes or crises.
  const F = raw.economy.rewarded.favor;
  const pools = new Set(cards.map((c) => c.card.pool));
  const kinds = new Set<string>(cards.map((c) => c.card.kind));
  for (const p of F.hiddenOnPools)
    if (!pools.has(p)) err(`economy.json: favor.hiddenOnPools "${p}" is no card pool`);
  for (const p of raw.office.idles.threatPools)
    if (!pools.has(p)) err(`office.json: idles.threatPools "${p}" is no card pool`);
  for (const k of F.hiddenOnKinds)
    if (!kinds.has(k)) err(`economy.json: favor.hiddenOnKinds "${k}" is no card kind`);
}
{
  // Let go follow-ups (0.4.3): every scheduled card exists and sits in the letgo pool, which nothing else draws
  // from, so a letgo card nobody schedules would never be seen.
  const U = raw.crew.letGo.followUps;
  const scheduled = [...U.afterTalk, U.onReturn];
  for (const f of scheduled) {
    const c = raw.cards.find((x) => x.id === f.card);
    if (!c) err(`crew.json: letGo.followUps names unknown card ${f.card}`);
    else if (c.pool !== 'letgo') err(`crew.json: letGo.followUps card ${f.card} must be in the letgo pool`);
    if (f.inDays < 0 || f.windowDays < 0) err(`crew.json: letGo.followUps ${f.card} has negative days`);
  }
  for (const { card } of cards)
    if (card.pool === 'letgo' && !scheduled.some((f) => f.card === card.id))
      err(`${card.id}: letgo card that letGo.followUps never schedules`);
  if (!ids.role.has(U.rejoinFallbackRole)) err(`crew.json: letGo.followUps.rejoinFallbackRole is no role`);
}
{
  const R = raw.retention;
  if (R.favor.nextVisitMinSec > R.favor.nextVisitMaxSec)
    err('retention.json: favor.nextVisitMinSec > nextVisitMaxSec');
  if (R.tipoff.warnAt >= raw.agencies.thresholds.raid)
    err(
      `retention.json: tipoff.warnAt ${R.tipoff.warnAt} must sit below the raid line ${raw.agencies.thresholds.raid}`,
    );
  // An extra ×2 milestone must come after the shared ones, or it would double up an existing step.
  const top = Math.max(...raw.economy.upgrade.thresholds);
  for (const b of raw.economy.businesses)
    for (const n of b.extraUpgradeAt ?? [])
      if (n <= top)
        err(`economy.json: ${b.id}.extraUpgradeAt ${n} must be above the shared thresholds (${top})`);
}
{
  // Hustle tiers: ordered by cost, flat steps before % steps, and every tier has a desk spot inside the office.
  const ups = raw.economy.click.upgrades;
  ups.forEach((u, i) => {
    if (i > 0 && u.cost <= ups[i - 1].cost)
      err(`economy.json: click.upgrades ${u.id} must cost more than ${ups[i - 1].id}`);
    if (!!u.effect.flat === !!u.effect.pct)
      err(`economy.json: click.upgrades ${u.id} needs exactly one of flat or pct`);
    if (i > 0 && u.effect.flat && ups[i - 1].effect.pct)
      err(`economy.json: click.upgrades ${u.id} is flat after a % tier`);
    const box = raw.office.hustleItems[u.id];
    if (!box) err(`office.json: hustleItems has no spot for click upgrade ${u.id}`);
    else if (box.x + box.w > 384 || box.y + box.h > 280)
      err(`office.json: hustleItems.${u.id} leaves the office art`);
  });
  for (const id of Object.keys(raw.office.hustleItems))
    if (!ups.some((u) => u.id === id)) err(`office.json: hustleItems.${id} is no click upgrade`);
}
{
  // Office condition (0.4.0 §9): 3-4 projects a stage, rising costs, every overlay placed, ids that exist, and the
  // rank cards asking for the same stage as the rank gates.
  const C = raw.office.condition;
  const items = new Set(raw.lifestyle.officeItems.map((i) => i.id));
  const pets = new Set(raw.lifestyle.pets.map((p) => p.id));
  const ids = new Set<string>();
  for (let st = 0; st < C.maxStage; st++) {
    const ps = C.projects.filter((p) => p.stage === st);
    if (ps.length < 3 || ps.length > 4) err(`office.json: stage ${st} has ${ps.length} projects (3-4)`);
  }
  if (C.stages.length !== C.maxStage + 1)
    err(`office.json: ${C.stages.length} stage names for stages 0-${C.maxStage}`);
  let last = 0;
  for (const p of C.projects) {
    if (ids.has(p.id)) err(`office.json: project ${p.id} twice`);
    ids.add(p.id);
    const kinds = [p.defect, p.upgrade, p.item].filter(Boolean).length;
    if (kinds !== 1) err(`office.json: project ${p.id} needs exactly one of defect, upgrade or item`);
    const art = p.defect ?? p.upgrade;
    if (art && !C.art[art]) err(`office.json: no art box for ${art}`);
    if (p.item && !items.has(p.item)) err(`office.json: project ${p.id} names unknown office item ${p.item}`);
    if (!p.item) {
      if (p.cost < last) err(`office.json: project ${p.id} is cheaper than the one before (costs escalate)`);
      last = p.cost;
    }
    if (p.stage >= C.maxStage) err(`office.json: project ${p.id} is past the last stage`);
  }
  for (const [id, box] of Object.entries(C.art))
    if (box.x + box.w > 384 || box.y + box.h > 280) err(`office.json: art.${id} leaves the office art`);
  for (const o of Object.keys(C.startByOrigin))
    if (!raw.origins.origins.some((x) => x.id === o))
      err(`office.json: startByOrigin names unknown origin ${o}`);
  for (const o of raw.origins.origins)
    if (C.startByOrigin[o.id] === undefined) err(`office.json: no start stage for origin ${o.id}`);
  for (const [o, item] of Object.entries(C.inherited))
    if (!items.has(item)) err(`office.json: inherited ${o} names unknown item ${item}`);
  for (const [o, list] of Object.entries(C.originDecor))
    for (const d of list) if (!C.art[d.id]) err(`office.json: originDecor ${o} ${d.id} has no art box`);
  for (const id of Object.keys(C.requires.items))
    if (!items.has(id)) err(`office.json: requires unknown item ${id}`);
  for (const id of Object.keys(C.requires.pets))
    if (!pets.has(id)) err(`office.json: requires unknown pet ${id}`);
  for (const g of raw.factions.rankGates) {
    if (g.officeStage === undefined) continue;
    const want = { stat: 'officeStage', gte: g.officeStage };
    const card = g.storyCard ? raw.cards.find((c) => c.id === g.storyCard) : undefined;
    const has = card && JSON.stringify(card.when).includes(JSON.stringify(want));
    if (!has)
      err(`factions.json: rank ${g.rank} needs office stage ${g.officeStage}; its card must check it too`);
  }
}
{
  // Muscle grades and squads (0.4.0 §11): three grades climbing in strength, odds that sum to 1 and stay valid at
  // every rank, heavy-hitter traits that exist and never come up on other hires, a squad limit for every rank.
  const M = raw.crew.muscle;
  const ids = M.grades.map((g) => g.id).join(',');
  if (ids !== 'regular,tough,heavy')
    err(`crew.json: muscle.grades must be regular, tough, heavy (got ${ids})`);
  M.grades.forEach((g, i) => {
    if (i > 0 && g.mult <= M.grades[i - 1].mult)
      err(`crew.json: muscle grade ${g.id} must hit harder than the one before`);
  });
  for (const [k, odds] of Object.entries(M.odds)) {
    const sum = odds.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 1) > 1e-9) err(`crew.json: muscle.odds.${k} sums to ${sum}, not 1`);
    const top = odds[1] + odds[2] + (M.rankShift.tough + M.rankShift.heavy) * 4;
    if (top > 1) err(`crew.json: muscle.odds.${k} plus rankShift passes 100% by rank 4`);
  }
  if (M.odds.topDollar[0] >= M.odds.regular[0])
    err('crew.json: a top-dollar hire must have better odds than a regular one');
  const traitIds = new Map(raw.crew.traits.map((tr) => [tr.id, tr]));
  for (const id of M.heavyTraits) {
    const tr = traitIds.get(id);
    if (!tr) err(`crew.json: muscle.heavyTraits names unknown trait ${id}`);
    else if (!tr.heavyOnly) err(`crew.json: heavy-hitter trait ${id} must be heavyOnly`);
  }
  for (let r = 0; r <= 4; r++)
    if (!Object.keys(M.squad.maxByRank).some((k) => Number(k) <= r))
      err(`crew.json: muscle.squad.maxByRank has no limit for rank ${r}`);
  for (const lang of ['en', 'es'] as const) {
    if (!M.squad.name[lang]?.includes('{name}')) err(`crew.json: muscle.squad.name.${lang} needs {name}`);
    for (const p of ['{name}', '{block}'])
      if (!M.hurtHeadline[lang]?.includes(p)) err(`crew.json: muscle.hurtHeadline.${lang} needs ${p}`);
  }
}
{
  // Pet and bodyguard idles: every sprite exists, every rect and point stays inside it, breathing splits it.
  const manifest = JSON.parse(readFileSync(join(DATA, '..', 'assets', 'manifest.json'), 'utf8')) as {
    assets: { key: string; w?: number; h?: number }[];
  };
  const size = new Map(manifest.assets.map((a) => [a.key, a]));
  for (const [key, sp] of Object.entries(raw.office.idles.sprites)) {
    const a = size.get(key);
    if (!a?.w || !a.h) {
      err(`office.json: idles.${key} is no sprite in the manifest`);
      continue;
    }
    const { w, h } = a;
    const inside = ([x, y, rw, rh]: number[], what: string) => {
      if (x + rw > w || y + rh > h)
        err(`office.json: idles.${key} ${what} [${x}, ${y}, ${rw}, ${rh}] leaves the sprite`);
    };
    const point = ([x, y]: number[], what: string) => {
      if (x >= w || y >= h) err(`office.json: idles.${key} ${what} [${x}, ${y}] leaves the sprite`);
    };
    if (sp.breathe && sp.breathe.split >= h)
      err(`office.json: idles.${key} breathe split is past the sprite`);
    sp.acts?.forEach((act, i) => act.rect && inside(act.rect, `act ${i}`));
    sp.blink?.rects.forEach((r) => inside(r, 'blink'));
    if (sp.blink) point(sp.blink.sample, 'blink sample');
    sp.look?.rects.forEach((r) => inside(r, 'look'));
    if (sp.fish) inside(sp.fish.tank, 'fish tank');
    if (sp.bubbles) point(sp.bubbles.from, 'bubbles');
  }
}
{
  // City zoom: level 1 is the fit scale, levels climb, every detail layer can be reached, life stays on the map.
  const V = raw.city.view;
  const [mw, mh] = raw.city.map.native;
  if (V.levels[0] !== 1) err('city.json: view.levels must start at 1 (fit)');
  V.levels.forEach((l, i) => {
    if (i > 0 && l <= V.levels[i - 1]) err(`city.json: view.levels must climb (${V.levels.join(', ')})`);
  });
  for (const [k, n] of Object.entries(V.detail))
    if (n > V.levels.length) err(`city.json: view.detail.${k} = ${n} is past the last zoom level`);
  for (const [x, y] of V.life.smoke)
    if (x < 0 || y < 0 || x > mw || y > mh) err(`city.json: view.life.smoke [${x}, ${y}] is off the map`);
  for (const [y] of V.life.boatLanes) if (y < 0 || y > mh) err(`city.json: boat lane y ${y} is off the map`);
}
if (!raw.origins.origins.some((o) => o.id === raw.origins.quickStart))
  err(`origins.json: quickStart "${raw.origins.quickStart}" is not an origin`);
for (const o of raw.origins.origins)
  if (!cardIds.has(o.firstCard)) err(`origins.json: ${o.id} firstCard "${o.firstCard}" missing`);
for (const e of raw.endings.endings) walkCondition(e.when, `endings.json:${e.id}`);
for (const g of raw.factions.rankGates)
  if (g.storyCard && !cardIds.has(g.storyCard))
    err(`factions.json: rank gate storyCard "${g.storyCard}" missing`);

// Every Chapter 1 beat must be reachable from a story effect (no dead ends).
const ch1 = raw.chapters.chapters.find((c) => c.id === 1);
for (const b of ch1?.beats ?? [])
  if (b.beat > 1 && !beatsSet.has(b.beat))
    err(`chapters.json: beat ${b.beat} is never reached by a card effect`);
for (const g of raw.chapters.goals) {
  if (g.kind === 'own' && !ids.business.has(g.biz ?? ''))
    err(`chapters.json goal ${g.id}: unknown racket ${g.biz}`);
  if (raw.chapters.goals.filter((x) => x.id === g.id).length > 1)
    err(`chapters.json goal ${g.id}: duplicate id`);
}
for (const c of raw.chapters.chapters)
  for (const b of c.beats) textChecks(b.goal, `chapters.json ch${c.id} beat ${b.beat}`, 120, true);

// Strings: every English key needs a Spanish one.
for (const k of Object.keys(raw.strings.en))
  if (!(k in raw.strings.es)) warn(`strings/es.json: missing "${k}"`);
for (const [k, v] of Object.entries(raw.strings.en))
  for (const w of BANNED_PORTAL)
    if (new RegExp(`\\b${w}`, 'i').test(v)) err(`strings/en.json ${k}: banned word "${w}"`);

// Audio: every moment reaches a launch track through the fallbacks, and every launch track is credited by title
// in docs/CREDITS.md (CC BY 4.0 needs the credit wherever the track ships).
const tracks = new Map(raw.audio.music.map((m) => [m.key, m]));
for (const [moment, first] of Object.entries(raw.audio.moments)) {
  let key: string | undefined = first;
  for (let hops = 0; key && hops < 6 && !tracks.get(key)?.launch; hops++) {
    if (!tracks.has(key)) err(`audio.json moments.${moment}: unknown track "${key}"`);
    key = raw.audio.fallbacks[key];
  }
  if (!key || !tracks.get(key)?.launch)
    err(`audio.json moments.${moment}: no launch track through fallbacks`);
}
const creditsMd = readFileSync(join(DATA, '..', 'docs', 'CREDITS.md'), 'utf8');
for (const m of raw.audio.music)
  if (m.launch && !creditsMd.includes(`"${m.title}"`))
    err(`docs/CREDITS.md: launch track "${m.title}" not credited`);

// ---------- report ----------
const portalCount = cards.filter((c) => c.card.profiles.includes('portal12')).length;
console.log(`validate: ${cards.length} cards (${portalCount} portal12) in ${cardFiles.length} files`);
for (const w of warnings) console.log(`  warn  ${w}`);
for (const e of errors) console.log(`  ERROR ${e}`);
if (errors.length) {
  console.log(`validate: ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}
console.log(`validate: OK (${warnings.length} warning(s))`);
