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
