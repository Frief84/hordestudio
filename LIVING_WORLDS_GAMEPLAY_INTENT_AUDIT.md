# Living Worlds – Gameplay-Intent-Audit (12.11.2026)

# Living Worlds Gameplay Audit – Ergebnis

Teststand: Commit `ef5c62242f0f41ea072ae29d4921d14bc4b0c1a9` mit bereits vorhandenen uncommitteten Änderungen in `app.js`, `style.css` und `worlds/resolved-intent.js`; diese wurden nicht verändert. Quelle: exportierter Welt-Snapshot `Haus_am_Apfelbaum.horde_world` vom 24.10.2026 (SHA-256 in `primary_40/environment.json`). Die **aktuelle live gespeicherte Benutzerwelt** wurde nicht geöffnet. Drei eigenständige Audit-Timelines liefen in getrennten flüchtigen Browser-Kontexten; keine bestehende Timeline wurde verändert. Originale Timeline-Auswahl blieb deshalb unberührt.

## Umfang und Statistik

- 118 Testdatensätze: 68 echte Gemma-Spielzüge (davon 59 unterschiedliche Eingaben), 50 kontrollierte Validator-Eingaben. Insgesamt 103 unterschiedliche Spielereingaben.
- Live: {'PASS': 34, 'PARTIAL': 3, 'BLOCKED': 12, 'FAIL': 19}. Kontrollierte Tests: {'PASS': 50}. Gesamt: {'PASS': 84, 'PARTIAL': 3, 'BLOCKED': 12, 'FAIL': 19}.
- 103 lokale Modellaufrufe, Modell `gemma4:31b-it-q4_K_M`; keine externe kostenpflichtige API.
- Mittlere Live-Verarbeitungszeit: 4557 ms pro Eingabe (dieser Rechner und diese Modellkonfiguration).
- Live-Fehlercodes: {'unknown_intent_target': 10, 'unknown_intent_recipient': 9, 'intent_source_coverage_failed': 5, 'unknown_intent_item': 5, 'Insufficient context space': 4}.
- 3 festgestellte oder begründet vermutete Erzähl-/Zustandsabweichungen (T007, T008, T035); davon ist T035 eine objektive Positions-/Anweisungskollision, T007/T008 betreffen die erzählte NPC-Anwesenheit.
- Spielzustand und direkt aus IndexedDB gelesener Sitzungsstand stimmten nach jedem der 68 Züge überein (`savedMismatch` leer). Fehlgeschlagene Züge änderten keine Spielerposition und kein Inventar; Diagnose- und Epoch-Felder wurden geschrieben. T062 ergänzte ein leeres `player.observations`-Array.
- Ein Reload der dritten Audit-Timeline fand dieselbe Sitzung mit 6 Historieneinträgen, Version 3 und Spielerposition `loc_garten` wieder. Die beiden älteren Audit-Timelines wurden nur gegen den direkt gespeicherten IndexedDB-Stand geprüft.

## Aussagegrenzen

Der exportierte Weltstand hat 9 Orte, 3 NPCs und **0 registrierte Items oder Interactables**. `gameRules.modules.inventory` ist `false`. Die Tasse, das Fenster und die Kiste stehen nur im Erzähltext; die Axt ist in diesem Export gar nicht enthalten. Aufnahme, Besitzerwechsel, Behältertransfer und Fensterzustand konnten daher in dieser Welt nicht als erfolgreiche strukturierte Interaktion geprüft werden. Historische Turn-Rohdaten zu den genannten IDs lagen nicht vor und wurden nicht rekonstruiert.

Live-PASS bedeutet nur, dass der jeweilige Spielzug ohne sichtbaren Fehler mit bestätigtem Aktions-Receipt gespeichert wurde. Es ist keine allgemeine Erfolgsquote und keine vollständige semantische Qualitätsgarantie. Kontrollierte Tests enden bei der Intent-Validierung und zählen ausdrücklich nicht als Live-Modelltests.


## Ergebnis nach Kategorie

# Abdeckung

| Kategorie | Live-Züge | PASS | FAIL | PARTIAL | BLOCKED | PASS-Quote ausgeführter Züge |
|---|---:|---:|---:|---:|---:|---:|
| combined | 3 | 0 | 3 | 0 | 0 | 0.0% |
| condition | 3 | 1 | 1 | 1 | 0 | 33.3% |
| container | 1 | 0 | 0 | 0 | 1 | n/a |
| dialog | 12 | 2 | 7 | 2 | 1 | 18.2% |
| invalid | 4 | 3 | 1 | 0 | 0 | 75.0% |
| lw008 | 3 | 0 | 0 | 0 | 3 | n/a |
| lw009 | 3 | 1 | 1 | 0 | 1 | 50.0% |
| lw011 | 1 | 0 | 0 | 0 | 1 | n/a |
| lw012 | 2 | 1 | 1 | 0 | 0 | 50.0% |
| movement | 14 | 13 | 0 | 0 | 1 | 100.0% |
| multi | 4 | 2 | 2 | 0 | 0 | 50.0% |
| reproduction | 6 | 1 | 3 | 0 | 2 | 25.0% |
| simple | 12 | 10 | 0 | 0 | 2 | 100.0% |

Echte Modellpfade: natürlichsprachliche Eingabe, Kontext/Request, Ollama-Antwort, Parsing, semantische Validierung, Bindung, Auflösung, Erzählung und IndexedDB-Speicherung. Bei Validierungsfehlern wurden Bindung, Auflösung und Erzählung nicht erreicht; beim Kontextlimit wurde die Receipt-Erzählung nicht erreicht. Kontrollierte 50 Fälle: `resolved-intent.normalizeProposal`, `playerRequestCoverage`, `resolved-intent.validate` mit tatsächlichen Weltreferenzen; keine Modell- oder Persistenzprüfung.

Nicht abgedeckt: echtes Item- und NPC-Inventar, Item-Ownership, Behälterinhalt, Fensterstatus, Quest-/Ressourcenänderungen. Grund: im exportierten Weltstand fehlen die nötigen registrierten Objekte beziehungsweise Module. Die längste abgeschlossene Sequenz erreichte 35 Züge; danach blockierte der Kontextgrößen-Preflight.


## Prioritäten und nächster Reparaturauftrag

1. **P1:** LW-009: `playerRequestCoverage` bei erneutem `Ich` in getrennten Quellspannen korrigieren; separat Modell-Auslassungen diagnostizieren. **P1:** AUTO-001: häufige nichtkanonische NPC-IDs aus Gemma bewerten.
2. **P2:** AUTO-002: NPC-Präsenz bei Dialog und Erzählung abgleichen. AUTO-003: widersprüchliche Ortsanweisungen als unklar behandeln. AUTO-004: Kontextwachstum im Langspiel untersuchen.
3. **Blockiert:** Für LW-008 und LW-011 eine *neue isolierte Kopie* mit tatsächlich registrierter Axt, Tasse, Fenster und Behälter sowie aktiviertem Inventarmodul anlegen; die ursprüngliche Weltdefinition blieb hier unangetastet. Historische Turn-IDs erst erneut vergleichen, wenn ihre Rohdaten verfügbar sind.

Rohdaten und Reproduktionsschritte: `scratch/living_worlds_gameplay_audit_20261112/` mit `test_matrix.json`, `turns.jsonl`, `model_traces.jsonl`, `model_responses.jsonl`, `state_diffs.json`, `failures.json`, `reproduction.json`, `world_baseline.json`, `findings.md`, `coverage.md`, `summary.md`. Die Primärläufe und der zunächst blockierte Pilotlauf bleiben separat erhalten. Es gab keine Produktcodeänderung, keinen Commit und keinen Push.
