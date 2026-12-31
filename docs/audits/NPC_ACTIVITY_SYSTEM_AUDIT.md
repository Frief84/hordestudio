# NPC Activity System: lokaler Prüfstand Phase 1/2

## Phase 3.2 update (2026-12-30)

The production consume option now names the held split item instance. Before
this correction, a pickup from a stock of 100 produced `food_2`, while the
following consume operation still requested `food`; the linked reducer returned
`item_not_held_or_present`. The simulation preserves that concrete detail in
goal progress and the Director debugger. Need effects still apply only after a
committed consume event. Recurrence resets per-instance proof and action state;
completed register entries keep their original proof.

Authored schedules retain normal journey and door handling. A selected active
goal keeps control of a route to another location; a due schedule block no
longer starts a return journey after each goal step. Explicit timeline schedule
overrides remain effective. Schedule affinity contributes to the existing goal
score. A known place matching an authored interest can become a low-priority
free-time goal in the same selector; the visit still needs confirmed movement
proof. With no eligible goal, the selector records a wait reason and emits no
fabricated action. The active block, actual activity, deferral reason and
recent attendance history are visible in the existing Director debugger.

Verification on the current working tree: all six Phase 3.2 worlds pass their
strict default-duration assertions; Phase 3 remains 7/7; Phase 3.2 unit tests
pass 12/12; the browser persistence audit covers reload, rewind and continuation
with the Phase 3.2 long-term world; and the full engine gate passed 153/153 in
one run. The complete final-code gate result and benchmark figures are recorded
in `NPC_ACTIVITY_PHASE32_IMPLEMENTATION.md`.

Remaining scope: schedule attendance history records attended, postponed and
missed blocks but does not apply Phase 3.3 consequences. Free-time goal
generation currently covers known places matching interests; other leisure and
social activities still require configured goals or rules. Explicit waiting is
recorded as a decision, without a separate completed Activity. Skill learning
and relationship-driven joint planning remain outside Phase 3.2.

## Phase 3 implementation and verification (2026-12-29)

The existing selector and linked executor now feed a persisted per-NPC
`activityRegister`. IDs are stable across ticks and include the goal recurrence.
Transitions record all seven states and reasons, including multiple transitions
in one tick. Active minutes use the world clock; the time-dependent fixture's
60-minute activity finished after 65 simulated minutes. Completion requires a
committed event proof. Perception records only local reachable items through
`addNpcKnowledge`; a remote resource requires an observation or finite search
through known places. The resource search returns to its origin when exhausted.
The route-prerequisite guard no longer stalls a held key before the door step.
Deterministic `gather` selection and registered interactable transitions finish
the authored subgoal chain. Blocked goals are rechecked when actions become
available; the lifecycle probe unlocks a checkable exit through the productive
`applyWorldExitUnlocks` interface and observes blocked → active → completed.

Results: 7/7 prepared worlds PASS in strict mode; the separate lifecycle
probe passes for pending, active, suspended, blocked, completed, failed, and
abandoned. Two complete runs have identical eight reports after excluding
runtime measurements. The browser IndexedDB audit passed reload, rewind, and
continued simulation with no duplicate committed event IDs. The 1/6/24/72-hour
full-tick benchmark audit passes with register-derived activity counts.
The full engine gate passed 153/153 suites. The browser world validator
accepted all seven worlds and rejected its negative control.
Activity metrics in the Phase 3 reports come from the register: instances,
starts, active/blocked tick snapshots, completions, interrupts, resumes,
failures, abandonments, durations, progress, switches, reasons, and per-tick
transition counts. Goal and action metrics remain separate.

Limits: free goals without a known total step count have provisional progress
from confirmed steps, capped below 100 until proof. The 72-hour recurring
fixture has a finite authored food quantity of 100; resource regeneration and
schedule expansion are not implemented. The original Phase 1/2 sections below
describe the earlier checkpoint and should not be read as current Phase 3
results.

Changed files for Phase 3: `worlds/npc-goal-actions.js`,
`worlds/app/npc-simulation.js`, `worlds/app/society.js`,
`worlds/app/director-ui.js`, `worlds/tests/phase3-simulation-adapter.js`,
`worlds/tests/verifyActivityState.js`, `worlds/tests/phase3-lifecycle.test.js`,
`worlds/tests/compare-phase3-runs.js`,
`worlds/tests/npc-activity-time-dependent.json`,
`worlds/tests/npc-activity-recurring-needs.json`,
`worlds/tests/npc-activity-fulltick-benchmark.js`,
`scratch/npc_activity_fulltick_audit.js`,
`scratch/world_npc_activity_persistence_browser_audit.js`,
`docs/development/ARCHITECTURE.md`, `docs/development/MODULE_MAP.md`,
`docs/worlds/ARCHITECTURE.md`, `DEVELOPMENT_STATUS.md`,
`NPC_ACTIVITY_SYSTEM_AUDIT.md`, and `worlds/tests/NPC_ACTIVITY_BENCHMARK.md`.

Stand: 28.12.2026. Diese Übersicht bewertet den lokalen Dateibestand und
konkrete Tests. Sie übernimmt keine ungeprüften Aussagen aus älteren Audits.

| Funktion | Implementiert | Tatsächlich geprüft |
| --- | --- | --- |
| Langfristige und situative Ziele im selben Selector | Ja | `npc_activity_needs_audit.js`, `npc-goal-hierarchy.test.js` |
| Bedarf unterbricht ein langfristiges Ziel und dieses wird fortgesetzt | Ja | `need_appears`: `personal → situational → personal`, sechs bestätigte Aktionen, beide Ziele abgeschlossen |
| Hierarchische Teilziele, stabile IDs und bestätigter Abschluss | Ja | 17 Hierarchietests einschließlich verschachtelter Eltern und persistierter IDs |
| Wissensgrenzen, Schlüssel, alternative Wege und Ressourcen | Ja | Route-, Hierarchie- und Importtests; keine unbekannten Raumfakten in der Routenwahl |
| Risiko und individuelle Fähigkeiten | Ja | Hierarchietests zeigen Skill-Auswahl und Sperre sowie Rangwechsel durch bekannte Gefahr und individuelles Risikogewicht. Breite Risiko-Szenarien fehlen. |
| Blockierte Schritte und alternative Pläne | Ja | Blocked-resource- und Plan-Revisionstests; kein Beleg für alle denkbaren Vorbedingungen |
| Bestätigte Zustandsänderungen | Ja | Benchmarks zählen nur committed Events und tatsächliche Goal-Proofs |
| IndexedDB Reload und Timeline-Rewind | Ja | `world_npc_activity_persistence_browser_audit.js`: gespeicherte/restaurierte Ziele, Teilziele, Fortschritt, Aktivität, Blockade und Alternativvorschlag verglichen |
| Live-World-Agent-Planung | Ja | Isolierter Browser-Live-Test mit `qwen2.5:14b` bestand (Exitcode 0): zweistufiger Plan, erster Versuch, vorhandene Proposal-Schnittstelle. Ein Lauf mit `qwen3.8:27b` zeigte danach bestätigte Schlüsselaufnahme, situative Unterbrechung und bestätigten Raumwechsel zum zweiten Teilziel. Der vollständige Live-Durchlauf mit weiteren Modellvorschlägen blieb offen. |

## Messungen

Die unveränderte Route-Baseline v1 (`worlds/tests/npc-activity-baseline-v1.json`)
hat bei 1 h 5 bestätigte Aktionen, 5 Ziele und 43 inaktive NPC-Ticks. Der
identische aktuelle Route-Lauf erreicht 11 Aktionen, 8 Ziele und 37 inaktive
Ticks. Für 6/24/72 h liegen gesonderte Route- und Produktions-Tick-Berichte
unter `scratch/npc_activity_*h.json`. Der vollständige Tick nutzt vier NPCs,
das echte `runLivingWorldTick` und Szenario v2 mit Türen. Er erreicht bei 1 h
16 bestätigte Events und 11 belegte Zielabschlüsse; bei 72 h 17 Events und
11 Abschlüsse. Die neuen End-of-Tick-Messwerte tragen `metricsVersion: 4`;
sie werden nicht mit v1-Feldern gleichgesetzt.
Aktivitäts-Lifecycle-Zähler bleiben `null`, weil es noch keine eigenständigen
Activity-IDs und Abschlussgrenzen gibt; Action-Steps und Goal-Übergänge werden
separat erfasst.
Das separate Szenario v3 hält Eiras langfristiges Ziel 24 h bei fehlendem
Zugang offen und erfasst `missing_access_item` mit der bekannten Tür und
Voraussetzung. Nach einem kontrollierten Öffnen der Tür bei 48 h erreicht sie
den Zielraum bis 72 h mit bestätigtem Movement-Event und Goal-Proof; es wurden
keine wiederholten erfolglosen Aktionen gezählt.

## Grenzen

Die Testwelt hat endliche, nicht regenerierende Ziele und Ressourcen. Deshalb
zeigen die langen Läufe viele Ticks ohne neue Aktion; daraus folgt keine
Verifikation dauerhaften Tagesverhaltens. Erfassung einzelner Unterbrechungen
innerhalb eines Ticks benötigt den gezielten `need_appears`-Test. Der Browsertest
prüft tatsächliches Speichern und Rewind, setzt die komplexe Goal-Konstellation
dafür reproduzierbar auf und beweist nicht eigenständig eine mehrtägige
Fortsetzung nach dem Reload. Soziale Aktivitäten, Relationship-Auswahl,
Schedule-Verpflichtungen und Skill-Erwerb bleiben späteren Phasen vorbehalten.

Der Extremtest mit 2.000 Orten, 5.000 NPCs, 500 Events, 200 Fraktionen und
120 Turns ist CPU-sensitiv: vor der Änderung 21,55 s im Gate und 18,75 s
isoliert. Die neuen Goal-Funktionen wurden in diesem Stress-Harness nicht
aufgerufen. Nach Optimierung leerer Normalisierung und eines
No-op-Pfads ohne Goal-Modul bestand ein isolierter Lauf mit 16,69 s CPU.
Der Grenzwert bleibt 20 s. Der anschließende vollständige Engine-Gate bestand
mit **153/153 Suiten**, einschließlich `living_world_stress_test`.
Der separate Browser-Test mit geladenem Goal-Modul und 500 NPCs über zehn
vollständige Ticks bestand: Median 225,8 ms, p95 269,4 ms, Maximum 269,4 ms;
1.500 Goal-Snapshots wurden erzeugt. Diese Browser-Zahlen sind nicht mit der
5.000-NPC-CPU-Grenze des isolierten Extremtests gleichzusetzen.

Reproduktion: siehe `worlds/tests/NPC_ACTIVITY_BENCHMARK.md`.
