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
