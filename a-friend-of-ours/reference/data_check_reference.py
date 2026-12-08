# Reference cross-check of data/ (Python). Run from the kit root: python3 reference/data_check_reference.py
# Claude Code rebuilds this with zod as `npm run validate` (Milestone M4).
import json, glob, re, sys
D='data/'
L=lambda f: json.load(open(D+f))
eco=L('economy.json'); ag=L('agencies.json'); fac=L('factions.json'); ori=L('origins.json')
crew=L('crew.json'); life=L('lifestyle.json'); city=L('city.json'); npcs=L('npcs.json')
cards=[]
for f in sorted(glob.glob(D+'cards/*.json')): cards+=json.load(open(f))['cards']
errs=[]; warns=[]
biz={b['id'] for b in eco['businesses']}
npc_ids={n['id'] for n in npcs['npcs']}; gen=set(npcs['generated'])
card_ids=[c['id'] for c in cards]
dups={i for i in card_ids if card_ids.count(i)>1}
if dups: errs.append(f"duplicate card ids {dups}")
cid=set(card_ids)
rivals={r['id'] for r in fac['rivals']}; facs={f['id'] for f in fac['factions']}
origins={o['id'] for o in ori['origins']}
pools={c['pool'] for c in cards}
items={i['id'] for i in life['officeItems']}; pets={p['id'] for p in life['pets']}
roles={r['id'] for r in crew['roles']}
stat_paths={'cash','income','lifetime','respect','greed','anxiety','fear','soldiers','day','crewSize'}|{f'suspicion.{a["id"]}' for a in ag['agencies']}
banned=["drug","narcot","heroin","cocaine","booze","whiskey","cigar","blackjack","roulette","poker","beer","wine","vodka","rum "]
KINDS={'visit','note','phone','scene'}
def chk_cond(c,card):
    if not isinstance(c,dict): errs.append(f"{card}: bad condition {c}"); return
    for k in ('all','any'):
        if k in c: [chk_cond(x,card) for x in c[k]]; return
    if 'not' in c: chk_cond(c['not'],card); return
    if 'stat' in c and 'rival' not in c:
        if c['stat'] not in stat_paths: errs.append(f"{card}: unknown stat {c['stat']}")
    elif 'flag' in c: pass
    elif 'rank' in c or 'beat' in c or 'blocks' in c or 'chapter' in c or 'chance' in c or 'profile' in c: pass
    elif 'faction' in c:
        for f in c['faction']:
            if f not in facs: errs.append(f"{card}: unknown faction {f}")
    elif 'origin' in c:
        for o in c['origin']:
            if o not in origins: errs.append(f"{card}: unknown origin {o}")
    elif 'npc' in c:
        if c['npc'] not in npc_ids: errs.append(f"{card}: unknown npc {c['npc']}")
    elif 'owns' in c:
        if c['owns'] not in biz: errs.append(f"{card}: unknown business {c['owns']}")
    elif 'rival' in c:
        if c['rival'] not in rivals: errs.append(f"{card}: unknown rival {c['rival']}")
    elif 'hasItem' in c:
        if c['hasItem'] not in items: errs.append(f"{card}: unknown item {c['hasItem']}")
    elif 'hasPet' in c:
        if c['hasPet'] not in pets: errs.append(f"{card}: unknown pet {c['hasPet']}")
    else: errs.append(f"{card}: unknown predicate {c}")
def chk_eff(e,card):
    if 'chance' in e:
        for x in e.get('then',[])+e.get('else',[]): chk_eff(x,card)
        return
    if 'add' in e and isinstance(e['add'],dict):
        for k in e['add']:
            if k not in stat_paths-{'income','lifetime','day','crewSize'}: errs.append(f"{card}: cannot add {k}")
    if 'npc' in e and e['npc'] not in npc_ids: errs.append(f"{card}: effect unknown npc {e['npc']}")
    if 'join' in e and e['join'] not in roles: errs.append(f"{card}: unknown role {e['join']}")
    if 'rival' in e and e['rival'] not in rivals: errs.append(f"{card}: effect unknown rival {e['rival']}")
    if 'business' in e and e['business'] not in biz: errs.append(f"{card}: unknown business {e['business']}")
    if 'unlock' in e and e['unlock'] not in biz: errs.append(f"{card}: unlock unknown {e['unlock']}")
    if 'followUp' in e and e['followUp']['card'] not in cid: errs.append(f"{card}: followUp missing {e['followUp']['card']}")
    if 'setFaction' in e and e['setFaction'] not in facs: errs.append(f"{card}: bad faction")
    if 'bribe' in e and e['bribe']['agency'] not in {a['id'] for a in ag['agencies']}: errs.append(f"{card}: bad bribe agency")
    if 'flag' in e:
        for k,v in e['flag'].items():
            if not (isinstance(v,(bool,int,float)) or (isinstance(v,str) and re.fullmatch(r'[+-]\d+',v))): errs.append(f"{card}: bad flag value {k}={v}")
for c in cards:
    i=c['id']
    if c['kind'] not in KINDS: errs.append(f"{i}: bad kind")
    sp=c['speaker']
    if sp.startswith('generic:'):
        if sp.split(':')[1] not in gen: errs.append(f"{i}: unknown generic speaker {sp}")
        if '{name}' not in c['text']['en']: warns.append(f"{i}: generic speaker without {{name}}")
    elif sp not in npc_ids: errs.append(f"{i}: unknown speaker {sp}")
    if not 1<=len(c['options'])<=4:
        errs.append(f"{i}: {len(c['options'])} options")
    if len(c['text']['en'])>220: warns.append(f"{i}: en text {len(c['text']['en'])} chars")
    if 'es' not in c['text']: warns.append(f"{i}: missing es")
    chk_cond(c['when'],i)
    for o in c['options']:
        if len(o['label']['en'])>28: warns.append(f"{i}: label too long '{o['label']['en']}'")
        if 'es' not in o['label']: warns.append(f"{i}: label missing es")
        if 'requires' in o: chk_cond(o['requires'],i)
        for e in o['effects']: chk_eff(e,i)
    for e in c.get('onIgnore',[]): chk_eff(e,i)
    if 'portal12' in c['profiles']:
        blob=json.dumps(c,ensure_ascii=False).lower()
        for w in banned:
            if w in blob: errs.append(f"{i}: banned word '{w}' in portal12 card")
# lifestyle references
for p in life['pets']:
    if p['risks'].get('card') and p['risks']['card'] not in cid: errs.append(f"pet {p['id']} card missing")
for a in life['activities']:
    s=a.get('side',{})
    if s.get('leakCard') and s['leakCard'] not in cid: errs.append(f"activity {a['id']} leakCard missing")
    if s.get('cardPool') and s['cardPool'] not in pools: errs.append(f"activity {a['id']} pool {s['cardPool']} has no cards")
# origins
for o in ori['origins']:
    if o['firstCard'] not in cid: errs.append(f"origin {o['id']} firstCard missing")
    for n in o['start']['crew']:
        if n not in npc_ids: errs.append(f"origin {o['id']} crew {n} unknown")
    if o['defaultFaction'] not in facs: errs.append(f"origin {o['id']} faction")
# factions
for f in fac['factions']:
    if f['uniqueRacket'] not in biz: errs.append(f"faction {f['id']} racket")
    if f['bossNpc'] not in npc_ids: errs.append(f"faction {f['id']} boss npc")
    if f['homeDistrict'] not in {d['id'] for d in city['districts']}: errs.append(f"faction {f['id']} district {f['homeDistrict']}")
for g in fac['rankGates']:
    if g.get('storyCard') and g['storyCard'] not in cid: errs.append(f"rank gate card {g['storyCard']} missing")
# city
bids={b['id'] for b in city['blocks']}
for b in city['blocks']:
    for n in b['neighbors']:
        if n not in bids: errs.append(f"block {b['id']} neighbor {n}")
        if b['id'] not in next(x for x in city['blocks'] if x['id']==n)['neighbors']: errs.append(f"asymmetric {b['id']}-{n}")
# places (the open city)
place_ids={p['id'] for p in city.get('places',[])}
acts={a['id'] for a in life['activities']}; lux={x['id'] for x in life['luxury']}
for p in city.get('places',[]):
    if p['block'] not in bids: errs.append(f"place {p['id']} block {p['block']}")
    elif next(b for b in city['blocks'] if b['id']==p['block'])['district']!=p['district']: errs.append(f"place {p['id']} district mismatch")
    if 'unlock' in p: chk_cond(p['unlock'],'place '+p['id'])
    for a in p['actions']:
        t=a['type']
        if 'when' in a: chk_cond(a['when'],'place '+p['id'])
        if t=='activity':
            if a['id'] not in acts: errs.append(f"place {p['id']} activity {a['id']}")
        elif t=='shop':
            pool={'luxury':lux,'pets':pets,'office':items}.get(a['kind'])
            if pool is None: errs.append(f"place {p['id']} shop kind {a['kind']}")
            else:
                for it in a['items']:
                    if it not in pool: errs.append(f"place {p['id']} shop item {it}")
        elif t=='bribe':
            for g in a['agencies']:
                if g not in {x['id'] for x in ag['agencies']}: errs.append(f"place {p['id']} bribe {g}")
        elif t=='recruit':
            for r in a['roles']:
                if r not in roles: errs.append(f"place {p['id']} role {r}")
        elif t!='visit': errs.append(f"place {p['id']} action type {t}")
    if any(a['type']=='visit' for a in p['actions']) and not any(c.get('place')==p['id'] for c in cards):
        warns.append(f"place {p['id']} has a visit action but no place cards yet (uses emptyVisit)")
for c in cards:
    if 'place' in c and c['place'] not in place_ids: errs.append(f"{c['id']}: unknown place {c['place']}")
    if c.get('pool')=='place' and 'place' not in c: errs.append(f"{c['id']}: pool place without place id")
# art references: icons, office sprites and slots, creator parts (art pass 3)
import os
ART = 'assets/art/'
def has_art(key, sub):
    return os.path.exists(f"{ART}{sub}/{key}.png")
for grp, sub in (('activities', 'icons'), ('luxury', 'icons'), ('pets', 'icons'), ('officeItems', 'icons')):
    for x in life[grp]:
        if 'icon' in x and not has_art(x['icon'], sub): errs.append(f"{grp} {x['id']}: icon {x['icon']} has no file")
slots = life.get('officeSlots', {})
for grp in ('pets', 'officeItems'):
    for x in life[grp]:
        o = x.get('office')
        if not o: continue
        spr = [o] + ([o['grown']] if 'grown' in o else [])
        for s in spr:
            if not (has_art(s['sprite'], 'office/extras') or has_art(s['sprite'], 'office')): errs.append(f"{x['id']}: office sprite {s['sprite']} missing")
            if 'slot' in s and s['slot'] not in slots: errs.append(f"{x['id']}: unknown office slot {s['slot']}")
atlas_p = ART + 'player/portrait_parts.atlas.json'
if os.path.exists(atlas_p):
    parts = json.load(open(atlas_p))['parts']
    for o in life['appearance']['startOutfits']:
        p_ = life['appearance'].get('outfitParts', {}).get(o)
        for sex in life['appearance']['genders']:
            if not p_ or f"outfit/{sex}/{p_}" not in parts: errs.append(f"appearance: outfit {o} has no part for {sex}")
    for t in life['appearance']['storyTattoos']:
        if f"tattoo_neck/{t}" not in parts: errs.append(f"appearance: tattoo {t} has no neck part")
# agencies watch lists
for a in ag['agencies']:
    for w in a['watches']:
        if w not in biz|{'turf_wars','public_violence','luxury'}: errs.append(f"agency {a['id']} watches {w}")
print(f"cards: {len(cards)} | pools: {sorted(pools)}")
print("ERRORS:" if errs else "No errors."); [print("  -",e) for e in errs]
print("WARNINGS:" if warns else "No warnings."); [print("  -",w) for w in warns]
