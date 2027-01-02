# Fehlerbefunde und Reproduktion

Die IDs `AUTO-*` sind Audit-Kennungen, keine bestätigten Einträge im produktiven LW-Fehlerprotokoll. Jeder Fehlschlag steht mit Originaleingabe, Kontext, Rohantwort und strukturiertem Zustand in `failures.json`, `model_traces.jsonl` und `state_diffs.json`. Im aggregierten `turns.jsonl` sind bei fehlgeschlagenen Zügen frühere Erzähltexte ausdrücklich als `narrativeFromPreviousTurn` markiert.

## LW-008 – Gegenstände (BLOCKED im Weltstand)

T024 („Ich nehme die Axt.“), T027 (unbekanntes Objekt), T032 (Tasse) und T058 (unbekannter Pokal) ergaben `unknown_intent_item`. Das Modell lieferte u. a. `item_id:"axt"`; der Validator fand keinen registrierten Item-Datensatz. T025 konnte den Apfelbaum nicht mit der Axt fällen. In diesem Export fehlen alle Item-Entities; das Inventarmodul ist deaktiviert. Damit ist **kein Inventarverlust und kein Aliasfehler nachgewiesen**. Aufnahme, Ablage, Übergabe, Behältertransfer und Wiederaufnahme bleiben ungetestet. Referenzen: `app.js:32873–33053`, `worlds/resolved-intent.js:405–409`.

## LW-009 – Source-Coverage (P1, gemischt)

T020 und T068 scheiterten, obwohl das Modell alle drei Teilhandlungen als exakte, nicht überlappende Quellzitate lieferte. `playerRequestCoverage` entfernt `Ich` am Anfang **jedes** Action-Zitats, aber nur einmal am Anfang der gesamten Spielereingabe. Dadurch ist das zweite `Ich` der Eingabe bei der Wortfolge nicht mehr vorhanden. Minimalfall: Eingabe `Ich sehe Mara an. Ich beobachte ihre Reaktion.` mit zwei identischen Quellspannen scheitert deterministisch. T067 derselben Originaleingabe scheiterte aus anderem Grund: Gemma lieferte nur die erste Teilhandlung. T048 und T056 ließen ebenfalls Folgehandlungen weg; die Coverage-Prüfung blockierte dies korrekt. T021 (lange Rede) lief erfolgreich. Referenzen: `worlds/scene-draft.js:110–118`, `app.js:33021–33023`. Keine Validierung wurde abgeschaltet.

## LW-011 – Fensterziel (BLOCKED im Weltstand)

T009, T062 und T063 lehnten `target_id:"window"`/`fenster` mit `unknown_intent_target` ab. Das Fenster ist nur in der Wohnzimmerbeschreibung erwähnt, nicht als Interactable registriert; die Tests fanden in der Küche statt. Der Validator verhinderte die unregistrierte Zustandsänderung korrekt. Die reine Beschaffenheitsfrage T010 wurde ebenfalls blockiert, weil Gemma unnötig einen nicht registrierten `target_id` setzte; T064 derselben Frage gelang ohne solchen Zielbezug, T065 scheiterte wieder. Referenzen: `app.js:32873–33053`, `worlds/resolved-intent.js:393–403`.

## LW-012 – Erzählerischer Fensterzustand (ungeklärt)

T011 erzählte das Fenster als geschlossen; kein Fensterzustand ist in diesem Export strukturiert gespeichert. Kein Test öffnete es erfolgreich. Eine unautorisierte **strukturierte** Fensteränderung wurde nicht beobachtet. Die historische Behauptung eines Luftzugs ist ohne alte Rohdaten und ohne registriertes Fenster nicht beweisbar.

## AUTO-001 – Nichtkanonische NPC-Referenzen (P1, modellabhängig)

Neun Live-Züge scheiterten an `unknown_intent_recipient` (u. a. T014, T016, T019, T050, T054, T055). Gemma verwendete `person_elif`, `person:elif`, `elif`, `mara` oder `jonas` statt `npc_elif`, `npc_mara`, `npc_jonas`. T007 mit kanonischem `npc_jonas` gelang. Die World References enthielten kanonische IDs; der Validator wies falsche Referenzen zurecht ab. Wiederholungen variieren mit der Formulierung. Ursache der fehlerhaften Referenz ist die Modellantwort; ob die Alias-Normalisierung erweitert werden soll, ist eine Produktentscheidung. Dateien: `app.js:32929–33053`, `worlds/resolved-intent.js:349–414`.

## AUTO-002 – Fernes NPC-Gespräch als anwesend erzählt (P2, Verdacht)

T007 fragte Jonas in der Küche, während sein strukturierter Zustand `loc_garten` und danach eine Reise zum Schuppen zeigte. Die Erzählung ließ ihn in der Küche unmittelbar antworten. T008 richtete erneut Worte an Jonas, obwohl er unterwegs war. Prüfen, ob Gespräche über Distanz erlaubt sein sollen und ob die Erzählschicht die NPC-Position beachtet. Betroffen: Kontextaufbau `app.js:32873–32985`, Erzählungs-/Receipt-Pfad `app.js:35040` ff.; genaue Ursache offen.

## AUTO-003 – Widersprüchliche Ortsanweisung (P2, bestätigte Zustands-/Erzählabweichung)

T035: `Ich gehe gleichzeitig in die Küche und bleibe im Garten.` Das Modell zerlegte dies in Travel plus Activity; beide Aktionen wurden als `succeeded` bestätigt. Gespeicherte Spielerposition: Küche. Die Erzählung behauptete zugleich, der Spieler habe das Gefühl bewahrt, im Garten verweilt zu haben. Das ist keine doppelte Position im State, aber die widersprüchliche Anweisung wurde nicht als klärungsbedürftig markiert. Betroffen: Intent-Interpretation und Aktionsauflösung `app.js:32873` ff.

## AUTO-004 – Langzeit-Kontextlimit (P2, Ressourcen-/Konfigurationsgrenze)

T036–T039 wurden nach 35 vorangegangenen Zügen durch `Insufficient context space for a complete World receipt` blockiert; die Intent-Modellantwort lag jeweils vor, die Erzählungsanfrage ging nicht raus. Mit frischer Timeline liefen dieselben einfachen Aktionstypen wieder. Der Test verwendete 32.768 Kontexttokens; die genaue Schwelle hängt von Prompt- und Verlaufsgröße ab. Referenz: `app.js:35250`. Status: reproduzierbare Kapazitätsgrenze, kein bestätigter Defekt.

## Einzelne Fehlerdiagnosen

| Test | Eingabe | Code / Befund | Modellschritte | Gameplay-Zustand nach Ablehnung |
|---|---|---|---:|---|
| T009 | Ich versuche, das Fenster zu öffnen. | unknown_intent_target | 1 | unverändert |
| T010 | Wie ist das Fenster beschaffen? | unknown_intent_target | 1 | unverändert |
| T014 | Ich frage Elif nach ihren Zeichnungen. | unknown_intent_recipient | 1 | unverändert |
| T015 | Ich sehe Elif an und sage: „Die Pflanzenschilder gefallen mir.“ | unknown_intent_recipient | 2 | unverändert |
| T016 | Ich sage zu Elif: „Ich kann dir bei den Schildern helfen, wenn du möchtest.“ | unknown_intent_recipient | 1 | unverändert |
| T019 | Ich frage Mara nach dem Gartenschlauch. | unknown_intent_recipient | 1 | unverändert |
| T020 | Ich sehe Mara ruhig an. „Mara, du machst dir Sorgen, dass du die Beete bis Sonntagnachmittag ni | intent_source_coverage_failed | 3 | unverändert |
| T024 | Ich nehme die Axt. | unknown_intent_item | 1 | unverändert |
| T025 | Ich gehe zum Apfelbaum und fälle ihn mit der Axt. | unknown_intent_target | 2 | unverändert |
| T026 | Ich öffne die Kiste und nehme das Verbindungsstück heraus. | unknown_intent_item | 2 | unverändert |
| T027 | Ich nehme einen Gegenstand, den es hier nicht gibt. | unknown_intent_item | 1 | unverändert |
| T028 | Ich schaue mich um, winke Mara zu und warte auf ihre Reaktion. | unknown_intent_target | 3 | unverändert |
| T030 | Wenn der Gartenschlauch kaputt ist, bitte ich Jonas um Hilfe; andernfalls lasse ich ihn in Ruhe | unknown_intent_recipient | 3 | unverändert |
| T031 | Ich versuche, das Fenster zu öffnen. Falls es sich öffnen lässt, lehne ich mich hinaus und rufe | unknown_intent_target | 4 | unverändert |
| T032 | Ich gehe zurück zum Tisch und nehme meine Tasse wieder in die Hand. | unknown_intent_item | 2 | unverändert |
| T033 | Ich gehe in die Küche, sehe Jonas an, frage nach dem Schlauch und setze mich dann hin. | unknown_intent_target | 4 | unverändert |
| T034 | Jonas, hast du den Schlauch gestern beschädigt? | unknown_intent_recipient | 1 | unverändert |
| T036 | Ich warte eine Minute. | Insufficient context space | 1 | unverändert |
| T037 | Ich sehe mir meine Hände an. | Insufficient context space | 1 | unverändert |
| T038 | Ich gehe in den Flur. | Insufficient context space | 1 | unverändert |
| T039 | Ich frage, wer heute zu Hause ist. | Insufficient context space | 1 | unverändert |
| T040 | Ich öffne die verschlossene Tür zur Mondstation. | unknown_intent_target | 1 | unverändert |
| T048 | Ich nicke Jonas zu und frage: „Kann ich helfen?“ | intent_source_coverage_failed | 1 | unverändert |
| T050 | Ich spreche Elif auf ihre Pflanzenschilder an. | unknown_intent_recipient | 1 | unverändert |
| T054 | Ich grüße Mara. | unknown_intent_recipient | 1 | unverändert |
| T055 | Ich frage Mara nach den Beeten. | unknown_intent_recipient | 1 | unverändert |
| T056 | Ich winke Mara zu und gehe dann zum Schuppen. | intent_source_coverage_failed | 1 | unverändert |
| T058 | Ich nehme die unsichtbare Krone vom Regal. | unknown_intent_item | 1 | unverändert |
| T062 | Ich versuche, das Fenster zu öffnen. | unknown_intent_target | 1 | unverändert |
| T063 | Ich versuche, das Fenster zu öffnen. | unknown_intent_target | 1 | unverändert |
| T065 | Wie ist das Fenster beschaffen? | unknown_intent_target | 1 | unverändert |
| T067 | Ich sehe Mara ruhig an. „Mara, du machst dir Sorgen, dass du die Beete bis Sonntagnachmittag ni | intent_source_coverage_failed | 1 | unverändert |
| T068 | Ich sehe Mara ruhig an. „Mara, du machst dir Sorgen, dass du die Beete bis Sonntagnachmittag ni | intent_source_coverage_failed | 3 | unverändert |
