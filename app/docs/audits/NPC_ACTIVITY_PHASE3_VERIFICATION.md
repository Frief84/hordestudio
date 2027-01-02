# NPC Activity — Phase 3: Testweltkorrekturen und Testinfrastruktur

> **Übergabe:** Dieses Dokument ist der Ausführungsnachweis. Die
> konsolidierte Codex-Übergabe (Lifecycle-Testmatrix, Metriken,
> Anforderungen, Abnahmekriterien) liegt in
> `NPC_ACTIVITY_PHASE3_PREPARATION.md`.

**Date:** 2026-12-29
**Scope:** Korrektur der nachgewiesenen Need-Raten, Wahrnehmungs-Analyse,
Vervollständigung der Zustandsverifikation, Parallelitätsnachweis,
Strict-Modus und Reproduzierbarkeitsprüfung. Keine Produktionsänderungen,
keine Benchmark-Runner/-Baselines, keine neuen Abhängigkeiten, keine
Git-Operationen, keine Live-LLM-Tests, keine Activity-Lifecycle-
Implementierung. Simulationsbasis: `worlds/tests/phase3-simulation-adapter.js`
und die Ergebnisse in `app/scratch/phase3-repro-run1/` bzw.
`phase3-repro-run2/` (identisch, siehe Reproduzierbarkeit).

## Korrigierte Testweltfehler

### A. Need-Raten (Stunden-Skala)

Der Produktions-Tick rechnet Raten **pro Stunde**
(`worlds/npc-needs.js:136`: `elapsed / 60 * rate`). Die Welten wurden
mit Minuten-Skala-Raten autorisiert. Korrigiert, berechnet aus
Anfangswert, Schwelle und bestätigter Reduktion (delta −45):

| Welt | Feld | Vorher | Nachher | Rechnung |
|---|---|---|---|---|
| `npc-activity-interruption-world.json` | `needProfile…hunger.rate` | 0.6 | **30** | Start 30, Schwelle 60 → 30 Punkte; Überschreitung nach 1 h (Turn 13); nach Essen (60−45=15) erneut nach 1,5 h |
| `npc-activity-recurring-needs.json` | `needProfile…hunger.rate` | 0.11 | **7.5** | Nach Essen: 15 → Schwelle 60 = 45 Punkte in 6 h; erste Überschreitung ab Start 20 nach 5⅓ h (Turn 65) |

**Verifiziert:** Interruption PASS (Need-Ziel Turn 13 erzeugt und
abgeschlossen, suspended=2, resumed=1). Recurring: erste Überschreitung
exakt bei Turn 65, Need-Ziel erzeugt — die Ratenkorrektur wirkt; die
verbleibenden FAILs sind die Wahrnehmungs-Lücke (siehe unten).

### `worlds/tests/validateWorld.js` repariert

Der Helper rief `require('../../worlds/composition/editor.js')` auf, doch
diese Datei ist ein klassisches Browser-Skript ohne `module.exports` —
`getWorldEditorDefinition` war in Node keine Funktion (alle drei
Aufrufer stürzten ab). Fix: neue gemeinsame
`worlds/tests/world-definition.js` baut die Produktions-Factory
`HordeWorldEditorDefinition.create(ports)` mit denselben Ports wie
`worlds/composition/editor.js:138` (Shape-Validierung mit
`isPlainObject`-Injektion, Konstanten aus `worlds/app/defaults.js`).
`validateWorld.js` nutzt sie; der Adapter nutzt dieselbe Instanz
(keine duplizierte Initialisierungslogik). `validateWorld` wirft bei
Fehlern (Produktionsfehler propagiert) und loggt `Valid: <label>` bei
Erfolg. Geprüft: gültige Welt → Exit 0; Welt ohne `name` →
`invalid-world.json name must be text`, Exit 1; Aufrufer
`loadAndValidateWorld.js`, `loadTestWorld.js`,
`runPhase3Validations.js` laufen (vorbestehende Caller-Probleme,
unverändert: `loadTestWorld.js` liest erfundene Keys `e.goals` /
`world.resources` und meldet immer 0; `runPhase3Validations.js`
stürzt am ungültigen JSON `npc-activity-fulltick-24h-v1.json` ab).

## Einschränkungen der Testumgebung

- Harness-Stubs wie beim Fulltick-Runner:
  `normalizeWorldGameRules` → `livingWorld: true, schedules: false`
  (daher kein `syncNPCSchedules`), `placeDiscoveries` für alle NPCs auf
  alle Locations, `goalAutonomy: 'high'`. Keine injizierten
  `needProfile`s, keine externen Events, keine Modellaufrufe.
- Der Harness erzeugt **keine Item-Beobachtungen**. Produktive
  Beobachtungs-Schreiber (`addNpcKnowledge`, `perceiveConfirmedEvent`)
  werden im deterministischen Tick nicht für lokale Anwesenheit
  aufgerufen (siehe Engine-Fehler). Die Benchmarks umgehen das mit
  manuellen Harness-Seeds (daro-Bett, `known_apple`) — bewusst nicht
  übernommen (keine erfundenen Beobachtungen).
- Diagnosemodus (Standard): Exit 1 nur bei TEST ERROR; `--strict`:
  zusätzlich Exit 1 bei Assertion-FAILs. `--out-dir` trennt
  Messungen. Laufzeiten sind nicht deterministisch und werden aus
  Vergleichen ausgeschlossen.

## Nachgewiesene Engine-Fehler

1. **Lokale Item-Wahrnehmung fehlt (Multistep, Time-dependent,
   Recurring):** Lokale Items sind über `npcGoalOptions` nutzbar,
   entfernte Items brauchen eine Beobachtung zum Item→Location-Mapping
   (`npcGoalRouteStep`, `worlds/npc-goal-actions.js:811–818`). Es
   existiert keine produktive Funktion, die beim Betreten einer
   Location lokale Items als beobachtet markiert
   (`normalizeLivingWorldState` normalisiert nur vorhandene
   Beobachtungen, `worlds/app/society.js:564–568`). Ergebnis: NPCs
   bleiben idle, sobald das Ziel-Item in einem anderen Raum liegt.
   **Status: NOT IMPLEMENTED.**
2. **Blocked-Stall:** Nach dem Schlüssel als Route-Prerequisite
   (Turn 1) gibt `decideNpcGoalStep` dauerhaft `null` zurück
   (`worlds/npc-goal-actions.js:971–975`, `lastAction`-Guard sobald
   `npcGoalStepSatisfied` gilt), bevor ein Tür-Öffnungs-Schritt je
   generiert wird; keine Blockade wird gemeldet. Ob beabsichtigt,
   muss Codex verifizieren.
3. **Subgoal-Ausführung deterministisch nicht nachgewiesen
   (Multistep):** Autorisierte Subgoal-Hierarchien materialisieren
   korrekt, führen aber nicht aus; Verb „gather" fehlt in der
   Erkennungsliste (Zeile 988). Zusammen mit (1) bleibt die
   Sequenz unbewiesen.

## Noch nicht implementierte Lifecycle-Funktionen

- **Aktivitätsdauer:** Kein Weltfeld für „60 Minuten" (Time-dependent).
- **Schedule-gesteuerte Aktivitäten:** `entity.schedule` läuft nur mit
  aktiviertem `schedules`-Modul; im Harness deaktiviert.
- **Wiederkehr-Rhythmus über 72 h (Recurring):** Ratenkorrektur
  bewiesen (erste Überschreitung Turn 65), aber ohne Zugang zum
  Küchen-Food (Fehler 1) keine zweiten Zyklen.

## Nicht verifizierte Anforderungen

- **Persistenz und Rewind** (Browser-Audit existiert, nicht ausgeführt).
- **Subgoal-Elternabschluss** (Multistep) — hängt an Fehler 3.
- **Parallelität über den Turn hinaus:** Gleichzeitigkeit im selben
  Tick ist nun bewiesen (siehe unten); Langzeit-Parallelität nicht
  gesondert gemessen.

## Parallelitätsnachweis (D)

Der Adapter erfasst je bestätigter Aktion `{actorId, turn,
simulatedMinutes, eventId, type}` (`actionLedger`) und je Tick die
Anzahl unterschiedlicher aktiver NPCs (`parallelTicks`,
`maxDistinctActorsPerTick`). Multiple-NPCs (24 h): **Turn 1,
Simulationsminute 480: npc6 und npc7 mit bestätigten `inventory`-
Aktionen im selben Tick** (`maxDistinctActorsPerTick: 2`). Die
Assertion `state.parallel.sameTick` ist jetzt PASS (vorher UNVERIFIED).

## Zustandsverifikation (C)

`worlds/tests/verifyActivityState.js` ist kein Platzhalter mehr:
wiederverwendbare Assertions-Funktionen über tatsächlich vorhandene
Zustände (Positionen, Bedürfnisse, Inventar, Goals/Subgoals,
Abhängigkeiten, bestätigte Action-Steps, Blockaden, Zustandsänderungen
Initial→Final) plus `evaluateWorldAssertions(report)` und CLI zur
unabhängigen Re-Evaluation gespeicherter Berichte. Der Adapter nutzt
dieselbe Quelle. Geprüft: Re-Evaluation von Multiple-NPCs (5/5) und
Multistep (4/4) reproduziert die gespeicherten Ergebnisse exakt.

## Ergebnisstand (Repro-Läufe, identisch)

```
node "worlds/tests/phase3-simulation-adapter.js" --all --out-dir "scratch/phase3-repro-run1"
node "worlds/tests/phase3-simulation-adapter.js" --all --out-dir "scratch/phase3-repro-run2"
EXIT=0 (Diagnosemodus)

multistep            6h  FAIL  [PASS=5, FAIL=5]
time-dependent      24h  FAIL  [PASS=7, FAIL=2, UNVERIFIED=2]
interruption         6h  PASS  [PASS=9]        (Rate-Fix)
blocked             72h  FAIL  [PASS=10, FAIL=1]
alternative          6h  PASS  [PASS=9]
multiple-npcs       24h  PASS  [PASS=12]       (inkl. Parallelität)
recurring-needs     72h  FAIL  [PASS=6, FAIL=3] (Rate bewiesen, Wahrnehmungs-Lücke)

Repro-Abgleich (Vergleichsskript, Laufzeiten ausgeschlossen):
  alle 8 Berichte (7 Welten + Summary): IDENTICAL, COMPARE_EXIT=0

node "worlds/tests/phase3-simulation-adapter.js" --all --strict --out-dir "scratch/phase3-strict"
STRICT_EXIT=1   (erwartet: 4 FAIL-Welten)
```

## Caveat

> Schema-Validierung ≠ Import ≠ funktionale Kompatibilität. Drei von
> sieben Welten sind funktional nachgewiesen (alternative,
> multiple-npcs, interruption). Die verbleibenden FAILs sind
> tatsächliche Ausführungsbefunde mit Ursachenanalyse: zwei
> Welt-Ratenfehler sind korrigiert und bewiesen; die übrigen
> Befunde sind nachgewiesene Engine-Lücken (Wahrnehmung,
> Blocked-Stall, Subgoal-Ausführung) und keine Harness-Artefakte.
> Keine Phase-3-Funktionalität wurde implementiert.
