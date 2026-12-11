import type { GameData, Profile, RawData } from './types';
import { rawData } from './raw';

const allowed = (profiles: Profile[] | undefined, profile: Profile) =>
  !profiles || profiles.includes(profile);

// Filters content by edition profile (SPEC §24): portal builds never see mature-only content.
export function buildGameData(raw: RawData, profile: Profile): GameData {
  const businesses = raw.economy.businesses.filter((b) => allowed(b.profiles, profile));
  const activities = raw.lifestyle.activities.filter((a) => allowed(a.profiles, profile));
  const cards = raw.cards.filter((c) => allowed(c.profiles, profile));
  const places = raw.city.places.map((p) => ({
    ...p,
    actions: p.actions.filter((a) => allowed(a.profiles, profile)),
  }));
  const data: GameData = {
    ...raw,
    economy: { ...raw.economy, businesses },
    lifestyle: { ...raw.lifestyle, activities },
    city: { ...raw.city, places },
    cards,
    profile,
    business: new Map(businesses.map((b) => [b.id, b])),
    agency: new Map(raw.agencies.agencies.map((a) => [a.id, a])),
    faction: new Map(raw.factions.factions.map((f) => [f.id, f])),
    rival: new Map(raw.factions.rivals.map((r) => [r.id, r])),
    origin: new Map(raw.origins.origins.map((o) => [o.id, o])),
    role: new Map(raw.crew.roles.map((r) => [r.id, r])),
    trait: new Map(raw.crew.traits.map((t) => [t.id, t])),
    npc: new Map(raw.npcs.npcs.map((n) => [n.id, n])),
    block: new Map(raw.city.blocks.map((b) => [b.id, b])),
    district: new Map(raw.city.districts.map((d) => [d.id, d])),
    place: new Map(places.map((p) => [p.id, p])),
    activity: new Map(activities.map((a) => [a.id, a])),
    luxury: new Map(raw.lifestyle.luxury.map((l) => [l.id, l])),
    pet: new Map(raw.lifestyle.pets.map((p) => [p.id, p])),
    item: new Map(raw.lifestyle.officeItems.map((i) => [i.id, i])),
    card: new Map(cards.map((c) => [c.id, c])),
  };
  return data;
}

let cached: GameData | null = null;
export function loadGameData(profile: Profile): GameData {
  if (!cached || cached.profile !== profile) cached = buildGameData(rawData(), profile);
  return cached;
}
