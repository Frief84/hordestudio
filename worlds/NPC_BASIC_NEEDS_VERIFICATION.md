# NPC Basic Needs end-to-end verification

Date: 2026-12-17. Browser: locally installed Chrome configured as the Playwright Chromium executable through `HORDE_BROWSER_EXECUTABLE`. The test used an isolated browser context and an in-memory static-file route; it did not alter productive worlds or saves. The executable test is `worlds/tests/npc-needs-browser.test.js`. Machine-readable measurements and screenshots are in the visualization workspace:

- `C:/Users/Frieder/.codex/visualizations/2026/12/17/01a28597-e9f0-7522-ab6d-7966962e6053/needs-browser-results.json`
- `C:/Users/Frieder/.codex/visualizations/2026/12/17/01a28597-e9f0-7522-ab6d-7966962e6053/needs-editor.png`
- `C:/Users/Frieder/.codex/visualizations/2026/12/17/01a28597-e9f0-7522-ab6d-7966962e6053/needs-editor-edited.png`
- `C:/Users/Frieder/.codex/visualizations/2026/12/17/01a28597-e9f0-7522-ab6d-7966962e6053/needs-director.png`

## Browser and simulation results

The test created a world through the actual Editor, added Aster and Bram, configured need profiles in the NPC inspector, saved, reloaded and checked the definitions. Aster's hunger rate was set to 2/hour, Rest to 0.8/hour, Safety disabled, and a disabled custom Engagement cause (`spark`) added. Bram's Sustenance rate was set to 3/hour. All six category controls and their default cause lists were present. The custom cause and disabled category persisted after reload.

The test then entered the world and advanced its actual `HordeWorldTime` clock from minute 480 to 540. The existing Living World tick calculated needs and Director displayed them. These values matched the configured formulas:

| Need | Aster before | Expected at 540 | Observed at 540 | Result |
| --- | ---: | ---: | ---: | --- |
| Sustenance | 25 | (27 hunger + 25.6 thirst)/2 = 26.3 | 26.3 | Pass |
| Rest | 20 | 20.8 | 20.8 | Pass |
| Comfort | 15 | 15.2 | 15.2 | Pass |
| Safety, disabled | 10 | 10 | 10 | Pass |
| Social | 30 | (30.14 loneliness + 3 × 30.3)/4 = 30.26 | 30.26 | Pass |
| Engagement | 35 | 35.4 | 35.4 | Pass |

All three Rest causes were 20.8, all five Comfort causes were 15.2, all three Safety causes stayed 10, and all three enabled Engagement causes were 35.4. Sustenance causes diverged as expected: hunger 25 → 27, thirst 25 → 25.6. Social causes diverged: loneliness 30 → 30.14 with co-presence, while affection, belonging and privacy each became 30.3. Bram's Sustenance reached 28 after one hour, versus Aster's 26.3, confirming the different profiles. A repeated tick at minute 540 left the complete Aster need state byte-for-byte unchanged.

Dynamic location state was then set to `temperature: cold`, `cleanliness: 10`, `safety: 10`. After minute 540 → 600, Aster's cold cause rose 15.2 → 17.4 (0.2 base + 2 environment); hygiene rose 15.2 → 16.067 (0.2 base + 0.667 environment). Safety remained 10 because Aster had disabled that category. Bram was selected as the playable character for this interval: his entire need state remained unchanged at the minute-540 values. Aster's loneliness increase was smaller with co-presence than the other Social causes.

The confirmed-change interface reduced only hunger 29 → 19 at minute 600; thirst remained 26.2. A separate **committed linked `item_consume` action** was executed after reload with an authored ration carrying a hunger effect of −5. The receipt recorded `committed: true`, inventory became empty, and the goal completed. During the same five minutes hunger changed 21 → 16.167 (expected 21 + 2 × 5/60 − 5), while thirst changed 30.2 → 30.533 (expected 30.2 + 4 × 5/60). Thus eating did not also satisfy thirst.

The live NPC profile was edited in the Editor from Sustenance rate 0.6 to 4/hour. The timeline retained the pre-edit Sustenance value 22.6 and existing causes; after another hour the thirst cause rose 26.2 → 30.2, while hunger retained its separate 2/hour override. The Director displayed fractional values rounded to at most three decimals, including Comfort 16.667 and hygiene 16.933, without raw floating-point tails. The Director cards' text contrast was corrected after visual inspection.

The first timeline was saved and reloaded with Sustenance 25.6, hunger 21, thirst 30.2, and the edited rate 4/hour intact. A second timeline started at Sustenance 25 and reached 28 after one hour. The first timeline remained 25.6. Reloading again restored both independent values and the original active timeline.

## Test outcomes and failures

- New unit suite: 11/11 passing (`node --test --test-isolation=none worlds/tests/npc-needs.test.js`).
- New end-to-end browser suite: passing with the locally installed Chrome.
- Existing `living_worlds_editor_regression.js`: passing.
- Existing NPC goal priority, linked action and progress audits: passing.
- JavaScript syntax checks and `git diff --check`: passing.
- Browser application `pageerror`: 0. The isolated route logged 32 resource errors for unavailable bridge, model, font, update, weather and TTS endpoints. These did not stop the editor, simulation or persistence checks; they do not prove the application is free of console errors in a fully connected installation.
- Earlier browser-test attempts failed on a hidden library button, an asynchronous timeline-load race, and an ambiguous category/cause rate selector. The harness now handles these cases. Visual inspection exposed unrounded duplicate Needs output and dark NPC-card text; both were fixed and the final run passed.

## Remaining verification limits

The browser route intentionally supplied static application files and local browser storage, without a live model or bridge. The Session Setup modal was dismissed for the isolated simulation and the session marked complete programmatically to avoid an external opening-turn request. The test exercised the real editor, World Clock, Living World tick, linked consumption reducer, Director renderer, save/reload path and multiple timelines. Full provider-backed play and automatic semantic room analysis remain unverified. No Personality or Activity work was started.
