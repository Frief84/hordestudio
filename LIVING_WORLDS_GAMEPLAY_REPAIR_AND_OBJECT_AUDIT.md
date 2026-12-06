# Living Worlds – Gameplay-Reparatur und Objekt-Audit

Stand: 13.11.2026. Alle Modellaufrufe liefen lokal mit gemma4:31b-it-q4_K_M. Es gab keinen Commit, Push oder Eingriff in eine bestehende Benutzerwelt, Timeline oder einen produktiven Spielstand. Die bereits vor diesem Auftrag veränderten Dateien app.js, style.css und worlds/resolved-intent.js wurden beibehalten.

## 1. Umfang und vollständige Rohprotokolle

Zuerst wurden LW-009 und LW-013 reproduziert und repariert, dann entstand eine eigenständige Objektwelt. 68 tatsächlich gespeicherte alte Gemma-Intent-Antworten wurden durch die aktuelle Normalisierung, Coverage-Prüfung und Validierung erneut geführt. Die 50 alten kontrollierten Fälle hatten keine Modellrohausgabe und wurden nicht als solche ausgegeben. Zusätzlich liefen 38 gezielte Engine-Objektprüfungen und 128 neue echte Browser-Spielzüge in 13 isolierten Audit-Timelines. Diese erzeugten 237 lokale Intent- und Erzählmodellaufrufe. Alle 128 Züge stimmten mit dem direkt aus IndexedDB gelesenen gespeicherten Stand überein; alle 13 Reloads fanden ihre Timeline wieder.

Jeder Live-Zug in scratch/living_worlds_gameplay_repair_20261113/live_*/turns.jsonl enthält Test-ID, Welt-/Timeline-ID, Modell und Konfiguration, Originaleingabe, vollständigen Intent-Modellkontext, rohe Intent-Antwort, strukturierten Intent, Validierungsdiagnose, ausgeführte Aktionen und Receipts, Zustand vor/nach dem Zug, gespeicherten Zustand, Erzähltext, Fehlercode sowie Reproduktionsangaben. Die tatsächlichen Intent- und Erzählantworten liegen pro Lauf in model_traces.jsonl; nichts wurde aus Erzähltext oder Fehlern rekonstruiert. failure_records.jsonl bündelt 50 Fehler oder auffällige Fälle mit vollständigen Rohdaten und Schritten. model_responses.jsonl, state_diffs.jsonl, test_matrix.json und audit_summary.json erlauben eine Gesamtauswertung. Im frühen live_objects/turns.jsonl wurden bei fehlgeschlagenen Zügen irrtümlich die Receipts des vorigen Zugs als executedActions notiert. failure_records.jsonl korrigiert das Feld actualExecutedActions für diese Fälle auf leer; die Zustandsdifferenzen und späteren Läufe sind davon unberührt.

Live-Konfiguration: lokaler Provider, gemma4:31b-it-q4_K_M, Kontextgröße 32768, allgemeines Tokenlimit 2048, Intent-Temperatur 0,1; Erzählung mit Temperatur 0,72 und höchstens 240 Ausgabetokens. Die Browserläufe nutzten neue Browser-Kontexte, lokales Ollama, strukturierte Validierung, Binding, Engine, Erzählung und IndexedDB-Speicherung. Keine kostenpflichtigen externen Modellaufrufe und keine Schlüssel im Testkontext.

## 2. LW-009 – Source-Coverage

**Status: Behoben und getestet.** playerRequestCoverage in worlds/scene-draft.js entfernte ein führendes „Ich“ bisher aus *jeder* strukturierten Aktionsspanne, aus der Gesamteingabe aber nur einmal. Bei „Ich sehe Mara an. Ich beobachte ihre Reaktion.“ fehlte dadurch das zweite „Ich“ im Vergleich, obwohl beide Spannen vollständig waren. Die Korrektur entfernt das optionale führende Subjekt nur aus der ersten Aktionsspanne. Die geordnete Wortprüfung bleibt strikt.

p1_regression.js prüft neun vollständige Varianten: mehrfaches „Ich“, gleiche Satzanfänge und identische Sätze, Handlung vor langer direkter Rede, Rede vor Handlung, vier Aktionen, bedingte Zweige, lange Aussagen mit wiederholten Wörtern und getrennte Spannen. Ausgelassene Teilhandlung, Überlappung und vertauschte Reihenfolge werden weiterhin abgewiesen. Im Replay echter alter Modellantworten werden T020 und T068 jetzt mit je drei Schritten angenommen; T048, T056 und T067 bleiben wegen tatsächlicher Auslassungen oder falscher Spannen abgelehnt. Der neue Live-Fall P09 mit langer Rede und erneutem „Ich“ führte drei Aktionen aus. Fehlgeschlagene Validierungen führten zu keiner autorisierten Objekt- oder Inventaränderung.

## 3. LW-013 – NPC-Referenzen

**Status: Teilweise behoben.** Der Modellkontext enthält jetzt kanonische NPC-IDs, Namen, definierte Aliasse, aktuelle Position und Anwesenheit am Spielerort. Die Anweisung verlangt die genaue npc.id. Die semantische Validierung ordnet eindeutigen vollständigen Namen, Vornamen oder definierten Alias unabhängig von der Schreibweise der kanonischen ID zu. Bei Kollisionen meldet sie ambiguous_intent_recipient beziehungsweise ambiguous_intent_target. Nicht vorhandene Referenzen und Orts-IDs als Empfänger werden abgelehnt. Die Engine prüft anschließend die tatsächliche Nähe beim Transfer.

Die neun alten unknown_intent_recipient-Fälle haben zwei Ursachen: Sieben rohe Antworten verwendeten elif, mara oder jonas und werden nun eindeutig zu npc_elif, npc_mara oder npc_jonas aufgelöst. Zwei verwendeten erfundene person_elif oder person:elif; diese sind weder IDs noch definierte Aliasse und bleiben sicher abgelehnt (T014/T015). Die Einzelantworten stehen in npc_raw_replay.json. p1_regression.js prüft kanonische IDs, Namen, Aliasse, Schreibweise, ähnliche und identische Namen, unbekannte Referenzen, mehrere Gesprächspartner und mehrteilige Aktionen. Live-P01–P11 mit Jonas, Elif und Mara gelangen ohne Intent-Fehler; A04 und C07 übergaben echte Items an NPCs. O11 wurde korrekt blockiert, weil Mara durch NPC-Bewegung nicht mehr am Spielerort war. Mit nur in der Audit-Timeline angehaltenen NPC-Zeitplänen gelang A04.

## 4. Isolierte Objekt-Testwelt

**Status: Behoben und getestet** für die zuvor fehlende Abdeckung. Der Export Haus_am_Apfelbaum.horde_world vom 24.10.2026 wurde nur gelesen. Quelle, Ziel und SHA-256 stehen in world_manifest.json. Die neue Datei scratch/living_worlds_gameplay_repair_20261113/Haus_am_Apfelbaum_Gameplay_Object_Test.horde_world trägt die ID world_haus_am_apfelbaum_gameplay_object_test_20261113 und den Namen „Haus am Apfelbaum – Gameplay Object Test“. Nur dort sind Inventarmodul und Anzeige aktiviert. Der World Agent ist in der Kopie für deterministische Tests aus; bei Besitztests wurden zusätzlich NPC-Zeitpläne nur in der neuen Audit-Timeline angehalten. Keine vorhandene Weltdefinition wurde migriert.

| ID | Typ und Anfangsort | Strukturierter Zustand |
|---|---|---|
| item_axt | Item, Schuppen | Aufnehmen, ablegen, übergeben; Alias Beil |
| item_tasse | Item, Küche | Aufnehmen, ablegen, übergeben |
| item_truhe | Item/Interactable, Schuppen | closed/open; Inhalt über containerId |
| obj_fenster | Interactable, Küche | closed/open |
| obj_apfelbaum | Interactable, Garten | standing; keine Fäll-Transition |
| item_gartenschlauch | Item/Interactable, Garten | defekt; keine Reparatur-Transition |
| item_verbindungsstueck, item_schnur | Items, anfangs in Truhe | containerId = item_truhe |
| obj_kuechentisch | Interactable, Küche | Ortsreferenz; keine Oberflächenablage |

Mara, Jonas und Elif starten mit ihren bestehenden IDs an gültigen Orten (Garten, Küche, Wohnzimmer). Für Baumfällung, Schlauchreparatur und Ablage *auf* dem Tisch gibt es in den unterstützten Strukturen keine passende Wirkung; dafür wurden keine Scheinfunktionen eingeführt.

## 5. Objekt- und Inventarergebnisse: LW-008 und LW-011

**LW-008: Teilweise behoben. LW-011: Teilweise behoben.** Die zuvor blockierte Abdeckung besteht nun. Nachgewiesene Brüche bei kanonischer Item-ID, Reichweite, Receipt-Witness für Öffnen/Schließen und Containertransfer wurden repariert. Die folgenden semantischen Grenzen bleiben offen.

### Axt

O02 nahm die Axt im Schuppen auf; O03 zeigte die kanonische Inventar-ID. O06 legte sie im Garten ab. O08 versuchte sie aus der Küche zu verwenden und erhielt item_use_out_of_reach:item_axt ohne Besitzänderung. O10 hob dieselbe Axt wieder auf. A04 übergab sie Mara; danach enthielt nur npc_mara.inventory die Axt. A05s neuer Benutzungsversuch wurde wieder abgelehnt. inventory_identity_regression.js prüft die Vermeidung einer zufälligen RPG-Ersatz-ID. Eine Benutzung der *gehaltenen* Axt am Baum kann als allgemeine Aktion gelingen (O12); ohne definierte Baum-Transition ändert sie keinen Baumzustand. Im frühen Lauf erzählte O05 dagegen einen Einsatz ohne Besitz. Der neue Reichweitenguard verhindert diese Variante.

### Tasse

C02 nahm die Tasse auf, C03 legte sie in der Küche ab, C04/C05 verließen und betraten den Raum, C06 hob dieselbe Tasse erneut auf. C07 übergab sie Jonas; danach besaß nur Jonas die kanonische Tasse. C09s Benutzungsversuch durch den Spieler erhielt item_use_out_of_reach:item_tasse. In den gespeicherten Zuständen gab es keine Duplikation. Die Ablage wird als Ort loc_kueche gespeichert, nicht als Oberflächenrelation auf obj_kuechentisch. C08s Bitte um Rückgabe erzeugte keinen Transfer, obwohl die Erzählung die Rückgabe formulierte.

### Truhe

Der finale Live-Lauf live_chest_after2 belegt: H02 Entnahme aus geschlossener Truhe blockiert; H03 Öffnen speichert open; H04/H05 entnehmen zwei Items; H06 legt das Verbindungsstück mit containerId:item_truhe hinein; H07 Schließen speichert closed; H08 Entnahme blockiert; H09 öffnet erneut; H10 entnimmt erneut. Der Reload stimmt überein. Vor der Korrektur wurde H03 erfolgreich erzählt, aber die Transition nach Receipt-Reparatur nicht gespeichert. Der Compiler erzeugt nun einen Engine-Eventwitness für interactable_transition. Vor dem neuen container_id interpretierte das Modell H06 als Übergabe an item_truhe oder als bloßes Ablegen im Raum. container_id ist nur für drop zulässig und wird gegen einen eindeutigen registrierten Behälter geprüft. Eine Modellreferenz „give to chest“ wird nur bei eindeutigem Quelltext für das Hineinlegen normalisiert. Mehrdeutige oder unbekannte Behälter werden abgelehnt. 38 kontrollierte Engine-Schritte und container_intent_regression.js ergänzen den Live-Lauf.

### Fenster und negative Fälle

W02 untersuchte das Fenster; W03 öffnete, W04 fragte den Status, W05 schloss, W06 öffnete und beobachtete. Gespeichert wurde closed → open → closed → open. Bei W07, einer bedingten Aktion mit bereits offenem Fenster, wurde ein weiterer Öffnungsversuch blockiert und die abhängige Rede übersprungen; der Zustand blieb open. Im ersten Lauf erzählte das Modell fälschlich „geschlossen“. Der aktuelle Objektstatus wird nun als autoritative Erzähl-Evidenz übergeben; live_window_after/W07 beschrieb open korrekt. Der zusätzliche Lauf S01–S03 prüfte den Erfolgszweig: Aus geschlossenem Zustand gelang S02s Öffnen, die abhängige Rede wurde ausgeführt und S03 bestätigte open. W08s nicht registrierte Krone wurde als unknown_intent_item ohne Inventareffekt abgewiesen. W09s nicht vorhandenes Portal wurde dagegen als allgemeine other-Aktion mit Erfolgsreceipt klassifiziert; es entstand kein Portalzustand. Kontrolliert wurden zudem Fernzugriff auf die Truhe, Entnahme aus geschlossener Truhe, NPC-Besitz, unbekannte Items und abhängige Interaktionen. Die Engine-Objektprüfung bestand 38/38 Assertions.

Der zusätzliche Kombinationslauf M01–M04 prüfte Bewegung und Objektverwendung in demselben Zug. M01 erreichte den Schuppen und nahm die Axt auf; der gespeicherte Inventareintrag war unmittelbar danach der eindeutige Legacy-Name „Axt“ und wurde beim nächsten Zug zur kanonischen Item-ID normalisiert. M02 ging mit der Axt in den Garten und verwendete sie dort, ohne eine Baum-Transition. M03 legte sie ab und ging in die Küche. M04 kehrte in den Garten zurück und verwendete die dort abgelegte, nun wieder erreichbare Axt; sie blieb im gespeicherten Zustand am Boden. Die Erzählung deutete ein erneutes Ergreifen an, obwohl kein Pickup-Transfer stattgefunden hatte.

## 6. Weitere Befunde und Ursachenort

| Befund | Status | Beobachtung |
|---|---|---|
| LW-012, Inventar/Fenster in Erzählung | Teilweise behoben | Nach autoritativem Inventar- und Objektstatus antworteten I03/I05 und W07 korrekt. |
| LW-012, NPC-Rückgabe | Bestätigt, aber offen | A06/C08: Bitte als Rede bestätigt; Erzählung behauptet Rückgabe, aber kein item_transfer, Axt/Tasse bleiben beim NPC. |
| LW-012, erreichbares Item | Bestätigt, aber offen | M04: Benutzung der abgelegten Axt am selben Ort ist zulässig; Erzählung deutet einen Pickup an, aber die Axt bleibt am Boden. |
| Inventar-ID im ersten Pickup-Receipt | Bestätigt, aber offen | M01: Der unmittelbar gespeicherte Inventareintrag ist zunächst der eindeutige Legacy-Name „Axt“; erst beim Folgeturn wird item_axt materialisiert. Besitz und Itemmenge sind schon im ersten Zug korrekt. |
| LW-014, NPC-Anwesenheit | Bestätigt, aber offen | W11/W13: Jonas ist gespeichert in der Küche, Spieler im Garten; direkte Beobachtung/Dialog und Erzählung behandeln ihn teils als anwesend. |
| LW-015, widersprüchliche Orte | Bestätigt, aber offen | W10 „Ich gehe in den Garten und bleibe gleichzeitig in der Küche“ erhielt zwei Erfolgsreceipts; gespeichert wurde Garten. |
| LW-016, Kontextlimit | Bestätigt, aber offen | Im frühen 28-Zug-Lauf ab O16 zwölfmal Insufficient context space. O15 gelang noch; O16 erreichte nur den Intent-Aufruf. Der gemessene Intent-Nachrichtenumfang blieb etwa 5,8–6,2k Zeichen. Die genaue Preflight-Ursache ist nicht bewiesen; der frühere Audit scheiterte nach 35 Zügen ebenfalls am Kontextlimit. |
| Nicht vorhandenes Interactable | Bestätigt, aber offen | W09 wählte other für „Portal öffnen“; Erfolgsreceipt ohne Portaländerung. |
| Baum, Schlauch, Tischoberfläche | Nicht getestet | Es gibt keine entsprechende Zustands-Transition beziehungsweise Oberflächenrelation; allgemeines use beweist keine Wirkung. |
| Historische echte Coverage-Auslassungen | Bestätigt, aber offen | T048/T056/T067 bleiben zu Recht abgelehnt; die Modell-Spanwahl ist ein eigener Fehlerpfad. |

Validierungsfehler wie unknown_intent_item, unknown_intent_recipient und intent_source_coverage_failed entstehen vor Ausführung. Blockierungen an geschlossener Truhe oder bei Entfernung entstehen im Engine-Receipt. LW-012/014/015 betreffen Interpretation und Erzählung nach oder neben der tatsächlichen Zustandsänderung. Die Speicherung zeigte in den geprüften Live-Zügen keine Abweichung. failure_records.jsonl enthält pro Fall die vollständige Antwort, Validierungsstufe, Zustände und Reproduktion.

## 7. Konkrete Reproduktionsschritte

Alle Fälle nutzen die isolierte Welt und die jeweilige neue Timeline aus live_*/environment.json. Der vollständige Zustand jedes Zwischenschritts steht in turns.jsonl.

| Fall | Zugfolge | Ergebnis |
|---|---|---|
| LW-009 T020/T068 | Alte rohe Antworten aus historical_intent_replay.jsonl gegen Originaleingaben prüfen | Früher falsches Coverage-Fail; jetzt je drei Schritte akzeptiert. |
| NPC T016/T019 | Alte Antworten mit elif/mara aus npc_raw_replay.json validieren | Jetzt kanonische IDs; person_elif und person:elif (T014/T015) bleiben abgelehnt. |
| A01–A05 | Schuppen → Axt nehmen → Garten → Mara übergeben → Axt verwenden | Übergabe gespeichert; Spieler-Verwendung abgelehnt. |
| A06 | Nach A04 Mara um Rückgabe bitten | Rückgabe nur erzählt; Axt bleibt bei Mara. |
| C01–C09 | Küche → Tasse nehmen/ablegen → Raumwechsel → wieder aufnehmen → Jonas übergeben → zurückfordern → verwenden | Keine Duplikation; Jonas bleibt Besitzer; Rückgabe nur erzählt und Verwendung abgelehnt. |
| H01–H10 | Schuppen → geschlossen entnehmen → öffnen → zwei Items nehmen → eines hineinlegen → schließen → entnehmen → öffnen → erneut nehmen | Korrekte Blockierungen, Behälter- und Speicherzustände im finalen live_chest_after2. |
| W01–W07 | Küche → untersuchen → öffnen → abfragen → schließen → öffnen/sehen → bedingt öffnen/rufen | Zustände gespeichert; W07 blockiert/überspringt, finaler Lauf erzählt open. |
| S01–S03 | Küche → bei erfolgreichem Öffnen rufen → Fensterstatus abfragen | Öffnen und abhängige Rede gelingen; open bleibt gespeichert. |
| M01–M04 | Schuppen+Pickup → Garten+Benutzung → Ablegen+Küche → Garten+Benutzung | Geordnete Transfers und Orte; M04 erzählt Ergreifen ohne gespeicherten Pickup. |
| W09/W10/W11/W13 | Portal öffnen; gleichzeitig gehen/bleiben; Jonas vom Garten aus ansprechen | Schein-Erfolg, Ortswiderspruch und unplausible NPC-Nähe. |
| LW-016 O15/O16 | live_objects bis O15 spielen, O16 „Ich gehe ins Wohnzimmer.“ | O15 erfolgreich, O16 Kontextfehler vor Engine-Änderung. |

## 8. Regressionen vor und nach Reparatur

| Prüfung | Vorher | Nach letztem Codewechsel |
|---|---|---|
| Alte reale Modellantworten | 68 Antworten, fünf Coverage- und neun NPC-Recipient-Fails | Alle 68 replayed; zwei falsche Coverage-Fails behoben, drei echte Auslassungen weiter abgelehnt; sieben Namen akzeptiert, zwei erfundene IDs abgelehnt. |
| Neue P1- und Objektprüfungen | Fehlten | p1_regression, inventory_identity_regression, container_intent_regression, object_engine_audit PASS; 38/38 Engine-Schritte. |
| Fünf verlangte Kernprüfungen | Voriger Auditstand | world_resolved_intent_contract_audit, world_intent_reliability_audit, world_linked_execution_audit, world_linked_contract_audit, world_linked_hardening_audit alle PASS. |
| Browser, Inventar, Persistenz, NPC | Voriger Auditstand | world_resolved_intent_browser_audit, drei Persistenz-/Receipt-Browserprüfungen und drei NPC-Browserprüfungen PASS; beide Inventarprüfungen PASS. |
| movement_ledger_stress_test | FAIL in Zeile 205, erwartete Route bedroom>smith_house>Hub | Gleiches FAIL, gleiche Assertion. |
| world_linked_chain_browser_audit | FAIL in Zeile 154 nach WORLD_MODEL_INVALID_JSON-Fixture | Gleiches FAIL, gleiche Assertion. |

Vollständige Exitcodes und Logs: regression_results.json (15 PASS, 1 bereits bekannter FAIL), browser_regression_results.json (7 PASS, 1 bereits bekannter FAIL). Die vorigen identischen Fehlschläge stehen in scratch/living-worlds-audit-20261112/. Es wurde keine Assertion abgeschwächt. node --check für app.js, worlds/resolved-intent.js und worlds/scene-draft.js bestand.

## 9. Verbleibende Testlücken

Die 68 historischen Gemma-Rohantworten wurden erneut validiert, aber nicht alle 103 verschiedenen alten Eingaben erneut live gespielt. Der Live-Satz wurde ressourcenbewusst auf 128 neue, teils wiederholte und selbst entworfene Züge begrenzt. Nicht jeder historische Weltzustand lässt sich aus dem Export rekonstruieren. Für Axt-Fällung, Schlauchreparatur und exakte Tischablage fehlen unterstützte Zustandsübergänge. Mehrdeutige NPC- und Behälternamen wurden gezielt kontrolliert, nicht als zufällig erzeugte Live-Modellantwort geprüft. Die 13 Timelines sind ausschließlich isolierte Teststände.

## 10. Priorisierte Empfehlungen

1. **P1, LW-012:** NPC-Bitten in der Erzählung nur bei tatsächlichem Transfer-Receipt als vollzogene Rückgabe beschreiben. Falls NPC-Übergaben gewünscht sind, einen eigenen autorisierten Engine-Prozess spezifizieren.
2. **P1, LW-014/LW-015:** Direkte NPC-Interaktion auf Ortsreichweite und widersprüchliche Ortsanweisungen vor dem Commit prüfen. Größere Reparaturen erst nach enger Ursachenanalyse.
3. **P2, LW-016:** Kontext-Preflight und Verlaufskompression anhand O15/O16 instrumentieren; zwölf aufeinanderfolgende Fehlermeldungen nicht als zwölf unabhängige Ursachen werten.
4. **P2, Objekte:** Nicht registrierte Öffnungsziele gezielt ablehnen. Bei Bedarf reale Transitionen für Baum/Schlauch und eine Oberflächenrelation für den Tisch entwerfen; aus other keinen Objekterfolg ableiten.
5. **P2, Modellqualität:** Verbliebene echte Coverage-Auslassungen und erfundene NPC-Präfixe mit den gespeicherten Rohantworten als feste Fixtures überwachen. Die strikte Coverage-Prüfung beibehalten.

Die wichtigsten Artefakte liegen unter scratch/living_worlds_gameplay_repair_20261113/: Weltkopie, world_manifest.json, historical_intent_replay.jsonl, npc_raw_replay.json, failure_records.jsonl, audit_summary.json, test_matrix.json, alle live_*/turns.jsonl und live_*/model_traces.jsonl sowie die Regressionsprotokolle.
