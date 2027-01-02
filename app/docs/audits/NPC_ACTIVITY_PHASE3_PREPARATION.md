# NPC Activity — Phase 3: Codex-Handoff

**Date:** 2026-12-29
**Status:** Testvorbereitung abgeschlossen. Schema-Validierung, Import,
Initialisierung und deterministische Simulation sind für alle sieben
Testwelten ausgeführt. Drei Welten funktional PASS, vier mit
nachgewiesenen Engine-Lücken. **Kein Activity Lifecycle implementiert.**

Dieses Dokument ist die einzige Übergabequelle für Matrix, Metriken,
Anforderungen und Abnahmekriterien. Ausführliche Ausführungsnachweise
und Rohberichte: `NPC_ACTIVITY_PHASE3_VERIFICATION.md` und
`app/scratch/phase3-repro-run1/` / `phase3-repro-run2/`.

## 1. Ausführbare Testbefehle und Ergebnisdateien

```powershell
cd N:\Horde Studio\app

# Schema-Validierung aller sieben Welten (Browser, Produktions-Validator)
node "worlds/tests/world_validator.test.js"                       # Exit 0

# Deterministische Simulation, Diagnosemodus (Exit 1 nur bei TEST ERROR)
node "worlds/tests/phase3-simulation-adapter.js" --all --out-dir "scratch/phase3-repro-run1"

# Strikter Modus (Exit 1 bei jeder Assertion-FAIL)
node "worlds/tests/phase3-simulation-adapter.js" --all --strict --out-dir "scratch/phase3-strict"

# Einzelne Welt
node "worlds/tests/phase3-simulation-adapter.js" --world npc-activity-interruption-world.json --hours 6

# Unabhängige Re-Evaluation eines Berichts
node "worlds/tests/verifyActivityState.js" "scratch/phase3-repro-run1/phase3-simulation-npc-activity-multiple-npcs-24h.json"

# Persistenz, Rewind, Fortsetzung (Browser, IndexedDB)
node "scratch/world_npc_activity_persistence_browser_audit.js"   # PASS, Exit 0

# Validierungs-Helfer (Node)
node "worlds/tests/loadAndValidateWorld.js" "worlds/tests/npc-activity-multistep.json"
node "worlds/tests/loadTestWorld.js" "worlds/tests/npc-activity-multiple-npcs.json"
node "worlds/tests/runPhase3Validations.js"
```

Ergebnisdateien (getrennt von Benchmark-Baselines):
- `app/scratch/phase3-repro-run1/` und `phase3-repro-run2/` — zwei
  vollständige Läufe, feldweise identisch (Laufzeiten ausgeschlossen).
- `app/scratch/phase3-strict/` — strikter Lauf, Exit 1 (4 FAIL-Welten).
- `app/scratch/phase3-rate-fix/` — Einzel-Läufe der Ratenkorrektur.
- `app/scratch/phase3-simulation-summary.json` — Zusammenfassung.

## 2. Nachgewiesene funktionierende Engine-Funktionen

| Funktion | Beleg | Status |
|---|---|---|
| `validateWorldData` (Produktions-Validator) | 7/7 Welten, Browser- und Node-Pfad | PASS |
| `normalizeAuthoredWorld` (Import) | 7/7 im Adapter | PASS |
| `normalizeLivingWorldState` (Initialisierung) | 7/7 im Adapter | PASS |
| `runLivingWorldTick` (deterministischer Tick, 5 Min) | 2520 Ticks in den Repro-Läufen, keine TEST ERRORs | PASS |
| Need-Raten pro Stunde (`npc-needs.js:136`) | Interruption: Überschreitung exakt Turn 13 bei Rate 30/h; Recurring: Turn 65 bei 7.5/h | PASS |
| Need-Ziele (`updateSituationalGoals`, `npc-goal-actions.js:261`) | Erzeugung, Suspendierung, Resume, Abschluss mit Proof (Interruption, Multiple-NPCs) | PASS |
| Alternativ-Routing | Hall → Yard → Study, `actor_location`-Proof (Alternative) | PASS |
| Parallelität im selben Tick | Turn 1 / Minute 480: npc6 + npc7 bestätigt (`actionLedger`, `parallelTicks`) | PASS |
| `syncNPCSchedules` (ohne LLM) | Browser-Audit + Node-vm-Probe: `currentActivity` mit Source `schedule`, Reise, Gating auf `schedules` + `enableSchedules` | PASS |
| Persistenz / Rewind / Fortsetzung | Erweiterter Browser-Audit: Goals, Subgoals mit Abhängigkeiten, Blockade, `currentActivity`, Bedürfnisse, Inventar, Position überleben Reload/Rewind; keine Duplikate bestätigter Events | PASS |

## 3. Reproduzierbare Fehler (mit Quellcodepositionen)

1. **Keine lokale Item-Wahrnehmung im Tick.** Lokale Items sind über
   `npcGoalOptions` nutzbar (`worlds/npc-goal-actions.js:731–749`);
   entfernte Items brauchen eine Beobachtung zum Item→Location-Mapping
   (`npcGoalRouteStep`, Zeilen 811–818). `normalizeLivingWorldState`
   normalisiert nur vorhandene Beobachtungen
   (`worlds/app/society.js:564–568`). Betroffen: Multistep,
   Time-dependent, Recurring. **NOT IMPLEMENTED.**
2. **Blocked-Stall.** Nach Schlüssel als Route-Prerequisite gibt
   `decideNpcGoalStep` dauerhaft `null` zurück
   (`worlds/npc-goal-actions.js:971–975`, Guard auf
   `npcGoalStepSatisfied`, Zeile 1213), bevor ein
   Tür-Öffnungs-Schritt generiert wird; keine Blockade wird gemeldet.
   Betroffen: Blocked (72 h, 863 idle Ticks).
3. **Subgoal-Ausführung deterministisch nicht nachgewiesen.** Subgoals
   materialisieren korrekt (`materializeAuthoredSubgoals`, Zeile 338),
   führen aber nicht aus; Verb „gather" fehlt in der
   Erkennungsliste (Zeile 988). Betroffen: Multistep.
4. **`worlds/tests/validateWorld.js` war defekt** (Browser-Skript ohne
   `module.exports`) — behoben über gemeinsame
   `worlds/tests/world-definition.js`. Caller-Probleme behoben:
   `loadTestWorld.js` las erfundene Keys (`e.goals`, `world.resources`);
   `runPhase3Validations.js` stürzte am ungültigen JSON
   `npc-activity-fulltick-24h-v1.json` ab (Parse außerhalb des
   try/catch).

## 4. Lifecycle-Testmatrix (Zustände)

Zwei Ebenen strikt trennen: **Goal-Zustände existieren bereits**
(`active, pending, blocked, suspended, waiting, failed, abandoned,
completed` — `npc-goal-actions.js:283–324, 489–509, 598–654, 917, 1003,
1454`; `npc-simulation.js:382–402`). **Activity-Lifecycle-Zustände
existieren nicht**: `event.activity` ist temporär
(`worlds/turn-binding.js:426–429`), keine `activity.id`. Die Matrix
prüft Goal-Zustände heute und definiert die Activity-Zustände für
nach der Implementierung.

| Zustand | Ausgangszustand | Auslöser | Erwarteter Übergang | Assertions (heute: Goal-Ebene) | Persistenzprüfung |
|---|---|---|---|---|---|
| **Pending** | Goal vorhanden, nicht ausgewählt (`goalStatus` ungesetzt) | `selectNpcGoal` wählt es | `pending` → `active` | `goalStates[id]` existiert, `goalStatus` wird gesetzt | Goal-Eintrag nach Reload vorhanden |
| **Active** | Goal ausgewählt, `goalStatus: 'active'` | Tick mit ausführbarem Schritt | bleibt `active`, bestätigtes Event | `confirmedActions ≥ 1`, `actionLedger`-Eintrag mit `actorId/turn/simulatedMinutes` | `goalStates` + `currentActivity` nach Reload |
| **Suspended** | `active` Goal, Need-Schwelle überschritten | `updateSituationalGoals` erzeugt Need-Ziel mit höherer Priorität | `active` → `suspended` → `active` | `suspended ≥ 1`, `resumed ≥ 1` (Interruption: belegt) | Suspendierter Goal + Fortschritt nach Reload (Audit) |
| **Blocked** | Goal auf verschlossene Tür (`lockState: 'locked'`) | Schritt nicht ausführbar | `active` → `blocked` mit `goalActionProgress.blockedReason` | `blockedActionSteps ≥ 1`, `blockedReason` gesetzt, keine unerlaubte Bewegung | `goalActionProgress` nach Reload (Audit) |
| **Completed** | ausführbares Ziel, Completion-Proof definiert | bestätigtes Event + Proof (`goalCompletionProof.eventId`) | `active` → `completed` | `goalStatus: 'completed'` + Proof-`eventId` (Alternative, Multiple-NPCs belegt) | Proof + `goalConfirmedEvents` nach Reload (Audit) |
| **Failed** | Goal mit `deadlineTurn` überschritten oder unlösbare Abhängigkeit | Tick nach Frist | `active` → `failed` (`npc-goal-actions.js:508–512`) | `goalStatus: 'failed'`, `goalResolvedTurn` gesetzt | `failed`-Status nach Reload |
| **Abandoned** | situationales Need-Ziel, Trigger endet | Need unter Schwelle | `active` → `abandoned` (`npc-goal-actions.js:283–284`) | `abandonedSituationalGoals ≥ 1` | `abandoned`-Status nach Reload |

**Activity-Ebene (nach Implementierung):** dieselben Zustände auf
`activity.id`-Instanzen: Pending (erstellt, nicht gestartet), Active
(gestartet, Fortschritt > 0), Suspended (unterbrochen, Fortschritt
erhalten), Blocked (Voraussetzung fehlt, Grund vermerkt), Completed
(Proof), Failed (Deadline/Fehler), Abandoned (bewusst aufgegeben).
Assertions dann über ein Activity-Register (siehe §5), nicht über
`goalStates`. Jede Zeile braucht zusätzlich: **keine Duplikation**
bestätigter Action-Steps nach Reload/Rewind.

## 5. Activity-Metriken (Definitionen)

Aggregationsgrundlage: **Activity-Register** (zukünftige
Produktionsstruktur, eine Instanz je `activity.id`). Goals und
bestätigte Action-Steps werden **nicht** ersatzweise gezählt.
Nicht verfügbare Metriken bleiben `null`.

| Metrik | Datenquelle | Einheit | Aggregation | Heute |
|---|---|---|---|---|
| Activity-Instanzen | Activity-Register | Anzahl | alle erzeugten Instanzen je Welt/Lauf | `null` (keine `activity.id`) |
| Started | Register: `startedAt` gesetzt | Anzahl | Instanzen mit Start | `null` |
| Active | Register: `status === 'active'` | Anzahl je Tick | Snapshot pro Tick | `null` |
| Completed | Register: `status === 'completed'` + Proof | Anzahl | kumuliert | `null` |
| Interrupted | Register: Übergang → `suspended` | Anzahl | kumuliert | `null` (nur Goal-`suspended`) |
| Resumed | Register: Übergang `suspended` → `active` | Anzahl | kumuliert | `null` (nur Goal-`resumed`) |
| Blocked | Register: `status === 'blocked'` | Anzahl je Tick | Snapshot pro Tick | `null` (nur Goal-`blockedActionSteps`) |
| Failed | Register: `status === 'failed'` | Anzahl | kumuliert | `null` |
| Abandoned | Register: `status === 'abandoned'` | Anzahl | kumuliert | `null` |
| Duration | Register: `endedAt − startedAt` | Simulationsminuten | je Instanz, Mittel/Max | `null` |
| Progress | Register: `progress` (0–100) | Prozent | Endwert je Instanz | `null` (nur `goalProgress`) |
| Activity switches | Register: Wechsel der aktiven Instanz je NPC | Anzahl | kumuliert je NPC | `null` |
| Transition reasons | Register: `transitionReason` je Übergang | Freitext/Kategorie | Häufigkeiten | `null` (nur `goalChangeReason`) |
| Intra-tick transitions | Register: Übergänge je Tick (inkl. mehrerer pro Tick) | Anzahl | je Tick | `null` (nur End-of-Tick-Snapshots) |

**Verfügbare Goal-/Action-Metriken (NICHT Activity-Metriken):**
`confirmedActions`, `moves`, `itemInteractions`, `idleTicks`,
`created/completedSituationalGoals`, `completedSubgoals`,
`suspendedGoals`, `resumedGoals`, `blockedActionSteps`,
`locationHistory`, `needHistory`, `inventoryHistory`,
`actionLedger`, `parallelTicks`, `maxDistinctActorsPerTick`,
`simulatedMinutesElapsed`. Liegen in den Repro-Berichten.

## 6. Offene Implementierungsanforderungen (Codex)

1. **Activity-Register** mit stabiler `activity.id`, Zustandsmaschine
   (Pending/Active/Suspended/Blocked/Completed/Failed/Abandoned),
   Fortschritt und Dauer — Goals bleiben separate Ebene.
2. **Lokale Item-Wahrnehmung** beim Betreten einer Location
   (Fehler 1) — produktive Funktion, keine Harness-Seeds.
3. **Blocked-Stall beheben** (Fehler 2): `lastAction`-Guard darf nach
   Route-Prerequisite nicht dauerhaft `null` liefern; Tür-Öffnung
   als Schritt generieren, Blockade als Zustand melden.
4. **Subgoal-Ausführung** deterministisch (Fehler 3): Verb-Erkennung
   und Wahrnehmungs-Anforderungen vereinheitlichen.
5. **Aktivitätsdauer** (z. B. 60 Minuten) als Weltfeld + Lifecycle-
   Fortschritt über Ticks; Schedules mit aktiviertem Modul in die
   Simulation einbinden (Harness-Variante `schedules: true` ist
   durch Probe bewiesen).
6. **Persistenz des Activity-Registers** inkl. Rewind (Muster:
   erweiterten Persistence-Audit).
7. **Metriken nach §5** aus dem Register aggregieren; `null` bis
   dann.

## 7. Abnahmekriterien für Phase 3

1. Alle sieben Welten: Schema-Validierung, Import und Initialisierung
   PASS (bereits erfüllt).
2. `phase3-simulation-adapter.js --all --strict` → **Exit 0**
   (derzeit: 3/7 PASS, 4 FAIL mit dokumentierten Ursachen).
3. Jeder der sieben Zustände (§4) hat mindestens einen PASS-Test auf
   der Activity-Ebene mit `activity.id`.
4. Persistence-Audit (erweitert) PASS: Activity-Instanzen inkl.
   Fortschritt und Abhängigkeiten über Reload und Rewind; keine
   Duplikation bestätigter Action-Steps.
5. Alle Metriken aus §5 sind nicht-null und Register-basiert.
6. Schedules: schedule-gesteuerte Aktivität in einem
   `schedules: true`-Lauf nachgewiesen.
7. Reproduzierbarkeit: zwei vollständige Läufe feldweise identisch
   (Laufzeiten ausgeschlossen).
8. Keine Regressionen: bestehende Benchmarks (Fulltick 1 h,
   Needs-Benchmark) laufen unverändert durch.

## 8. Bekannte Einschränkungen der Testumgebung

- Harness-Stubs wie beim Fulltick-Runner (`schedules: false`,
  `placeDiscoveries` für alle Locations, `goalAutonomy: 'high'`).
- Keine Item-Beobachtungen im Harness (siehe Fehler 1).
- End-of-Tick-Snapshots nur bei Aktionen oder alle 12 Ticks;
  Intra-Tick-Übergänge nicht beobachtbar.
- Laufzeiten sind nicht deterministisch; nur Zustandsergebnisse
  werden verglichen.
- `npc-activity-fulltick-24h-v1.json` ist ungültiges JSON
  (SyntaxError, Position 48826) — kein Teil der sieben Welten.
- Browser-Tests benötigen lokale Chrome-Installation
  (`scratch/browser_runtime.js`).

## Dokumentenlandkarte

- `NPC_ACTIVITY_PHASE3_PREPARATION.md` (dieses Dokument): Handoff —
  Matrix, Metriken, Anforderungen, Abnahme.
- `NPC_ACTIVITY_PHASE3_VERIFICATION.md`: Ausführungsnachweise
  (Schema, Simulation, Raten, Wahrnehmungs-Analyse, Caller-Fixes).
- `app/scratch/phase3-repro-run1/`, `phase3-repro-run2/`,
  `phase3-strict/`, `phase3-rate-fix/`: Rohberichte.
