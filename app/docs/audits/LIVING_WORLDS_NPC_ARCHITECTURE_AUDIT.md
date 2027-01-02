# Living Worlds: technischer Audit der NPC-Architektur

> Anonymized 2026-12-31: private world/character identifiers were replaced with placeholders (`npc_a`–`npc_d`, "regression fixture world"). Findings, counts and engine references are unchanged; the private original world and its timelines were read-only inputs and are not reproduced here.


Stand: 11. Dezember 2026 · Branch `main` · Commit `717bad70605997d096ae6d1e29b431913c96d6c4`

## 1. Executive Summary

Living Worlds besitzt **eine begrenzte, aber reale persistente NPC-Simulation**. Zeitpläne und Reisen ändern Orte; Ziele können über den registrierten Linked-Action-Reducer Gegenstände übertragen, Interactables umschalten und NPCs bewegen. Bestätigte Ereignisse erzeugen persönliche Beobachtungen. Im Hintergrund können NPCs Informationen austauschen und Beziehungen zwischen anwesenden Personen driften. Der optionale World Agent schlägt in größeren Turn-Abständen weitere strukturierte Änderungen vor. Diese Aussagen gelten für den gegenwärtigen lokalen Code und die jeweils aktivierten Regelmodule, nicht für jede Weltkonfiguration. Belege: [`app.js:46220`](../../app.js), [`app.js:46351`](../../app.js), [`app.js:46699`](../../app.js), [`app.js:46786`](../../app.js), [`app.js:47357`](../../app.js), [`worlds/npc-goal-actions.js:731`](../../worlds/npc-goal-actions.js).

Eine allgemeine Aktivitätssimulation existiert **nicht**: `currentActivity` ist im Wesentlichen ein persistierter Beschreibungstext. Ein Zeitplanblock kann ihn setzen; der Receipt kann ihn aktualisieren; eine Journey setzt Reiseaktivität. Es fehlen eine generelle Aktivitätsdefinition, Start/Dauer/Fortschritt, Ressourcenreservierung, Unterbrechung und ortsabhängige Auswahl. Das Goal-System hat eigene `goalActionProgress`-Zustände und Unterbrechung, ist aber keine allgemeine Tätigkeitsmaschine. Belege: [`app.js:47799`](../../app.js), [`app.js:10546`](../../app.js), [`app.js:11974`](../../app.js), [`app.js:46371`](../../app.js), [`worlds/npc-goal-actions.js:640`](../../worlds/npc-goal-actions.js).

**npc_b in Cell 1:** Der gemeldete Text allein beweist keinen falschen Standort. Es gibt **zwei relevante Ankunftspfade**. Bei `resolvedIntentNarration` wird nach bestätigter Bewegung `presentPeople` aus dem Zielzustand übergeben, einschließlich `activity`, aber keine Erwähnung jeder sichtbaren Person verlangt. Bei `narrateConfirmedMovement` enthält das tatsächliche Modellpaket nur Spielerintention, Ausgangsort, Zielraumtext und bestätigtes Ergebnis — **keine NPC-Liste und keine Tätigkeit**. Dessen Fallback beginnt sogar wörtlich mit „Du erreichst Cell 1.“; das ist ein starkes Indiz für diesen Pfad, beweist ihn angesichts des zusätzlichen Beschreibungstexts jedoch nicht. Ohne Save, Turn-Receipt, Aufrufdiagnostik und Protokoll des konkreten Turns bleibt die Einzelursache **NOT VERIFIED**. Ein Kontextübergabefehler im direkten Bewegungs-Narrationspfad ist dagegen codebelegt; bei leerem `currentActivity` gibt es überdies keine Engine-Tätigkeit, die genannt werden könnte. Belege: [`app.js:33359`](../../app.js), [`app.js:33974`](../../app.js), [`app.js:35390`](../../app.js), [`app.js:35412`](../../app.js), [`app.js:35602`](../../app.js).

**Prioritäten:** HIGH: Raumankunft kann eine anwesende Person trotz übergebenen Zielzustands unerwähnt lassen; generelle Tätigkeitssemantik fehlt. MEDIUM: Ziel- und Schedule-Aktivitäten sind getrennte, teils widersprüchliche Textquellen; lange Zeitsprünge haben lineare 10-Minuten-Simulation; alte/fehlende Orte werden beim Laden repariert. CRITICAL ist ohne Reproduktion von Datenverlust oder inkonsistentem Commit nicht belegt.

## 2. Untersuchungsbereich und Methodik

Untersucht wurden ausschließlich `app.js`-Bereiche für Living Worlds, `worlds/{background-sim,world-time,npc-goal-actions,perception,turn-context,linked-world-actions,effect-registry,working-state,resolved-intent,turn-binding}.js`, `assets/worlds/world-lore.js`, `living_world_storage.py` und einschlägige isolierte `scratch/world*_audit.js`-Prüfungen. Gemeinsame Persistenzcodepfade wurden nur auf ihren Living-Worlds-Effekt geprüft. Virtual Humans, VH2, Companion und Character Chat gehören nicht zur Bewertung.

Der Checkout enthielt vor dem Audit zahlreiche Änderungen. Insbesondere waren `app.js`, `assets/worlds/world-lore.js`, `worlds/linked-world-actions.js`, `worlds/npc-goal-actions.js`, `worlds/resolved-intent.js`, `worlds/turn-binding.js`, `worlds/working-state.js` bereits modifiziert; `app.js` allein zeigte 1.869 geänderte Diff-Zeilen. Auch eine produktive `.horde_world`-Datei war modifiziert. Keine dieser Änderungen wurde zurückgesetzt oder angepasst. Der Bericht ist die einzige absichtliche Repository-Änderung dieses Audits. Aussagen beziehen sich auf **Working Tree**, nicht allein auf `HEAD`.

Methodik: Aufrufstellen und Mutationspfade vom Turn bis zur Speicherung verfolgt; vorhandene Tests frisch ausgeführt; ein isolierter Node-Mikrobenchmark ohne Datei-/Save-Zugriff ausgeführt. Codeaussagen sind mit Zeilenreferenzen belegt; ohne Live-LLM und konkreten Spielstand wird kein Verhalten als verifiziert ausgegeben. Die vorhandenen Berichte dienten lediglich zur Navigation, nicht als Primärbeleg.

## 3. Bestehende NPC-Architektur

| Schicht | Tatsächliche Aufgabe | Beleg |
|---|---|---|
| Weltdefinition `world.entities[]` | Identität, Profil, Startort, Goals, Schedule, Fraktion, Access/Objekte | [`app.js:2203`](../../app.js), [`app.js:3819`](../../app.js) |
| Timeline `session.entityStates[id]` | maßgeblicher aktueller Ort, Tätigkeitstext, Zustand, Inventar, Beobachtungen, Ziele, Reise | [`app.js:27675`](../../app.js), [`app.js:27722`](../../app.js) |
| Deterministischer Tick | Eventfristen, Ziele/Goal-Schritte, Wissen, Beziehungen, Fraktionen/Markt | [`app.js:46220`](../../app.js), [`app.js:46351`](../../app.js), [`app.js:46699`](../../app.js) |
| Scheduler/Journey | zeitabhängige Ort-/Tätigkeitseinträge und routengeprüfte Reisen | [`app.js:47633`](../../app.js), [`app.js:47741`](../../app.js) |
| Linked-Action-Reducer | validierte physische Aktionen und Ereignisbelege | [`worlds/npc-goal-actions.js:731`](../../worlds/npc-goal-actions.js), [`worlds/linked-world-actions.js:1207`](../../worlds/linked-world-actions.js) |
| World Agent | optionaler LLM-Vorschlag für spätere Weltentwicklungen; Handler entscheidet Commit | [`app.js:47064`](../../app.js), [`app.js:47211`](../../app.js), [`app.js:47248`](../../app.js) |
| Turn-LLM | Erzählung und Vorschlag von Receipts/Scene Drafts; Engine prüft | [`app.js:36657`](../../app.js), [`app.js:11296`](../../app.js), [`app.js:12206`](../../app.js) |
| Persistenz | IndexedDB-Shards und optionaler `.liv_world`-Spiegel | [`app.js:3361`](../../app.js), [`app.js:3520`](../../app.js), [`living_world_storage.py:216`](../../living_world_storage.py) |

Die verbindliche laufende Quelle ist die aktive Timeline in `state.worldInstances[world.id].sessions[]`, kombiniert mit der Weltdefinition für unveränderliche Vorlagen und mit dynamischen timeline-eigenen Entities/Locations. `worldForSession` filtert nach `sessionOrigin`; `sessionNpcs` schließt den spielbaren NPC aus. Der letzte **persistierte** Zustand wird in IndexedDB pro World-Instance-Shard gehalten; die `.liv_world`-Datei ist ein Spiegel/Import-Export-Pfad. Belege: [`app.js:27736`](../../app.js), [`app.js:41907`](../../app.js), [`app.js:41966`](../../app.js), [`app.js:3480`](../../app.js), [`app.js:3520`](../../app.js).

## 4. Vollständiges NPC-Datenmodell

**Statische Definition:** `id`, `name`, `type:'npc'`, `description`, `persona`, teilweise `backstory/background`, `role`, `factionId`, `homeLocation`, `startLocation`, `goal/agenda`, `goalPool`, `goalActionSteps`, `goalCompletion`, `motivations`, `personalityTraits`, `needs`, `capabilities/skills`, `schedule`, Sichtbarkeit, Zugangsmerkmale. Der Editor validiert Schedule-Blöcke nur als `time`, `locationId`, `activity`-Strings; weitere Profile sind Daten bzw. Promptmaterial, sofern kein bestimmter Algorithmus sie liest. Belege: [`app.js:2203`](../../app.js), [`app.js:3819`](../../app.js), [`worlds/npc-goal-actions.js:88`](../../worlds/npc-goal-actions.js), [`app.js:47146`](../../app.js).

**Dynamischer Entity State:** `location`, `currentActivity/activity`, `journey` (`path`, `departureMinute`, `arrivalMinute`, `progressIndex`), `inventory`, `outfit`, `conditions`, `status`, `disposition`, `relationshipToPlayer`, `observations`, `goal*`-Felder einschließlich `goalActionProgress`, `goalStates`, `goalSelection`, `goalActionProposal`, `pinnedUntilTurn`, `followingPlayer`, `visible/hidden/reachable`. Es handelt sich um ein offenes JS-Objekt, kein einheitlich geschlossenes NPC-Schema. Initial angelegt werden nur `location` und `observations`; der Tick übernimmt ein authored Goal später in Timeline-State. Belege: [`app.js:27722`](../../app.js), [`app.js:45079`](../../app.js), [`app.js:47699`](../../app.js), [`app.js:36326`](../../app.js).

**Timelineweite Daten:** `npcRelationships` (Paar-Schlüssel), `npcScheduleOverrides`, `worldNews`, `turnEvents`, `worldTurnReceipts`, `scheduledEvents`, `locationStates`, `factions`, `economy`, `worldClock`, `history`, `ledger`, `episodicMemories`, `placeDiscoveries`, Zugangsgewährungen. Belege: [`app.js:27664`](../../app.js), [`app.js:44805`](../../app.js).

**Nicht als allgemeine NPC-Mechanik belegt:** Raumkoordinaten/Position innerhalb eines Zimmers; generische Emotion/Mood/Hunger/Durst/Müdigkeit/Energie/Stress-Ticks; Kleidungsauswahl nach Wetter/Bedarf; Krankheitssimulation; Aktivitätsdauer/Fortschritt/Reservierung; physische Gleichzeitigkeit zweier Aktivitäten. `needs` und `personalityTraits` können Goal-Prioritätsregeln bzw. World-Agent-Prompt beeinflussen, werden dadurch aber nicht als Bedürfnisdynamik simuliert. Belege: [`worlds/npc-goal-actions.js:88`](../../worlds/npc-goal-actions.js), [`app.js:47146`](../../app.js), [`app.js:10552`](../../app.js).

## 5. Herkunft und Priorisierung der NPC-Informationen

| Quelle | Start / Änderung / Vorrang | Verwendung |
|---|---|---|
| Weltdefinition/Editor | `startLocation`, Profile, Schedule, Goals; neuer Timeline-Seed | Profile und Plan im Prompt/Entscheidungscode; [`app.js:27722`](../../app.js), [`app.js:45079`](../../app.js) |
| Starting Life / Persona | beim Setup als Timeline-Kontext/spielbare Identität; Persona betrifft primär Spieler | [`app.js:45629`](../../app.js), [`app.js:45164`](../../app.js) |
| Entity State | während Spiel und nach Reload maßgeblich für Ort/Tätigkeit/Inventar/Goal | [`app.js:36176`](../../app.js), [`app.js:36326`](../../app.js) |
| Schedule Override | Timeline-Override vor authored `npc.schedule`; nur bei aktivem Modul | [`app.js:47746`](../../app.js), [`app.js:47760`](../../app.js) |
| Geschichte/Ledger | Erinnerungs-/Erzählkontext, nicht automatisch physischer Ist-Zustand | [`app.js:36265`](../../app.js), [`worlds/turn-context.js:217`](../../worlds/turn-context.js) |
| Persönliche Beobachtung/Lore | NPC-spezifisches Wissen, Ortskenntnis, Prioritätsregel, Gespräch | [`app.js:36364`](../../app.js), [`app.js:44691`](../../app.js), [`worlds/npc-goal-actions.js:132`](../../worlds/npc-goal-actions.js) |
| LLM | Scene-Receipt, freier Goal-Vorschlag, World-Agent-Vorschlag, Prosa | Nur validierter Commit verändert Kanon; [`app.js:47248`](../../app.js), [`app.js:12206`](../../app.js) |

Vorrang bei Ort: gültiger `entityStates[id].location` vor `startLocation`; `prepareCurrentWorldSession` repariert **fehlende oder ungültige** Orte anhand `startLocation` bzw. Weltstart. Eine persistierte `journey` mit `location:null` wird nicht so zurückgesetzt. Daher kann eine nachträglich veränderte Weltdefinition einen inzwischen ungültigen Ort überschreiben, einen noch gültigen dynamischen Ort nicht. Beleg: [`app.js:27819`](../../app.js). Bei Tätigkeit: `currentActivity` vor `activity` im Prompt; Schedule setzt `currentActivity`, wenn aktiv und nicht gepinnt; Receipt-Patch setzt ebenfalls `currentActivity`. Mehrere Schreiber existieren, aber ein gemeinsamer Aktivitäts-Lebenszyklus fehlt. Belege: [`app.js:36336`](../../app.js), [`app.js:47796`](../../app.js), [`app.js:11974`](../../app.js).

## 6. Aufgabenverteilung zwischen Engine und LLM

| Entscheidung / Effekt | Zuständigkeit | Nachweis |
|---|---|---|
| Schedule-Ort/Tätigkeit | ENGINE + STATIC | [`app.js:47741`](../../app.js) |
| Reisepfad, Tür, Access, Zeit | ENGINE | [`app.js:47703`](../../app.js), [`app.js:23881`](../../app.js) |
| Goal-Selektion und lokale freie Optionen | ENGINE | [`worlds/npc-goal-actions.js:209`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:334`](../../worlds/npc-goal-actions.js) |
| freie Goal-Aktionswahl im World Agent | HYBRID | LLM wählt aus Digest, Engine akzeptiert/reduziert; [`app.js:47127`](../../app.js), [`app.js:47274`](../../app.js) |
| authored Goal-Schritt / Gegenstandsübergabe | ENGINE + STATIC | [`app.js:46425`](../../app.js), [`worlds/npc-goal-actions.js:731`](../../worlds/npc-goal-actions.js) |
| Reaktion auf persönliches Ereignis | ENGINE bei authored `reactionRules`, sonst LLM-Erzählung | [`worlds/perception.js:49`](../../worlds/perception.js), [`worlds/npc-goal-actions.js:132`](../../worlds/npc-goal-actions.js) |
| Stimmung/Bedürfnisse | NOT IMPLEMENTED als autonomer Tick; punktuell LLM-/Receipt-Text | [`app.js:47146`](../../app.js), [`app.js:36336`](../../app.js) |
| Beziehungen | ENGINE-Drift + HYBRID für strukturierte LLM-Updates | [`app.js:46786`](../../app.js), [`app.js:42697`](../../app.js) |
| Wissen/Informationsaustausch | ENGINE bei bestätigten Ereignissen und `knowledge_share` | [`app.js:46580`](../../app.js), [`app.js:46699`](../../app.js) |
| Spielerreaktion/Prosa | LLM, Engine validiert Resultat teils nachträglich | [`app.js:35615`](../../app.js), [`app.js:35646`](../../app.js) |

**LLM-Aufrufe:** (1) Main-Turn: `executeWorldTurn` baut Welt-/NPC-/Lore-Prompt und `commit_world_turn`-Schema; Antwort wird über Receipt-/Linked-Action-Validierung verarbeitet, danach vor Commit gespeichert. Fehlende/ungültige Receipts gehen in Reparatur- oder sicheren Ausfallpfad. Belege: [`app.js:36657`](../../app.js), [`app.js:11296`](../../app.js), [`app.js:37827`](../../app.js), [`app.js:38971`](../../app.js). (2) `resolvedIntentNarration`: nach geprüftem Draft, max. 400 Ausgabetokens, Zielzustand und `presentPeople`, nur Prosa; ungültig/HTTP/Timeout → Fallback, Konfliktprüfung gegen Kanon. Belege: [`app.js:35469`](../../app.js), [`app.js:35615`](../../app.js), [`app.js:35636`](../../app.js). (3) `runWorldAgent`: optional bei `intervalTurns` 8–200 und Bedarf, max. 1800 Tokens, JSON-Vorschläge; unbekannte Felder weg, bekannte Vorschläge einzeln validiert, Save mit Rollback. Fehlgeschlagener Aufruf wird geloggt und nicht pro Turn wiederholt. Belege: [`app.js:47054`](../../app.js), [`app.js:47357`](../../app.js), [`app.js:47413`](../../app.js), [`app.js:47459`](../../app.js), [`app.js:40971`](../../app.js). (4) Schedule-Generator ist ein **Editor-Aufruf**, kein laufender Simulationsschritt; [`app.js:47864`](../../app.js).

Weitere LLM-Routen im selben Turn sind für die Diagnose wichtig:

| Route / Trigger | Promptdaten und Antwort | Prüfung / Fehlerverhalten / Speicherung |
|---|---|---|
| `resolvedIntent` / `resolvedIntentRepair`, wenn `resolveFirst` und eine neue Nutzereingabe vorliegen | Eingabe, kanonische IDs, NPC-Standorte/Präsenz, Items, Interactables; Schema `resolved_intent_v1`, geordnete Schritte; [`app.js:34674`](../../app.js), [`app.js:34705`](../../app.js) | Coverage-/Schema-/Semantikprüfung und maximal gezielte Reparaturen; ungültige Deutung fail-closed, kein eigener State-Commit; [`app.js:34731`](../../app.js), [`app.js:34794`](../../app.js), [`app.js:35379`](../../app.js) |
| `objectResolution` / `objectResolutionRepair`, wenn ein benanntes Objekt ungeklärt ist | Raum, World Rules, objektive Evidenz, registrierte Items; `contextual_object_resolution_v1`; [`app.js:35030`](../../app.js) | `HordeContextualObjectResolution.resolve` prüft Evidenz/Status, ggf. Reparatur; bloße Existenzannahme überträgt keinen Gegenstand; [`app.js:35060`](../../app.js) |
| `deterministicNarration` nach bestätigter direkter Bewegung | maximal 140 Tokens, Herkunft/Zielbeschreibung und Route, **kein Ziel-Cast**; [`app.js:35390`](../../app.js), [`app.js:35412`](../../app.js) | Lesbarkeit und Konflikte geprüft, bei HTTP/Fehler/Falschaussage generischer Fallback; Prosa wird in Turn-History gespeichert, nicht als NPC-State; [`app.js:35442`](../../app.js), [`app.js:35453`](../../app.js) |
| `receiptRepair`, `dialogueFallback`, `narrativeFollowUp`, `narrativeRescue` | nur bei fehlendem/ungültigem Receipt oder unzureichender finaler Antwort, mit bereits bekanntem Ergebnis; [`app.js:39831`](../../app.js), [`app.js:39997`](../../app.js), [`app.js:40232`](../../app.js), [`app.js:40298`](../../app.js) | Reparatur/Fallback wird erneut gegen Receipt/Kanon geprüft; kein selbstständiges Nebenwelt-Ticking aus diesem Text |
| `world_micro_frame` via Labs, nur wenn Policy nicht `off` | kompakte Sensor-Hülle der Eingabe, kein kanonischer Commit; [`app.js:33170`](../../app.js) | `shadow` verwirft für Turn-Entscheidung, `accepted` kann Preflight unterstützen; Bewegungsroute wird nochmals geprüft; [`app.js:33177`](../../app.js), [`app.js:33188`](../../app.js) |

Eine Äußerung in Prosa, ein Goal-Beat in `worldNews` oder ein `developments.summary` ist kein Beweis für Gegenstands-/Raumänderung. Bei Linked Goals ist der bestätigte Effekt plus Event der Beweis; bei Agent-Vorschlägen der erfolgreiche strukturierte Handler. Der Legacy-Goal-Fortschritt erzeugt dagegen News-Beats und sogar einen Completion-Text ohne physischen Effekt und muss als **NARRATIVE ONLY für die behauptete Handlung** gelten. Belege: [`app.js:46617`](../../app.js), [`app.js:46632`](../../app.js), [`app.js:47346`](../../app.js).

## 7. NPC-Entscheidungslogik

`selectNpcGoal` bewertet authored und dynamische Ziele anhand Priorität, Dringlichkeit und `priorityRules` über Bedürfnisse/Personality/Beziehung/Beobachtung. `npcGoalOptions` erzeugt lokale, begrenzte Effekte aus Exits, Gegenständen, Interactables und registrierten Erweiterungen. `decideNpcGoalStep` wählt deterministisch; der World Agent kann zusätzlich einen freien Schritt vorschlagen, dessen Effekt exakt gegen lokale Optionen geprüft wird. Authored `goalActionSteps` gehen über `executeNpcGoalStep` in denselben Linked-Reducer wie Spielerhandlungen. Ein blockierter Schritt hinterlässt Grund/Progress und kann bei geänderter Lage erneut versucht werden. Belege: [`worlds/npc-goal-actions.js:209`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:334`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:451`](../../worlds/npc-goal-actions.js), [`app.js:46398`](../../app.js), [`app.js:46457`](../../app.js).

## 8. Ortsabhängige NPC-Aktivitäten

**Kein allgemeines Activity-System.** Raumart/-beschreibung/Möbel/Tageszeit/Bedürfnisse werden nicht zu einer Liste ausführbarer Tätigkeiten wie schlafen, kochen oder lesen kombiniert. Der Schedule liefert authored `activity`-Text; `npcGoalOptions` liefert konkrete physische Optionen am aktuellen Ort, jedoch keine Tätigkeitsinstanzen. Ein Goal kann ein Item erfordern und die Ausführung validiert dessen Besitz/Erreichbarkeit, aber daraus entsteht kein kochen-/lesen-/schlafen-Prozess. Belege: [`app.js:47762`](../../app.js), [`app.js:47816`](../../app.js), [`worlds/npc-goal-actions.js:334`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:731`](../../worlds/npc-goal-actions.js).

`currentActivity`/`activity` sind Text; `schedule` ist Ort/Zeit/Text; `interactingWith` ist ein referenziertes Set für Szene/Prompt. Für generelle Tätigkeiten gibt es keine Startzeit, Dauer, Fortschritt, Kosten, gemeinsam genutzte Kapazität, Unterbrechungs-/Wiederaufnahmeentscheidung. `goalActionProgress` sowie `goalStatus:'interrupted'` betreffen **Goal-Schritte** und können nicht ohne Weiteres als Aktivitätsfortschritt interpretiert werden. Belege: [`app.js:10552`](../../app.js), [`app.js:47741`](../../app.js), [`app.js:46371`](../../app.js).

## 9. Autonome NPC-Simulation

Außer Sicht laufen auf echten Player-Turns Ziele, Eventfristen, Offscreen-Wissensaustausch und Beziehungsdrift; Schedule-Journeys werden vor dem Prompt synchronisiert. Die Simulation ist also nicht ausschließlich begegnungsgetrieben. Im Spielerraum wird Beziehungdrift ausgelassen, um Onscreen-Beziehungen dem Gespräch zu überlassen. `background-sim` kann bei aktiviertem Away-Time-Setting beim Wiedereintritt Zeit und Schedule-Bewegungen nachholen, maximal 10.080 Zehn-Minuten-Intervalle; sein Callback ruft `syncNPCSchedules`, nicht die vollständige Goal-/Sozial-Ticklogik. Längere explizite Spielzeit-Sprünge laufen durch den 10-Minuten-Goal-Loop, aber per-turn-Drift/Fraktionslogik wird beim `clockOnly`-Pfad nicht pro übersprungenem Turn wiederholt. Belege: [`app.js:36152`](../../app.js), [`app.js:46767`](../../app.js), [`app.js:46793`](../../app.js), [`app.js:30077`](../../app.js), [`worlds/background-sim.js:39`](../../worlds/background-sim.js).

## 10. NPC-Interaktionen mit der Welt

Bestätigte Linked-Effekte erlauben unter passenden Voraussetzungen Aufnahme, Ablegen, Positionieren und Weitergabe von Items, Zustandswechsel von Interactables/Türen, NPC-Bewegung und Erweiterungen `item_consume`, `item_introduce`, `knowledge_share`. Die Optionsbildung filtert lokale/erreichbare/ungeöffnete/versteckte/anderweitig gehaltene Gegenstände; der Reducer prüft erneut beim Ausführen. Türen und Wege durchlaufen Knowledge-, Access-, Routen-, Besitz- und Zeitprüfungen. Belege: [`worlds/npc-goal-actions.js:343`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:361`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:391`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:417`](../../worlds/npc-goal-actions.js), [`worlds/effect-registry.js:92`](../../worlds/effect-registry.js), [`app.js:47515`](../../app.js).

Herstellen, Reparieren, Reinigen, Ressourcenkonkurrenz und körperliche Machbarkeit als allgemeine Tätigkeitsmechanik sind nicht belegt. Ein Effekt kann über Registry-Erweiterung eigene Regeln haben, doch daraus folgt keine generelle Fertigungs-/Bedarfsengine. Einzelne NPC-Aktionen sind transaktional im Linked-Reducer; eine Folge mehrerer Goal-Schritte ist nicht ein atomarer Gesamtvorgang. Belege: [`worlds/npc-goal-actions.js:437`](../../worlds/npc-goal-actions.js), [`worlds/npc-goal-actions.js:801`](../../worlds/npc-goal-actions.js), [`app.js:46425`](../../app.js).

## 11. Soziale Simulation

Persistente Paar-Beziehungen liegen in `npcRelationships`; authored Werte werden geseedet, Offscreen-Kopräsenz kann kleine deterministische Änderungen bewirken. Ein validiertes Agent-/Receipt-Update kann Beziehungen mit Event-Evidenz ändern. Beobachtungen sind NPC-spezifisch und werden aus bestätigten Ereignissen, Witnesses und Lore gewonnen. `knowledge_share` kann Information mit Provenienz weiterreichen; Offscreen-Gespräche erzeugen dabei **keinen wörtlichen Dialog** (`spokenText:null`). Freundschaft/Feindschaft ist ein Score/Label, kein vollwertiger Beziehungsprozess mit gemeinsamem Activity-State. Belege: [`app.js:44323`](../../app.js), [`app.js:46786`](../../app.js), [`app.js:46740`](../../app.js), [`app.js:44691`](../../app.js), [`worlds/perception.js:49`](../../worlds/perception.js).

## 12. Einfluss auf den Weltzustand

Ist-Zustand → `session.entityStates`/`locationStates`/Weltdefinition; Auswahl → Schedule, Goal, Receipt oder Agent; Prüfung → Access/Effects/Receipt; Ausführung → Journey oder Linked-/Structured-Reducer; Folgen → Entity-, Item-, Raum-, Beziehungs-/Wissensänderungen, Events/News; Speicherung → IndexedDB-Shard; Folgeturn → Prompt/Options aus aktuellem State. Diese Kette ist **für konkrete Effekte** vorhanden, nicht für alle NPC-Texthandlungen. Belege: [`app.js:36144`](../../app.js), [`app.js:46457`](../../app.js), [`app.js:46541`](../../app.js), [`app.js:3480`](../../app.js), [`app.js:36657`](../../app.js).

Der World Agent führt mehrere unabhängige Gruppen nacheinander aus; jede Gruppe wird per `attemptWorldStateMutation` validiert, erfolgreiche Gruppen können bleiben, während spätere scheitern. Die gesamte Agent-JSON-Antwort ist daher **nicht** atomar; `depends_on` steuert Abhängigkeiten. Der anschließende Save ist mit Commit/Rollback gekoppelt. Belege: [`app.js:47248`](../../app.js), [`app.js:47306`](../../app.js), [`app.js:47459`](../../app.js). Der normale Linked-Turn speichert den vorbereiteten Snapshot vor Veröffentlichung in den kanonischen Speicher; [`app.js:3517`](../../app.js).

## 13. Speicherung und Wiederherstellung

Eine Timeline serialisiert `entityStates`, `npcRelationships`, Overrides, Events, Clock, Geschichte und Snapshots als JSON-kompatible Daten. `HordeDB` schreibt World-Instance-Shards; `persistPreparedWorldTurn` schützt gegen stale Versionen und speichert den vorbereiteten Kandidaten. Der lokale Dateidienst schreibt pro World-/Timeline-ID eine `.liv_world`-Datei atomar, enthält World und Timeline und dient zusätzlich Export/Import; die Browser-Transaktion ist die Gameplay-Commit-Grenze. Belege: [`app.js:3361`](../../app.js), [`app.js:3480`](../../app.js), [`app.js:3520`](../../app.js), [`app.js:3222`](../../app.js), [`living_world_storage.py:216`](../../living_world_storage.py).

Neue Timelines legen eigene `entityStates` an; `sessionOrigin` filtert dynamisch erzeugte Menschen/Orte. `prepareCurrentWorldSession` behält gültige gespeicherte NPC-Orte, repariert fehlende/ungültige Orte aus der Definition und lässt Reisende mit `location:null` bestehen. `normalizeLivingWorldState` übernimmt authored Goals nur, wenn im State kein Goal gesetzt ist; es kürzt manche Event-/News-Listen und validiert Zeitplan-Overrides, normalisiert jedoch nicht jedes offene NPC-Feld. Belege: [`app.js:29398`](../../app.js), [`app.js:29462`](../../app.js), [`app.js:27819`](../../app.js), [`app.js:44805`](../../app.js), [`app.js:45079`](../../app.js).

Reroll/Versionsnavigation restauriert World-Turn-Snapshots mit Timeline-State und timeline-eigenen dynamischen Entities/Locations; neuere manuelle Ledger-Korrekturen bleiben absichtlich erhalten. Eine gelöschte oder regenerierte ältere Antwort ist damit nicht automatisch eine Neu-Simulation aller späteren Turns; die konkrete UI-Sequenz wurde hier nicht live getestet. Belege: [`app.js:31898`](../../app.js), [`app.js:32221`](../../app.js), [`app.js:32271`](../../app.js). Nicht persistiert werden Tätigkeitszeit/Dauer/Fortschritt, weil es hierfür keine allgemeinen Felder gibt. Ein `currentActivity`-String bleibt dagegen im Entity State erhalten, sofern gespeichert.

## 14. Prompt- und Kontextarchitektur

Vor dem Hauptaufruf werden Schedule und Tick ausgeführt, dann `allPresentNPCs` per **aktueller Spieler-Location** ermittelt und höchstens 16 Vordergrund-NPCs in Einzelperspektiven mit Profil, `currentActivity`, Outfit, Conditions, Disposition, Goal und ausgewählten Beobachtungen eingebracht. Der Scene Frame enthält alle lokalen aktiven NPC-IDs und Aktivitätstexte. Lore-, Orts- und Item-Kontext sowie Abwesendenliste werden ergänzt; private Informationen erhalten Wissensgrenzen. Belege: [`app.js:36144`](../../app.js), [`app.js:36176`](../../app.js), [`app.js:36326`](../../app.js), [`app.js:10546`](../../app.js), [`app.js:36657`](../../app.js).

Bei einer später im selben Turn bestätigten Spielerbewegung kann dieser Hauptprompt noch den **Ausgangsort** beschreiben. Der `resolvedIntentNarration`-Pfad setzt nach Commit einen **Zielort-Kontext** (`currentLocation`, Zielraumbeschreibung, `presentPeople` bis 10) auf. Er fordert nur allgemein, dass anwesende Leute antworten *können*; eine Pflicht, jede sichtbar anwesende Person bei bloßer Ankunft zu nennen, fehlt. Der direkte `deterministicNarration`-Pfad enthält im Paket gar keine Personen des Zielraums. Beide Fallbacks können generischen Bewegungs-/Receipt-Text liefern. Die Konfliktprüfung verwirft kanonwidrige Aussagen, erkennt eine ausgelassene Person aber nicht als Widerspruch. Belege: [`app.js:33974`](../../app.js), [`app.js:35390`](../../app.js), [`app.js:35412`](../../app.js), [`app.js:35602`](../../app.js), [`app.js:35618`](../../app.js), [`app.js:35646`](../../app.js).

**npc_b-Prüfpfad:** Für `I go to Cell 1.` wären zu prüfen: `turnPreflight`-Status/Protokoll → bestätigter `actor_move` nach `loc_cell_1` → `entityStates[npc_b].location` nach Tick/Journey → `deterministicNarration` **oder** `resolvedIntentNarration` in `worldCallDiagnostics` → beim zweiten Pfad `presentPeople`/Sichtbarkeit/10er-Cap → Fallback-Grund und gespeicherte Prosa. Der Fehlerbericht enthält nur Input und Output. Die wörtliche Fallback-Formel „Du erreichst Cell 1.“ stammt aus `worldMovementFallback`, doch der weitere Text muss aus einer anderen Narrationsstufe oder dem Modell kommen. Deshalb bleibt der konkrete Pfad offen. Der direkte Narrationspfad hat eine nachweisbare NPC-Kontextlücke; der andere kann npc_b trotz Übergabe unerwähnt lassen. Wenn `currentActivity` leer ist, gibt es keine Engine-Tätigkeit zu nennen. Zentraler Codeausschnitt (gekürzt):

```js
// app.js:35412-35421: Im direkten Bewegungs-Narrationspaket fehlen presentPeople/activities.
const packet = { playerIntent, confirmedSpeech, outputLanguage,
    origin, target, confirmedOutcome, confirmedSentence, route };
// app.js:33994-34002: Der andere Pfad führt Zielraum-Personen samt Tätigkeit.
return { id: npc.id, name: npc.name, visible, reachable,
    activity: npcState.currentActivity ?? npcState.activity ?? null, ... };
```

## 15. Performance und Skalierbarkeit

Der deterministische Goal-Tick iteriert über alle NPCs; lokale Optionsbildung scannt u. a. Entities, sodass ungünstige Welten mehr als linear kosten. Offscreen-Beziehungsdrift bildet bei gemeinsamem Raum alle Paare. Lange explizite Zeitsprünge laufen in 10-Minuten-Schritten; Background-Catch-up ist auf eine Woche begrenzt. Prompt-/Agent-Digests begrenzen Vordergrund-NPCs (16), Narrations-Personen (10), Agent-Goal-Choices (12) und Listen, vermeiden also einen Modellaufruf pro NPC. Ein optionaler Agent-Aufruf entsteht frühestens nach dem konfigurierten Intervall und bei Bedarf; Kosten für Main-/Narrationsmodell hängen stark von Protokoll und Provider ab. Belege: [`app.js:46767`](../../app.js), [`app.js:46795`](../../app.js), [`app.js:42009`](../../app.js), [`app.js:33974`](../../app.js), [`app.js:47127`](../../app.js), [`app.js:47054`](../../app.js), [`worlds/background-sim.js:39`](../../worlds/background-sim.js).

**Frischer isolierter Mikrobenchmark, Node 24.11.1, ein Raum, keine Items, alle NPCs mit demselben Goal:** je vier Durchgänge von `npcGoalOptions` über alle NPCs; angegeben ist der Median der drei warmen Durchgänge. Keine vollständige Turn-/LLM-/Speicher-/Ladezeitmessung. Die Session-Größe ist nur `JSON.stringify` der minimalistischen Fixture, keine reale Save-Größe.

| NPCs | `npcGoalOptions` warm | Fixture-Session | Bewertung |
|---:|---:|---:|---|
| 10 | 0,10 ms | 0,6 KiB | unkritisch in dieser Fixture |
| 50 | 0,94 ms | 2,9 KiB | unkritisch in dieser Fixture |
| 100 | 3,84 ms | 5,7 KiB | Wachstum sichtbar |
| 500 | 111,39 ms | 28,8 KiB | spürbarer Hauptthread-Block möglich |
| 1.000 | 464,72 ms | 57,6 KiB | für einen Tick problematisch, schon ohne weitere Systeme |

Diese Zahlen dürfen nicht auf reale 1.000-NPC-Spielzüge hochgerechnet werden: Profile, Items, Beobachtungen, Lore, Beziehungs-Paare und Serialisierung fehlen. CPU, RAM, tatsächliche Token, LLM-Latenz und Ladezeiten für reale Welten bleiben **NOT VERIFIED**. Das Architekturziel „große lebendige Welten“ ist für 500/1.000 NPCs anhand der isolierten Optionskosten noch nicht belastbar erfüllt.

## 16. Vollständige Funktionsmatrix

Legende: `I` IMPLEMENTED, `P` PARTIALLY IMPLEMENTED, `N` NARRATIVE ONLY, `D` DATA STRUCTURE ONLY, `–` NOT IMPLEMENTED, `?` NOT VERIFIED. „Persistenz“ meint den aktuellen Timeline-State bei erfolgreichem Save; „Test“ bezieht sich nur auf **frisch ausgeführte** isolierte Tests. Quellen und Handler sind so konkret angegeben, dass die Einstufung überprüfbar bleibt.

| Funktion | Status | Informationsquelle | Modul / Funktion | Hoheit | Auslöser | Weltzustand | Persistenz | Test | Problem | Beleg |
|---|---|---|---|---|---|---|---|---|---|---|
| ID/Name/Persona | I | Weltdefinition | `sessionNpcs`, Prompt | STATIC | Session/Turn | nein | Weltdefinition | Code | kein dynamisches Profil | `app.js:41907,36326` |
| Startort | I | `startLocation` | `prepareCurrentWorldSession` | ENGINE | neuer/alter Save | NPC-Ort | ja | Code | invalides Ziel wird geheilt | `app.js:27722,27819` |
| aktueller Ort | I | Entity State | `sessionNpcs`, Journey, Receipt | HYBRID | Turn/Reise | ja | ja | Goal-Test | mehrere Schreiber | `app.js:36176,47741` |
| Position im Raum | – | — | — | NOT IMPLEMENTED | — | nein | nein | — | kein Koordinatenmodell | `app.js:10546` |
| `currentActivity` | P | Schedule/Receipt/Journey | `syncNPCSchedules`, Patch | HYBRID | Turn/Receipt | Text | ja | Code | kein Lebenszyklus | `app.js:47816,11986` |
| Aktivität Start/Dauer/Fortschritt | – | — | — | NOT IMPLEMENTED | — | nein | nein | — | kein allgemeines Modell | `app.js:10552,47741` |
| Tätigkeiten aus Raumfunktion ableiten | – | Raumtext nur Prompt | kein Activity-Selector | NOT IMPLEMENTED | — | nein | nein | — | freie Prosa möglich | `app.js:36294`, `worlds/npc-goal-actions.js:334` |
| Tätigkeit unterbrechen/fortsetzen | – | — | — | NOT IMPLEMENTED | — | nein | nein | — | nur Goal-Unterbrechung | `app.js:46371` |
| Goal-Schritt unterbrechen/fortsetzen | P | Entity Goal | `advanceNpcGoals` | ENGINE | Turn | Goal-State | ja | Reaction-Test | keine allgemeine Tätigkeit | `app.js:46371-46390` |
| authored Zeitplan | I | Welt/Override | `syncNPCSchedules` | ENGINE+STATIC | Uhrzeit | Ort/Tätigkeit | ja | Code | Modul-/HUD-Gate | `app.js:47741-47826` |
| freie NPC-Goal-Wahl | P | Goal/State/Agent | `decideNpcGoalStep`, `acceptNpcGoalProposal` | HYBRID | Tick/Agent | ggf. Effekte | ja | Decision-Test | begrenzter Optionsraum | `worlds/npc-goal-actions.js:451,485` |
| authored Goal-Aktion | I | `goalActionSteps` | `executeNpcGoalStep` | ENGINE+STATIC | Tick | Entity/Objekt/Raum | ja | Goal-Test | nur registrierte Effekte | `app.js:46425`, `worlds/npc-goal-actions.js:731` |
| Legacy-Goal-Beat | N | `goalSteps` | `advanceNpcGoals` | ENGINE für Zahl, NARRATIVE für Ereignis | Tick | News/Progress | ja | Progress-Test | Text ist kein Effekt | `app.js:46617-46695` |
| Bewegung über Route | I | Schedule/Goal/Agent | `startNpcJourney`, `worldNpcJourneyEdge` | HYBRID | Tick/Agent | Ort/Journey | ja | Goal-Test | Pfad kann unterwegs blockieren | `app.js:47515,47699` |
| Türen/Access prüfen | I | Exit/State/Inventar | `worldNpcCanMove`, Reducer | ENGINE | Bewegung | Tür/Ort | ja | Goal-Test | keine Allzweck-Physik | `app.js:23881,42850` |
| Item aufnehmen/ablegen/geben | I | lokale Items/Inventar | `npcGoalOptions`, Linked Reducer | ENGINE | Goal/Agent | Item-Besitz | ja | Goal-Test | im Zielkontext begrenzt | `worlds/npc-goal-actions.js:361-415` |
| Item verbrauchen | P | Registry-Effekt | `item_consume.npcAction` | ENGINE | Goal | Bestand | ja | Multi-Goal-Browser FAIL | Goal-Name trifft auch Ablegeoption | `worlds/effect-registry.js:92`, `worlds/npc-goal-actions.js:473` |
| Item herstellen/reparieren | – | — | — | NOT IMPLEMENTED | — | nein | nein | — | kein generischer Prozess | `worlds/effect-registry.js:92-146` |
| Raum reinigen/verändern | P | Agent/Receipt | `location_state_updates` | HYBRID | Agent/Receipt | Bedingungen | ja | Code | kein Reinigungsvorgang | `app.js:47396,44952` |
| Körperstatus/Conditions | P | Receipt/World-Agent ausgenommen | `npc_status_changes`, `entity_updates` | HYBRID | Szene | NPC-State | ja | Code | keine autonome Physiologie | `app.js:42837,36336` |
| Hunger/Durst/Müdigkeit/Energie/Stress | D | authored `needs`/State möglich | `priorityRuleScore`, Agent-Digest | STATIC/LLM | Goal-Wahl | keine Bedarfsticks | ggf. Daten | Code | keine Aktualisierung | `worlds/npc-goal-actions.js:102`, `app.js:47148` |
| Emotion/Mood | N | Persona/Prosa | Turn-LLM | LLM | Szene | nein | Geschichte | — | kein Mood-State | `app.js:36326` |
| Kleidung/Outfit | P | Receipt/Entity State | NPC-Kontext, Patch | HYBRID | Szene | NPC-State | ja | Code | keine autonome Auswahl | `app.js:36336,11986` |
| NPC-Spieler-Disposition | P | Entity State/Receipt | `processStructuredActions` | HYBRID | Szene | Entity-State | ja | Code | keine volle Emotion | `app.js:36341,42094` |
| NPC-NPC-Beziehung | I | Welt-Seed/Session | `npcRelationships`, Drift | HYBRID | Turn/Agent | Relation | ja | Code | Score abstrahiert Kontakt | `app.js:44323,46786` |
| persönliche Beobachtung | I | bestätigtes Event | `perceiveConfirmedEvent`, `addNpcKnowledge` | ENGINE | Event | Wissen | ja | Reaction-Test | Wahrnehmungsregeln nötig | `worlds/perception.js:49`, `app.js:44691` |
| Offscreen-Informationsaustausch | I | Beobachtungen | `knowledge_share` | ENGINE | Tick/Kopräsenz | Wissen/Event | ja | Knowledge-Test | kein Wortlaut | `app.js:46699-46765` |
| Offscreen-Gesprächswortlaut | – | — | — | NOT IMPLEMENTED | — | nein | nein | Code | `spokenText:null` | `app.js:46740-46745` |
| gemeinsame Tätigkeit/Konkurrenz | – | — | — | NOT IMPLEMENTED | — | nein | nein | — | kein Ressourcen-Lock | `app.js:10552`, `worlds/npc-goal-actions.js:334` |
| Fraktion/Goal-Fortschritt | P | Welt/Session | `runLivingWorldTick` | HYBRID | Turn/Agent | Faktion/Raum | ja | Code | abstrakter Fortschritt | `app.js:46835` |
| World-Agent-Entwicklung | P | Digest/LLM | `runWorldAgent` | HYBRID | Intervall/Bedarf | validierte Effekte | ja | Code | optional, Fehler skippt | `app.js:47064,47357` |
| Zielraum-NPCs an `resolvedIntentNarration` | P | Entity State | `worldResolvedIntentPeople` | ENGINE→LLM | bestätigte Bewegung | nur Prosa | Geschichte | Code | 10er-Cap, keine Erwähnungspflicht | `app.js:33974,35618` |
| Zielraum-NPCs an `deterministicNarration` | – | — | `narrateConfirmedMovement` | NOT IMPLEMENTED | bestätigte Bewegung | nein | — | Code | NPCs fehlen im Paket | `app.js:35412-35439` |
| Narration gegen State prüfen | P | Text/State | `worldFinalNarrativeConflicts` | ENGINE | nach LLM | nein | — | Code | Auslassung bleibt möglich | `app.js:35646` |
| Timeline-Save/Reload | I | Session/World | `persistPreparedWorldTurn`, `HordeDB` | ENGINE | Commit | alle gespeicherten Felder | ja | JSON-Roundtrip; kein App-Restart | reale Neustartprüfung offen | `app.js:3520,3361` |
| Reroll-Snapshot | P | Turn-Snapshot | `restoreWorldTurnState` | ENGINE | Versionswechsel | Welt/Session | ja | Code | ältere Turnketten nicht live geprüft | `app.js:32221` |

## 17. Praktische Testergebnisse

**Ausführung:** Node 24.11.1 im aktiven Working Tree. Die isolierten Node-Tests `world_npc_goal_actions`, `world_npc_reactions`, `worlds2_look_arrival`, `world_npc_goal_decision`, `world_npc_goal_priority`, `world_npc_goal_progress`, `world_npc_knowledge_recall`, `world_knowledge_share`, `world_session_boundary`, `world_turn_transaction` und `timeline_life_seed` (jeweils `scratch/*_audit.js`) liefen mit Exit 0. Mit lokalem Chrome in temporärem Profil bestanden die Browser-Fixtures `world_npc_goal_tick`, `world_npc_reactions`, `worlds2_prompt_and_npc`, `worlds2_persistence`, `world_knowledge_share_persistence`, `worlds2_introduced_arrival_repair`, `worlds2_atomic_turn_persistence`, `worlds2_dawn_wait_receipt` und `world_phase4_time` (jeweils `scratch/*_browser_audit.js`). Das sind Fixture-Tests ohne Live-LLM und ohne produktive Spielstände.

**Fehlgeschlagene/ausgefallene Tests:** `world_npc_multi_goal_browser_audit.js` scheiterte zweimal reproduzierbar an Zeile 103: Beim ersten Tick hatte `eater.inventory.length` den Wert 1 statt 0. Für dasselbe Item gibt es „put down Ration“ und „consume Ration“; `decideNpcGoalStep` filtert nur nach Itemnamen und akzeptiert genau einen Treffer. Somit wird „Consume ration“ ohne Agent-Vorschlag nicht gewählt. Belege: [`worlds/npc-goal-actions.js:376`](../../worlds/npc-goal-actions.js), [`worlds/effect-registry.js:92`](../../worlds/effect-registry.js), [`worlds/npc-goal-actions.js:473`](../../worlds/npc-goal-actions.js). `worlds2_route_closure_browser_audit.js` scheiterte bereits im Testaufbau: `sess.locationStates.causeway` war vor dem Setzen von `.conditions` nicht angelegt; dies bestätigt keinen Engine-Routenfehler. `world_real_save_continuation_audit.js` verlangte kopierte `.horde_campaign`-Archive und startete ohne diese nicht. Der zunächst fehlende Playwright-Standardbrowser wurde durch lokalen Chrome ersetzt.

Die folgenden 24 Prüfpunkte dokumentieren jeweils Aufbau, Aktion, Soll, Ist, State/Save, LLM, Ergebnis und Reproduzierbarkeit. „Codepfad“ bedeutet **nicht ausgeführt**. Eine separat neu aufgebaute Live-Session wurde nicht verwendet.

### NPC-01 — Raum mit einem NPC

Aufbau: isolierte Welt mit Spieler in Nachbarraum und einem NPC im Ziel; Aktion: `I go to Cell 1.`; Soll: nach bestätigtem Move steht der NPC im wahrnehmbaren Ziel-Cast. Ist: `worlds2_introduced_arrival_repair_browser_audit.js` bestätigt eine andere namentliche Ankunft samt Reload; npc_b selbst und direkter `deterministicNarration`-Output wurden nicht live ausgeführt. State/Save: Fixture-Arrival persistiert; LLM: simuliert, kein Live-Modell. Ergebnis **PASS für Reparaturfixture, npc_b NOT VERIFIED**; [`app.js:33974`](../../app.js), [`app.js:35412`](../../app.js), [`scratch/worlds2_introduced_arrival_repair_browser_audit.js`](../../scratch/worlds2_introduced_arrival_repair_browser_audit.js).

### NPC-02 — Mehrere NPCs

Aufbau: mehrere NPCs am Ziel; Aktion: Raum betreten; Soll: vollständiger wahrnehmbarer Cast. Ist: Hauptprompt wählt bis 16 Vordergrund-NPCs, Ziel-Narration höchstens 10. State/Save: keine NPC-Änderung; LLM: nicht aufgerufen. Ergebnis **PARTIALLY IMPLEMENTED, Live-Test NOT VERIFIED**; Cap reproduzierbar aus [`app.js:36178`](../../app.js), [`app.js:33977`](../../app.js).

### NPC-03 — NPC ohne Tagesplan

Aufbau: Goal-Testfigur ohne Schedule; Aktion: `decideNpcGoalStep`; Soll: mögliche Goal-Aktion unabhängig vom Schedule. Ist: Node-Decision-Test PASS; lokale Option/Route wird gewählt oder bei verschlossener Tür blockiert. State/Save: Test arbeitet auf Kopien, kein produktiver Save. LLM: 0. Ergebnis **PASS für Goal-Pfad, allgemeine Tätigkeit NOT IMPLEMENTED**; [`scratch/world_npc_goal_decision_audit.js`](../../scratch/world_npc_goal_decision_audit.js), [`worlds/npc-goal-actions.js:451`](../../worlds/npc-goal-actions.js).

### NPC-04 — Weggehen und nach Zeit zurückkehren

Aufbau: zwei Räume, Schedule/Goal, fortgeschrittene Uhr; Aktion: weggehen/return; Soll: neuer Ort/Goal-Zustand bleibt. Ist: Tick-/Scheduler-Code und Browser-Background-Zeit/Reload geprüft, aber keine Abwesenheits-und-Rückkehr-Sequenz. State/Save/LLM: spezifische Folge nicht gemessen. Ergebnis **NOT VERIFIED für Gesamtfall**; [`app.js:36152`](../../app.js), [`app.js:47741`](../../app.js).

### NPC-05 — definierter Tagesablauf

Aufbau: authored `schedule`; Aktion: Uhrzeitgrenze überschreiten; Soll: gültige Route/Journey, Aktivitätstext. Ist: Schedule-Implementierung geprüft; `world_phase4_time_browser_audit.js` bestätigt Pause/fortgesetzte Background-Zeit und IndexedDB-Reload, aber nicht einen konkreten NPC-Schedule-Grenzfall. State/Save/LLM: `journey`/`currentActivity` codebelegt, spezifischer Move offen, LLM 0 im Scheduler. Ergebnis **Codepfad vorhanden, spezifischer Test NOT VERIFIED**; [`app.js:47741`](../../app.js).

### NPC-06 — NPC kann Raum nicht verlassen

Aufbau: Store mit verschlossener Archive-Tür, NPC ohne Schlüssel; Aktion: Move-Goal-Step; Soll: kein Ortswechsel. Ist: Node-Goal-Test PASS; blocked, Ort bleibt. State/Save: keine Kandidatenpublikation bei Fehler; LLM 0. Ergebnis **PASS (isoliert)**; [`scratch/world_npc_goal_actions_audit.js`](../../scratch/world_npc_goal_actions_audit.js), [`app.js:47703`](../../app.js).

### NPC-07 — benötigter Gegenstand fehlt

Aufbau: Goal „Schlüssel aufnehmen“, Schlüssel-State ohne lokalen Ort; Aktion: `executeNpcGoalStep`; Soll: kein Item/Unlock. Ist: PASS, Inventar leer. State/Save: keine Änderung; LLM 0. Ergebnis **PASS (isoliert)**; [`scratch/world_npc_goal_actions_audit.js`](../../scratch/world_npc_goal_actions_audit.js).

### NPC-08 — zwei NPCs allein

Aufbau: Offscreen-Sender/Empfänger mit Beobachtung; Aktion: `knowledge_share`-Option; Soll: Information bei Empfänger und Event. Ist: Node-Test PASS für Lieferung/Provenienz/Reload, Browser-Reaktion PASS für Offscreen-Aktion und Browser-Persistenz PASS für atomaren Commit/Reload. State/Save: Beobachtung im Browser-Reload erhalten; LLM 0. Ergebnis **PASS für diese Teilpfade; vollständige gemeinsame Activity-Szene NOT VERIFIED**; [`app.js:46699`](../../app.js), [`scratch/world_knowledge_share_persistence_browser_audit.js`](../../scratch/world_knowledge_share_persistence_browser_audit.js).

### NPC-09 — NPC verändert Gegenstand

Aufbau: Schlüssel, verschlossene Tür, Goal-Schritte; Aktion: aufheben/öffnen; Soll: Besitz/Unlock geändert. Ist: Node-Goal-Test PASS. State/Save: Kandidat nach jedem Schritt JSON-serialisiert und neu geladen; LLM 0. Ergebnis **PASS (isoliert)**; [`scratch/world_npc_goal_actions_audit.js`](../../scratch/world_npc_goal_actions_audit.js).

### NPC-10 — speichern und erneut laden

Aufbau: Goal-/Knowledge-Fixtures; Aktion: JSON-Roundtrip zwischen Schritten und Browser-Reload; Soll: Goal/Ort/Inventar/Beobachtung bleiben. Ist: Goal-/Knowledge-Node-Tests sowie Browser-Persistenz- und Knowledge-Share-Persistenztests PASS. State/Save: IndexedDB-Reload in Browser-Fixture; echter App-Neustart/Dateidienst nicht geprüft. LLM 0. Ergebnis **PASS für Fixture-Save/Reload, Produktiv-Neustart NOT VERIFIED**; [`scratch/worlds2_persistence_browser_audit.js`](../../scratch/worlds2_persistence_browser_audit.js), [`scratch/world_knowledge_share_persistence_browser_audit.js`](../../scratch/world_knowledge_share_persistence_browser_audit.js).

### NPC-11 — vollständiger Neustart

Aufbau/Aktion: kopierte Save-Datei und Neustart erforderlich; Soll: vollständige Wiederherstellung; Ist: nicht ausgeführt. `world_real_save_continuation_audit.js` verlangt Archivargumente und brach deshalb mit Assertion ab. State/Save/LLM: nicht beobachtet. Ergebnis **NOT VERIFIED**; [`scratch/world_real_save_continuation_audit.js`](../../scratch/world_real_save_continuation_audit.js), [`app.js:3361`](../../app.js).

### NPC-12 — mehrere Stunden Zeitsprung

Aufbau: Goal-/Schedule-Welt; Aktion: Uhr mehrere Stunden; Soll: nachvollziehbare Zwischenaktionen. Ist: 10-Minuten-Loop codebelegt; `worlds2_dawn_wait_receipt_browser_audit.js` bestätigt einen Dawn-Wait mit Frist-/Persistenzprüfung, aber keinen mehrstündigen NPC-Activity-Verlauf. State/Save: Dawn-Fixture persistiert, NPC-Verlauf nicht gemessen; LLM simuliert. Ergebnis **PARTIAL für Uhr/Frist, NPC-Fall NOT VERIFIED**; [`app.js:46767`](../../app.js), [`scratch/worlds2_dawn_wait_receipt_browser_audit.js`](../../scratch/worlds2_dawn_wait_receipt_browser_audit.js).

### NPC-13 — mehrere Tage Zeitsprung

Aufbau: wie NPC-12, längerer Sprung; Aktion: Tage vor; Soll: konsistente Entwicklung ohne unangemessene Laufzeit. Ist: keine End-to-End-Messung, Background-Cap codebelegt. State/Save/LLM: nicht gemessen. Ergebnis **NOT VERIFIED**; [`worlds/background-sim.js:39`](../../worlds/background-sim.js), [`app.js:46767`](../../app.js).

### NPC-14 — widersprüchlicher LLM-State

Aufbau: simulierte ungültige Agent-/Receipt-Antwort; Aktion: Handler aufrufen; Soll: Ablehnung/Rollback. Ist: Validierungs-/Rollback-Code geprüft, keine neue Injection-Testserie. State/Save/LLM: keine Antwort eingespeist. Ergebnis **NOT VERIFIED**; [`app.js:47211`](../../app.js), [`app.js:47306`](../../app.js), [`app.js:11296`](../../app.js).

### NPC-15 — LLM-Aufruf scheitert

Aufbau: Provider-Fehler simulieren; Aktion: Agent-/Narrationsrequest; Soll: keine unbestätigte Änderung, Fallback/Log. Ist: Catch-/Fallback-Code geprüft, kein Providerfehler ausgelöst. State/Save/LLM: nicht beobachtet. Ergebnis **NOT VERIFIED**; [`app.js:35640`](../../app.js), [`app.js:40978`](../../app.js).

### NPC-16 — vergangenen Spielzug löschen

Aufbau: Timeline mit mehreren Turns; Aktion: alte Nachricht löschen; Soll: keine inkonsistente NPC-Gegenwart. Ist: Snapshot-Code geprüft, kein UI-Löschtest. State/Save/LLM: nicht beobachtet. Ergebnis **NOT VERIFIED**; [`app.js:32221`](../../app.js).

### NPC-17 — Antwort regenerieren

Aufbau: zwei Turnversionen; Aktion: Reroll; Soll: NPC-State zur gewählten Version. Ist: `restoreWorldTurnState` und Versionsnavigation codebelegt, kein End-to-End-Lauf. State/Save/LLM: nicht beobachtet. Ergebnis **NOT VERIFIED**; [`app.js:31898`](../../app.js), [`app.js:32221`](../../app.js).

### NPC-18 — zweite Timeline

Aufbau: gleiche Welt, zwei Session-IDs; Aktion: neue Timeline; Soll: getrennte Entity States. Ist: `createNewWorldSession` erzeugt eigene `entityStates`; `world_session_boundary_audit.js` bestätigt read-only Lookup, Stale-ID-Recovery und explizite Timeline-Vorbereitung; `world_turn_transaction_audit.js` prüft Cross-Timeline-Guards. Voller Wechsel mit zwei NPC-Spielständen nicht ausgeführt. State/Save: Session-Liste je World-Instance; LLM 0. Ergebnis **PASS für Grenzen, Gesamtfall NOT VERIFIED**; [`app.js:29417`](../../app.js), [`scratch/world_session_boundary_audit.js`](../../scratch/world_session_boundary_audit.js).

### NPC-19 — Tätigkeit unterbrechen

Aufbau: NPC mit Goal-Fortschritt; Aktion: `goalAutonomy:'paused'`; Soll: Goal-Progress unterbrochen. Ist: Node- und Browser-Goal-Tick-Tests PASS für Goal-Unterbrechung. Allgemeine `currentActivity`-Unterbrechung existiert nicht. State/Save: Goal-Status in Fixture; LLM 0. Ergebnis **PASS nur für Goal, Tätigkeit NOT IMPLEMENTED**; [`scratch/world_npc_goal_tick_browser_audit.js`](../../scratch/world_npc_goal_tick_browser_audit.js), [`app.js:46371`](../../app.js).

### NPC-20 — Tätigkeit fortsetzen

Aufbau: unterbrochenes Goal; Aktion: Autonomie wieder aktiv; Soll: Goal-Schritt wiederaufnehmen. Ist: Node- und Browser-Goal-Tick-Tests PASS; kein allgemeiner Aktivitätsfortschritt. State/Save: Goal-Progress in Fixture; LLM 0. Ergebnis **PASS nur für Goal, Tätigkeit NOT IMPLEMENTED**; [`scratch/world_npc_goal_tick_browser_audit.js`](../../scratch/world_npc_goal_tick_browser_audit.js), [`app.js:46384`](../../app.js).

### NPC-21 — nicht wahrnehmbarer Ort

Aufbau: Event in entferntem Raum, NPC außerhalb Sensorreichweite; Aktion: `perceiveConfirmedEvent`; Soll: keine Kenntnis. Ist: Reaction-Test PASS, ferner `world_knowledge_share_audit.js` PASS für Privacy/Range. State/Save: entfernte Beobachtung bleibt aus; LLM 0. Ergebnis **PASS für Wahrnehmungskomponente, Narration NOT VERIFIED**; [`scratch/world_npc_reactions_audit.js`](../../scratch/world_npc_reactions_audit.js), [`worlds/perception.js:49`](../../worlds/perception.js).

### NPC-22 — zwei NPCs wollen dasselbe Item

Aufbau: Schlüssel bereits bei anderem NPC; Aktion: Goal-Pickup; Soll: keine Duplikation. Ist: Goal-Test PASS, Inventar des zweiten NPCs leer. State/Save: keine Änderung; LLM 0. Ergebnis **PASS (isoliert)**; [`scratch/world_npc_goal_actions_audit.js`](../../scratch/world_npc_goal_actions_audit.js).

### NPC-23 — NPC beeinflusst anderen NPC

Aufbau: Sender/Empfänger und Observation; Aktion: `knowledge_share`; Soll: Empfängerwissen geändert. Ist: Knowledge-Share-Test PASS, inklusive Relay/Reload. Physischer Status-/Inventar-Effekt auf anderen NPC nicht getestet. State/Save: Observation per JSON-Roundtrip; LLM 0. Ergebnis **PASS für Wissen, sonst NOT VERIFIED**; [`scratch/world_knowledge_share_audit.js`](../../scratch/world_knowledge_share_audit.js).

### NPC-24 — größere Welt

Aufbau: 10/50/100/500/1.000 NPCs in einem Raum, keine Items; Aktion: Optionsbildung je NPC viermal; Soll: skalierbarer Tick; Ist: 0,10/0,94/3,84/111,39/464,72 ms warm, siehe Kapitel 15. State/Save: nur minimale JSON-Größe, kein Persistenzlauf; LLM 0. Ergebnis **PASS als Mikrobenchmark, vollständige Simulation NOT VERIFIED**; [`worlds/npc-goal-actions.js:334`](../../worlds/npc-goal-actions.js).

## 18. Identifizierte Fehler

| Priorität | Befund | Beleg und Reichweite |
|---|---|---|
| HIGH | Direkter Bewegungs-Narrationspfad erhält gar keine Zielraum-NPCs; der andere Ankunftspfad kann eine übergebene Person auslassen, ohne dass der Konfliktprüfer dies als Fehler erkennt. npc_b-Output illustriert das Symptom; Einzelpfad noch offen. | [`app.js:35412`](../../app.js), [`app.js:35618`](../../app.js), [`app.js:35646`](../../app.js) |
| MEDIUM | `currentActivity` kann Schedule-Text, Receipt-Text oder Reise-Text sein; kein gemeinsamer Zeitpunkt/Provenienz/Verfallsregel. | [`app.js:47716`](../../app.js), [`app.js:11986`](../../app.js), [`app.js:47724`](../../app.js) |
| MEDIUM | Legacy-Goal-Beat formuliert eine Handlung als Weltnews, obwohl nur Progresszahl verändert wurde. | [`app.js:46617`](../../app.js), [`app.js:46632`](../../app.js) |
| MEDIUM | Hauptprompt bei im selben Turn noch nicht bestätigter Reise beschreibt den Ausgangsort; Nach-Narration hat abweichende, kürzere Zielrauminformation. | [`app.js:36173`](../../app.js), [`app.js:35469`](../../app.js) |
| MEDIUM | Fehlende/ungültige gespeicherte NPC-Orte werden aus `startLocation` repariert; diese Migration kann bei geänderter Geografie historische Absicht verlieren. Für gültige Orte nicht zutreffend. | [`app.js:27828`](../../app.js) |
| MEDIUM | Freies Goal „Consume ration“ bleibt trotz eigenem Item und registriertem `item_consume` unentschieden, weil „put down Ration“ denselben Zielnamen trifft. Browser-Fixture scheiterte zweimal identisch. | [`scratch/world_npc_multi_goal_browser_audit.js:103`](../../scratch/world_npc_multi_goal_browser_audit.js), [`worlds/npc-goal-actions.js:473`](../../worlds/npc-goal-actions.js) |
| LOW | Route-Closure-Browser-Fixture setzt `locationStates.causeway.conditions`, bevor dieser Raumstate angelegt ist; der Test erreicht die beabsichtigte Assertion nicht. | [`scratch/worlds2_route_closure_browser_audit.js:54`](../../scratch/worlds2_route_closure_browser_audit.js) |

## 19. Identifizierte Architekturdefizite

1. **Fehlende Komponente (HIGH):** orts- und ressourcenabhängiger Aktivitäts-Lebenszyklus. Das bestehende Goal-/Effect-Registry-System bietet nutzbare Handlungsvoraussetzungen, aber keine Tätigkeit mit Dauer/Fortschritt/Unterbrechung. Eine separate Engine sollte erst nach Prüfung einer Erweiterung von Goal-/Effect-Metadaten erwogen werden.
2. **Integrationslücke (HIGH):** `deterministicNarration` bekommt keinen Ziel-Cast; `resolvedIntentNarration` bekommt ihn, stellt die Erwähnung aber nicht sicher. Ein Präsenz-Check sollte wahrnehmbare Personen und aktuelle Zustände gegen die Ausgabe prüfen.
3. **Doppelte semantische Quellen (MEDIUM):** Schedule-, Goal-, Receipt- und Journey-Texte schreiben `currentActivity`; Goal-Progress verwaltet daneben einen unabhängigen Status. Explizite Vorrang-/Provenienzregeln fehlen für Tätigkeiten.
4. **Teilweise virtuelle Offscreen-Handlungen (MEDIUM):** Legacy-Goal-News und abstrakte Beziehungsdrift suggerieren Ereignisse ohne passenden physisch/sozial aufgelösten Vorgang. Nicht jede Nachricht ist ein bestätigter Welt-Effekt.
5. **Skalierbarkeit (MEDIUM):** Entity-Scans pro NPC und quadratische Paarbildung bei Kopräsenz. 1.000-NPC-Mikrofixture brauchte 465 ms allein für Optionsbildung.
6. **Testabdeckung (MEDIUM):** Die vorhandenen Node-Tests prüfen gute Komponenten, aber die 24 geforderten gesamten Spielpfade, echte Saves/Neustarts/LLM-Fehler und npc_b-Reproduktion sind nicht vollständig durchführbar/abgedeckt.
7. **Optionsmehrdeutigkeit (MEDIUM):** Der freie Goal-Selector betrachtet das Zielnomen, aber nicht das Handlungsverb. Dadurch konkurrieren `item_consume`, Ablegen und weitere Aktionen für dasselbe Item; der Test `world_npc_multi_goal_browser_audit.js` zeigt eine unterlassene Verbrauchshandlung.

## 20. Empfehlungen und priorisierter Entwicklungsplan

1. **Fehleranalyse und Testabdeckung — HIGH:** Eine Kopie des betroffenen npc_b-Spielstands mit Turn-Diagnostik prüfen. Isolierten Ankunftstest für `scene_draft_v3`, direkten Textmove und Exit-Button erstellen; Ziel-Frame, `presentPeople`, Sichtbarkeit und Fallback-Ausgabe vergleichen. Kein Produktionssave verändern.
2. **Integration vorhandener Komponenten — HIGH:** Raumankunft nach Commit an einem einzigen kanonischen Ziel-Scene-Frame ausrichten. Auch den direkten Bewegungs-Narrationspfad mit wahrnehmbarem Ziel-Cast speisen. NPC-Präsenz als überprüfbare Ausgabebedingung definieren; Hidden-/Inaudible-Grenzen erhalten. Ein Fallback sollte nur wahrnehmbare Fakten verwenden.
3. **Erweiterung vorhandener Komponenten — HIGH:** `currentActivity` mit Quelle, Startzeit, Gültigkeit und eventuell Ziel-/Effekt-Bezug ausstatten; zuerst Schedule/Goal/Journey/Receipt-Arbitration festlegen. Danach ortsbezogene Activity-Optionen an bestehende Effect-Registry und Access-/Item-Prüfer anbinden. Generische „schlafen/kochen“-Listen sind als Hauptmodell nicht erforderlich.
4. **Architekturverbesserung — MEDIUM:** Für Aktivitätsdauer, Unterbrechung und Ressourcenreservierung ein kleines gemeinsames Zustandsprotokoll definieren. Erst wenn die vorhandenen Goal-/Linked-Actions dies nicht sauber tragen, eine neue Komponente planen. Legacy-Goal-Beats als unbestätigte Fortschrittsmeldungen kennzeichnen.
5. **Persistenz und Tests — MEDIUM:** Save/Reload, App-Neustart, Reroll, Löschung und zwei Timelines mit isolierten Kopien automatisieren; Browserruntime bereitstellen. Fehler- und Invalid-LLM-Injection auf Rollback und Abwesenheit unbestätigter Prosa prüfen.
6. **Fehlerbehebung — MEDIUM:** Im vorhandenen `decideNpcGoalStep` bei mehreren Optionen zum selben Objekt die Handlung („consume“ versus „put down“) berücksichtigen und den reproduzierbar scheiternden Multi-Goal-Test als Gate nutzen. Die Route-Closure-Testfixture braucht einen angelegten `locationStates.causeway`, bevor sie einen Engine-Befund liefern kann.
7. **Performance — MEDIUM:** Lokale Item-/NPC-Indizes pro Tick und Paarbegrenzung für große Räume evaluieren. Langzeitsprung als zustandsbasierte Event-/Schedule-Sprünge statt jedes 10-Minuten-Intervalls prüfen. Reale 10–1.000-NPC-Welten mit CPU, Heap, Save-Größe, Prompt-Tokens und Latenz messen, bevor Architekturgrenzen festgelegt werden.

### Antworten auf die abschließenden Kernfragen

1. **Tatsächlich simuliert:** Schedule/Journey, Goal-Auswahl und bestätigte Linked-Effekte, Eventfristen, Wissenstransfer, Beziehungs-/Fraktionsdrift.
2. **Lediglich erzählt:** freie Raumtätigkeiten ohne Zustand, Legacy-Goal-Beats als konkrete Handlung, ungeprüfte atmosphärische Details.
3. **Verhaltensgrundlagen:** authored Profil/Goal/Schedule, Entity State, Ort/Objekte/Route, Beobachtungen, Beziehungen, Zeit, Regelmodule.
4. **Herkunft:** Weltdefinition, Editor, Starting Life, Timeline-State, Events/History/Lore sowie validierte LLM-Vorschläge.
5. **Entscheidungshoheit:** Engine über Zustandscommit; LLM über Prosa und begrenzte Vorschläge; authored Daten steuern Ausgangslage.
6. **Unbeobachtet:** Goal-/Event-/Wissen-/Beziehungslogik auf echten Turns; Away-Time primär Schedule-Zeitnachholung.
7. **Aktuelle Tätigkeit:** Schedule/Journey/Receipt schreiben Text, sonst oft keine explizite Tätigkeit; Goal-Schritt ist eigener State.
8. **Raumabhängigkeit:** lokale physische Goal-Optionen ja; generelle Tätigkeitenauswahl aus Raumfunktion nein.
9. **Weltändernde NPC-Aktionen:** bestätigte Movement-, Item-, Interactable-, Knowledge- und strukturierte Beziehungs-/Raum-/Fraktions-Updates.
10. **Dauerhaft:** erfolgreich gespeicherte Timeline-Felder und World-Dynamik; bloße Prosa nur als History/Ledger, nicht als physischer Zustand.
11. **Verlust beim Laden:** kein belegter Verlust gültiger `currentActivity`-/Ortsfelder; fehlende allgemeine Tätigkeitsdetails konnten nie restauriert werden; invalides `location` kann repariert werden.
12. **npc_b:** konkreter Pfad **NOT VERIFIED**. Ein direkter Bewegungs-Prompt enthält keine Ziel-NPCs; der zweite kann eine übergebene Person weglassen. Fehlender Aktivitätstext ist ebenfalls möglich.
13. **Unvollständig verbunden:** Schedule-/Goal-/Receipt-Tätigkeit, Ziel-Scene-Frame und Narrationspflicht, Legacy-Beats und Effektnachweis.
14. **Fehlt:** allgemeine Activity-Laufzeit mit Dauer/Fortschritt/Ressourcen-/Unterbrechungsregeln und autonome Bedürfnis-/Emotionsdynamik.
15. **Erweitern/neu:** zuerst vorhandene Goal-, Effect-, Scene- und Persistenzpfade erweitern; neue Activity-Komponente nur bei nachgewiesener Grenze.
16. **Effizienz:** deterministische lokale Kandidaten und Event-Sprünge für alle NPCs; LLM nur für gebündelte seltene Entwicklungen und sichtbare Erzählung; Indizes und Budgets statt je NPC ein Modellaufruf.

### Datenflussdiagramme der vorhandenen Architektur

**NPC-Initialisierung**

```mermaid
flowchart LR
  W[world.entities NPC] --> S[neue Timeline]
  S --> E[entityStates: location, observations]
  E --> N[normalizeLivingWorldState: Goal übernehmen]
  N --> P[Persistenz]
  W --> T[Schedule/Profil bleiben Definition]
  E -.-> A[FEHLT: allgemeiner Activity-Startzustand]
```

**Spielzug**

```mermaid
flowchart LR
  U[Spielereingabe] --> Q[Preflight/Intent]
  Q --> S[syncNPCSchedules]
  S --> K[runLivingWorldTick]
  K --> C[Prompt: aktueller Vorzustand]
  C --> D{deterministischer Draft?}
  D -- ja --> R[Linked Reducer]
  D -- nein --> L[Main LLM und Receipt]
  L --> V[Receipt-Validierung]
  V --> R
  R --> P[Save vor Publish]
  P --> N[Nach-Narration/Anzeige]
```

**NPC-Zustand aktualisieren**

```mermaid
flowchart LR
  G[Goal/Schedule/Receipt] --> V[Prüfung]
  V --> E[entityStates NPC]
  E --> X[turnEvents/worldNews/Beobachtungen]
  E --> P[Timeline-Save]
  X --> P
  E -.-> A[FEHLT: einheitliche Aktivitäts-Provenienz]
```

**NPC-Aktivitätsentscheidung**

```mermaid
flowchart LR
  C[Uhr] --> S{Schedule aktiv?}
  S -- ja --> T[currentActivity = Blocktext]
  S -- nein --> G{Goal mit Effekt?}
  G -- ja --> R[Goal-Schritt validieren/ausführen]
  G -- nein --> L[LLM beschreibt ggf. Verhalten]
  T -.-> A[FEHLT: Activity-Dauer/Fortschritt]
  R -.-> A
```

**NPC-Bewegung**

```mermaid
flowchart LR
  S[Schedule/Goal/Agent/Receipt] --> A[Access/Knowledge/Route]
  A -- blockiert --> B[blockedReason, Ort bleibt]
  A -- erlaubt --> J[journey: Pfad und Zeit]
  J --> C[erneute Kantenprüfung]
  C -- Ankunft --> E[entityStates.location]
  E --> P[Save + Event]
```

**NPC und Gegenstand**

```mermaid
flowchart LR
  G[Goal-Schritt oder Agent-Option] --> O[lokale Item-Option]
  O --> R[Linked Reducer]
  R --> V{Besitz, Nähe, Erreichbarkeit, Event?}
  V -- nein --> B[keine Publikation]
  V -- ja --> I[Item- und NPC-Inventarstate]
  I --> P[bestätigtes Event + Save]
  O -.-> A[FEHLT: Aktivitäts-Reservierung]
```

**LLM-Aufruf und Antwort**

```mermaid
flowchart LR
  C[State/Lore/History] --> L[Main LLM oder World Agent]
  L --> J[JSON/Tool-Call-Vorschlag]
  J --> V[Schema/Scope/Effect-Prüfung]
  V -- gültig --> P[State-Commit und Save]
  V -- ungültig --> F[Reparatur/Fallback/Log]
  P --> N[Prosa-LLM oder Anzeige]
  N -.-> X[FEHLT: Präsenz-Vollständigkeitscheck]
```

**Weltzustandsänderung**

```mermaid
flowchart LR
  A[NPC-Entscheidung] --> V[registrierter Effekt/Structured Handler]
  V --> W[Working State]
  W --> E[Entity/Item/Location/Relation]
  E --> R[Event/News/Wissen]
  R --> P[Persistenz]
  P --> C[Kontext im Folgeturn]
```

**Speichern und Wiederherstellen**

```mermaid
flowchart LR
  S[aktive Timeline] --> W[prepared Working State]
  W --> I[IndexedDB World-Instance-Shard]
  I --> C[kanonischer Memory-State]
  C --> F[optionale .liv_world-Datei]
  I --> L[Reload]
  L --> N[prepare/normalize]
  N --> S
```

**Raum betreten**

```mermaid
flowchart LR
  U[Move-Intent] --> P[Ausgangs-Prompt/Preflight]
  P --> R[validierter actor_move]
  R --> Z[Zielzustand]
  Z --> D{Narrationspfad}
  D -- resolvedIntent --> N[presentPeople + Zielraumbeschreibung]
  D -- direkt --> M[nur Zielraumbeschreibung]
  N --> L[resolvedIntentNarration]
  M --> K[deterministicNarration]
  L --> C[Konfliktprüfung]
  K --> C
  C --> O[Spielertext]
  M -.-> Y[FEHLT: Zielraum-NPCs im Prompt]
  N -.-> X[FEHLT: garantierte Erwähnung sichtbarer NPCs]
```

**Goal- und Offscreen-Zeitfluss**

```mermaid
flowchart LR
  T[Turn-Uhr / expliziter Sprung] --> K[10-Minuten-Goal-Loop]
  K --> G[Goal-Auswahl und Schritt]
  G --> R[Linked Effekt + Event]
  K --> W[Offscreen-Wissenstransfer]
  T --> S[Schedule/Journey]
  T --> D[Beziehungsdrift pro Turn]
  T -. Away-Time .-> B[Background-Catch-up: Uhr + Schedule]
  B -.-> X[kein vollständiger Goal-/Sozial-Tick]
```

## 21. Fehlerbehebung vom 12. Dezember 2026

Dieser Abschnitt beschreibt die Änderungen nach dem Audit vom 11. Dezember. Die damaligen Befunde und Teststände oben bleiben als historische Diagnose stehen. Geändert wurden ausschließlich Living-Worlds-Code, zwei gezielte Tests, die Route-Closure-Fixture und dieses Audit. Weltdefinitionen, `.liv_world`-Dateien und sonstige lokale Änderungen wurden nicht geschrieben; es gab keine Versionsänderung, keinen Commit und keinen Push.

### Änderungen

| Befund | Änderung |
|---|---|
| Ankunft ohne Zielraum-Cast | `worldArrivalSceneFrame` bildet den Zielraum aus dem bestätigten Timeline-Zustand. Direkte Bewegungsnarration und `resolvedIntentNarration` verwenden diesen Frame für Ort, Beschreibung und wahrnehmbare NPCs; auch der allgemeine Turnpfad gleicht vor dem Speichern einer bestätigten Ankunft seinen Ausgabetext damit ab. Fallbacks ergänzen fehlende Namen und gespeicherte Tätigkeiten deterministisch, ohne eine Tätigkeit aus Goal oder Schedule abzuleiten. Verborgene, tote/entfernte oder explizit unsichtbare NPCs werden nicht in den Ankunfts-Cast aufgenommen; `activityPrivate`/`activityVisible:false` unterdrücken Tätigkeitstext. Bei bloßer Ankunft gehen private Goals, Erinnerungen und Persona nicht in den Narrations-Frame; bei angesprochener Person bleibt der vorhandene Dialogkontext verfügbar. Die frühere 10-Personen-Grenze im Ziel-Cast wurde entfernt. Keine zusätzlichen LLM-Aufrufe. |
| „Consume ration“ | `decideNpcGoalStep` trennt benanntes Zielobjekt vom Handlungsverb und wählt unter mehreren Aktionen auf dasselbe Objekt nur eine eindeutig passende Operation. Unklare Verben bleiben unentschieden. |
| Widersprüchliche Tätigkeitstexte | Receipt-Aktivitäten erhalten `currentActivitySource:'receipt'` und eine kurze Turn-Gültigkeit; Schedule überschreibt sie erst danach. Schedule- und Journey-Schreiber setzen ihre Quelle. Eine bestätigte Goal-Aktion räumt einen veralteten Schedule-Text für diesen Turn auf; Goal-Fortschritt allein erzeugt keine angebliche Tätigkeit. Diese Metadaten liegen im bestehenden `entityStates`-Objekt, ohne neues Activity-System. |
| Legacy-Goal-News | Nicht durch Linked-Effekt belegte `goalSteps` werden nicht mehr als ausgeführte Handlungen veröffentlicht. Die Legacy-Abschlussmeldung nennt ausdrücklich, dass keine konkrete Handlung bestätigt wurde. Freie Goals ohne ausführbaren Schritt bleiben offen und erzeugen keine Handlungs-News. |
| Route-Closure-Test | Die Fixture legt `locationStates.causeway` vor dem Setzen von `conditions` an. |

### npc_b-Reproduktion anhand vorhandener Spielstandkopie

**REPRODUCED für das gemeldete Symptom und den konkreten Pfad.** Die vorhandene `.liv_world`-Timeline `wsess_<private>` wurde nur gelesen. History-Eintrag 77 enthält „I go to Cell 1.“; Eintrag 78 hat `stateSource:'engine_preflight_linked'`, `actionOutcomes[0].status:'succeeded'` und `deterministicNarrationValidation.accepted:true`. Die akzeptierte Antwort beginnt „Du erreichst Cell 1.“ und erwähnt npc_b nicht. In derselben Timeline steht `npc_b.location:'loc_cell_1'`. `currentActivity` ist für npc_b nicht gespeichert; ihre `goalSteps` sind keine beobachtete Tätigkeit und werden deshalb nicht als solche ausgegeben. Ein erneuter Live-LLM-Turn auf dieser Timeline wurde bewusst nicht ausgeführt. Der isolierte Ankunftstest reproduziert die fehlende Erwähnung mit „You reach Cell 1.“ und prüft die deterministische Ergänzung.

### Frisch ausgeführte Regressionen

| Test | Ergebnis |
|---|---|
| `node --check app.js`, `node --check worlds/npc-goal-actions.js`, `git diff --check` | PASS |
| `node scratch/world_npc_arrival_regression.js` | PASS: npc_b-Kopie, Zielraum-Cast, gespeicherte Tätigkeit, verborgener NPC/private Tätigkeit, JSON-Roundtrip, neuer VM-Kontext, zweite Timeline |
| `node scratch/world_npc_goal_decision_audit.js`, `world_npc_goal_actions_audit.js`, `world_npc_goal_progress_audit.js` | PASS |
| `node scratch/worlds2_look_arrival_audit.js` | PASS: präcommittierte Exit-Ankunft verwechselt Ausgangsort-Prosa nicht mit einer Rückbewegung |
| `node scratch/world_npc_multi_goal_browser_audit.js` | PASS: „Consume ration“, konkurrierende NPCs, Unterbrechung, Reload und Idempotenz |
| `node scratch/worlds2_route_closure_browser_audit.js` | PASS: blockierter Weg, Umweg, Wiederöffnung, Desktop/Mobil |
| `node scratch/world_npc_goal_tick_browser_audit.js` | PASS: bestätigte Schritte, Blockierung, Wiederaufnahme und Pause |
| `node scratch/world_npc_activity_persistence_browser_audit.js` | PASS: Schedule/Receipt-Vorrang, IndexedDB-Reload, neuer Browser-Tab als App-Neustart, zwei Timelines und keine Handlungs-News für unbestätigtes freies Goal |
| `node scratch/worlds2_persistence_browser_audit.js` | PASS: World-Shards und Reload |
| `node scratch/world_session_boundary_audit.js`, `world_turn_transaction_audit.js` | PASS: Timeline-Grenzen und Transaktions-Guards |

Die Browser-Tests verwendeten das installierte Chrome über `HORDE_BROWSER_EXECUTABLE`. Erste Aufrufe ohne Browserpfad scheiterten wegen fehlender Playwright-Headless-Binary; der Sandbox-Prozessstart gab zunächst `EPERM` zurück. Die genannten erfolgreichen Läufe fanden danach mit erlaubtem Chrome-Prozessstart statt. Eine erste Erweiterung der Legacy-Fixture erwartete fälschlich einen abgeschlossenen freien Goal-Schritt; der tatsächliche Engine-Zustand blieb korrekt `active/awaiting_goal_decision`. Die Fixture wurde auf diesen bestätigten Sollzustand korrigiert und bestand anschließend.

### Offen / nicht verifiziert

- **NOT VERIFIED:** Ein neuer vollständiger npc_b-Turn mit realem Modell und tatsächlicher Spielstand-Persistenz nach der Korrektur. Der konkrete alte Fehler ist in der Kopie belegt; die Korrektur wurde isoliert und in Browser-Fixtures geprüft.
- **NOT VERIFIED:** Alle möglichen sprachlichen Umschreibungen von NPC-Tätigkeiten durch ein Modell. Die deterministische Ergänzung verwendet bei Bedarf den gespeicherten Text; semantisch erfundene Tätigkeiten in ansonsten akzeptierter Modellprosa sind durch die vorhandene Konfliktprüfung nicht vollständig ausschließbar.
- **NOT VERIFIED:** Vollständiger Reroll-/Löschpfad und mehrtägiger Away-Time-Tick mit zwei echten Spielständen. Die gezielten Timeline-, Reload- und Neustarttests decken diese End-to-End-Fälle nicht ab.
- **BEGRENZUNG:** Für einen NPC ohne gespeicherte Tätigkeit wird nur seine Präsenz genannt. Die Änderungen implementieren weder NPC Basic Needs noch ein allgemeines NPC Activity System.
