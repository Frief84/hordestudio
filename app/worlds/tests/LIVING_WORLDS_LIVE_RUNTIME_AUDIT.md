# Living Worlds – Live Runtime Audit

> Anonymisiert am 2026-12-31: private Welt-/Charakter-IDs wurden durch Platzhalter (`npc_a`–`npc_d`, "Regressions-Fixture-Welt") ersetzt. Befunde, Zahlen und Engine-Referenzen sind unverändert; die private Originalwelt und ihre Timelines wurden nur lesend verwendet und werden hier nicht abgebildet.


- **Datum:** 2026-12-31
- **Arbeitsstand:** `N:\Horde Studio\app`, Branch `main` (Working Tree nach der
  Root-Umstrukturierung, uncommitted – siehe Befund M-07)
- **Geprüfter Turn:** `[private turn]` (Vault-Timeline,
  `worlds/[local private timeline].liv_world`,
  `turnCount` 3, `[fixture location]`, Modell `gemma4:31b-it-q4_K_M`)
- **Vergleichsturn:** `[private turn]` (gleiche Timeline, `turnCount` 2)
- **Methodik:** Nur Ursachenanalyse. Auswertung vorhandener Debug-Daten
  (`callAudit`, `worldTurnReceipts`, `worldModelAttempts`) und Quellcode-Lektüre.
  Keine Änderungen an produktiven Welten/Timelines, keine Engine-Gates, keine
  Survival-Simulationen, keine neuen Modelle, keine Commits/Pushes.
  Schnelltests: `node --test` über `npc-needs`, `npc-health`, `npc-personality`,
  `npc-goal-hierarchy`, `npc-debug`, `physical-intent-bugfix-009`,
  `observation-bugfix-008` → **74 pass, 0 fail**; `node --check` über alle
  `worlds/**/*.js` → **0 Fehler**.
- **Datenschutz:** Der Bericht enthält keine privaten Welttexte (keine
  Spielereingaben, NPC-Dialoge oder Goal-Texte im Wortlaut), nur IDs,
  Zählungen und Kennzahlen.
- **Status:** Freigabe zur Fehlerbehebung ausstehend. Keine Implementierung.

## Legende der Einstufung

| Kategorie | Bedeutung |
|---|---|
| **Deaktiviert** | Funktion ist per Default/Config aus, Codepfad läuft nicht. |
| **Weltkonfiguration** | Welt-/NPC-Definition fehlt oder ist unvollständig; Engine verhält sich wie spezifiziert. |
| **Modellproblem** | Modell lieferte unvollständige/ungültige Ausgabe; Engine reparierte oder lehnte ab. |
| **Engine-Fehler** | Codepfad ist falsch/unvollständig unabhängig von Modell und Welt. |

Schweregrade: **Hoch** (Turn bricht/Verhalten falsch), **Mittel** (Datenlücke,
unnötige Kosten/Latenz, inkonsistente Darstellung), **Niedrig** (kosmetisch,
toter Code, Dokumentationslücke).

---

## 1. Intent-Erkennung

### 1.1 Jeder normale Chat-Turn ruft das Modell mindestens zweimal

- **Befund:** Bei `kernel.sceneDrafts` (v3) und `resolveFirst` (beide Default,
  `worlds/app/rules/runtime-config.js:25-29`) geht **jede** normale Eingabe
  durch `interpretWorldAction()` (1 Modell-Call, `resolvedIntent`) und danach
  durch den Main-Call (`worlds/app/turn/controller.js:1767-1836, 3661-3693`).
  Es gibt **keinen Kurzschluss für reines Sprechen/Fragen**: Der erste Vault-Turn
  (8 Zeichen, nur `speech`) benötigte 4 Calls (`resolvedIntent`, `main`,
  `receiptRepair`, `dialogueFallback`); `turn_b971…` (58 Zeichen,
  `speech` + `question`) 2 Calls.
- **Ausnahme nur:** Karten-Ausstiege (`resolveWorldStructuredExitIntentP0`,
  `worlds/app/session-controller.js:842-869`), deterministisch blockierte/
  bereits erreichte Ziele (`controller.js:1839-1890`) und
  `deterministicMoveDraft` (`controller.js:3661-3672`, ersetzt nur den
  Main-Stream, nicht den Intent-Call). Im nicht-linked Pfad existieren
  Regex-Kurzschlüsse für Bewegung/Türen (`controller.js:1898-1926`); im
  linked Pfad werden sie übersprungen (`linkedWorldTurn ? '' : …`).
- **Ursache:** Designentscheidung für kanonische Intent-Klassifikation vor
  jeder Zustandsänderung. Für dialogische Eingaben ohne Adressaten, ohne
  Reise, ohne Objekt-Referenz und ohne Zustandsänderung ist der Intent-Call
  funktional redundant (der Main-Call würde die Szene ohnehin entwerfen),
  bleibt aber Pflicht.
- **Betroffene Funktion:** `interpretWorldAction`, `executeWorldTurn`
  (`controller.js:268, 1767`).
- **Reproduzierbarkeit:** Deterministisch aus `turnPathConfig`
  (`linked: true, resolveFirst: true, sceneDraftProtocol: scene_draft_v3`)
  in beiden Vault-Turns belegt.
- **Schweregrad:** Mittel (Latenz/Kosten, kein Korrektheitsfehler).
- **Korrekturvorschlag (nur Entwurf, nicht umgesetzt):** Eingaben, die
  rein aus Zitat sind und keinen Adressaten/Orts-/Objekt-Referenzschlüssel
  enthalten, direkt als `speech`-Draft mit vorgebundenem Sprecher
  (`worlds/app/turn/resolved-intent-drafts.js:596-599`) an den Main-Call
  leiten. Nicht implementieren, ohne die in §1.4 beschriebenen
  Mehrschritt-/Reise-Fixtures nachzustellen.

### 1.2 `interpretWorldAction` übermittelt die ganze Welt, nicht einen Ausschnitt

- **Befund:** `references` (`controller.js:326-386`) enthält:
  `locations: view.locations.slice(0, 160)` (Zeile 343-344),
  `npcs: …slice(0, 80)` (Zeile 345-348), **alle** `items` ohne Slice
  (Zeile 349-359, je mit vollständigem `itemPosition`: owner, location,
  container, anchor, relation, quantity), `interactables: …slice(0, 60)`,
  `anchors: …slice(0, 60)` (nur aktueller Ort), `currentLocation`
  (Beschreibung bis 1800 Zeichen, Items bis 40, Exits bis 40), alle
  `people` des aktuellen Ortes, gesamtes `playerInventory`. Es gibt
  **keine Relevanz-Auswahl** (keine Nähe-, Erwähnungs- oder
  Anfrage-Abhängigkeit), außer dass `currentLocation.items` nur
  Orts-Items und `activeAddresseeIds` nur den letzten bestätigten
  Sprachadressaten enthalten. Die Caps sind **Definitionsreihenfolge**,
  nicht Relevanz.
- **Aktive Welt nur:** Ja. `canonicalWorld`/`canonicalSess` stammen aus
  `state.worlds.find(activeWorldId)` und `worldForSession()` (`controller.js:1502-1531, 270`);
  `previewAuthoredSceneItems` ersetzt nur `view.entities` derselben Welt
  (`controller.js:276-278`, `worlds/linked-world-actions.js:156-163`).
  Keine Daten anderer Welten werden übermittelt.
- **Vault tatsächlich:** 11 Orte, 4 NPCs, 28 Items im Timeline-Snapshot
  (`686d…liv_world`) bzw. 34 Items in der Definition (`d38c…liv_definition`).
  Die Differenz von 6 sind Szenen-Items, die aus den 20 `locations[].items`
  (2 im Antechamber) per `previewAuthoredSceneItems` materialisiert werden
  (der Snapshot hat `sceneItemSeeds: null`, Preview läuft also auf jedem
  Intent-Call). Bei `turn_b971…` wurden also alle 11 Orte, alle 4 NPCs und
  ~30 Items (28 + 2 Preview) übermittelt – die Caps 160/80 waren nicht bindend.
- **Die beiden Dialogeingaben:** Turn 1 (8 Zeichen, `speech`, nur
  `intentPromptCharacters: 30.448`, Provider-Input **3.422 Tokens**);
  `turn_b971…` (58 Zeichen, `speech` + `question`, `intentPromptCharacters:
  30.511`, Provider-Input **3.437 Tokens**). Gesprächskontext im Intent-Prompt:
  **keiner** außer `activeAddresseeIds` aus dem letzten Receipt. Die
  3.437 Tokens sind also nicht durch Konversation, sondern durch
  Systemprompts + Schema + Weltregister verursacht.
- **Aufschlüsselung der ~3.400 Tokens** (rekonstruktion aus
  `intentPromptCharacters`, gemessenem Schema-JSON und Provider-Usage;
  Anteile an Zeichen, skaliert auf die tatsächlichen Tokens):

  | Bestandteil | Zeichen (b971) | Anteil | Tokens (auf 3.437 skaliert) |
  |---|---|---|---|
  | JSON-Schema `resolved_intent_v1` (`response_format`) | 14.219 | 46,6 % | ~1.602 |
  | 6 Systemprompts (`controller.js:379-384`) | 8.017 | 26,3 % | ~903 |
  | `references`-JSON (Orte/NPCs/Items/…) | ~7.876 | 25,8 % | ~887 |
  | Spieler-Input | 58 | 0,2 % | ~2 |
  | JSON-Wrapper/Rollen | ~254 | 0,8 % | ~8 |

  Innerhalb von `references` (Replik aus dem Vault-State): `items` mit
  `itemPosition` ≈ 4.900 Zeichen (28 Items), `currentLocation` ≈ 880
  (davon Beschreibung nur 173 Zeichen), `locations` 528, `npcs` 382,
  Rest ≈ 0. Die `itemPosition`-Felder kosten ~59 % mehr als ein reines
  `{id, name}`-Register (4.897 vs. 2.014 Zeichen).
- **Doppelte Übermittlung:** Ja, innerhalb des Intent-Prompts:
  `currentLocation.items` ist eine Teilmenge von `items[]`;
  `people` ist eine Teilmenge von `npcs[]`; `locations[]` enthält den
  aktuellen Ort erneut; `playerInventory`-Items werden zusätzlich zu
  `items[]` angehängt (`controller.js:349-358`; in der Fixture-Welt war das Inventar
  leer, Effekt daher latent). Im Main-Prompt kommen Lore-Paket
  (`loreCharacters: 8.490`) und NPC-Perspektiven (`npcPerspectives: 4.005`)
  zusätzlich zum Intent-Register (nicht in einem Request, aber pro Turn
  zweimal Weltregister gebaut).
- **Ursache:** `interpretWorldAction` baut das Register ohne
  Eingabe-/Kontext-Filter (Controller-Zeilen 326-386). Die
  Token-Schätzung `/3,2` überschätzt den Intent-Prompt um den Faktor
  **2,78** (9.535 geschätzt vs. 3.437 tatsächlich; real ≈ 8,9 Zeichen/Token
  bei JSON/Systemtext) – die Kontextlimit-Prüfung (`controller.js:396-401`)
  ist entsprechend übervorsichtig.
- **Schweregrad:** Mittel (Prompt-Größe, Latenz, kein Korrektheitsfehler).
- **Korrekturvorschlag (nur Entwurf):** Stufenregister: (a) volles
  `itemPosition` nur für Orts-/Inventar-/im Input genannte Items, Rest
  `{id, name}`; (b) Orte: aktueller Ort + 2-Hop-Nachbarschaft + im Input
  genannte Orte (Vorbild: `buildKernelLocationManifest`,
  `worlds/app/turn/context-builder.js:64-132`) statt erster 160;
  (c) NPCs: anwesend/genannt voll, Rest `{id, name, locationId}`;
  (d) Systemprompts konditional (Container-/Platzierungs-/Physik-Regeln
  nur bei entsprechenden Stichwörtern); (e) Schema unverändert lassen
  (46 % sind der Preis des strukturierten Intent). Sicherheit: bei
  `unresolved`-/unbekanntem Entity im Intent genau **ein** Wiederholungsversuch
  mit vollem Register. Validierung gegen Mehrschritt-, Reise-, Tür- und
  Interaktions-Fixtures (z. B. `physical-intent-bugfix-009.test.js`,
  `worlds/tests/observation-bugfix-008.test.js`) vor Freigabe.

### 1.3 Skalierungsverhalten

| Welt | Orte gesendet / gesamt | NPCs gesendet / gesamt | Items gesendet / gesamt | Anmerkung |
|---|---|---|---|---|
| regression fixture world | 11 / 11 | 4 / 4 | 34 / 34 (Definition) | Caps nicht bindend |
| Aldenmere | 23 / 23 | 12 / 12 | 5 / 5 | — |
| Policy Panic | 23 / 23 | 8 / 8 | 0 / 0 | — |
| Vaelora | 30 / 30 | 19 / 19 | 0 / 0 | — |
| Bellwether 2005 | **160 / 243** | **80 / 296** | 0 / 0 | Caps bindend, Definitionsreihenfolge |

- **Befund:** Orts-/NPC-Caps schneiden bei Bellwether still ab; ein Ziel
  jenseits der ersten 160 Orte bzw. ein NPC jenseits der ersten 80 hat
  **keine ID** im Intent-Prompt und muss als Nominalphrase übermittelt
  werden. Das `items`-Array ist unbegrenzt: eine itemreiche Welt
  (extrapoliert: 200 Items × ~175 Zeichen ≈ 35.000 Zeichen) erreicht
  zusammen mit den fixen ~22.200 Zeichen (Schema + System) schnell die
  Intent-Kontextgrenze und blockiert dann **jeden** Turn
  (`WORLD_INTENT_CONTEXT_LIMIT`, `controller.js:396-401`) – auch „Hallo".
- **Schweregrad:** Mittel (latent; in den geprüften Welten nicht eingetreten).
- **Korrekturvorschlag:** Wie §1.2 (Relevanzregister + Fallback-Wiederholung);
  zusätzlich Item-Cap mit Priorisierung (Orts-/Inventar-/genannte Items
  zuerst) statt unbegrenzter Liste.

---

## 2. Performance

### 2.1 `181.935` – was der Wert ist (und was er nicht ist)

- **Befund:** In der gespeicherten Timeline ist `turnDurationMs` für den
  linked Main-Pfad **nicht gesetzt** (`controller.js:4803-4835` ruft
  `addWorldMessage` ohne `turnDurationMs` auf; andere Pfade tun es:
  Zeilen 1668, 1723, 1868). Die Debug-Rekords landen nur in
  `localStorage` (`worldDebugKey`, `worlds/app/director-ui.js:1058-1079`),
  nicht in der `.liv_world`. Aus der Datei allein ist 181.935 daher
  **nicht reproduzierbar**. Rechnerisch: `metrics.generationMs` =
  178.833 ms (43.610 Intent + 135.223 Main, exakt die Call-Dauern in
  `callAudit.calls`). Die Differenz von **3.102 ms** entspricht plausibel
  der Gesamtzeit `Date.now() - worldTurnStartedAt` im Debug-Record
  (`controller.js:4932-4956`, Zeile 1219 des Debuggers fällt auf
  `record.durationMs` zurück) – also Prompt-Aufbau, Tick und Persistenz
  außerhalb der Modell-Calls. Der Wert ist damit **Gesamtdauer**, nicht
  „Modellzeit", und die Angabe in Sekunden im Auftrag ist falsch:
  es sind **Millisekunden** (181,935 s = 30 Stunden, ausgeschlossen).
- **Schweregrad:** Niedrig (Darstellung/Beweislage), aber für jede
  Performance-Diskussion relevant.
- **Korrekturvorschlag:** `turnDurationMs` auch im linked Main-Pfad setzen
  (Zeile 4803) und Debug-Records optional in die Timeline persistieren.

### 2.2 Wo die Zeit hingeht (Vault-Turns, `gemma4:31b-it-q4_K_M`, lokal)

| Turn | Calls | generationMs | firstTokenMs | Aufschlüsselung |
|---|---|---|---|---|
| 9ba8 (8 Zeichen) | 4 | 269.359 | 35.669 | Intent 29.546 · Main 156.933 · Repair 66.386 · dialogueFallback 16.494 |
| b971 (58 Zeichen) | 2 | 178.833 | 34.499 | Intent 43.610 · Main 135.223 |

- **Modellladezeiten sind nicht die Ursache:** Es ist kein einziger
  `modelLoad`-Call in beiden Turns (Dedup via `preparedTurnModels`,
  `controller.js:190-224`; Ladezeit würde zudem das Turn-Budget nicht
  belasten, Zeilen 196-216). Das Modell war resident (`/api/ps`-Treffer
  in `worlds/model-client.js:55-88`). Die ~35 s bis zum ersten Token sind
  **Prompt-Auswertung** des Main-Prompts (100.474 Zeichen,
  `estimatedInputTokens: 31.399`), nicht Laden.
- **Redundanz:** Turn 9ba8 wiederholte dieselbe Szene dreimal
  (`missing_npc_reaction` in Main und Repair, dann `dialogueFallback`).
  `turn_b971…` war sauber (2 Calls), hatte aber einen
  `binding_normalization`-Reparaturschritt (`attribute_unambiguous_npc_quote`,
  siehe §7) ohne zusätzlichen Call.
- **Main-Prompt ist fix-dominiert:** `mainPromptCharacters: 100.474`
  bei nur 147 Zeichen `recentHistory` (gesamte bisherige Geschichte).
  `contextSources` erklärt nur 71.474 Zeichen (71,2 %); 28.808 Zeichen
  (28,8 %) sind unberichtet (Basis-Systemprompt/`finalMandate`/
  `compactSceneRules`, `controller.js:2679, 2719-2728`). Schema allein:
  44.258 Zeichen (44 % des Main-Prompts). Lore 8.490 + NPC-Perspektiven
  4.005 sind klein im Vergleich.
- **Schweregrad:** Mittel.
- **Korrekturvorschlag:** `contextSources` um Basis-Systemprompt,
  `finalMandate`, `compactSceneRules` und `arrivalContext` ergänzen;
  erst danach über Schema-/Guidance-Reduktion entscheiden. Modellwahl
  (31B lokal) ist ein Modell-/Hardwareproblem, kein Engine-Fehler.

### 2.3 Kontextlimit: konfiguriert, nicht physisch geprüft

- **Befund:** `CONTEXT_LIMIT = Math.min(world.contextSize, physicalContext)`
  (`controller.js:2662-2666, 3604-3606`); `physicalContext` stammt nur
  aus `openRouterModels`. Für das lokale Ollama-Modell
  `gemma4:31b-it-q4_K_M` gibt es dort keinen Eintrag → `Infinity` →
  Limit = `contextSize` 51.200. Die effektive Ollama-`num_ctx`
  (`/api/ps`, `worlds/model-client.js:60-67`) wird für das Limit
  **nicht** abgefragt. Ein zu kleines `num_ctx` würde stillschweigend
  kürzen, ohne Engine-Meldung.
- **Schweregrad:** Mittel (latent; für Vault nicht nachgewiesen, da
  Intent 3.437 und Main ≤ ~31.399 geschätzte Tokens unter 51.200 liegen).
- **Korrekturvorschlag:** `num_ctx` aus `/api/ps` in die Limit-Berechnung
  aufnehmen (nur Anzeige/Guard, kein Modellwechsel).

---

## 3. Context Meter

- **Befund:** Der sichtbare Meter (`world-context-meter-wrap`,
  `worlds/app/play-ui.js:1373-1399`) ist **kein Request-Meter**: Er
  summiert gespeicherte Story-/Welttexte (History + `dmPrompt` +
  `authorNote` + Ortsbeschreibung + Ledger), schätzt mit `/3,5` und
  vergleicht mit `world.contextSize` (Fallback: `openRouterModels`).
  Das steht auch im Tooltip („not its token bill or usage"). Der
  eigentliche Request-Meter existiert nur in den Debug-Metriken:
  `contextBudget` (`worlds/turn-context.js:235-243`, `/3,2`,
  `basis: estimated_from_characters`).
- **Fehlende Usage des Hauptaufrufs:** Beide Main-Calls haben
  `usage: null` in `callAudit.calls` (und in `worldModelAttempts`);
  `worldModelTotals.usageUnknownAttempts: 2` (genau die beiden Mains).
  Ursache: Der Streaming-Pfad fragt `stream_options.include_usage`
  **nirgendwo** an (Repo-weite Suche: 0 Treffer) und
  `streamUsage` (`controller.js:3811, 3946-3950`) bleibt daher `null`.
  JSON-Calls (Intent, Repair, dialogueFallback) liefern Usage korrekt
  (Intent 3.422/3.437 Input-Tokens). `providerTiming` ist in **allen**
  Calls `null`, weil Ollama-Native-Felder (`load_duration` etc.,
  `worlds/model-client.js:17-23`) über die OpenAI-kompatible
  `/chat/completions`-Schnittstelle nicht zurückgegeben werden.
- **Schweregrad:** Mittel (kein falscher Wert, aber keine Messung des
  größten Calls; `estimatedInputTokens: 31.399` ist nur eine Schätzung
  und über dem Intent-Vergleich um Faktor ~2,8 zu hoch anzusetzen).
- **Korrekturvorschlag:** `stream_options: { include_usage: true }` im
  Stream-Body setzen (nur wenn Provider es unterstützt, sonst
  unverändert); alternativ die Main-Usage als „unbekannt" statt
  implizit 0 darstellen.

---

## 4. Needs und Health

- **Befund:** `disabled_or_inactive` tritt in
  `worlds/npc-needs.js:117, 193` und `worlds/npc-health.js:124, 232`
  auf. Es ist eine **Debug-/Ablehnungsmeldung** (nur bei
  `debug?.detailed`/`debug?.emit`), kein Abbruch: `ensure()` liefert
  `null`, wenn kein `type:'npc'`, kein `entityStates[id]`, Status
  `dead`/`gone` oder `!profile.enabled`.
- **Ursache (Vault): Weltkonfiguration, nicht Engine-Fehler.** Die
  Vault-Definition hat in `settings` nur `timeAdvancesWhenAway`; es
  fehlen `npcNeedsEnabled`, `npcHealthEnabled` und alle
  `needProfile`/`healthProfile`. Die Defaults sind `false`
  (`npc-needs.js:19-21`, `npc-health.js:30-34`); neu erstellte Welten
  setzen sie im Editor (`worlds/app/editor/controller.js:32-33`).
  Konsequenz: In beiden Vault-Turns wurden **keine**
  `needState`/`healthState`-Einträge initialisiert; der Tick lief
  formal, aber ohne Profil. Entsprechend „`disabled_or_inactive`"
  in den Debug-Aktivitäten.
- **Doppelte Modulaufrufe in derselben Weltminute:** Nicht beobachtet.
  `runLivingWorldTick` wird pro Turn über `syncNPCSchedules`
  (`clockOnly`) und danach voll aufgerufen
  (`worlds/app/turn/controller.js:1981-1992`,
  `worlds/app/npc-simulation.js:222-251`), aber
  `tickNpcVitals` (`npc-simulation.js:201-220`) ist durch
  `lastMinute` je NPC für Needs/Health/Personality dedupliziert
  (`npc-needs.js:121-126`, `npc-health.js:128-134`), und
  `clockPhases` beweist eine einzige Zeitstufe pro Turn
  (Turn 2: 485 → 485, Turn 3: 490 → 490, `turnCount++` vor dem Tick,
  `controller.js:1969`). `applyConfirmed` dedupliziert über
  `appliedProofIds`. Latenter Rest: `tickNpcVitals` läuft vor dem
  `alreadyAdvanced`-Guard und einige Aufrufer umgehen das
  `modules.livingWorld`-Gate (`session-controller.js:94-96`,
  `session-state.js:114-116`) – kein doppelt beobachteter
  Zustandsfortschritt, aber ein potenzieller Doppelpfad.
- **Schweregrad:** Niedrig (Weltkonfiguration), Restrisiko Niedrig.
- **Korrekturvorschlag:** Keine Engine-Änderung. Weltkonfiguration
  dokumentieren bzw. bei Migration älterer Welten die drei
  Schalter explizit setzen lassen. Optional: `tickNpcVitals` durch
  denselben Guard wie `runLivingWorldTick` führen.

---

## 5. Personality und Motivation

- **Befund:** `worlds/npc-personality.js:98-112` (`config()`):
  `enabled` = per-NPC `personalitySettings.enabled`, sonst
  `world.settings.npcPersonality.enabled === true`. **Vault:**
  beides fehlt → Personality ist aus. `entityStates` enthält keine
  `personalityState`-Einträge. Damit wirken weder
  `evaluate()`-Motivationen noch die `motivationBoost` (`*0,5`,
  `worlds/npc-goal-actions.js:699-700`) oder die Switch-Margin in der
  Goal-Auswahl. Falls aktiviert: Defaults `decayPerHour: 3`,
  `reassessMinutes: 30`, `commitmentMinutes: 60`,
  `switchMargin: 10`, Gewichte `{needs:1, health:1, emotion:0,3, …}`
  (`npc-personality.js:106-111`); ohne semantische Analyse
  (`semanticProfile`-Fingerprint, `npc-personality.js:83-97`) bleibt
  die Auswahl auf Basis-Termen ohne Trait-Boost.
- **Schweregrad:** Niedrig (Deaktiviert/Weltkonfiguration, nicht
  Engine-Fehler). Tests: `npc-personality.test.js` 17 pass.
- **Korrekturvorschlag:** Keine Engine-Änderung; Schalter in der
  Weltkonfiguration setzen, wenn Personality gewünscht ist.

---

## 6. Goals und Autonomie

- **Befund:** `npc_a` und `npc_b` stehen nach beiden Turns auf
  `goalStatus: active`, `goalBlockedReason: awaiting_goal_decision`,
  `goalWaitStatus: awaiting_decision`, `goalProgress: 0`, je 4
  `goalSteps`. `npc_c` und `npc_d` haben keine
  Blockierungsfelder.
- **Ursache:** Die `goalSteps` sind **Prosa-Zeichenketten**, keine
  ausführbaren `actionSteps`. `decideNpcGoalStep()`
  (`worlds/npc-goal-actions.js:1124-1293`) findet weder lokalen
  ausführbaren nächsten Schritt, noch benannten Ziel-/Verben-Treffer,
  noch einen `goalActionProposal` und gibt `null` zurück;
  `npc-simulation.js:749-757` setzt dann `awaiting_goal_decision`
  (Retry alle 10 Minuten, kein `blocked`-Status). `executable: false`
  (`npc-goal-actions.js:692`) kostet in der Auswahl nur **−12 Punkte**
  (`:747`) – es blockiert nicht. Der LLM-Entscheidungs-Pfad
  (`acceptNpcGoalProposal`, `worlds/app/world-agent.js:269, 294`) ist
  durch `worldAgent.enabled: false` (Default, Intervall 24 Turns)
  deaktiviert – in der Fixture-Welt bestätigt (`worldAgent: {enabled: false}`).
  Also: **Weltkonfiguration** (Prosa-Goals ohne ausführbare Schritte
  + Agent aus), kein Engine-Fehler im Retry-Verhalten; die
  Inaktivität der NPCs ist die erwartete Folge.
- **Schweregrad:** Mittel (Autonomie faktisch aus, ohne sichtbare
  Meldung im Director).
- **Korrekturvorschlag:** Goals entweder als ausführbare
  `actionSteps` autoren oder `worldAgent.enabled` setzen; im
  Director `awaiting_goal_decision` sichtbar machen (aktuell nur
  im Debug-Detail).

---

## 7. Observation und Memory

- **Befund (Vault):** Turn `turn_b971…`: Receipt enthält nur **ein**
  Event (`observation`, completed, `npc_c`) und **keine**
  `confirmed_effects`. `speech_attributions` enthält nur die NPC-
  Aussage; die Spieler-Speech (Action 0) fehlt dort und in
  `sceneMemory` (2 Records: Event `npc_c` mit
  `witnesses: ['npc_c']`, Testimony `npc_c` → `player`).
  Turn 9ba8 dagegen: 3 `sceneMemory`-Records inkl. Spieler-Speech.
  `npc_c.observations` hat 4 Einträge (kumuliert).
- **Ursache (Engine-Fehler, bestätigt durch Vergleich):** Die
  Main-Ausgabe enthielt eine Zitat ohne Sprecherangabe; die Engine
  reparierte über `binding_normalization` →
  `attribute_unambiguous_npc_quote` (Modellproblem, Engine-Reparatur,
  `worlds/turn-binding.js:520-543`; `turnResolution.originalFailure`
  in der Timeline). Die abgeleiteten `observation`-Events für
  NPC-Speech werden durch `HordeWorldTurnContext.eventAudience`
  (`worlds/turn-context.js:105-108`) auf `[]` reduziert (für
  `type: 'observation'`) und damit im Commit-Loop
  (`controller.js:4837-4893`) **nie persistiert**; nur
  `knowledge_share`-Effekte (`worlds/linked-world-actions.js:1293-1355`)
  übermitteln Wissen weiter. Zusätzlich speichert die Spieler-Speech-
  Wissensschreibung nur bei genau einem, im Request namentlich
  genannten, anwesenden NPC, nur `kind: 'speech'` (nicht `question`),
  und ignoriert die gebundenen `listeners`
  (`controller.js:4545-4576`).
- **Weitere deaktivierte Teile:** `worlds/perception.js` (Kanal-System)
  ist ohne `perceptionRules`/`world.perception` in jeder mitgelieferten
  Welt inert; semantische Episoden-Memory ist Default `ledger`
  (`runtime-config.js:19`); `buildWorldSummary`/`episodicMemories`
  haben keine Schreibstellen. Das ist **Deaktiviert**, nicht kaputt.
- **Schweregrad:** Mittel (Wissensverluste bei Dialogen, insbesondere
  bei Fragen und Mehrpersonen-Speech).
- **Korrekturvorschlag:** `eventAudience` für abgeleitete
  `observation`-Events mit `source_type: 'told'` korrigieren bzw.
  im Commit-Loop explizit behandeln; Spieler-Speech-Wissen aus
  `compiled.speech` (inkl. `question`, `listeners`) statt aus
  Namens-Matching im Request ableiten.

---

## 8. Speech Binding

- **Befund:** Sprecherzuordnung erfolgt **nachträglich**, nicht im
  Draft. Das Schema (`worlds/scene-draft.js:209-215, 239`) macht
  `speech` optional und `quote` optional; `compile()` validiert nur,
  was vorhanden ist (`scene-draft.js:880-895`). Die Binding-Ebene
  (`worlds/turn-binding.js:441-564`) extrahiert Zitate und
  **schreibt** Sprecher zu (`attribute_unambiguous_npc_quote`,
  Zeilen 520-543, Listener hartkodiert auf `['player']`).
  `turn_b971…` ist der Beleg: `originalFailure` =
  `binding_normalization / attribute_unambiguous_npc_quote`.
  Turn 9ba8 scheiterte zweimal an `missing_npc_reaction`
  (`resolved-intent-drafts.js:955-996`) und benötigte
  `receiptRepair` + `dialogueFallback`.
- **Ursache:** Modellproblem (fehlende/ungültige `speech`-Angabe)
  trifft auf eine Engine, die Reparatur statt Primärkontrakt hat.
  Die deterministische Ausnahme: `resolved-intent`-Drafts binden
  Spieler-Speech direkt (`resolved-intent-drafts.js:596-599`); NPC-
  Antworten gehen immer über Modell → Binding → Compile.
- **Schweregrad:** Mittel (Zusatz-Calls, Listener-Verlust möglich).
- **Korrekturvorschlag:** `speech`/`quote` im v3-Schema verpflichtend
  machen, wenn die Antwort Zitate enthält; Listener aus dem
  Intent-Register ableiten statt `['player']` zu erzwingen.

---

## 9. Narrative Grounding

- **Befund:** Der Main-Prompt enthält Lore (8.490 Zeichen), Ortsbeschreibung
  (56 Zeichen, stark gekürzt über `loreForPrompt`,
  `worlds/turn-context.js:173-191`), NPC-Perspektiven (4.005) und
  `CURRENT WORLD STATE` + Draft-Instruktionen. Erzählerische
  Übereinstimmung mit Beschreibung, Wissen und Persönlichkeit ist
  jedoch **Prompt-only**: Es gibt keine Validierung, dass Prosa zur
  Ortsbeschreibung oder zu `persona` passt (nur eine hartkodierte
  Objektliste in `worlds/app/turn/narration-guard.js:856-867` und ein
  post-commit Audit). Geprüft/hart durchgesetzt werden nur:
  Cast-Checksum, Sprecher-/Zitat-Bindung, fehlende NPC-Reaktion,
  uncommittierte Türen/Routen/Inventar-/Verletzungs-Claims und
  unbewiesene Aufenthaltsbehauptungen von NPCs
  (`narration-guard.js:687-884`; `controller.js:4697`).
- **Für `turn_b971…`:** `audit.rejected: []`, nur ein
  `observation`-Event, keine `confirmed_effects` – keine
  nachweisbare Zustands-Kontravention im Receipt. Ob die Prosa zur
  Ortsbeschreibung/Persönlichkeit passt, ist aus den Kennzahlen
  **nicht beurteilbar** (Erzähltext wurde aus Datenschutzgründen
  nicht in den Bericht übernommen; im Browser-Debug-Detail
  abrufbar).
- **Schweregrad:** Niedrig bis Mittel (Prompt-only-Grounding ist
  Architekturentscheidung; die enge Aufenthalts-Erkennung
  ist Quote-/Englisch-zentriert).
- **Korrekturvorschlag:** Keine neue parallele Prüfung einführen;
  bestehende Guards dokumentieren und nur bei konkreten
  Gegenbeispielen erweitern.

---

## 10. Director und Debugger

- **Befund:** Director (`worlds/app/director-ui.js:568-668`)
  zeigt Model-Attempts korrekt: Vault `worldModelAttempts: 6`,
  `worldModelTotals: {attempts: 6, usageUnknownAttempts: 2,
  reportedInputTokens: 9.477, reportedOutputTokens: 621}` – exakt
  die beiden Mains ohne Usage (§3). Debug-Detail
  (`director-ui.js:1271-1414`) zeigt Intent, Calls, Receipt, Audit
  und Aktivitätskette. **Lücken:** (a) `turnDurationMs` fehlt im
  linked Main-Pfad (§2.1); (b) Debug-Records liegen nur in
  `localStorage`, Limit 20, `calls` auf 8.000 Zeichen gekürzt
  (`director-ui.js:1139-1163`); (c) bei aktivem Debug werden die
  Receipt-/Failure-Listen im Director durch `[]` ersetzt
  (`director-ui.js:819-820`) – Darstellung wechselt, ohne dass
  das offenkundig ist; (d) `worldNpcDebugger`-Aktivitäten
  (`npc_…`) erscheinen nur, wenn `worldDebugModuleEnabled`
  gesetzt ist. (e) `worldModelAttempts.turnId` ist bei allen 6
  Calls `null` (nur `background: true` erhält eine Turn-ID,
  `model-transport.js:234-237`).
- **Schweregrad:** Niedrig (keine falsche Aktivität, aber
  unvollständige Dauer-/Zuordnung).
- **Korrekturvorschlag:** Wie §2.1; `turnId` auch für Foreground-Calls
  setzen; Director-Listen nicht bei Debug ausblenden.

---

## 11. Modulverbindungen (nach Umstrukturierung)

- **Befund (statisch geprüft):** `index.html` lädt 192 Skripte,
  davon 78 `worlds/*`/`assets/worlds/*` – alle existieren, 0
  Duplikate, Reihenfolge `world-time.js` → `npc-needs.js` →
  `npc-health.js` eingehalten (`index.html:5532-5534`), Composition
  (`worlds/composition/{runtime,turn,editor}.js`) zuletzt vor
  `app.js`. `node --check` über alle 131 `worlds/**/*.js`: 0 Fehler.
  Der frühere `WORLD_MODULES_MISSING`-Gate
  (`controller.js:1523-1529`) wird im Browser nicht ausgelöst.
- **Engine-Fehler (latent):** `worlds/composition/turn.js:557` –
  die Factory `HordeWorldResolvedIntentDrafts` liefert **kein**
  Port `resolveWorldExitTarget`, obwohl
  `worlds/app/turn/resolved-intent-drafts.js:511` es für
  open/close/lock/unlock aufruft. Der Aufruf wirft, sobald dieser
  Pfad ausgeführt wird. **Schweregrad: Hoch (latent).**
- **Weitere:** `worlds/composition/turn.js:377-378` doppelter
  `worldDebugModuleEnabled`-Getter (harmlos); zwei tote Ports
  (`livingWorldFileRequest`, `livingWorldFileServiceAvailable`
  in `composition/runtime.js:91-92`); `worlds/receipt-narration.js`
  wird **nirgendwo** geladen (strengste Grounding-Projektion,
  ungenutzt – **Deaktiviert**).
- **Umstrukturierung selbst:** `docs/development/root-relocations.json`
  ist vollständig abgebildet (`index.html`, `horde_mcp_bridge.py`,
  `app.js` referenzieren nur neue Pfade). Aber: der Working Tree
  ist **uncommitted** (`git status`: alte Root-Dateien gelöscht,
  neue Kopien untracked, `index.html`/`horde_mcp_bridge.py`
  modifiziert). Die produktive Ausführung läuft nur aus diesem
  Shared Working Tree. **Schweregrad: Mittel (Verfügbarkeit/Risiko).**
- **Korrekturvorschlag:** Port `resolveWorldExitTarget` nachziehen
  (einzeilig, mit Test); danach `receipt-narration.js` entweder
  laden oder als ungenutzt dokumentieren; Umstrukturierung erst
  nach Freigabe über das Sync-Tool veröffentlichen (kein manueller
  Merge `main`/`test`).

---

## Zusammenfassung der Einstufungen

| Befund | Kategorie | Schwere |
|---|---|---|
| Intent-Call bei jedem Dialog (§1.1) | Design | Mittel |
| Ganzes Weltregister im Intent (§1.2) | Engine-Design (fehlende Auswahl) | Mittel |
| Caps/Items unbegrenzt bei großen Welten (§1.3) | Engine-Design | Mittel |
| `turnDurationMs` fehlt im linked Pfad (§2.1) | Engine-Fehler | Niedrig |
| Main-Usage fehlt (kein `include_usage`) (§3) | Engine-Fehler | Mittel |
| `disabled_or_inactive` (§4) | Weltkonfiguration | Niedrig |
| Personality aus (§5) | Weltkonfiguration | Niedrig |
| `awaiting_goal_decision` (§6) | Weltkonfiguration (Prosa-Goals + Agent aus) | Mittel |
| Speech-Wissen verloren (§7) | Engine-Fehler | Mittel |
| Sprecherzuordnung nachträglich (§8) | Modellproblem + Reparatur-Design | Mittel |
| Grounding teils Prompt-only (§9) | Design | Niedrig–Mittel |
| Director-Lücken (§10) | Engine-Fehler (klein) | Niedrig |
| Fehlendes Port `resolveWorldExitTarget` (§11) | Engine-Fehler | **Hoch (latent)** |
| Umstrukturierung uncommitted (§11) | Arbeitsstand | Mittel |

**Nächster Schritt:** Freigabe zur Fehlerbehebung einholen. Priorität:
(1) fehlendes Port, (2) `include_usage` + `turnDurationMs`,
(3) Speech-/Wissens-Persistenz, (4) Intent-Register-Verkleinerung
als eigenständiges, gegen die Fixtures getestetes Paket. Keine
Änderungen an dieser Audit-Stufe.
