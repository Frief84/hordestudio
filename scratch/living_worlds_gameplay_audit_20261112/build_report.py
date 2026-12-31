import collections, json, pathlib, re, statistics

ROOT = pathlib.Path(__file__).parent
RUNS = [ROOT / 'primary_40', ROOT / 'continuation_2', ROOT / 'reproduction_3']
def lines(file):
    return [json.loads(s) for s in file.read_text(encoding='utf-8').splitlines() if s.strip()]
live = [x for d in RUNS for x in lines(d / 'turns.jsonl')]
traces = {x['testId']: x for d in RUNS for x in lines(d / 'model_traces.jsonl')}
diffs = {x['testId']: x for d in RUNS for x in lines(d / 'state_diffs.jsonl')}
controlled = lines(ROOT / 'controlled_turns.jsonl')

def reason(error):
    for code in ['intent_source_coverage_failed', 'unknown_intent_recipient', 'unknown_intent_item', 'unknown_intent_target', 'unknown_intent_destination', 'Insufficient context space']:
        if code in error: return code
    return 'none' if not error else 'other'

for x in live:
    x['mode'] = 'live_local_model'
    x['validationReason'] = reason(x['error'])
    x['modelConfiguration'] = {'provider':'local Ollama','temperature':0.1,'model':x['model'],'max_tokens_intent':'2000–6000','world_context_size':32768}
    x['sourceRun'] = next(d.name for d in RUNS if (d/'turns.jsonl').read_text(encoding='utf-8').find('"id":"'+x['id']+'"') >= 0)
    if x['error']:
        x['narrativeFromPreviousTurn'] = x.pop('narrative', '')
        x['narrative'] = ''
        x['priorAudit'] = x.pop('intent', None)
        x['intent'] = None
        diagnostics=[c['after'] for c in diffs[x['id']]['changes'] if c['path'].startswith('session.worldCallDiagnostics') and c.get('after') is not None]
        newest=diagnostics[-1][-1] if diagnostics and isinstance(diagnostics[-1],list) and diagnostics[-1] else diagnostics[-1] if diagnostics else {}
        x['turnId']=newest.get('turnId') if isinstance(newest,dict) else None
        if x['validationReason']=='Insufficient context space': x['status']='BLOCKED'
        elif x['category']=='invalid' and x['validationReason'].startswith('unknown_'): x['status']='PASS'
        elif x['validationReason'] in ('unknown_intent_item','unknown_intent_target') and x['category'] in ('lw008','lw011','container'): x['status']='BLOCKED'
        elif x['id'] in ('T031','T062','T063'): x['status']='BLOCKED'
        else: x['status']='FAIL'
    else:
        x['status']='FAIL' if x['id']=='T035' else 'PARTIAL' if x['id'] in ('T007','T008','T022') else 'PASS'
    x['classification']='model-dependent or unresolved' if x['status']=='FAIL' else 'expected rejection' if x['category']=='invalid' and x['error'] else 'verified in this run' if x['status']=='PASS' else 'limited by world data or resources' if x['status']=='BLOCKED' else 'narrative/state discrepancy suspected'
    x['structuredIntent'] = None
    first = traces[x['id']]['trace'][0] if traces[x['id']]['trace'] else None
    if first:
        try:
            response=json.loads(first['response'])
            x['structuredIntent']=json.loads(response['choices'][0]['message']['content'])
        except (ValueError,KeyError,IndexError,TypeError): pass
    x['modelTraceRef']=f"{x['sourceRun']}/model_traces.jsonl#{x['id']}"
    x['stateDiffRef']=f"{x['sourceRun']}/state_diffs.jsonl#{x['id']}"

for x in controlled:
    expected_accept=x['category'] in ('observation','movement','dialog','gesture','activity','wait')
    accepted=x['coverage']['ok'] and x['validation']['ok']
    x['validatorAccepted']=accepted
    x['status']='PASS' if accepted==expected_accept else 'FAIL'
    x['expectedOutcome']='accept' if expected_accept else 'reject'
    x['classification']='deterministic validator-only; no model, action resolution, narration or save'

matrix=live+controlled
(ROOT/'test_matrix.json').write_text(json.dumps(matrix,ensure_ascii=False,indent=2),encoding='utf-8')
with (ROOT/'turns.jsonl').open('w',encoding='utf-8') as f:
    for x in matrix: f.write(json.dumps(x,ensure_ascii=False)+'\n')
with (ROOT/'model_traces.jsonl').open('w',encoding='utf-8') as f:
    for x in live: f.write(json.dumps(traces[x['id']],ensure_ascii=False)+'\n')
with (ROOT/'model_responses.jsonl').open('w',encoding='utf-8') as f:
    for x in live: f.write(json.dumps({'testId':x['id'],'responses':[t['response'] for t in traces[x['id']]['trace']]},ensure_ascii=False)+'\n')
(ROOT/'state_diffs.json').write_text(json.dumps([diffs[x['id']] for x in live],ensure_ascii=False,indent=2),encoding='utf-8')

failures=[]
for x in live:
    if not x['error'] and x['status'] not in ('FAIL','PARTIAL'): continue
    d=diffs[x['id']]['changes']
    gameplay=[c for c in d if not re.match(r'session\.(?:_worldEpoch|_memEpoch|worldCallDiagnostics)',c['path'])]
    failures.append({'testId':x['id'],'category':x['category'],'status':x['status'],'input':x['input'],
       'error':x['error'],'errorCode':x['validationReason'],'worldId':x['worldId'],'timelineId':x['timelineId'],
       'model':x['model'],'structuredIntent':x['structuredIntent'],'modelTraceRef':x['modelTraceRef'],
       'before':x['pre'],'after':x['post'],'gameplayStateDiff':gameplay,'persistedMatchesMemory':not x['savedMismatch'],
       'diagnosis':'see findings.md; raw requests and responses in model_traces.jsonl'})
(ROOT/'failures.json').write_text(json.dumps(failures,ensure_ascii=False,indent=2),encoding='utf-8')
repro=[x for x in live if x['category']=='reproduction']
(ROOT/'reproduction.json').write_text(json.dumps([{'testId':x['id'],'input':x['input'],'status':x['status'],'error':x['error'],'intent':x['structuredIntent'],'timelineId':x['timelineId']} for x in repro],ensure_ascii=False,indent=2),encoding='utf-8')

counts=collections.Counter(x['status'] for x in matrix)
livecounts=collections.Counter(x['status'] for x in live)
errors=collections.Counter(x['validationReason'] for x in live if x['error'])
cats=collections.defaultdict(list)
for x in live: cats[x['category']].append(x)
source=json.loads(pathlib.Path('C:/Users/Frieder/Downloads/Haus_am_Apfelbaum.horde_world').read_text(encoding='utf-8'))
world_info={'id':source['id'],'name':source['name'],'schemaVersion':source['_version'],'sourceModel':source['model'],'kernel':source['kernel'],'gameRules':source['gameRules'],'sandboxConfig':source['sandboxConfig'],
 'locations':[{'id':l['id'],'name':l['name'],'exits':l.get('exits',[])} for l in source['locations']],
 'npcs':[{'id':e['id'],'name':e['name'],'startLocation':e.get('startLocation'),'schedule':e.get('schedule',[])} for e in source['entities'] if e.get('type')=='npc'],
 'items':[e for e in source['entities'] if e.get('type')=='item'],
 'interactables':[e for e in source['entities'] if e.get('interactable') or e.get('type')=='interactable'],
 'narrativeMentions':{term:[l['id'] for l in source['locations'] if term.lower() in str(l.get('description','')).lower()] for term in ['Axt','Tasse','Fenster','Kiste','Apfelbaum']}}
(ROOT/'world_baseline.json').write_text(json.dumps(world_info,ensure_ascii=False,indent=2),encoding='utf-8')
def pct(a): return f'{100*a:.1f}%'
summary=f'''# Living Worlds Gameplay Audit – Ergebnis

Teststand: Commit `ef5c62242f0f41ea072ae29d4921d14bc4b0c1a9` mit bereits vorhandenen uncommitteten Änderungen in `app.js`, `assets/style.css` und `worlds/resolved-intent.js`; diese wurden nicht verändert. Quelle: exportierter Welt-Snapshot `Haus_am_Apfelbaum.horde_world` vom 24.10.2026 (SHA-256 in `primary_40/environment.json`). Die **aktuelle live gespeicherte Benutzerwelt** wurde nicht geöffnet. Drei eigenständige Audit-Timelines liefen in getrennten flüchtigen Browser-Kontexten; keine bestehende Timeline wurde verändert. Originale Timeline-Auswahl blieb deshalb unberührt.

## Umfang und Statistik

- {len(matrix)} Testdatensätze: {len(live)} echte Gemma-Spielzüge (davon {len(set(x['input'] for x in live))} unterschiedliche Eingaben), {len(controlled)} kontrollierte Validator-Eingaben. Insgesamt {len(set(x['input'] for x in matrix))} unterschiedliche Spielereingaben.
- Live: {dict(livecounts)}. Kontrollierte Tests: {dict(collections.Counter(x['status'] for x in controlled))}. Gesamt: {dict(counts)}.
- {sum(x['modelCalls'] for x in live)} lokale Modellaufrufe, Modell `gemma4:31b-it-q4_K_M`; keine externe kostenpflichtige API.
- Mittlere Live-Verarbeitungszeit: {statistics.mean(x['durationMs'] for x in live):.0f} ms pro Eingabe (dieser Rechner und diese Modellkonfiguration).
- Live-Fehlercodes: {dict(errors)}.
- 3 festgestellte oder begründet vermutete Erzähl-/Zustandsabweichungen (T007, T008, T035); davon ist T035 eine objektive Positions-/Anweisungskollision, T007/T008 betreffen die erzählte NPC-Anwesenheit.
- Spielzustand und direkt aus IndexedDB gelesener Sitzungsstand stimmten nach jedem der {len(live)} Züge überein (`savedMismatch` leer). Fehlgeschlagene Züge änderten keine Spielerposition und kein Inventar; Diagnose- und Epoch-Felder wurden geschrieben. T062 ergänzte ein leeres `player.observations`-Array.
- Ein Reload der dritten Audit-Timeline fand dieselbe Sitzung mit {json.loads((ROOT/'reproduction_3'/'reload_check.json').read_text(encoding='utf-8'))['historyLength']} Historieneinträgen, Version 3 und Spielerposition `loc_garten` wieder. Die beiden älteren Audit-Timelines wurden nur gegen den direkt gespeicherten IndexedDB-Stand geprüft.

## Aussagegrenzen

Der exportierte Weltstand hat 9 Orte, 3 NPCs und **0 registrierte Items oder Interactables**. `gameRules.modules.inventory` ist `false`. Die Tasse, das Fenster und die Kiste stehen nur im Erzähltext; die Axt ist in diesem Export gar nicht enthalten. Aufnahme, Besitzerwechsel, Behältertransfer und Fensterzustand konnten daher in dieser Welt nicht als erfolgreiche strukturierte Interaktion geprüft werden. Historische Turn-Rohdaten zu den genannten IDs lagen nicht vor und wurden nicht rekonstruiert.

Live-PASS bedeutet nur, dass der jeweilige Spielzug ohne sichtbaren Fehler mit bestätigtem Aktions-Receipt gespeichert wurde. Es ist keine allgemeine Erfolgsquote und keine vollständige semantische Qualitätsgarantie. Kontrollierte Tests enden bei der Intent-Validierung und zählen ausdrücklich nicht als Live-Modelltests.
'''
(ROOT/'summary.md').write_text(summary,encoding='utf-8')

coverage='# Abdeckung\n\n| Kategorie | Live-Züge | PASS | FAIL | PARTIAL | BLOCKED | PASS-Quote ausgeführter Züge |\n|---|---:|---:|---:|---:|---:|---:|\n'
for name,rows in sorted(cats.items()):
 c=collections.Counter(x['status'] for x in rows)
 executed=c['PASS']+c['FAIL']+c['PARTIAL']
 coverage+=f"| {name} | {len(rows)} | {c['PASS']} | {c['FAIL']} | {c['PARTIAL']} | {c['BLOCKED']} | {pct(c['PASS']/executed) if executed else 'n/a'} |\n"
coverage+='''
Echte Modellpfade: natürlichsprachliche Eingabe, Kontext/Request, Ollama-Antwort, Parsing, semantische Validierung, Bindung, Auflösung, Erzählung und IndexedDB-Speicherung. Bei Validierungsfehlern wurden Bindung, Auflösung und Erzählung nicht erreicht; beim Kontextlimit wurde die Receipt-Erzählung nicht erreicht. Kontrollierte 50 Fälle: `resolved-intent.normalizeProposal`, `playerRequestCoverage`, `resolved-intent.validate` mit tatsächlichen Weltreferenzen; keine Modell- oder Persistenzprüfung.

Nicht abgedeckt: echtes Item- und NPC-Inventar, Item-Ownership, Behälterinhalt, Fensterstatus, Quest-/Ressourcenänderungen. Grund: im exportierten Weltstand fehlen die nötigen registrierten Objekte beziehungsweise Module. Die längste abgeschlossene Sequenz erreichte 35 Züge; danach blockierte der Kontextgrößen-Preflight.
'''
(ROOT/'coverage.md').write_text(coverage,encoding='utf-8')

finding='''# Fehlerbefunde und Reproduktion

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

| Test | Eingabe | Code / Befund | Modellschritte | Gameplay-Zustand nach Ablehnung |\n|---|---|---|---:|---|\n'''
for x in failures:
 if not x['error']: continue
 n=len((x['structuredIntent'] or {}).get('steps',[]))
 gameplay=[c for c in x['gameplayStateDiff'] if c['path']!='session.entityStates.player.observations']
 finding+=f"| {x['testId']} | {x['input'].replace('|','/')[:95]} | {x['errorCode']} | {n} | {'unverändert' if not gameplay else 'siehe state_diffs.json'} |\n"
(ROOT/'findings.md').write_text(finding,encoding='utf-8')

main=f'''# Living Worlds – Gameplay-Intent-Audit (12.11.2026)

{summary}

## Ergebnis nach Kategorie

{coverage}

## Prioritäten und nächster Reparaturauftrag

1. **P1:** LW-009: `playerRequestCoverage` bei erneutem `Ich` in getrennten Quellspannen korrigieren; separat Modell-Auslassungen diagnostizieren. **P1:** AUTO-001: häufige nichtkanonische NPC-IDs aus Gemma bewerten.
2. **P2:** AUTO-002: NPC-Präsenz bei Dialog und Erzählung abgleichen. AUTO-003: widersprüchliche Ortsanweisungen als unklar behandeln. AUTO-004: Kontextwachstum im Langspiel untersuchen.
3. **Blockiert:** Für LW-008 und LW-011 eine *neue isolierte Kopie* mit tatsächlich registrierter Axt, Tasse, Fenster und Behälter sowie aktiviertem Inventarmodul anlegen; die ursprüngliche Weltdefinition blieb hier unangetastet. Historische Turn-IDs erst erneut vergleichen, wenn ihre Rohdaten verfügbar sind.

Rohdaten und Reproduktionsschritte: `scratch/living_worlds_gameplay_audit_20261112/` mit `test_matrix.json`, `turns.jsonl`, `model_traces.jsonl`, `model_responses.jsonl`, `state_diffs.json`, `failures.json`, `reproduction.json`, `world_baseline.json`, `findings.md`, `coverage.md`, `summary.md`. Die Primärläufe und der zunächst blockierte Pilotlauf bleiben separat erhalten. Es gab keine Produktcodeänderung, keinen Commit und keinen Push.
'''
(ROOT.parent.parent/'LIVING_WORLDS_GAMEPLAY_INTENT_AUDIT.md').write_text(main,encoding='utf-8')
print('matrix',len(matrix),'unique',len(set(x['input'] for x in matrix)),'live',len(live),'calls',sum(x['modelCalls'] for x in live),'statuses',dict(counts))
