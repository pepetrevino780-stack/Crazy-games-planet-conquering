# Let go follow-up cards (0.4.0 §8) — approved, in the game since 0.4.3

**Approved as proposed in 0.4.3.** The four cards below now live in `data/cards/ch1_more.json` (pool `letgo`), with
their delays and windows in `data/crew.json → letGo.followUps`, the new `generic:detective` speaker (face from the
portrait parts atlas, seeded by name) and the `exCrew` speaker. This file stays as the record of what was reviewed.
The headlines and heat below still happen; the visits come on top:

| Outcome (rolled once, when you let them go) | What happens now, 1–3 in-game days later, active play only |
|---|---|
| Walks away quietly | Nothing. |
| Holds a grudge | Headline "{name} turns up working for {family}"; that family gets +3 defenders on its weakest block. |
| Talks | Headline "Former associate {name} seen leaving police headquarters"; Cops +12, D.A. +10; the rackets they knew draw ×1.5 pressure for 4 days (raids likelier there); 12–24 days later "{name} back in Port Haven, asking around". |

Each card is queued from that outcome (tags `talked` / `fired_me` are already
set on the ex-member). The numbers below are in data with the cards. Grounded tone, PEGI 12:
nothing shown, nothing graphic.

---

## 1. `ch1_exc_doyle_calls` — Doyle calls (after "Talks")

- Speaker: `doyle` (Officer Pat Doyle). Kind: visit. Once per ex-member. Queue: 1 day after the talk lands.
- **en:** Doyle doesn't sit. "Somebody who used to work for you spent two hours in an interview room yesterday. I
  didn't hear what was said. My lieutenant did."
- **es:** Doyle no se sienta. "Alguien que trabajaba para ti pasó dos horas en una sala de interrogatorios ayer. Yo no
  oí lo que dijo. Mi teniente sí."

| Option (en / es) | Effects (proposal) | Result (en / es) |
|---|---|---|
| "Make sure the file gets lost." / "Asegúrate de que el expediente se pierda." | cash −1,500; Cops −8; npc doyle loyalty +5 | "Files get lost all the time. Old building." / "Los expedientes se pierden. El edificio es viejo." |
| "Thanks for the warning, Pat." / "Gracias por el aviso, Pat." | npc doyle loyalty +3 | "I didn't come here. Remember that." / "Yo no vine. Acuérdate." |
| "I don't know what you mean." / "No sé de qué hablas." | Cops +4; npc doyle loyalty −3 | "Sure. Neither does my lieutenant. Yet." / "Claro. Mi teniente tampoco. Todavía." |

## 2. `ch1_exc_detective` — a detective visits (after "Talks", if Cops ≥ 40)

- Speaker: **needs a new generic speaker** `generic:detective` (no portrait yet; the parts atlas can seed one).
- **en:** A man in a brown suit shows a badge and doesn't put it away. "A former employee of yours says you run
  more than a social club. I'm just here to look around. Unless you'd rather I didn't."
- **es:** Un hombre de traje café enseña una placa y no la guarda. "Un exempleado tuyo dice que manejas algo más que
  un club social. Solo vengo a dar una vuelta. A menos que prefieras que no."

| Option (en / es) | Effects (proposal) | Result (en / es) |
|---|---|---|
| "Look all you want." / "Mira lo que quieras." | D.A. +5; Anxiety +5; the front pays nothing for 1 day | "He takes his time. He finds nothing he can use. This time." / "Se toma su tiempo. No encuentra nada que le sirva. Esta vez." |
| "Call my lawyer first." (needs a Lawyer) / "Primero llamo a mi abogado." | D.A. −6 | "The lawyer talks for ten minutes. The detective leaves after five." / "El abogado habla diez minutos. El detective se va a los cinco." |
| "Here's for your trouble." / "Para la molestia." | cash −2,000; Cops −6; D.A. +3 | "He takes it. Some detectives keep receipts." / "Lo acepta. Algunos detectives guardan recibos." |

## 3. `ch1_exc_fed_mentions` — the Fed mentions it (after "Talks", Feds ≥ 30)

- Speaker: `the_fed`. Kind: visit.
- **en:** The Fed sets a folded newspaper on your desk, open to page six. "Loose ends. Everyone has them. Yours
  are talking to people I play cards with."
- **es:** El Federal deja un periódico doblado en tu escritorio, abierto en la página seis. "Cabos sueltos. Todos los
  tienen. Los tuyos hablan con gente con la que juego cartas."

| Option (en / es) | Effects (proposal) | Result (en / es) |
|---|---|---|
| "Nobody I know." / "No conozco a nadie así." | Feds +5 | "Funny. He knows you." / "Qué curioso. Él sí te conoce." |
| "What would make it go away?" / "¿Qué haría que esto desaparezca?" | Greed −5; Feds −4; flag `fed_owes_answer` | "Nothing goes away. Some things get filed lower." / "Nada desaparece. Algunas cosas se archivan más abajo." |

## 4. `ch1_exc_returns` — an ex-member comes back (12–24 days after "Talks")

- Speaker: **the ex-member themself** (generated crew, so it needs the card system to accept `speaker: "exCrew"`
  and fill `{name}`). Kind: visit.
- **en:** {name} stands in the doorway like they're not sure the floor will hold. "I needed the money. They had me
  in a room for hours. I didn't give them anything that matters. I want back in."
- **es:** {name} se queda en la puerta como si no supiera si el piso aguanta. "Necesitaba el dinero. Me tuvieron horas
  en un cuarto. No les di nada importante. Quiero volver."

| Option (en / es) | Effects (proposal) | Result (en / es) |
|---|---|---|
| "One more chance." / "Una oportunidad más." | rejoin the crew at loyalty 35, tag `saw_something`; Respect −3 | "{name} nods, too fast. You'll be watching." / "{name} asiente, demasiado rápido. Habrá que vigilar." |
| "Get out of Port Haven." / "Vete de Port Haven." | Fear +4 | "{name} goes. Nobody sees them leave, but they're gone." / "{name} se va. Nadie ve cuándo, pero ya no está." |
| "Tell me what they asked." / "Dime qué te preguntaron." | Cops −5; D.A. −5; Anxiety +5 | "Names, dates, which bar you own. You change what you can." / "Nombres, fechas, qué bar es tuyo. Cambias lo que puedes." |

---

**Shipped in 0.4.3:** Doyle 1 day after the talk lands (if he is active); the detective 2 days after, if Cops ≥ 40
within 3 days; the Fed 3 days after, if Feds ≥ 30 within 3 days; the talker on their return day (12–24 days), within
5 days. "The front pays nothing for 1 day" closes the laundromat and the restaurant for one in-game day.
