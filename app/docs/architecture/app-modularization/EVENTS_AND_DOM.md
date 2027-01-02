# Events and DOM dependencies

## Phase 4 Chat library and Persona views

`chat/library/library-ui.js` now owns the existing `#lib-search` `oninput`, `#lib-sort` `onchange`, character-card click/favorite/play/edit handlers and tag-pill click handlers. It renders into the existing `#character-grid`, count labels and `#lib-tags-list` without changing their markup, classes or event order. `chat/personas/personas.js` owns the existing Persona modal buttons, input handlers, list items, selection and preview. Both modules use replacing element handler properties as before; neither creates a timer or observer. At 1440 × 1000 with identical fixture data, reference and migrated screenshots of `#library-view` and `#personas-modal-overlay` have identical SHA-256 hashes, recorded in `PHASE_4_COMPLETION_REPORT.md`. The Persona Browser audit also exercises edit, save, create, activation and confirmation.

`chat/rooms/rooms.js` now owns the Group Chat room tab, create/save/delete editor buttons, participant checkbox changes, lorebook entry controls and room-card play/edit actions. The existing DOM IDs, classes, labels, handler order and input defaults are retained. The room library and editor screenshots are pixel-identical to their pre-extraction reference in the same fixture state; the Browser audit exercises save, play, edit, busy deletion guard and confirmation. No timer or observer moved.

`chat/application/sessions.js` owns session read/creation/greeting/rename logic but installs no handlers itself. `setupChatLogic` in `app.js` retains the existing new-session, rename, selector and history button wiring. `renderChat` retains the selector and message DOM updates. The Chat view screenshot is pixel-identical to the accepted reference with a fixed session fixture; the isolated Browser audit covers button behavior, reload, selection and the busy history guard.

`chat/presets/preset-model.js` owns no DOM node or event handler. The existing preset editor, compatibility hint, import input, labels and control order remain in `app.js`. The final reference comparison was rerun after this extraction and found all six captured views pixel-identical, including the preset editor with a fixed custom preset.

## Phase 2 notification update

`showToast` now delegates from `app.js:15462-15464` to `ui/notifications.js:6-16`. The module creates the same `div.toast ${type}`, assigns `textContent`, appends to `#toast-container` (`index.html:5014`) and removes it after 3 seconds. Its `dispose()` at `ui/notifications.js:18-24` cancels outstanding timers and removes owned nodes. It registers no event listener or observer. The legacy function name also supports `multiplayer.js`'s dynamic `window.showToast` lookup. The isolated browser fixture compared exact DOM state and Toast/dialog screenshot hashes before and after the extraction; all matched. The `scratch/notifications_module_audit.js` verifies timer duration, classes, text, default type and cleanup.

The confirmation dialog now delegates from `app.js:15782-15784` to `ui/dialogs.js:6-30`. It uses the same `#confirm-modal-overlay`, title/message/button IDs and `.modal-confirm-wide` threshold of more than 280 message characters. Opening it replaces the two element `onclick` properties rather than adding listeners; repeated openings therefore do not stack handlers. `dispose(document)` at lines 32-38 removes only handlers owned by this module. The isolated Browser fixture verified cancel, confirm, exact DOM values and an identical dialog screenshot hash. Focus and Escape behavior remain owned by the accessibility layer.

`ui/theme.js:4-33` writes exactly the existing 22 editor/theme CSS custom properties to `document.documentElement.style`; it creates no DOM node or event resource. The isolated Chrome reference with customized settings/theme matched all 22 property values after extraction. `THEME_DEFAULTS` remains in `app.js:5994-6001`, and settings controls remain outside this presentation module.

`ui/accessibility.js:84-148` now owns the single `MutationObserver` on `document.body`, one capturing `click` listener, one `keydown` listener and any pending zero-delay focus timers. `setupAccessibility(document)` enhances labels on every call but returns before rebinding when the document is already mounted. `dispose(document)` disconnects and removes all owned resources. The pre-extraction Browser probe observed two extra click and two extra keydown registrations after two repeated setup calls; the migrated probe observed zero. The same probe confirmed focus movement into a modal, Escape dismissal and focus restoration before and after. The `scratch/accessibility_module_audit.js` verifies observer/listener/timer cleanup and remount. Existing product background simulations are unaffected.

## Phase 1 context-control update

The three `input` listeners for `studio-context-size`, `room-context-size` and `w-studio-context-size` formerly lived inside `init` (baseline `app.js:6054-6069`). `init` now calls `HordeContextControls.bindContextSliderListeners(document)` at `app.js:5977`. The module resolves the same DOM IDs, binds one listener per element, and keeps the listener in a `WeakMap` (`ui/context-controls.js:60-74`). A repeated call does not stack listeners; `unbindContextSliderListeners` removes them for a later lifecycle owner (`ui/context-controls.js:75-83`). Model metadata still comes from `openRouterModels` through the legacy adapter (`app.js:5986-5988`). Startup calls `init()` at `app.js:43159`.

No other DOM selector, event registration or HTML element changed in Phase 1. The module script is loaded before `app.js` at `index.html:5531`. The context listener lifecycle is verified by `scratch/context_controls_audit.js` and the isolated Chrome boot smoke.

Static AST snapshot of `app.js` and HTML at the Phase 0 baseline (12 December 2026). There are 244 direct event/timer/observer call sites and 2,839 direct `getElementById`/`querySelector`/`querySelectorAll` calls. `index.html` has 59 external script tags and no statically detected inline `on...=` HTML handler. JavaScript property assignments such as `onclick` are counted separately. Dynamic handlers and indirect wrappers need package-level review.

## Lifecycle and ordering

- Classic scripts load in a fixed order before `app.js` (`index.html:5469-5527`). Global namespaces used during evaluation must be ready first.
- `init()` loads state, binds UI, renders the library and schedules later work (`app.js:5953-6053`). Calling it twice can stack the `messages-container` listener (`app.js:6026`); later modules need idempotent init.
- The two `run-autonomy-health-btn` bindings occur in exclusive render branches (`app.js:51952`, `51995`); this is not evidence of duplicate registration on the same element.
- `beforeunload` protects unsaved data (`app.js:15430`). Preserve its behavior and owner during migration.

## Direct event, timer and observer call sites

| Line | Call | Target | Event/Argument |
|---:|---|---|---|
| [`app.js:83`](../../../app.js#L83) | `setTimeout` | `` | `dynamic` |
| [`app.js:432`](../../../app.js#L432) | `setTimeout` | `` | `dynamic` |
| [`app.js:881`](../../../app.js#L881) | `setTimeout` | `` | `dynamic` |
| [`app.js:885`](../../../app.js#L885) | `externalSignal.addEventListener` | `externalSignal` | `abort` |
| [`app.js:917`](../../../app.js#L917) | `externalSignal.removeEventListener` | `externalSignal` | `abort` |
| [`app.js:3755`](../../../app.js#L3755) | `window.addEventListener` | `window` | `unhandledrejection` |
| [`app.js:4606`](../../../app.js#L4606) | `document.addEventListener` | `document` | `click` |
| [`app.js:4761`](../../../app.js#L4761) | `document.addEventListener` | `document` | `click` |
| [`app.js:4829`](../../../app.js#L4829) | `document.addEventListener` | `document` | `click` |
| [`app.js:5070`](../../../app.js#L5070) | `setTimeout` | `` | `dynamic` |
| [`app.js:5215`](../../../app.js#L5215) | `setTimeout` | `` | `dynamic` |
| [`app.js:5216`](../../../app.js#L5216) | `setTimeout` | `` | `dynamic` |
| [`app.js:5258`](../../../app.js#L5258) | `setInterval` | `` | `dynamic` |
| [`app.js:5437`](../../../app.js#L5437) | `setTimeout` | `` | `dynamic` |
| [`app.js:5438`](../../../app.js#L5438) | `setTimeout` | `` | `dynamic` |
| [`app.js:5474`](../../../app.js#L5474) | `setInterval` | `` | `dynamic` |
| [`app.js:5897`](../../../app.js#L5897) | `signal.addEventListener` | `signal` | `abort` |
| [`app.js:5898`](../../../app.js#L5898) | `setTimeout` | `` | `dynamic` |
| [`app.js:5911`](../../../app.js#L5911) | `signal.removeEventListener` | `signal` | `abort` |
| [`app.js:5966`](../../../app.js#L5966) | `setTimeout` | `` | `dynamic` |
| [`app.js:5972`](../../../app.js#L5972) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:5972`](../../../app.js#L5972) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:6026`](../../../app.js#L6026) | `document.getElementById().addEventListener` | `#messages-container` | `click` |
| [`app.js:6065`](../../../app.js#L6065) | `el.addEventListener` | `el` | `input` |
| [`app.js:6201`](../../../app.js#L6201) | `pick.addEventListener` | `pick` | `input` |
| [`app.js:6202`](../../../app.js#L6202) | `txt.addEventListener` | `txt` | `input` |
| [`app.js:6329`](../../../app.js#L6329) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:6398`](../../../app.js#L6398) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:6398`](../../../app.js#L6398) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:6783`](../../../app.js#L6783) | `radio.addEventListener` | `radio` | `change` |
| [`app.js:6912`](../../../app.js#L6912) | `ctxInput.dispatchEvent` | `ctxInput` | `dynamic` |
| [`app.js:8844`](../../../app.js#L8844) | `MutationObserver` | `` | `dynamic` |
| [`app.js:8852`](../../../app.js#L8852) | `document.addEventListener` | `document` | `click` |
| [`app.js:8853`](../../../app.js#L8853) | `setTimeout` | `` | `dynamic` |
| [`app.js:8862`](../../../app.js#L8862) | `document.addEventListener` | `document` | `keydown` |
| [`app.js:10104`](../../../app.js#L10104) | `setTimeout` | `` | `dynamic` |
| [`app.js:13791`](../../../app.js#L13791) | `inputEl.dispatchEvent` | `inputEl` | `dynamic` |
| [`app.js:13815`](../../../app.js#L13815) | `signal.addEventListener` | `signal` | `abort` |
| [`app.js:13816`](../../../app.js#L13816) | `setTimeout` | `` | `dynamic` |
| [`app.js:13861`](../../../app.js#L13861) | `signal.removeEventListener` | `signal` | `abort` |
| [`app.js:14342`](../../../app.js#L14342) | `document.addEventListener` | `document` | `keydown` |
| [`app.js:14458`](../../../app.js#L14458) | `setInterval` | `` | `dynamic` |
| [`app.js:14654`](../../../app.js#L14654) | `document.getElementById().addEventListener` | `#edit-font-color` | `input` |
| [`app.js:14655`](../../../app.js#L14655) | `document.getElementById().addEventListener` | `#edit-font-color-text` | `input` |
| [`app.js:14656`](../../../app.js#L14656) | `document.getElementById().addEventListener` | `#edit-bg-color` | `input` |
| [`app.js:14657`](../../../app.js#L14657) | `document.getElementById().addEventListener` | `#edit-bg-color-text` | `input` |
| [`app.js:14663`](../../../app.js#L14663) | `thresholdInput.addEventListener` | `thresholdInput` | `input` |
| [`app.js:14671`](../../../app.js#L14671) | `topKInput.addEventListener` | `topKInput` | `input` |
| [`app.js:14722`](../../../app.js#L14722) | `document.getElementById().addEventListener` | `#null` | `input` |
| [`app.js:15105`](../../../app.js#L15105) | `setTimeout` | `` | `dynamic` |
| [`app.js:15410`](../../../app.js#L15410) | `setTimeout` | `` | `dynamic` |
| [`app.js:15430`](../../../app.js#L15430) | `window.addEventListener` | `window` | `beforeunload` |
| [`app.js:15469`](../../../app.js#L15469) | `window.removeEventListener` | `window` | `beforeunload` |
| [`app.js:15553`](../../../app.js#L15553) | `setTimeout` | `` | `dynamic` |
| [`app.js:15684`](../../../app.js#L15684) | `setTimeout` | `` | `dynamic` |
| [`app.js:15847`](../../../app.js#L15847) | `setTimeout` | `` | `dynamic` |
| [`app.js:16581`](../../../app.js#L16581) | `label.querySelector().addEventListener` | `label.querySelector()` | `change` |
| [`app.js:16798`](../../../app.js#L16798) | `setTimeout` | `` | `dynamic` |
| [`app.js:16803`](../../../app.js#L16803) | `document.addEventListener` | `document` | `dynamic` |
| [`app.js:16944`](../../../app.js#L16944) | `setTimeout` | `` | `dynamic` |
| [`app.js:16953`](../../../app.js#L16953) | `document.getElementById().addEventListener` | `#add-location-btn` | `click` |
| [`app.js:16954`](../../../app.js#L16954) | `document.getElementById().addEventListener` | `#add-location-btn-bottom` | `click` |
| [`app.js:16968`](../../../app.js#L16968) | `document.querySelector().addEventListener` | `[data-rule-module="quests"]` | `change` |
| [`app.js:17262`](../../../app.js#L17262) | `setTimeout` | `` | `dynamic` |
| [`app.js:19020`](../../../app.js#L19020) | `setTimeout` | `` | `dynamic` |
| [`app.js:19596`](../../../app.js#L19596) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:19880`](../../../app.js#L19880) | `setTimeout` | `` | `dynamic` |
| [`app.js:20211`](../../../app.js#L20211) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:20704`](../../../app.js#L20704) | `div.querySelector().addEventListener` | `div.querySelector()` | `click` |
| [`app.js:20819`](../../../app.js#L20819) | `setTimeout` | `` | `dynamic` |
| [`app.js:20852`](../../../app.js#L20852) | `items.[dynamic].dispatchEvent` | `items.[dynamic]` | `dynamic` |
| [`app.js:21827`](../../../app.js#L21827) | `setTimeout` | `` | `dynamic` |
| [`app.js:21832`](../../../app.js#L21832) | `setTimeout` | `` | `dynamic` |
| [`app.js:22149`](../../../app.js#L22149) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:22356`](../../../app.js#L22356) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:22933`](../../../app.js#L22933) | `audio.addEventListener` | `audio` | `ended` |
| [`app.js:23000`](../../../app.js#L23000) | `previewAudio.addEventListener` | `previewAudio` | `ended` |
| [`app.js:23040`](../../../app.js#L23040) | `previewAudio.addEventListener` | `previewAudio` | `ended` |
| [`app.js:23733`](../../../app.js#L23733) | `setTimeout` | `` | `dynamic` |
| [`app.js:23871`](../../../app.js#L23871) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:23871`](../../../app.js#L23871) | `setTimeout` | `` | `dynamic` |
| [`app.js:25252`](../../../app.js#L25252) | `document.getElementById().addEventListener` | `#multiplayer-relay-url` | `change` |
| [`app.js:25255`](../../../app.js#L25255) | `document.getElementById().addEventListener` | `#multiplayer-copy-setup` | `click` |
| [`app.js:25262`](../../../app.js#L25262) | `setTimeout` | `` | `dynamic` |
| [`app.js:25267`](../../../app.js#L25267) | `document.getElementById().addEventListener` | `#world-party-online-help` | `click` |
| [`app.js:25275`](../../../app.js#L25275) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:25285`](../../../app.js#L25285) | `document.getElementById().addEventListener` | `#multiplayer-source-search` | `input` |
| [`app.js:25286`](../../../app.js#L25286) | `document.getElementById().addEventListener` | `#multiplayer-hub-join` | `click` |
| [`app.js:25788`](../../../app.js#L25788) | `setTimeout` | `` | `dynamic` |
| [`app.js:26467`](../../../app.js#L26467) | `setTimeout` | `` | `dynamic` |
| [`app.js:26678`](../../../app.js#L26678) | `setTimeout` | `` | `dynamic` |
| [`app.js:26917`](../../../app.js#L26917) | `control.addEventListener` | `control` | `dynamic` |
| [`app.js:26925`](../../../app.js#L26925) | `control.addEventListener` | `control` | `dynamic` |
| [`app.js:27018`](../../../app.js#L27018) | `setTimeout` | `` | `dynamic` |
| [`app.js:27040`](../../../app.js#L27040) | `timelineActions.addEventListener` | `timelineActions` | `click` |
| [`app.js:27043`](../../../app.js#L27043) | `timelineActions.addEventListener` | `timelineActions` | `keydown` |
| [`app.js:27048`](../../../app.js#L27048) | `document.addEventListener` | `document` | `click` |
| [`app.js:27101`](../../../app.js#L27101) | `compactWorldTools.addEventListener` | `compactWorldTools` | `change` |
| [`app.js:27120`](../../../app.js#L27120) | `document.addEventListener` | `document` | `click` |
| [`app.js:29602`](../../../app.js#L29602) | `input.addEventListener` | `input` | `input` |
| [`app.js:30042`](../../../app.js#L30042) | `setTimeout` | `` | `dynamic` |
| [`app.js:30704`](../../../app.js#L30704) | `chip.querySelector().addEventListener` | `chip.querySelector()` | `click` |
| [`app.js:31402`](../../../app.js#L31402) | `options.signal.removeEventListener` | `options.signal` | `abort` |
| [`app.js:31405`](../../../app.js#L31405) | `options.signal.addEventListener` | `options.signal` | `abort` |
| [`app.js:31406`](../../../app.js#L31406) | `audio.addEventListener` | `audio` | `ended` |
| [`app.js:31407`](../../../app.js#L31407) | `audio.addEventListener` | `audio` | `error` |
| [`app.js:31408`](../../../app.js#L31408) | `audio.addEventListener` | `audio` | `pause` |
| [`app.js:31532`](../../../app.js#L31532) | `audio.removeEventListener` | `audio` | `ended` |
| [`app.js:31533`](../../../app.js#L31533) | `audio.removeEventListener` | `audio` | `error` |
| [`app.js:31534`](../../../app.js#L31534) | `run.controller.signal.removeEventListener` | `run.controller.signal` | `abort` |
| [`app.js:31537`](../../../app.js#L31537) | `audio.addEventListener` | `audio` | `ended` |
| [`app.js:31538`](../../../app.js#L31538) | `audio.addEventListener` | `audio` | `error` |
| [`app.js:31539`](../../../app.js#L31539) | `run.controller.signal.addEventListener` | `run.controller.signal` | `abort` |
| [`app.js:31605`](../../../app.js#L31605) | `container.addEventListener` | `container` | `wheel` |
| [`app.js:31607`](../../../app.js#L31607) | `container.addEventListener` | `container` | `touchstart` |
| [`app.js:31610`](../../../app.js#L31610) | `container.addEventListener` | `container` | `touchmove` |
| [`app.js:31615`](../../../app.js#L31615) | `container.addEventListener` | `container` | `scroll` |
| [`app.js:31616`](../../../app.js#L31616) | `container.addEventListener` | `container` | `keydown` |
| [`app.js:31622`](../../../app.js#L31622) | `container.addEventListener` | `container` | `pointerdown` |
| [`app.js:34439`](../../../app.js#L34439) | `setTimeout` | `` | `dynamic` |
| [`app.js:34604`](../../../app.js#L34604) | `setTimeout` | `` | `dynamic` |
| [`app.js:34605`](../../../app.js#L34605) | `setTimeout` | `` | `dynamic` |
| [`app.js:35739`](../../../app.js#L35739) | `init.signal.addEventListener` | `init.signal` | `abort` |
| [`app.js:35740`](../../../app.js#L35740) | `init.signal.removeEventListener` | `init.signal` | `abort` |
| [`app.js:37010`](../../../app.js#L37010) | `setTimeout` | `` | `dynamic` |
| [`app.js:45499`](../../../app.js#L45499) | `setTimeout` | `` | `dynamic` |
| [`app.js:51952`](../../../app.js#L51952) | `document.getElementById().addEventListener` | `#run-autonomy-health-btn` | `click` |
| [`app.js:51995`](../../../app.js#L51995) | `document.getElementById().addEventListener` | `#run-autonomy-health-btn` | `click` |
| [`app.js:52178`](../../../app.js#L52178) | `setTimeout` | `` | `dynamic` |
| [`app.js:56308`](../../../app.js#L56308) | `setTimeout` | `` | `dynamic` |
| [`app.js:57101`](../../../app.js#L57101) | `setTimeout` | `` | `dynamic` |
| [`app.js:58097`](../../../app.js#L58097) | `setTimeout` | `` | `dynamic` |
| [`app.js:58142`](../../../app.js#L58142) | `setTimeout` | `` | `dynamic` |
| [`app.js:58223`](../../../app.js#L58223) | `dialog.addEventListener` | `dialog` | `close` |
| [`app.js:58273`](../../../app.js#L58273) | `document.removeEventListener` | `document` | `keydown` |
| [`app.js:58285`](../../../app.js#L58285) | `document.addEventListener` | `document` | `keydown` |
| [`app.js:59535`](../../../app.js#L59535) | `modeInput.addEventListener` | `modeInput` | `change` |
| [`app.js:59535`](../../../app.js#L59535) | `itemInput.addEventListener` | `itemInput` | `change` |
| [`app.js:59536`](../../../app.js#L59536) | `panel.querySelector().addEventListener` | `panel.querySelector()` | `click` |
| [`app.js:59537`](../../../app.js#L59537) | `panel.querySelector().addEventListener` | `panel.querySelector()` | `click` |
| [`app.js:59538`](../../../app.js#L59538) | `panel.querySelector().addEventListener` | `panel.querySelector()` | `change` |
| [`app.js:59538`](../../../app.js#L59538) | `select.dispatchEvent` | `select` | `dynamic` |
| [`app.js:59826`](../../../app.js#L59826) | `setTimeout` | `` | `dynamic` |
| [`app.js:59896`](../../../app.js#L59896) | `setTimeout` | `` | `dynamic` |
| [`app.js:60040`](../../../app.js#L60040) | `setTimeout` | `` | `dynamic` |
| [`app.js:60078`](../../../app.js#L60078) | `setTimeout` | `` | `dynamic` |
| [`app.js:61421`](../../../app.js#L61421) | `IntersectionObserver` | `` | `dynamic` |
| [`app.js:61431`](../../../app.js#L61431) | `video.addEventListener` | `video` | `timeupdate` |
| [`app.js:61435`](../../../app.js#L61435) | `video.addEventListener` | `video` | `playing` |
| [`app.js:61436`](../../../app.js#L61436) | `video.addEventListener` | `video` | `waiting` |
| [`app.js:61437`](../../../app.js#L61437) | `video.addEventListener` | `video` | `canplay` |
| [`app.js:61438`](../../../app.js#L61438) | `video.addEventListener` | `video` | `error` |
| [`app.js:61443`](../../../app.js#L61443) | `video.addEventListener` | `video` | `pause` |
| [`app.js:61444`](../../../app.js#L61444) | `video.addEventListener` | `video` | `ended` |
| [`app.js:61445`](../../../app.js#L61445) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:61448`](../../../app.js#L61448) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:61451`](../../../app.js#L61451) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:61465`](../../../app.js#L61465) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:61470`](../../../app.js#L61470) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:61471`](../../../app.js#L61471) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:61473`](../../../app.js#L61473) | `feed.addEventListener` | `feed` | `keydown` |
| [`app.js:61700`](../../../app.js#L61700) | `setTimeout` | `` | `dynamic` |
| [`app.js:61755`](../../../app.js#L61755) | `locationInput.addEventListener` | `locationInput` | `input` |
| [`app.js:61764`](../../../app.js#L61764) | `locationInput.addEventListener` | `locationInput` | `keydown` |
| [`app.js:61770`](../../../app.js#L61770) | `timezoneInput.addEventListener` | `timezoneInput` | `input` |
| [`app.js:61774`](../../../app.js#L61774) | `timezoneInput.addEventListener` | `timezoneInput` | `keydown` |
| [`app.js:61780`](../../../app.js#L61780) | `lifeBuilderInput.addEventListener` | `lifeBuilderInput` | `input` |
| [`app.js:61785`](../../../app.js#L61785) | `lifeBuilderInput.addEventListener` | `lifeBuilderInput` | `keydown` |
| [`app.js:61811`](../../../app.js#L61811) | `document.addEventListener` | `document` | `click` |
| [`app.js:61928`](../../../app.js#L61928) | `input.addEventListener` | `input` | `focus` |
| [`app.js:61929`](../../../app.js#L61929) | `input.addEventListener` | `input` | `input` |
| [`app.js:61930`](../../../app.js#L61930) | `input.addEventListener` | `input` | `keydown` |
| [`app.js:61933`](../../../app.js#L61933) | `document.addEventListener` | `document` | `click` |
| [`app.js:62038`](../../../app.js#L62038) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:62043`](../../../app.js#L62043) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:62044`](../../../app.js#L62044) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:62045`](../../../app.js#L62045) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:62079`](../../../app.js#L62079) | `nameInput.dispatchEvent` | `nameInput` | `dynamic` |
| [`app.js:62342`](../../../app.js#L62342) | `document.getElementById().addEventListener` | `#cs-body-library-search` | `input` |
| [`app.js:62343`](../../../app.js#L62343) | `document.getElementById().addEventListener` | `#cs-body-library-category` | `change` |
| [`app.js:62344`](../../../app.js#L62344) | `document.getElementById().addEventListener` | `#cs-body-library-sort` | `change` |
| [`app.js:62345`](../../../app.js#L62345) | `document.getElementById().addEventListener` | `#cs-body-library-results` | `click` |
| [`app.js:62346`](../../../app.js#L62346) | `document.getElementById().addEventListener` | `#cs-body-active-modules` | `input` |
| [`app.js:62347`](../../../app.js#L62347) | `document.getElementById().addEventListener` | `#cs-body-active-modules` | `click` |
| [`app.js:62349`](../../../app.js#L62349) | `document.getElementById().addEventListener` | `#null` | `input` |
| [`app.js:62371`](../../../app.js#L62371) | `document.getElementById().addEventListener` | `#cs-cognition-enabled` | `change` |
| [`app.js:62372`](../../../app.js#L62372) | `document.getElementById().addEventListener` | `#cs-cognition-iq` | `input` |
| [`app.js:62373`](../../../app.js#L62373) | `document.getElementById().addEventListener` | `#cs-cognition-iq` | `change` |
| [`app.js:62374`](../../../app.js#L62374) | `document.getElementById().addEventListener` | `#cs-cognition-axis-grid` | `input` |
| [`app.js:62375`](../../../app.js#L62375) | `document.getElementById().addEventListener` | `#cs-cognition-axis-grid` | `click` |
| [`app.js:62377`](../../../app.js#L62377) | `document.getElementById().addEventListener` | `#null` | `input` |
| [`app.js:62435`](../../../app.js#L62435) | `document.getElementById().addEventListener` | `#cs-mind-library-search` | `input` |
| [`app.js:62436`](../../../app.js#L62436) | `document.getElementById().addEventListener` | `#cs-mind-library-category` | `change` |
| [`app.js:62437`](../../../app.js#L62437) | `document.getElementById().addEventListener` | `#cs-mind-library-sort` | `change` |
| [`app.js:62438`](../../../app.js#L62438) | `document.getElementById().addEventListener` | `#cs-mind-library-results` | `click` |
| [`app.js:62445`](../../../app.js#L62445) | `document.getElementById().addEventListener` | `#cs-mind-active-presets` | `input` |
| [`app.js:62450`](../../../app.js#L62450) | `document.getElementById().addEventListener` | `#cs-mind-active-presets` | `click` |
| [`app.js:62454`](../../../app.js#L62454) | `document.getElementById().addEventListener` | `#cs-mind-axis-grid` | `input` |
| [`app.js:62459`](../../../app.js#L62459) | `document.getElementById().addEventListener` | `#cs-mind-axis-grid` | `click` |
| [`app.js:62464`](../../../app.js#L62464) | `intensity.addEventListener` | `intensity` | `input` |
| [`app.js:62465`](../../../app.js#L62465) | `document.getElementById().addEventListener` | `#cs-mind-trigger-add` | `click` |
| [`app.js:62478`](../../../app.js#L62478) | `document.getElementById().addEventListener` | `#cs-mind-trigger-list` | `click` |
| [`app.js:63603`](../../../app.js#L63603) | `input.addEventListener` | `input` | `dynamic` |
| [`app.js:64620`](../../../app.js#L64620) | `document.getElementById().addEventListener` | `#close-companion-export-btn` | `click` |
| [`app.js:64621`](../../../app.js#L64621) | `document.getElementById().addEventListener` | `#export-companion-template-btn` | `click` |
| [`app.js:64622`](../../../app.js#L64622) | `document.getElementById().addEventListener` | `#export-companion-json-btn` | `click` |
| [`app.js:64623`](../../../app.js#L64623) | `document.getElementById().addEventListener` | `#export-companion-portable-btn` | `click` |
| [`app.js:64624`](../../../app.js#L64624) | `exportOverlay.addEventListener` | `exportOverlay` | `click` |
| [`app.js:64628`](../../../app.js#L64628) | `document.getElementById().addEventListener` | `#open-vh-clips-btn` | `click` |
| [`app.js:64629`](../../../app.js#L64629) | `document.getElementById().addEventListener` | `#close-vh-clips-btn` | `click` |
| [`app.js:64630`](../../../app.js#L64630) | `clipsBackdrop.addEventListener` | `clipsBackdrop` | `click` |
| [`app.js:64633`](../../../app.js#L64633) | `document.addEventListener` | `document` | `keydown` |
| [`app.js:64658`](../../../app.js#L64658) | `document.getElementById().addEventListener` | `#cs-name` | `input` |
| [`app.js:66053`](../../../app.js#L66053) | `IntersectionObserver` | `` | `dynamic` |
| [`app.js:66070`](../../../app.js#L66070) | `video.addEventListener` | `video` | `timeupdate` |
| [`app.js:66071`](../../../app.js#L66071) | `video.addEventListener` | `video` | `playing` |
| [`app.js:66072`](../../../app.js#L66072) | `video.addEventListener` | `video` | `waiting` |
| [`app.js:66073`](../../../app.js#L66073) | `video.addEventListener` | `video` | `canplay` |
| [`app.js:66074`](../../../app.js#L66074) | `video.addEventListener` | `video` | `error` |
| [`app.js:66079`](../../../app.js#L66079) | `video.addEventListener` | `video` | `ended` |
| [`app.js:66083`](../../../app.js#L66083) | `video.addEventListener` | `video` | `pause` |
| [`app.js:66084`](../../../app.js#L66084) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:66087`](../../../app.js#L66087) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:66090`](../../../app.js#L66090) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:66104`](../../../app.js#L66104) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:66105`](../../../app.js#L66105) | `card.querySelector().addEventListener` | `card.querySelector()` | `click` |
| [`app.js:66107`](../../../app.js#L66107) | `feed.addEventListener` | `feed` | `keydown` |
| [`app.js:66507`](../../../app.js#L66507) | `document.removeEventListener` | `document` | `keydown` |
| [`app.js:66514`](../../../app.js#L66514) | `document.addEventListener` | `document` | `keydown` |
| [`app.js:66531`](../../../app.js#L66531) | `image.addEventListener` | `image` | `error` |
| [`app.js:66655`](../../../app.js#L66655) | `content.querySelector().addEventListener` | `content.querySelector()` | `click` |
| [`app.js:66656`](../../../app.js#L66656) | `content.querySelector().addEventListener` | `content.querySelector()` | `click` |
| [`app.js:66657`](../../../app.js#L66657) | `content.querySelector().addEventListener` | `content.querySelector()` | `click` |
| [`app.js:66791`](../../../app.js#L66791) | `panel.addEventListener` | `panel` | `keydown` |
| [`app.js:66959`](../../../app.js#L66959) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:66959`](../../../app.js#L66959) | `requestAnimationFrame` | `` | `dynamic` |
| [`app.js:67888`](../../../app.js#L67888) | `setTimeout` | `` | `dynamic` |
| [`app.js:68196`](../../../app.js#L68196) | `setInterval` | `` | `dynamic` |
| [`app.js:68204`](../../../app.js#L68204) | `setInterval` | `` | `dynamic` |
| [`app.js:68476`](../../../app.js#L68476) | `input.addEventListener` | `input` | `input` |
| [`app.js:68480`](../../../app.js#L68480) | `input.addEventListener` | `input` | `keydown` |
| [`app.js:68539`](../../../app.js#L68539) | `setTimeout` | `` | `dynamic` |
| [`app.js:68634`](../../../app.js#L68634) | `liveInput.addEventListener` | `liveInput` | `keydown` |
| [`app.js:68717`](../../../app.js#L68717) | `setInterval` | `` | `dynamic` |

## DOM selectors by target

| Selektor/ID | Anzahl | Erstbeleg |
|---|---:|---|
| `getElementById(user-input)` | 13 | [`app.js:8003`](../../../app.js#L8003) |
| `getElementById(world-play-view)` | 12 | [`app.js:4592`](../../../app.js#L4592) |
| `getElementById(world-user-input)` | 12 | [`app.js:25589`](../../../app.js#L25589) |
| `querySelector(video)` | 10 | [`app.js:61405`](../../../app.js#L61405) |
| `getElementById(persona-edit-pane)` | 9 | [`app.js:16254`](../../../app.js#L16254) |
| `getElementById(sz-role-section)` | 8 | [`app.js:29539`](../../../app.js#L29539) |
| `getElementById(cs-voice-preview-status)` | 7 | [`app.js:61065`](../../../app.js#L61065) |
| `getElementById(world-messages-container)` | 7 | [`app.js:25760`](../../../app.js#L25760) |
| `getElementById(cc-social-enabled-toggle)` | 6 | [`app.js:66585`](../../../app.js#L66585) |
| `getElementById(cs-image-model-custom)` | 6 | [`app.js:62783`](../../../app.js#L62783) |
| `getElementById(cs-social-feed-images)` | 6 | [`app.js:62536`](../../../app.js#L62536) |
| `getElementById(cs-text-model-custom)` | 6 | [`app.js:62780`](../../../app.js#L62780) |
| `getElementById(global-api-provider)` | 6 | [`app.js:14555`](../../../app.js#L14555) |
| `getElementById(w-hud-show-inventory)` | 6 | [`app.js:17020`](../../../app.js#L17020) |
| `getElementById(w-hud-show-quests)` | 6 | [`app.js:17018`](../../../app.js#L17018) |
| `querySelector(.world-studio-tab[data-tab="w-hud"])` | 6 | [`app.js:24213`](../../../app.js#L24213) |
| `querySelector(button)` | 6 | [`app.js:7991`](../../../app.js#L7991) |
| `getElementById(add-lore-btn)` | 5 | [`app.js:6818`](../../../app.js#L6818) |
| `getElementById(call-status)` | 5 | [`app.js:68613`](../../../app.js#L68613) |
| `getElementById(chat-view)` | 5 | [`app.js:4588`](../../../app.js#L4588) |
| `getElementById(cs-tts-model)` | 5 | [`app.js:61039`](../../../app.js#L61039) |
| `getElementById(cs-tts-model-custom)` | 5 | [`app.js:61040`](../../../app.js#L61040) |
| `getElementById(cs-tts-voice-custom)` | 5 | [`app.js:60632`](../../../app.js#L60632) |
| `getElementById(messages-container)` | 5 | [`app.js:6026`](../../../app.js#L6026) |
| `getElementById(studio-prompt)` | 5 | [`app.js:6759`](../../../app.js#L6759) |
| `getElementById(w-studio-model)` | 5 | [`app.js:17413`](../../../app.js#L17413) |
| `getElementById(world-clock-modal-overlay)` | 5 | [`app.js:27184`](../../../app.js#L27184) |
| `getElementById(world-more-actions)` | 5 | [`app.js:27089`](../../../app.js#L27089) |
| `getElementById(world-more-btn)` | 5 | [`app.js:27103`](../../../app.js#L27103) |
| `getElementById(world-record-body)` | 5 | [`app.js:19496`](../../../app.js#L19496) |
| `getElementById(companion-social-btn)` | 4 | [`app.js:66553`](../../../app.js#L66553) |
| `getElementById(companion-social-panel)` | 4 | [`app.js:6292`](../../../app.js#L6292) |
| `getElementById(cs-custom-location-mode)` | 4 | [`app.js:61579`](../../../app.js#L61579) |
| `getElementById(cs-image-model)` | 4 | [`app.js:63703`](../../../app.js#L63703) |
| `getElementById(cs-libido-enabled)` | 4 | [`app.js:62301`](../../../app.js#L62301) |
| `getElementById(cs-social-seed-status)` | 4 | [`app.js:65112`](../../../app.js#L65112) |
| `getElementById(cs-timezone-offset)` | 4 | [`app.js:61581`](../../../app.js#L61581) |
| `getElementById(cs-tts-mode)` | 4 | [`app.js:61038`](../../../app.js#L61038) |
| `getElementById(cs-tts-voice)` | 4 | [`app.js:60631`](../../../app.js#L60631) |
| `getElementById(edit-bg-color)` | 4 | [`app.js:14547`](../../../app.js#L14547) |
| `getElementById(edit-font-color)` | 4 | [`app.js:14546`](../../../app.js#L14546) |
| `getElementById(global-companion-always-on)` | 4 | [`app.js:14612`](../../../app.js#L14612) |
| `getElementById(global-custom-api-key)` | 4 | [`app.js:14366`](../../../app.js#L14366) |
| `getElementById(global-custom-headers)` | 4 | [`app.js:14582`](../../../app.js#L14582) |
| `getElementById(global-embedding-key)` | 4 | [`app.js:14600`](../../../app.js#L14600) |
| `getElementById(global-embedding-url)` | 4 | [`app.js:14599`](../../../app.js#L14599) |
| `getElementById(global-fal-key)` | 4 | [`app.js:14361`](../../../app.js#L14361) |
| `getElementById(global-gptproto-key)` | 4 | [`app.js:14360`](../../../app.js#L14360) |
| `getElementById(global-hotapi-key)` | 4 | [`app.js:14362`](../../../app.js#L14362) |
| `getElementById(global-local-tts-key)` | 4 | [`app.js:14608`](../../../app.js#L14608) |
| `getElementById(global-local-tts-url)` | 4 | [`app.js:14607`](../../../app.js#L14607) |
| `getElementById(global-nanogpt-key)` | 4 | [`app.js:14363`](../../../app.js#L14363) |
| `getElementById(multiplayer-relay-url)` | 4 | [`app.js:25219`](../../../app.js#L25219) |
| `getElementById(regex-modal-overlay)` | 4 | [`app.js:9304`](../../../app.js#L9304) |
| `getElementById(send-btn)` | 4 | [`app.js:8002`](../../../app.js#L8002) |
| `getElementById(studio-intro)` | 4 | [`app.js:6760`](../../../app.js#L6760) |
| `getElementById(studio-name)` | 4 | [`app.js:6758`](../../../app.js#L6758) |
| `getElementById(studio-personality)` | 4 | [`app.js:6762`](../../../app.js#L6762) |
| `getElementById(studio-scenario)` | 4 | [`app.js:6763`](../../../app.js#L6763) |
| `getElementById(studio-system-prompt)` | 4 | [`app.js:6761`](../../../app.js#L6761) |
| `getElementById(w-dice-visibility)` | 4 | [`app.js:24472`](../../../app.js#L24472) |
| `getElementById(w-hud-enable-schedules)` | 4 | [`app.js:17021`](../../../app.js#L17021) |
| `getElementById(w-hud-start-weekday)` | 4 | [`app.js:17099`](../../../app.js#L17099) |
| `getElementById(w-hud-time-step)` | 4 | [`app.js:17095`](../../../app.js#L17095) |
| `getElementById(world-check-label)` | 4 | [`app.js:24835`](../../../app.js#L24835) |
| `getElementById(world-send-btn)` | 4 | [`app.js:27248`](../../../app.js#L27248) |
| `querySelector(.msg-text)` | 4 | [`app.js:31906`](../../../app.js#L31906) |
| `querySelector(.world-directory-search)` | 4 | [`app.js:20207`](../../../app.js#L20207) |
| `querySelector([data-clip-sound])` | 4 | [`app.js:66043`](../../../app.js#L66043) |
| `querySelector([data-place-status])` | 4 | [`app.js:59572`](../../../app.js#L59572) |
| `querySelector([role=status])` | 4 | [`app.js:58228`](../../../app.js#L58228) |
| `getElementById(builder-preview-box)` | 3 | [`app.js:5169`](../../../app.js#L5169) |
| `getElementById(builder-recovery-box)` | 3 | [`app.js:5170`](../../../app.js#L5170) |
| `getElementById(call-user-input)` | 3 | [`app.js:68601`](../../../app.js#L68601) |
| `getElementById(companion-export-overlay)` | 3 | [`app.js:57055`](../../../app.js#L57055) |
| `getElementById(companion-studio-view)` | 3 | [`app.js:4597`](../../../app.js#L4597) |
| `getElementById(create-new-char-btn)` | 3 | [`app.js:6276`](../../../app.js#L6276) |
| `getElementById(create-new-room-btn)` | 3 | [`app.js:16424`](../../../app.js#L16424) |
| `getElementById(cs-age)` | 3 | [`app.js:62524`](../../../app.js#L62524) |
| `getElementById(cs-alcohol-pattern)` | 3 | [`app.js:62601`](../../../app.js#L62601) |
| `getElementById(cs-body-active-modules)` | 3 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-cognition-axis-grid)` | 3 | [`app.js:62356`](../../../app.js#L62356) |
| `getElementById(cs-cognition-iq)` | 3 | [`app.js:62356`](../../../app.js#L62356) |
| `getElementById(cs-conflict-recovery)` | 3 | [`app.js:62598`](../../../app.js#L62598) |
| `getElementById(cs-connection-authenticity)` | 3 | [`app.js:62643`](../../../app.js#L62643) |
| `getElementById(cs-connection-type)` | 3 | [`app.js:62641`](../../../app.js#L62641) |
| `getElementById(cs-desire-pattern)` | 3 | [`app.js:62621`](../../../app.js#L62621) |
| `getElementById(cs-emotion-expression)` | 3 | [`app.js:62604`](../../../app.js#L62604) |
| `getElementById(cs-emotional-granularity)` | 3 | [`app.js:62613`](../../../app.js#L62613) |
| `getElementById(cs-libido-baseline)` | 3 | [`app.js:62618`](../../../app.js#L62618) |
| `getElementById(cs-life-weather)` | 3 | [`app.js:62532`](../../../app.js#L62532) |
| `getElementById(cs-mcp-tool-search)` | 3 | [`app.js:63635`](../../../app.js#L63635) |
| `getElementById(cs-mind-active-presets)` | 3 | [`app.js:62397`](../../../app.js#L62397) |
| `getElementById(cs-mind-axis-grid)` | 3 | [`app.js:62398`](../../../app.js#L62398) |
| `getElementById(cs-mind-trigger-adult)` | 3 | [`app.js:62428`](../../../app.js#L62428) |
| `getElementById(cs-model-context-size)` | 3 | [`app.js:62990`](../../../app.js#L62990) |
| `getElementById(cs-model-input-audio)` | 3 | [`app.js:62587`](../../../app.js#L62587) |
| `getElementById(cs-model-input-image)` | 3 | [`app.js:62586`](../../../app.js#L62586) |
| `getElementById(cs-model-preset)` | 3 | [`app.js:62980`](../../../app.js#L62980) |
| `getElementById(cs-name)` | 3 | [`app.js:62076`](../../../app.js#L62076) |
| `getElementById(cs-observer-model)` | 3 | [`app.js:62694`](../../../app.js#L62694) |
| `getElementById(cs-opening-mode)` | 3 | [`app.js:62647`](../../../app.js#L62647) |
| `getElementById(cs-photo-test-image)` | 3 | [`app.js:62086`](../../../app.js#L62086) |
| `getElementById(cs-photo-test-result)` | 3 | [`app.js:62085`](../../../app.js#L62085) |
| `getElementById(cs-photo-test-use-reference)` | 3 | [`app.js:62807`](../../../app.js#L62807) |
| `getElementById(cs-reaction-timing)` | 3 | [`app.js:62610`](../../../app.js#L62610) |
| `getElementById(cs-regulation-profile)` | 3 | [`app.js:62595`](../../../app.js#L62595) |
| `getElementById(cs-relationship-start)` | 3 | [`app.js:62632`](../../../app.js#L62632) |
| `getElementById(cs-rumination-style)` | 3 | [`app.js:62607`](../../../app.js#L62607) |
| `getElementById(cs-separated-cognition)` | 3 | [`app.js:62593`](../../../app.js#L62593) |
| `getElementById(cs-sexual-confidence)` | 3 | [`app.js:62624`](../../../app.js#L62624) |
| `getElementById(cs-sexual-initiative)` | 3 | [`app.js:62630`](../../../app.js#L62630) |
| `getElementById(cs-sexual-risk)` | 3 | [`app.js:62627`](../../../app.js#L62627) |
| `getElementById(cs-social-audience)` | 3 | [`app.js:62542`](../../../app.js#L62542) |
| `getElementById(cs-social-feed-enabled)` | 3 | [`app.js:62534`](../../../app.js#L62534) |
| `getElementById(cs-social-frequency)` | 3 | [`app.js:62538`](../../../app.js#L62538) |
| `getElementById(cs-social-photo-ratio)` | 3 | [`app.js:62546`](../../../app.js#L62546) |
| `getElementById(cs-social-platform)` | 3 | [`app.js:62540`](../../../app.js#L62540) |
| `getElementById(cs-social-player-role)` | 3 | [`app.js:62544`](../../../app.js#L62544) |
| `getElementById(cs-social-thirst)` | 3 | [`app.js:62548`](../../../app.js#L62548) |
| `getElementById(cs-text-model-search)` | 3 | [`app.js:63192`](../../../app.js#L63192) |
| `getElementById(cs-text-model-status)` | 3 | [`app.js:63173`](../../../app.js#L63173) |
| `getElementById(cs-timezone)` | 3 | [`app.js:61575`](../../../app.js#L61575) |
| `getElementById(cs-video-enabled)` | 3 | [`app.js:62116`](../../../app.js#L62116) |
| `getElementById(cs-video-fallback-model)` | 3 | [`app.js:62140`](../../../app.js#L62140) |
| `getElementById(cs-video-fallback-model-2)` | 3 | [`app.js:62147`](../../../app.js#L62147) |
| `getElementById(cs-video-model)` | 3 | [`app.js:62133`](../../../app.js#L62133) |
| `getElementById(cs-video-provider)` | 3 | [`app.js:62123`](../../../app.js#L62123) |
| `getElementById(cs-voice-preview-player)` | 3 | [`app.js:61075`](../../../app.js#L61075) |
| `getElementById(delete-room-btn)` | 3 | [`app.js:16521`](../../../app.js#L16521) |
| `getElementById(edit-bg-color-text)` | 3 | [`app.js:14656`](../../../app.js#L14656) |
| `getElementById(edit-font-color-text)` | 3 | [`app.js:14654`](../../../app.js#L14654) |
| `getElementById(global-api-key)` | 3 | [`app.js:14359`](../../../app.js#L14359) |
| `getElementById(global-bedrock-base-url)` | 3 | [`app.js:14561`](../../../app.js#L14561) |
| `getElementById(global-bedrock-key)` | 3 | [`app.js:14365`](../../../app.js#L14365) |
| `getElementById(global-bedrock-region)` | 3 | [`app.js:14559`](../../../app.js#L14559) |
| `getElementById(global-comfy-url)` | 3 | [`app.js:14624`](../../../app.js#L14624) |
| `getElementById(global-custom-base-url)` | 3 | [`app.js:14567`](../../../app.js#L14567) |
| `getElementById(global-default-model)` | 3 | [`app.js:14544`](../../../app.js#L14544) |
| `getElementById(global-embedding-model)` | 3 | [`app.js:14601`](../../../app.js#L14601) |
| `getElementById(global-local-image-key)` | 3 | [`app.js:14622`](../../../app.js#L14622) |
| `getElementById(global-local-image-url)` | 3 | [`app.js:14619`](../../../app.js#L14619) |
| `getElementById(global-local-key)` | 3 | [`app.js:14595`](../../../app.js#L14595) |
| `getElementById(global-local-url)` | 3 | [`app.js:14594`](../../../app.js#L14594) |
| `getElementById(global-mcp-bridge-url)` | 3 | [`app.js:14383`](../../../app.js#L14383) |
| `getElementById(global-memory-threshold)` | 3 | [`app.js:14548`](../../../app.js#L14548) |
| `getElementById(global-memory-topk)` | 3 | [`app.js:14550`](../../../app.js#L14550) |
| `getElementById(global-nvidia-key)` | 3 | [`app.js:14364`](../../../app.js#L14364) |
| `getElementById(lore-constant)` | 3 | [`app.js:7398`](../../../app.js#L7398) |
| `getElementById(lore-keyword)` | 3 | [`app.js:7395`](../../../app.js#L7395) |
| `getElementById(lore-probability)` | 3 | [`app.js:7399`](../../../app.js#L7399) |
| `getElementById(lore-text)` | 3 | [`app.js:7396`](../../../app.js#L7396) |
| `getElementById(m-quest-id)` | 3 | [`app.js:27363`](../../../app.js#L27363) |
| `getElementById(m-quest-title)` | 3 | [`app.js:27364`](../../../app.js#L27364) |
| `getElementById(modal-overlay)` | 3 | [`app.js:14343`](../../../app.js#L14343) |
| `getElementById(multiplayer-source-search)` | 3 | [`app.js:25204`](../../../app.js#L25204) |
| `getElementById(open-in-studio-btn)` | 3 | [`app.js:6830`](../../../app.js#L6830) |
| `getElementById(room-model)` | 3 | [`app.js:6967`](../../../app.js#L6967) |
| `getElementById(run-ai-audit-btn)` | 3 | [`app.js:51947`](../../../app.js#L51947) |
| `getElementById(settings-search-input)` | 3 | [`app.js:14287`](../../../app.js#L14287) |
| `getElementById(studio-chat-hud-enabled)` | 3 | [`app.js:6674`](../../../app.js#L6674) |
| `getElementById(studio-chat-hud-manual)` | 3 | [`app.js:6678`](../../../app.js#L6678) |
| `getElementById(studio-model)` | 3 | [`app.js:6962`](../../../app.js#L6962) |
| `getElementById(studio-system-preset)` | 3 | [`app.js:7338`](../../../app.js#L7338) |
| `getElementById(vh-clips-discovery-backdrop)` | 3 | [`app.js:61390`](../../../app.js#L61390) |
| `getElementById(w-builder-preview-box)` | 3 | [`app.js:5360`](../../../app.js#L5360) |
| `getElementById(w-builder-recovery-box)` | 3 | [`app.js:5361`](../../../app.js#L5361) |
| `getElementById(w-capabilities-customizable)` | 3 | [`app.js:24475`](../../../app.js#L24475) |
| `getElementById(w-capability-budget)` | 3 | [`app.js:24476`](../../../app.js#L24476) |
| `getElementById(w-capability-flaws)` | 3 | [`app.js:24479`](../../../app.js#L24479) |
| `getElementById(w-capability-perks)` | 3 | [`app.js:24478`](../../../app.js#L24478) |
| `getElementById(w-capability-skills)` | 3 | [`app.js:24477`](../../../app.js#L24477) |
| `getElementById(w-consequences-decay)` | 3 | [`app.js:24486`](../../../app.js#L24486) |
| `getElementById(w-consequences-enabled)` | 3 | [`app.js:24483`](../../../app.js#L24483) |
| `getElementById(w-consequences-escalation)` | 3 | [`app.js:24485`](../../../app.js#L24485) |
| `getElementById(w-consequences-max)` | 3 | [`app.js:24484`](../../../app.js#L24484) |
| `getElementById(w-dice-criticals)` | 3 | [`app.js:24473`](../../../app.js#L24473) |
| `getElementById(w-dice-default-difficulty)` | 3 | [`app.js:24471`](../../../app.js#L24471) |
| `getElementById(w-dice-modifier-mode)` | 3 | [`app.js:24470`](../../../app.js#L24470) |
| `getElementById(w-dice-resolution)` | 3 | [`app.js:24468`](../../../app.js#L24468) |
| `getElementById(w-dice-sides)` | 3 | [`app.js:24469`](../../../app.js#L24469) |
| `getElementById(w-fine-tune-preset-btn)` | 3 | [`app.js:14023`](../../../app.js#L14023) |
| `getElementById(w-hud-show-clock)` | 3 | [`app.js:17017`](../../../app.js#L17017) |
| `getElementById(w-hud-show-days)` | 3 | [`app.js:17103`](../../../app.js#L17103) |
| `getElementById(w-hud-show-ledger)` | 3 | [`app.js:17019`](../../../app.js#L17019) |
| `getElementById(w-hud-start-minute)` | 3 | [`app.js:17090`](../../../app.js#L17090) |
| `getElementById(w-hud-start-time)` | 3 | [`app.js:17085`](../../../app.js#L17085) |
| `getElementById(w-locations-list)` | 3 | [`app.js:20225`](../../../app.js#L20225) |
| `getElementById(w-object-allow-ordinary)` | 3 | [`app.js:17044`](../../../app.js#L17044) |
| `getElementById(w-object-allow-supernatural)` | 3 | [`app.js:17043`](../../../app.js#L17043) |
| `getElementById(w-object-technology-level)` | 3 | [`app.js:17042`](../../../app.js#L17042) |
| `getElementById(w-progression-enabled)` | 3 | [`app.js:24480`](../../../app.js#L24480) |
| `getElementById(w-progression-method)` | 3 | [`app.js:24481`](../../../app.js#L24481) |
| `getElementById(w-rules-equipment-slots)` | 3 | [`app.js:24465`](../../../app.js#L24465) |
| `getElementById(w-rules-profile)` | 3 | [`app.js:17048`](../../../app.js#L17048) |
| `getElementById(w-studio-desc)` | 3 | [`app.js:17582`](../../../app.js#L17582) |
| `getElementById(w-studio-dm-prompt)` | 3 | [`app.js:17583`](../../../app.js#L17583) |
| `getElementById(w-studio-intro)` | 3 | [`app.js:17584`](../../../app.js#L17584) |
| `getElementById(w-studio-name)` | 3 | [`app.js:17581`](../../../app.js#L17581) |
| `getElementById(w-studio-note)` | 3 | [`app.js:17586`](../../../app.js#L17586) |
| `getElementById(w-studio-reasoning)` | 3 | [`app.js:17004`](../../../app.js#L17004) |
| `getElementById(w-studio-system-preset)` | 3 | [`app.js:17133`](../../../app.js#L17133) |
| `getElementById(world-active-name)` | 3 | [`app.js:25555`](../../../app.js#L25555) |
| `getElementById(world-check-difficulty)` | 3 | [`app.js:24837`](../../../app.js#L24837) |
| `getElementById(world-check-modifier)` | 3 | [`app.js:24838`](../../../app.js#L24838) |
| `getElementById(world-check-stat)` | 3 | [`app.js:24836`](../../../app.js#L24836) |
| `getElementById(world-hud-toggle)` | 3 | [`app.js:27154`](../../../app.js#L27154) |
| `getElementById(world-people-search)` | 3 | [`app.js:25732`](../../../app.js#L25732) |
| `getElementById(world-record-overlay)` | 3 | [`app.js:16805`](../../../app.js#L16805) |
| `getElementById(world-scheduler-overlay)` | 3 | [`app.js:16830`](../../../app.js#L16830) |
| `getElementById(world-search)` | 3 | [`app.js:16675`](../../../app.js#L16675) |
| `getElementById(world-turn-debug-list)` | 3 | [`app.js:25544`](../../../app.js#L25544) |
| `querySelector(#world-play-view .world-status-col)` | 3 | [`app.js:25745`](../../../app.js#L25745) |
| `querySelector(.exit-autocomplete-dropdown)` | 3 | [`app.js:18627`](../../../app.js#L18627) |
| `querySelector(.origin-household)` | 3 | [`app.js:23608`](../../../app.js#L23608) |
| `querySelector([data-action="retry"])` | 3 | [`app.js:15443`](../../../app.js#L15443) |
| `querySelector([data-gift-item])` | 3 | [`app.js:59522`](../../../app.js#L59522) |
| `querySelector([data-gift-status])` | 3 | [`app.js:59537`](../../../app.js#L59537) |
| `querySelector([data-place-description])` | 3 | [`app.js:59564`](../../../app.js#L59564) |
| `querySelector(form)` | 3 | [`app.js:24922`](../../../app.js#L24922) |
| `querySelector(input)` | 3 | [`app.js:16581`](../../../app.js#L16581) |
| `querySelector(span)` | 3 | [`app.js:61458`](../../../app.js#L61458) |
| `querySelector(textarea)` | 3 | [`app.js:58222`](../../../app.js#L58222) |
| `querySelectorAll(#w-rules-modules-grid [data-rule-module])` | 3 | [`app.js:17060`](../../../app.js#L17060) |
| `querySelectorAll(.calibrate-pass-run)` | 3 | [`app.js:51633`](../../../app.js#L51633) |
| `querySelectorAll([data-multiplayer-transport])` | 3 | [`app.js:25243`](../../../app.js#L25243) |
| `querySelectorAll([data-settings-target])` | 3 | [`app.js:14296`](../../../app.js#L14296) |
| `querySelectorAll(video)` | 3 | [`app.js:61391`](../../../app.js#L61391) |
| `getElementById(add-memory-btn)` | 2 | [`app.js:6819`](../../../app.js#L6819) |
| `getElementById(always-on-controls)` | 2 | [`app.js:67977`](../../../app.js#L67977) |
| `getElementById(autonomy-health-results)` | 2 | [`app.js:51953`](../../../app.js#L51953) |
| `getElementById(backup-all-btn)` | 2 | [`app.js:15296`](../../../app.js#L15296) |
| `getElementById(bedrock-key-block)` | 2 | [`app.js:14713`](../../../app.js#L14713) |
| `getElementById(bg-file-status)` | 2 | [`app.js:6742`](../../../app.js#L6742) |
| `getElementById(builder-error-diagnostic)` | 2 | [`app.js:5172`](../../../app.js#L5172) |
| `getElementById(builder-model-search)` | 2 | [`app.js:5139`](../../../app.js#L5139) |
| `getElementById(builder-progress-box)` | 2 | [`app.js:5178`](../../../app.js#L5178) |
| `getElementById(builder-recovery-textarea)` | 2 | [`app.js:5309`](../../../app.js#L5309) |
| `getElementById(c-font-size)` | 2 | [`app.js:6215`](../../../app.js#L6215) |
| `getElementById(call-transcript)` | 2 | [`app.js:68592`](../../../app.js#L68592) |
| `getElementById(call-user-send-btn)` | 2 | [`app.js:68602`](../../../app.js#L68602) |
| `getElementById(cc-allow-no-reply)` | 2 | [`app.js:65566`](../../../app.js#L65566) |
| `getElementById(cc-clock)` | 2 | [`app.js:67024`](../../../app.js#L67024) |
| `getElementById(cc-date)` | 2 | [`app.js:67025`](../../../app.js#L67025) |
| `getElementById(cc-gift-dialog)` | 2 | [`app.js:59518`](../../../app.js#L59518) |
| `getElementById(cc-gift-open)` | 2 | [`app.js:59518`](../../../app.js#L59518) |
| `getElementById(cc-life-actions)` | 2 | [`app.js:59518`](../../../app.js#L59518) |
| `getElementById(cc-real-time-life)` | 2 | [`app.js:65564`](../../../app.js#L65564) |
| `getElementById(cc-reply-bursts)` | 2 | [`app.js:65568`](../../../app.js#L65568) |
| `getElementById(cc-reply-delays)` | 2 | [`app.js:65565`](../../../app.js#L65565) |
| `getElementById(cc-silence-consequences)` | 2 | [`app.js:65567`](../../../app.js#L65567) |
| `getElementById(chat-attach-btn)` | 2 | [`app.js:8021`](../../../app.js#L8021) |
| `getElementById(chat-attachment-tray)` | 2 | [`app.js:7979`](../../../app.js#L7979) |
| `getElementById(chat-avatar)` | 2 | [`app.js:8678`](../../../app.js#L8678) |
| `getElementById(chat-char-model)` | 2 | [`app.js:8684`](../../../app.js#L8684) |
| `getElementById(chat-char-name)` | 2 | [`app.js:8683`](../../../app.js#L8683) |
| `getElementById(chat-image-mode-btn)` | 2 | [`app.js:8023`](../../../app.js#L8023) |
| `getElementById(chat-web-btn)` | 2 | [`app.js:8022`](../../../app.js#L8022) |
| `getElementById(close-companion-simulation-btn)` | 2 | [`app.js:65433`](../../../app.js#L65433) |
| `getElementById(cloud-key-storage-block)` | 2 | [`app.js:14715`](../../../app.js#L14715) |
| `getElementById(companion-call-overlay)` | 2 | [`app.js:68681`](../../../app.js#L68681) |
| `getElementById(companion-composer-input)` | 2 | [`app.js:68426`](../../../app.js#L68426) |
| `getElementById(companion-delete-timeline-btn)` | 2 | [`app.js:65561`](../../../app.js#L65561) |
| `getElementById(companion-fork-timeline-btn)` | 2 | [`app.js:65562`](../../../app.js#L65562) |
| `getElementById(companion-new-timeline-btn)` | 2 | [`app.js:65563`](../../../app.js#L65563) |
| `getElementById(companion-photo-request-btn)` | 2 | [`app.js:67027`](../../../app.js#L67027) |
| `getElementById(companion-rename-timeline-btn)` | 2 | [`app.js:65559`](../../../app.js#L65559) |
| `getElementById(companion-reroll-btn)` | 2 | [`app.js:65527`](../../../app.js#L65527) |
| `getElementById(companion-reset-timeline-btn)` | 2 | [`app.js:65560`](../../../app.js#L65560) |
| `getElementById(companion-simulation-overlay)` | 2 | [`app.js:65472`](../../../app.js#L65472) |
| `getElementById(companion-social-backdrop)` | 2 | [`app.js:66551`](../../../app.js#L66551) |
| `getElementById(companion-social-close-btn)` | 2 | [`app.js:66563`](../../../app.js#L66563) |
| `getElementById(companion-timeline-select)` | 2 | [`app.js:65526`](../../../app.js#L65526) |
| `getElementById(companion-voice-request-btn)` | 2 | [`app.js:67028`](../../../app.js#L67028) |
| `getElementById(confirm-world-check)` | 2 | [`app.js:24853`](../../../app.js#L24853) |
| `getElementById(create-new-world-btn)` | 2 | [`app.js:6281`](../../../app.js#L6281) |
| `getElementById(cs-allow-photos)` | 2 | [`app.js:62762`](../../../app.js#L62762) |
| `getElementById(cs-allow-voice-notes)` | 2 | [`app.js:62763`](../../../app.js#L62763) |
| `getElementById(cs-always-on-enabled)` | 2 | [`app.js:62760`](../../../app.js#L62760) |
| `getElementById(cs-body-library-category)` | 2 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-body-library-results)` | 2 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-body-library-search)` | 2 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-body-library-sort)` | 2 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-chat-length)` | 2 | [`app.js:62686`](../../../app.js#L62686) |
| `getElementById(cs-cognition-enabled)` | 2 | [`app.js:62356`](../../../app.js#L62356) |
| `getElementById(cs-cognition-iq-out)` | 2 | [`app.js:62356`](../../../app.js#L62356) |
| `getElementById(cs-image-capabilities)` | 2 | [`app.js:63706`](../../../app.js#L63706) |
| `getElementById(cs-image-model-status)` | 2 | [`app.js:63705`](../../../app.js#L63705) |
| `getElementById(cs-image-source)` | 2 | [`app.js:63472`](../../../app.js#L63472) |
| `getElementById(cs-initialize-life-btn)` | 2 | [`app.js:62278`](../../../app.js#L62278) |
| `getElementById(cs-initiative-mode)` | 2 | [`app.js:62759`](../../../app.js#L62759) |
| `getElementById(cs-known-before-days)` | 2 | [`app.js:62645`](../../../app.js#L62645) |
| `getElementById(cs-life-builder-model)` | 2 | [`app.js:61607`](../../../app.js#L61607) |
| `getElementById(cs-life-generator-status)` | 2 | [`app.js:62277`](../../../app.js#L62277) |
| `getElementById(cs-location-label)` | 2 | [`app.js:61598`](../../../app.js#L61598) |
| `getElementById(cs-mcp-request-preview)` | 2 | [`app.js:63528`](../../../app.js#L63528) |
| `getElementById(cs-mcp-tool-description)` | 2 | [`app.js:63527`](../../../app.js#L63527) |
| `getElementById(cs-mcp-tool-results)` | 2 | [`app.js:63634`](../../../app.js#L63634) |
| `getElementById(cs-mind-library-category)` | 2 | [`app.js:62392`](../../../app.js#L62392) |
| `getElementById(cs-mind-library-results)` | 2 | [`app.js:62394`](../../../app.js#L62394) |
| `getElementById(cs-mind-library-search)` | 2 | [`app.js:62391`](../../../app.js#L62391) |
| `getElementById(cs-mind-library-sort)` | 2 | [`app.js:62393`](../../../app.js#L62393) |
| `getElementById(cs-mind-trigger-effect)` | 2 | [`app.js:62396`](../../../app.js#L62396) |
| `getElementById(cs-mind-trigger-list)` | 2 | [`app.js:62399`](../../../app.js#L62399) |
| `getElementById(cs-model-reasoning)` | 2 | [`app.js:62982`](../../../app.js#L62982) |
| `getElementById(cs-model-reasoning-effort)` | 2 | [`app.js:62983`](../../../app.js#L62983) |
| `getElementById(cs-mood-baseline)` | 2 | [`app.js:62765`](../../../app.js#L62765) |
| `getElementById(cs-mood-baseline-out)` | 2 | [`app.js:62766`](../../../app.js#L62766) |
| `getElementById(cs-observer-model-row)` | 2 | [`app.js:62698`](../../../app.js#L62698) |
| `getElementById(cs-opening-message-wrap)` | 2 | [`app.js:62736`](../../../app.js#L62736) |
| `getElementById(cs-photo-capture-policy)` | 2 | [`app.js:62775`](../../../app.js#L62775) |
| `getElementById(cs-photo-continuity-minutes)` | 2 | [`app.js:62771`](../../../app.js#L62771) |
| `getElementById(cs-photo-direction)` | 2 | [`app.js:62770`](../../../app.js#L62770) |
| `getElementById(cs-photo-large-breasts)` | 2 | [`app.js:62772`](../../../app.js#L62772) |
| `getElementById(cs-photo-preview)` | 2 | [`app.js:62828`](../../../app.js#L62828) |
| `getElementById(cs-photo-reference-fallback)` | 2 | [`app.js:62808`](../../../app.js#L62808) |
| `getElementById(cs-photo-style)` | 2 | [`app.js:62768`](../../../app.js#L62768) |
| `getElementById(cs-photo-test-prompt)` | 2 | [`app.js:62081`](../../../app.js#L62081) |
| `getElementById(cs-photo-test-status)` | 2 | [`app.js:62806`](../../../app.js#L62806) |
| `getElementById(cs-preview-voice-btn)` | 2 | [`app.js:65370`](../../../app.js#L65370) |
| `getElementById(cs-prior-contact)` | 2 | [`app.js:62639`](../../../app.js#L62639) |
| `getElementById(cs-reasoning-effort-row)` | 2 | [`app.js:62988`](../../../app.js#L62988) |
| `getElementById(cs-reference-preview)` | 2 | [`app.js:62832`](../../../app.js#L62832) |
| `getElementById(cs-relationship-current)` | 2 | [`app.js:62742`](../../../app.js#L62742) |
| `getElementById(cs-relationship-start-label)` | 2 | [`app.js:62740`](../../../app.js#L62740) |
| `getElementById(cs-sleep-archetype)` | 2 | [`app.js:62744`](../../../app.js#L62744) |
| `getElementById(cs-social-access-rules)` | 2 | [`app.js:62562`](../../../app.js#L62562) |
| `getElementById(cs-social-adult-level)` | 2 | [`app.js:62560`](../../../app.js#L62560) |
| `getElementById(cs-social-apply-current)` | 2 | [`app.js:65153`](../../../app.js#L65153) |
| `getElementById(cs-social-blueprint)` | 2 | [`app.js:65084`](../../../app.js#L65084) |
| `getElementById(cs-social-currency)` | 2 | [`app.js:62556`](../../../app.js#L62556) |
| `getElementById(cs-social-feed-enabled-label)` | 2 | [`app.js:62704`](../../../app.js#L62704) |
| `getElementById(cs-social-generate-photos)` | 2 | [`app.js:65130`](../../../app.js#L65130) |
| `getElementById(cs-social-generate-seed)` | 2 | [`app.js:65109`](../../../app.js#L65109) |
| `getElementById(cs-social-monetization)` | 2 | [`app.js:62554`](../../../app.js#L62554) |
| `getElementById(cs-social-photo-ratio-label)` | 2 | [`app.js:62713`](../../../app.js#L62713) |
| `getElementById(cs-social-posting-rules)` | 2 | [`app.js:62552`](../../../app.js#L62552) |
| `getElementById(cs-social-subscription-price)` | 2 | [`app.js:62558`](../../../app.js#L62558) |
| `getElementById(cs-social-thirst-label)` | 2 | [`app.js:62714`](../../../app.js#L62714) |
| `getElementById(cs-social-writing-style)` | 2 | [`app.js:62550`](../../../app.js#L62550) |
| `getElementById(cs-start-life-manual-btn)` | 2 | [`app.js:62279`](../../../app.js#L62279) |
| `getElementById(cs-starter-clips)` | 2 | [`app.js:62197`](../../../app.js#L62197) |
| `getElementById(cs-studio-human-label)` | 2 | [`app.js:62659`](../../../app.js#L62659) |
| `getElementById(cs-test-photo-btn)` | 2 | [`app.js:65311`](../../../app.js#L65311) |
| `getElementById(cs-text-model)` | 2 | [`app.js:63148`](../../../app.js#L63148) |
| `getElementById(cs-text-provider)` | 2 | [`app.js:62846`](../../../app.js#L62846) |
| `getElementById(cs-video-audio)` | 2 | [`app.js:62215`](../../../app.js#L62215) |
| `getElementById(cs-video-duration)` | 2 | [`app.js:62213`](../../../app.js#L62213) |
| `getElementById(cs-video-reference)` | 2 | [`app.js:62214`](../../../app.js#L62214) |
| `getElementById(cs-video-resolution)` | 2 | [`app.js:62212`](../../../app.js#L62212) |
| `getElementById(cs-video-style-rules)` | 2 | [`app.js:62216`](../../../app.js#L62216) |
| `getElementById(cs-voice-gender)` | 2 | [`app.js:62764`](../../../app.js#L62764) |
| `getElementById(cs-voice-sample-text)` | 2 | [`app.js:62082`](../../../app.js#L62082) |
| `getElementById(cs-web-access)` | 2 | [`app.js:62761`](../../../app.js#L62761) |
| `getElementById(custom-provider-block)` | 2 | [`app.js:14714`](../../../app.js#L14714) |
| `getElementById(delete-kokoro-profiles)` | 2 | [`app.js:15182`](../../../app.js#L15182) |
| `getElementById(delete-ming-profiles)` | 2 | [`app.js:15162`](../../../app.js#L15162) |
| `getElementById(delete-world-quest-btn)` | 2 | [`app.js:27412`](../../../app.js#L27412) |
| `getElementById(edit-font-size)` | 2 | [`app.js:14545`](../../../app.js#L14545) |
| `getElementById(edit-player-stats-btn)` | 2 | [`app.js:27298`](../../../app.js#L27298) |
| `getElementById(file-protocol-warning)` | 2 | [`app.js:14716`](../../../app.js#L14716) |
| `getElementById(fine-tune-preset-btn)` | 2 | [`app.js:7349`](../../../app.js#L7349) |
| `getElementById(global-always-on-daily-limit)` | 2 | [`app.js:14615`](../../../app.js#L14615) |
| `getElementById(global-always-on-messages)` | 2 | [`app.js:14613`](../../../app.js#L14613) |
| `getElementById(global-always-on-minimum-minutes)` | 2 | [`app.js:14616`](../../../app.js#L14616) |
| `getElementById(global-always-on-social)` | 2 | [`app.js:14614`](../../../app.js#L14614) |
| `getElementById(global-comfy-delete-profile)` | 2 | [`app.js:807`](../../../app.js#L807) |
| `getElementById(global-comfy-profile)` | 2 | [`app.js:802`](../../../app.js#L802) |
| `getElementById(global-comfy-prompt-input)` | 2 | [`app.js:769`](../../../app.js#L769) |
| `getElementById(global-comfy-prompt-node)` | 2 | [`app.js:768`](../../../app.js#L768) |
| `getElementById(global-comfy-reference-mode)` | 2 | [`app.js:771`](../../../app.js#L771) |
| `getElementById(global-comfy-reference-node)` | 2 | [`app.js:770`](../../../app.js#L770) |
| `getElementById(global-comfy-workflow)` | 2 | [`app.js:765`](../../../app.js#L765) |
| `getElementById(global-consolidation-model)` | 2 | [`app.js:14551`](../../../app.js#L14551) |
| `getElementById(global-custom-provider-name)` | 2 | [`app.js:14566`](../../../app.js#L14566) |
| `getElementById(global-evolink-key)` | 2 | [`app.js:14519`](../../../app.js#L14519) |
| `getElementById(global-evolink-url)` | 2 | [`app.js:14572`](../../../app.js#L14572) |
| `getElementById(global-fal-rate-480)` | 2 | [`app.js:14577`](../../../app.js#L14577) |
| `getElementById(global-fal-rate-768)` | 2 | [`app.js:14579`](../../../app.js#L14579) |
| `getElementById(global-fal-safety-checker)` | 2 | [`app.js:14581`](../../../app.js#L14581) |
| `getElementById(global-horde-key)` | 2 | [`app.js:14538`](../../../app.js#L14538) |
| `getElementById(global-immersion-mode)` | 2 | [`app.js:14554`](../../../app.js#L14554) |
| `getElementById(global-local-generation-timeout)` | 2 | [`app.js:14597`](../../../app.js#L14597) |
| `getElementById(global-local-image-path)` | 2 | [`app.js:14620`](../../../app.js#L14620) |
| `getElementById(global-memory-threshold-val)` | 2 | [`app.js:14661`](../../../app.js#L14661) |
| `getElementById(global-memory-topk-val)` | 2 | [`app.js:14669`](../../../app.js#L14669) |
| `getElementById(global-settings-btn)` | 2 | [`app.js:5886`](../../../app.js#L5886) |
| `getElementById(global-slop-stripper)` | 2 | [`app.js:14553`](../../../app.js#L14553) |
| `getElementById(global-wavespeed-key)` | 2 | [`app.js:14522`](../../../app.js#L14522) |
| `getElementById(global-wavespeed-url)` | 2 | [`app.js:14574`](../../../app.js#L14574) |
| `getElementById(gptproto-key-block)` | 2 | [`app.js:14710`](../../../app.js#L14710) |
| `getElementById(horde-provider-fields)` | 2 | [`app.js:14708`](../../../app.js#L14708) |
| `getElementById(hud-section-clock)` | 2 | [`app.js:25560`](../../../app.js#L25560) |
| `getElementById(impersonate-btn)` | 2 | [`app.js:8387`](../../../app.js#L8387) |
| `getElementById(install-kokoro-btn)` | 2 | [`app.js:15073`](../../../app.js#L15073) |
| `getElementById(install-ming-btn)` | 2 | [`app.js:15081`](../../../app.js#L15081) |
| `getElementById(lib-characters-pane)` | 2 | [`app.js:16421`](../../../app.js#L16421) |
| `getElementById(lib-rooms-pane)` | 2 | [`app.js:16422`](../../../app.js#L16422) |
| `getElementById(local-provider-fields)` | 2 | [`app.js:14707`](../../../app.js#L14707) |
| `getElementById(lore-weight)` | 2 | [`app.js:7397`](../../../app.js#L7397) |
| `getElementById(m-clock-ampm)` | 2 | [`app.js:27182`](../../../app.js#L27182) |
| `getElementById(m-clock-day)` | 2 | [`app.js:27179`](../../../app.js#L27179) |
| `getElementById(m-clock-hour)` | 2 | [`app.js:27180`](../../../app.js#L27180) |
| `getElementById(m-clock-minute)` | 2 | [`app.js:27181`](../../../app.js#L27181) |
| `getElementById(m-clock-offset)` | 2 | [`app.js:27178`](../../../app.js#L27178) |
| `getElementById(m-ledger-content)` | 2 | [`app.js:27277`](../../../app.js#L27277) |
| `getElementById(m-outfit-content)` | 2 | [`app.js:27432`](../../../app.js#L27432) |
| `getElementById(m-quest-description)` | 2 | [`app.js:27383`](../../../app.js#L27383) |
| `getElementById(m-quest-giver)` | 2 | [`app.js:27384`](../../../app.js#L27384) |
| `getElementById(m-quest-objective)` | 2 | [`app.js:27373`](../../../app.js#L27373) |
| `getElementById(m-quest-reward-items)` | 2 | [`app.js:27387`](../../../app.js#L27387) |
| `getElementById(m-quest-reward-stats)` | 2 | [`app.js:27376`](../../../app.js#L27376) |
| `getElementById(m-quest-status)` | 2 | [`app.js:27385`](../../../app.js#L27385) |
| `getElementById(map-modal)` | 2 | [`app.js:27161`](../../../app.js#L27161) |
| `getElementById(mcp-settings-result)` | 2 | [`app.js:14382`](../../../app.js#L14382) |
| `getElementById(memory-block-text)` | 2 | [`app.js:7442`](../../../app.js#L7442) |
| `getElementById(model-info-card)` | 2 | [`app.js:6986`](../../../app.js#L6986) |
| `getElementById(multiplayer-online-config)` | 2 | [`app.js:25247`](../../../app.js#L25247) |
| `getElementById(nanogpt-key-block)` | 2 | [`app.js:14711`](../../../app.js#L14711) |
| `getElementById(nvidia-key-block)` | 2 | [`app.js:14712`](../../../app.js#L14712) |
| `getElementById(openrouter-key-block)` | 2 | [`app.js:14709`](../../../app.js#L14709) |
| `getElementById(persona-age)` | 2 | [`app.js:16232`](../../../app.js#L16232) |
| `getElementById(persona-appearance)` | 2 | [`app.js:16234`](../../../app.js#L16234) |
| `getElementById(persona-color)` | 2 | [`app.js:16230`](../../../app.js#L16230) |
| `getElementById(persona-desc)` | 2 | [`app.js:16229`](../../../app.js#L16229) |
| `getElementById(persona-empty-pane)` | 2 | [`app.js:16325`](../../../app.js#L16325) |
| `getElementById(persona-name)` | 2 | [`app.js:16228`](../../../app.js#L16228) |
| `getElementById(persona-preview)` | 2 | [`app.js:16301`](../../../app.js#L16301) |
| `getElementById(persona-pronouns)` | 2 | [`app.js:16233`](../../../app.js#L16233) |
| `getElementById(persona-public-identity)` | 2 | [`app.js:16235`](../../../app.js#L16235) |
| `getElementById(persona-reputation)` | 2 | [`app.js:16236`](../../../app.js#L16236) |
| `getElementById(personas-list)` | 2 | [`app.js:16321`](../../../app.js#L16321) |
| `getElementById(preset-editor-overlay)` | 2 | [`app.js:14014`](../../../app.js#L14014) |
| `getElementById(preview-identity)` | 2 | [`app.js:5292`](../../../app.js#L5292) |
| `getElementById(preview-intro-length)` | 2 | [`app.js:5294`](../../../app.js#L5294) |
| `getElementById(preview-lore-count)` | 2 | [`app.js:5293`](../../../app.js#L5293) |
| `getElementById(profile-preview)` | 2 | [`app.js:6726`](../../../app.js#L6726) |
| `getElementById(quest-count)` | 2 | [`app.js:25582`](../../../app.js#L25582) |
| `getElementById(remember-api-key)` | 2 | [`app.js:14552`](../../../app.js#L14552) |
| `getElementById(room-authors-note)` | 2 | [`app.js:16497`](../../../app.js#L16497) |
| `getElementById(room-authors-note-depth)` | 2 | [`app.js:16498`](../../../app.js#L16498) |
| `getElementById(room-authors-note-freq)` | 2 | [`app.js:16499`](../../../app.js#L16499) |
| `getElementById(room-avatar)` | 2 | [`app.js:16480`](../../../app.js#L16480) |
| `getElementById(room-bg)` | 2 | [`app.js:16481`](../../../app.js#L16481) |
| `getElementById(room-context-size)` | 2 | [`app.js:16483`](../../../app.js#L16483) |
| `getElementById(room-freq-penalty)` | 2 | [`app.js:16490`](../../../app.js#L16490) |
| `getElementById(room-include-reasoning)` | 2 | [`app.js:16494`](../../../app.js#L16494) |
| `getElementById(room-max-tokens)` | 2 | [`app.js:16484`](../../../app.js#L16484) |
| `getElementById(room-min-p)` | 2 | [`app.js:16489`](../../../app.js#L16489) |
| `getElementById(room-name)` | 2 | [`app.js:16478`](../../../app.js#L16478) |
| `getElementById(room-pres-penalty)` | 2 | [`app.js:16491`](../../../app.js#L16491) |
| `getElementById(room-reasoning)` | 2 | [`app.js:16493`](../../../app.js#L16493) |
| `getElementById(room-reasoning-effort)` | 2 | [`app.js:16495`](../../../app.js#L16495) |
| `getElementById(room-rep-penalty)` | 2 | [`app.js:16488`](../../../app.js#L16488) |
| `getElementById(room-scenario)` | 2 | [`app.js:16479`](../../../app.js#L16479) |
| `getElementById(room-studio-overlay)` | 2 | [`app.js:16435`](../../../app.js#L16435) |
| `getElementById(room-temp)` | 2 | [`app.js:16485`](../../../app.js#L16485) |
| `getElementById(room-top-k)` | 2 | [`app.js:16487`](../../../app.js#L16487) |
| `getElementById(room-top-p)` | 2 | [`app.js:16486`](../../../app.js#L16486) |
| `getElementById(run-autonomy-health-btn)` | 2 | [`app.js:51952`](../../../app.js#L51952) |
| `getElementById(session-select)` | 2 | [`app.js:8467`](../../../app.js#L8467) |
| `getElementById(settings-content)` | 2 | [`app.js:14286`](../../../app.js#L14286) |
| `getElementById(settings-footer-context)` | 2 | [`app.js:14302`](../../../app.js#L14302) |
| `getElementById(settings-search-empty)` | 2 | [`app.js:14301`](../../../app.js#L14301) |
| `getElementById(stop-horde-server-btn)` | 2 | [`app.js:14487`](../../../app.js#L14487) |
| `getElementById(storage-failure-banner)` | 2 | [`app.js:15431`](../../../app.js#L15431) |
| `getElementById(studio-advanced-mode)` | 2 | [`app.js:6785`](../../../app.js#L6785) |
| `getElementById(studio-authors-note)` | 2 | [`app.js:7324`](../../../app.js#L7324) |
| `getElementById(studio-authors-note-depth)` | 2 | [`app.js:7325`](../../../app.js#L7325) |
| `getElementById(studio-authors-note-freq)` | 2 | [`app.js:7326`](../../../app.js#L7326) |
| `getElementById(studio-chat-hud-brief)` | 2 | [`app.js:6677`](../../../app.js#L6677) |
| `getElementById(studio-chat-hud-controller)` | 2 | [`app.js:6676`](../../../app.js#L6676) |
| `getElementById(studio-chat-hud-title)` | 2 | [`app.js:6675`](../../../app.js#L6675) |
| `getElementById(studio-chat-image-model)` | 2 | [`app.js:7155`](../../../app.js#L7155) |
| `getElementById(studio-chat-image-provider)` | 2 | [`app.js:7154`](../../../app.js#L7154) |
| `getElementById(studio-context-size)` | 2 | [`app.js:7295`](../../../app.js#L7295) |
| `getElementById(studio-desc)` | 2 | [`app.js:7269`](../../../app.js#L7269) |
| `getElementById(studio-freq-penalty)` | 2 | [`app.js:7290`](../../../app.js#L7290) |
| `getElementById(studio-hide-bottom)` | 2 | [`app.js:7315`](../../../app.js#L7315) |
| `getElementById(studio-hide-top)` | 2 | [`app.js:7314`](../../../app.js#L7314) |
| `getElementById(studio-include-reasoning)` | 2 | [`app.js:7300`](../../../app.js#L7300) |
| `getElementById(studio-max-tokens)` | 2 | [`app.js:7287`](../../../app.js#L7287) |
| `getElementById(studio-min-p)` | 2 | [`app.js:7293`](../../../app.js#L7293) |
| `getElementById(studio-pres-penalty)` | 2 | [`app.js:7291`](../../../app.js#L7291) |
| `getElementById(studio-reasoning)` | 2 | [`app.js:7299`](../../../app.js#L7299) |
| `getElementById(studio-reasoning-effort)` | 2 | [`app.js:7301`](../../../app.js#L7301) |
| `getElementById(studio-rep-penalty)` | 2 | [`app.js:7292`](../../../app.js#L7292) |
| `getElementById(studio-structured-mode)` | 2 | [`app.js:6786`](../../../app.js#L6786) |
| `getElementById(studio-tags)` | 2 | [`app.js:7284`](../../../app.js#L7284) |
| `getElementById(studio-temp)` | 2 | [`app.js:7286`](../../../app.js#L7286) |
| `getElementById(studio-top-k)` | 2 | [`app.js:7289`](../../../app.js#L7289) |
| `getElementById(studio-top-p)` | 2 | [`app.js:7288`](../../../app.js#L7288) |
| `getElementById(sz-points-status)` | 2 | [`app.js:29577`](../../../app.js#L29577) |
| `getElementById(sz-public-identity)` | 2 | [`app.js:29528`](../../../app.js#L29528) |
| `getElementById(sz-reputation)` | 2 | [`app.js:29529`](../../../app.js#L29529) |
| `getElementById(toast-container)` | 2 | [`app.js:116`](../../../app.js#L116) |
| `getElementById(toggle-chat-hud-btn)` | 2 | [`app.js:8481`](../../../app.js#L8481) |
| `getElementById(uninstall-kokoro-btn)` | 2 | [`app.js:15074`](../../../app.js#L15074) |
| `getElementById(uninstall-ming-btn)` | 2 | [`app.js:15082`](../../../app.js#L15082) |
| `getElementById(vector-tab-biography)` | 2 | [`app.js:52719`](../../../app.js#L52719) |
| `getElementById(vector-tab-episodic)` | 2 | [`app.js:52718`](../../../app.js#L52718) |
| `getElementById(vh-search)` | 2 | [`app.js:61946`](../../../app.js#L61946) |
| `getElementById(w-agent-enabled)` | 2 | [`app.js:17609`](../../../app.js#L17609) |
| `getElementById(w-agent-interval)` | 2 | [`app.js:17610`](../../../app.js#L17610) |
| `getElementById(w-agent-model)` | 2 | [`app.js:17611`](../../../app.js#L17611) |
| `getElementById(w-architect-model)` | 2 | [`app.js:49122`](../../../app.js#L49122) |
| `getElementById(w-architect-policy)` | 2 | [`app.js:49209`](../../../app.js#L49209) |
| `getElementById(w-architect-request)` | 2 | [`app.js:49203`](../../../app.js#L49203) |
| `getElementById(w-banner-preview)` | 2 | [`app.js:17121`](../../../app.js#L17121) |
| `getElementById(w-builder-error-diagnostic)` | 2 | [`app.js:5363`](../../../app.js#L5363) |
| `getElementById(w-builder-model-search)` | 2 | [`app.js:5145`](../../../app.js#L5145) |
| `getElementById(w-builder-progress-box)` | 2 | [`app.js:5369`](../../../app.js#L5369) |
| `getElementById(w-builder-recovery-textarea)` | 2 | [`app.js:5556`](../../../app.js#L5556) |
| `getElementById(w-builder-warning-container)` | 2 | [`app.js:5525`](../../../app.js#L5525) |
| `getElementById(w-entities-list)` | 2 | [`app.js:42066`](../../../app.js#L42066) |
| `getElementById(w-kernel-compact-tools)` | 2 | [`app.js:17617`](../../../app.js#L17617) |
| `getElementById(w-kernel-enabled)` | 2 | [`app.js:17613`](../../../app.js#L17613) |
| `getElementById(w-kernel-location-limit)` | 2 | [`app.js:17614`](../../../app.js#L17614) |
| `getElementById(w-kernel-memory-mode)` | 2 | [`app.js:17615`](../../../app.js#L17615) |
| `getElementById(w-kernel-repair-mode)` | 2 | [`app.js:17616`](../../../app.js#L17616) |
| `getElementById(w-object-rules-json)` | 2 | [`app.js:24447`](../../../app.js#L24447) |
| `getElementById(w-output-language)` | 2 | [`app.js:17587`](../../../app.js#L17587) |
| `getElementById(w-preview-entities-count)` | 2 | [`app.js:5540`](../../../app.js#L5540) |
| `getElementById(w-preview-identity)` | 2 | [`app.js:5538`](../../../app.js#L5538) |
| `getElementById(w-preview-locations-count)` | 2 | [`app.js:5539`](../../../app.js#L5539) |
| `getElementById(w-preview-lore-count)` | 2 | [`app.js:5541`](../../../app.js#L5541) |
| `getElementById(w-reasoning-effort-row)` | 2 | [`app.js:17005`](../../../app.js#L17005) |
| `getElementById(w-rules-currency-name)` | 2 | [`app.js:24464`](../../../app.js#L24464) |
| `getElementById(w-rules-currency-stat)` | 2 | [`app.js:24455`](../../../app.js#L24455) |
| `getElementById(w-rules-vital-stat)` | 2 | [`app.js:24454`](../../../app.js#L24454) |
| `getElementById(w-rules-zero-hp-mode)` | 2 | [`app.js:24463`](../../../app.js#L24463) |
| `getElementById(w-studio-context-size)` | 2 | [`app.js:17628`](../../../app.js#L17628) |
| `getElementById(w-studio-freq-penalty)` | 2 | [`app.js:17623`](../../../app.js#L17623) |
| `getElementById(w-studio-max-tokens)` | 2 | [`app.js:17626`](../../../app.js#L17626) |
| `getElementById(w-studio-min-p)` | 2 | [`app.js:17620`](../../../app.js#L17620) |
| `getElementById(w-studio-pres-penalty)` | 2 | [`app.js:17624`](../../../app.js#L17624) |
| `getElementById(w-studio-reasoning-effort)` | 2 | [`app.js:17636`](../../../app.js#L17636) |
| `getElementById(w-studio-rep-penalty)` | 2 | [`app.js:17625`](../../../app.js#L17625) |
| `getElementById(w-studio-temp)` | 2 | [`app.js:17619`](../../../app.js#L17619) |
| `getElementById(w-studio-top-k)` | 2 | [`app.js:17622`](../../../app.js#L17622) |
| `getElementById(w-studio-top-p)` | 2 | [`app.js:17621`](../../../app.js#L17621) |
| `getElementById(w-time-advances-away)` | 2 | [`app.js:17652`](../../../app.js#L17652) |
| `getElementById(w-universal-checks-enabled)` | 2 | [`app.js:17030`](../../../app.js#L17030) |
| `getElementById(world-audit-overlay)` | 2 | [`app.js:16867`](../../../app.js#L16867) |
| `getElementById(world-background-time-override)` | 2 | [`app.js:27532`](../../../app.js#L27532) |
| `getElementById(world-check-modal)` | 2 | [`app.js:24834`](../../../app.js#L24834) |
| `getElementById(world-clock-display)` | 2 | [`app.js:25562`](../../../app.js#L25562) |
| `getElementById(world-debug-inspector)` | 2 | [`app.js:25547`](../../../app.js#L25547) |
| `getElementById(world-debug-monitor)` | 2 | [`app.js:25546`](../../../app.js#L25546) |
| `getElementById(world-director-activity)` | 2 | [`app.js:25549`](../../../app.js#L25549) |
| `getElementById(world-director-development)` | 2 | [`app.js:25550`](../../../app.js#L25550) |
| `getElementById(world-director-minds)` | 2 | [`app.js:25548`](../../../app.js#L25548) |
| `getElementById(world-director-receipts)` | 2 | [`app.js:25543`](../../../app.js#L25543) |
| `getElementById(world-dm-avatar)` | 2 | [`app.js:25557`](../../../app.js#L25557) |
| `getElementById(world-dm-name)` | 2 | [`app.js:25554`](../../../app.js#L25554) |
| `getElementById(world-dm-typing)` | 2 | [`app.js:36832`](../../../app.js#L36832) |
| `getElementById(world-exits-list)` | 2 | [`app.js:25579`](../../../app.js#L25579) |
| `getElementById(world-history-list)` | 2 | [`app.js:25552`](../../../app.js#L25552) |
| `getElementById(world-history-newer)` | 2 | [`app.js:25960`](../../../app.js#L25960) |
| `getElementById(world-history-older)` | 2 | [`app.js:25961`](../../../app.js#L25961) |
| `getElementById(world-inventory-list)` | 2 | [`app.js:25575`](../../../app.js#L25575) |
| `getElementById(world-ledger-content)` | 2 | [`app.js:25573`](../../../app.js#L25573) |
| `getElementById(world-ledger-status)` | 2 | [`app.js:25574`](../../../app.js#L25574) |
| `getElementById(world-loc-desc)` | 2 | [`app.js:25559`](../../../app.js#L25559) |
| `getElementById(world-loc-name)` | 2 | [`app.js:25558`](../../../app.js#L25558) |
| `getElementById(world-map-btn)` | 2 | [`app.js:27054`](../../../app.js#L27054) |
| `getElementById(world-mechanics-toggle-btn)` | 2 | [`app.js:27584`](../../../app.js#L27584) |
| `getElementById(world-model-name)` | 2 | [`app.js:25556`](../../../app.js#L25556) |
| `getElementById(world-narrator-enable)` | 2 | [`app.js:17501`](../../../app.js#L17501) |
| `getElementById(world-optimize-snapshots)` | 2 | [`app.js:26953`](../../../app.js#L26953) |
| `getElementById(world-outfit-content)` | 2 | [`app.js:25572`](../../../app.js#L25572) |
| `getElementById(world-people-list)` | 2 | [`app.js:25551`](../../../app.js#L25551) |
| `getElementById(world-present-list)` | 2 | [`app.js:25577`](../../../app.js#L25577) |
| `getElementById(world-presentation-btn)` | 2 | [`app.js:27138`](../../../app.js#L27138) |
| `getElementById(world-quest-list)` | 2 | [`app.js:25580`](../../../app.js#L25580) |
| `getElementById(world-quest-modal-overlay)` | 2 | [`app.js:27355`](../../../app.js#L27355) |
| `getElementById(world-record-reference-status)` | 2 | [`app.js:21001`](../../../app.js#L21001) |
| `getElementById(world-record-title)` | 2 | [`app.js:19526`](../../../app.js#L19526) |
| `getElementById(world-roll-btn)` | 2 | [`app.js:27567`](../../../app.js#L27567) |
| `getElementById(world-session-select)` | 2 | [`app.js:27520`](../../../app.js#L27520) |
| `getElementById(world-stats-container)` | 2 | [`app.js:25566`](../../../app.js#L25566) |
| `getElementById(world-time-period)` | 2 | [`app.js:25563`](../../../app.js#L25563) |
| `getElementById(world-turn-debug-detail)` | 2 | [`app.js:25545`](../../../app.js#L25545) |
| `getElementById(world-turn-debug-filter)` | 2 | [`app.js:25736`](../../../app.js#L25736) |
| `getElementById(world-turn-debug-search)` | 2 | [`app.js:25734`](../../../app.js#L25734) |
| `getElementById(world-turn-error)` | 2 | [`app.js:15851`](../../../app.js#L15851) |
| `getElementById(world-turn-error-debug)` | 2 | [`app.js:15852`](../../../app.js#L15852) |
| `getElementById(world-weather-display)` | 2 | [`app.js:25564`](../../../app.js#L25564) |
| `querySelector(#studio-view .studio-tab[data-tab="overview"])` | 2 | [`app.js:7245`](../../../app.js#L7245) |
| `querySelector(#world-play-view .chat-header)` | 2 | [`app.js:27030`](../../../app.js#L27030) |
| `querySelector(.add-secret-btn)` | 2 | [`app.js:20537`](../../../app.js#L20537) |
| `querySelector(.companion-social-lightbox-close)` | 2 | [`app.js:66512`](../../../app.js#L66512) |
| `querySelector(.ent-kokoro-mix)` | 2 | [`app.js:22803`](../../../app.js#L22803) |
| `querySelector(.faction-name)` | 2 | [`app.js:23411`](../../../app.js#L23411) |
| `querySelector(.loc-desc)` | 2 | [`app.js:20643`](../../../app.js#L20643) |
| `querySelector(.lore-action-btn.delete)` | 2 | [`app.js:7388`](../../../app.js#L7388) |
| `querySelector(.lore-action-btn.edit)` | 2 | [`app.js:7387`](../../../app.js#L7387) |
| `querySelector(.origin-faction)` | 2 | [`app.js:23609`](../../../app.js#L23609) |
| `querySelector(.origin-home)` | 2 | [`app.js:23607`](../../../app.js#L23607) |
| `querySelector(.origin-location)` | 2 | [`app.js:23606`](../../../app.js#L23606) |
| `querySelector(.origin-relationship-disposition)` | 2 | [`app.js:23655`](../../../app.js#L23655) |
| `querySelector(.region-description)` | 2 | [`app.js:20032`](../../../app.js#L20032) |
| `querySelector(.secrets-list-container)` | 2 | [`app.js:20534`](../../../app.js#L20534) |
| `querySelector(.stat-color)` | 2 | [`app.js:24594`](../../../app.js#L24594) |
| `querySelector(.stat-id)` | 2 | [`app.js:24585`](../../../app.js#L24585) |
| `querySelector(.stat-max)` | 2 | [`app.js:24590`](../../../app.js#L24590) |
| `querySelector(.stat-min)` | 2 | [`app.js:24589`](../../../app.js#L24589) |
| `querySelector(.stat-name)` | 2 | [`app.js:24587`](../../../app.js#L24587) |
| `querySelector(.stat-roll-direction)` | 2 | [`app.js:24598`](../../../app.js#L24598) |
| `querySelector(.stat-roll-enabled)` | 2 | [`app.js:24596`](../../../app.js#L24596) |
| `querySelector(.stat-roll-fixed)` | 2 | [`app.js:24600`](../../../app.js#L24600) |
| `querySelector(.stat-roll-mode)` | 2 | [`app.js:24597`](../../../app.js#L24597) |
| `querySelector(.stat-roll-scale)` | 2 | [`app.js:24599`](../../../app.js#L24599) |
| `querySelector(.stat-val)` | 2 | [`app.js:24588`](../../../app.js#L24588) |
| `querySelector(.studio-list-search)` | 2 | [`app.js:19592`](../../../app.js#L19592) |
| `querySelector(.world-directory-filter)` | 2 | [`app.js:20216`](../../../app.js#L20216) |
| `querySelector(.world-directory-grid)` | 2 | [`app.js:20145`](../../../app.js#L20145) |
| `querySelector(.world-starting-quest-objective-type)` | 2 | [`app.js:24336`](../../../app.js#L24336) |
| `querySelector(.world-studio-tab.active)` | 2 | [`app.js:17664`](../../../app.js#L17664) |
| `querySelector(.world-studio-tab[data-tab="w-architect-agent"])` | 2 | [`app.js:49366`](../../../app.js#L49366) |
| `querySelector(.world-studio-tab[data-tab="w-locations"])` | 2 | [`app.js:5747`](../../../app.js#L5747) |
| `querySelector(.world-studio-tab[data-tab="w-overview"])` | 2 | [`app.js:16738`](../../../app.js#L16738) |
| `querySelector([data-clip-video-slot])` | 2 | [`app.js:66077`](../../../app.js#L66077) |
| `querySelector([data-discovery-sound])` | 2 | [`app.js:61412`](../../../app.js#L61412) |
| `querySelector([data-gift-delivery])` | 2 | [`app.js:59522`](../../../app.js#L59522) |
| `querySelector([data-offer-gift])` | 2 | [`app.js:59534`](../../../app.js#L59534) |
| `querySelector([data-rule-module="quests"])` | 2 | [`app.js:16968`](../../../app.js#L16968) |
| `querySelector([data-social-resume])` | 2 | [`app.js:66690`](../../../app.js#L66690) |
| `querySelector([data-social-seed-text])` | 2 | [`app.js:66182`](../../../app.js#L66182) |
| `querySelector(b)` | 2 | [`app.js:61457`](../../../app.js#L61457) |
| `querySelector(p)` | 2 | [`app.js:15440`](../../../app.js#L15440) |
| `querySelectorAll(#chat-attach-menu [data-chat-attachment])` | 2 | [`app.js:8044`](../../../app.js#L8044) |
| `querySelectorAll(#sz-attribute-list [data-stat-id])` | 2 | [`app.js:29524`](../../../app.js#L29524) |
| `querySelectorAll(.companion-studio-tab)` | 2 | [`app.js:62104`](../../../app.js#L62104) |
| `querySelectorAll(.modal-bg, .modal-overlay)` | 2 | [`app.js:8816`](../../../app.js#L8816) |
| `querySelectorAll(.origin-group-id)` | 2 | [`app.js:23634`](../../../app.js#L23634) |
| `querySelectorAll([data-clear-world-structure])` | 2 | [`app.js:16873`](../../../app.js#L16873) |
| `querySelectorAll([data-companion-social-tab])` | 2 | [`app.js:66602`](../../../app.js#L66602) |
| `querySelectorAll([data-generate-world-structure])` | 2 | [`app.js:16870`](../../../app.js#L16870) |
| `querySelectorAll([data-gift-mode])` | 2 | [`app.js:59533`](../../../app.js#L59533) |
| `querySelectorAll([data-mcp-connect])` | 2 | [`app.js:14415`](../../../app.js#L14415) |
| `querySelectorAll([data-multiplayer-tab])` | 2 | [`app.js:25201`](../../../app.js#L25201) |
| `querySelectorAll([data-select-gift])` | 2 | [`app.js:59533`](../../../app.js#L59533) |
| `querySelectorAll([data-settings-section])` | 2 | [`app.js:14292`](../../../app.js#L14292) |
| `querySelectorAll([data-sim-tab])` | 2 | [`app.js:65782`](../../../app.js#L65782) |
| `querySelectorAll([data-social-content-type])` | 2 | [`app.js:62722`](../../../app.js#L62722) |
| `querySelectorAll([data-social-content-type]:checked)` | 2 | [`app.js:62564`](../../../app.js#L62564) |
| `querySelectorAll([data-world-structure-status])` | 2 | [`app.js:23787`](../../../app.js#L23787) |
| `getElementById(add-entity-btn)` | 1 | [`app.js:16958`](../../../app.js#L16958) |
| `getElementById(add-entity-btn-bottom)` | 1 | [`app.js:16959`](../../../app.js#L16959) |
| `getElementById(add-faction-btn)` | 1 | [`app.js:16962`](../../../app.js#L16962) |
| `getElementById(add-faction-btn-bottom)` | 1 | [`app.js:16963`](../../../app.js#L16963) |
| `getElementById(add-item-btn)` | 1 | [`app.js:16960`](../../../app.js#L16960) |
| `getElementById(add-item-btn-bottom)` | 1 | [`app.js:16961`](../../../app.js#L16961) |
| `getElementById(add-location-btn)` | 1 | [`app.js:16953`](../../../app.js#L16953) |
| `getElementById(add-location-btn-bottom)` | 1 | [`app.js:16954`](../../../app.js#L16954) |
| `getElementById(add-persona-btn)` | 1 | [`app.js:16245`](../../../app.js#L16245) |
| `getElementById(add-regex-btn)` | 1 | [`app.js:14684`](../../../app.js#L14684) |
| `getElementById(add-room-lore-btn)` | 1 | [`app.js:16467`](../../../app.js#L16467) |
| `getElementById(add-w-lore-btn)` | 1 | [`app.js:16965`](../../../app.js#L16965) |
| `getElementById(add-world-origin-btn)` | 1 | [`app.js:16964`](../../../app.js#L16964) |
| `getElementById(add-world-starting-quest-btn)` | 1 | [`app.js:16967`](../../../app.js#L16967) |
| `getElementById(add-world-stat-btn)` | 1 | [`app.js:16966`](../../../app.js#L16966) |
| `getElementById(ai-audit-results)` | 1 | [`app.js:52148`](../../../app.js#L52148) |
| `getElementById(always-on-refresh-btn)` | 1 | [`app.js:68178`](../../../app.js#L68178) |
| `getElementById(always-on-status-badge)` | 1 | [`app.js:67975`](../../../app.js#L67975) |
| `getElementById(always-on-status-text)` | 1 | [`app.js:67976`](../../../app.js#L67976) |
| `getElementById(always-on-stop-btn)` | 1 | [`app.js:68182`](../../../app.js#L68182) |
| `getElementById(apply-clock-offset-btn)` | 1 | [`app.js:27195`](../../../app.js#L27195) |
| `getElementById(audit-results-container)` | 1 | [`app.js:51824`](../../../app.js#L51824) |
| `getElementById(backup-memory-btn)` | 1 | [`app.js:15298`](../../../app.js#L15298) |
| `getElementById(bg-input)` | 1 | [`app.js:6741`](../../../app.js#L6741) |
| `getElementById(builder-apply-btn)` | 1 | [`app.js:5324`](../../../app.js#L5324) |
| `getElementById(builder-code-output)` | 1 | [`app.js:5180`](../../../app.js#L5180) |
| `getElementById(builder-generate-btn)` | 1 | [`app.js:5156`](../../../app.js#L5156) |
| `getElementById(builder-prompt)` | 1 | [`app.js:5159`](../../../app.js#L5159) |
| `getElementById(builder-recovery-reparse-btn)` | 1 | [`app.js:5756`](../../../app.js#L5756) |
| `getElementById(call-avatar)` | 1 | [`app.js:68682`](../../../app.js#L68682) |
| `getElementById(call-name)` | 1 | [`app.js:68685`](../../../app.js#L68685) |
| `getElementById(cancel-global-settings)` | 1 | [`app.js:14340`](../../../app.js#L14340) |
| `getElementById(cancel-system-inject-btn)` | 1 | [`app.js:27590`](../../../app.js#L27590) |
| `getElementById(cancel-world-check)` | 1 | [`app.js:27569`](../../../app.js#L27569) |
| `getElementById(cancel-world-clock-btn)` | 1 | [`app.js:27191`](../../../app.js#L27191) |
| `getElementById(cancel-world-ledger-btn)` | 1 | [`app.js:27281`](../../../app.js#L27281) |
| `getElementById(cancel-world-outfit-btn)` | 1 | [`app.js:27436`](../../../app.js#L27436) |
| `getElementById(cancel-world-quest-btn)` | 1 | [`app.js:27359`](../../../app.js#L27359) |
| `getElementById(cancel-world-stats-btn)` | 1 | [`app.js:27325`](../../../app.js#L27325) |
| `getElementById(cc-agency-status)` | 1 | [`app.js:67054`](../../../app.js#L67054) |
| `getElementById(cc-avatar)` | 1 | [`app.js:66975`](../../../app.js#L66975) |
| `getElementById(cc-empty-avatar)` | 1 | [`app.js:67096`](../../../app.js#L67096) |
| `getElementById(cc-gift-close)` | 1 | [`app.js:59520`](../../../app.js#L59520) |
| `getElementById(cc-immersion-level)` | 1 | [`app.js:65586`](../../../app.js#L65586) |
| `getElementById(cc-mood-badge)` | 1 | [`app.js:67041`](../../../app.js#L67041) |
| `getElementById(cc-name)` | 1 | [`app.js:66974`](../../../app.js#L66974) |
| `getElementById(cc-persona-select)` | 1 | [`app.js:66843`](../../../app.js#L66843) |
| `getElementById(cc-presence-dot)` | 1 | [`app.js:67022`](../../../app.js#L67022) |
| `getElementById(cc-profile-details)` | 1 | [`app.js:66854`](../../../app.js#L66854) |
| `getElementById(cc-social-title)` | 1 | [`app.js:66596`](../../../app.js#L66596) |
| `getElementById(cc-status)` | 1 | [`app.js:66993`](../../../app.js#L66993) |
| `getElementById(character-grid)` | 1 | [`app.js:4603`](../../../app.js#L4603) |
| `getElementById(chat-attach-menu)` | 1 | [`app.js:8081`](../../../app.js#L8081) |
| `getElementById(chat-capability-bar)` | 1 | [`app.js:8011`](../../../app.js#L8011) |
| `getElementById(chat-capability-note)` | 1 | [`app.js:8024`](../../../app.js#L8024) |
| `getElementById(chat-hud-controller)` | 1 | [`app.js:8609`](../../../app.js#L8609) |
| `getElementById(chat-hud-meters)` | 1 | [`app.js:8617`](../../../app.js#L8617) |
| `getElementById(chat-hud-note)` | 1 | [`app.js:8613`](../../../app.js#L8613) |
| `getElementById(chat-hud-summary)` | 1 | [`app.js:8610`](../../../app.js#L8610) |
| `getElementById(chat-hud-title)` | 1 | [`app.js:8608`](../../../app.js#L8608) |
| `getElementById(chat-routing-bar)` | 1 | [`app.js:8642`](../../../app.js#L8642) |
| `getElementById(chat-status-col)` | 1 | [`app.js:8601`](../../../app.js#L8601) |
| `getElementById(clear-history-btn)` | 1 | [`app.js:8397`](../../../app.js#L8397) |
| `getElementById(close-audit-btn)` | 1 | [`app.js:16878`](../../../app.js#L16878) |
| `getElementById(close-chat-studio-btn)` | 1 | [`app.js:6801`](../../../app.js#L6801) |
| `getElementById(close-companion-export-btn)` | 1 | [`app.js:64620`](../../../app.js#L64620) |
| `getElementById(close-companion-studio-btn)` | 1 | [`app.js:65426`](../../../app.js#L65426) |
| `getElementById(close-customize-btn)` | 1 | [`app.js:6173`](../../../app.js#L6173) |
| `getElementById(close-map-modal)` | 1 | [`app.js:27161`](../../../app.js#L27161) |
| `getElementById(close-modal-btn)` | 1 | [`app.js:14485`](../../../app.js#L14485) |
| `getElementById(close-npc-dossier-btn)` | 1 | [`app.js:30099`](../../../app.js#L30099) |
| `getElementById(close-personas-btn)` | 1 | [`app.js:16227`](../../../app.js#L16227) |
| `getElementById(close-preset-editor-btn)` | 1 | [`app.js:14015`](../../../app.js#L14015) |
| `getElementById(close-regex-btn)` | 1 | [`app.js:14682`](../../../app.js#L14682) |
| `getElementById(close-room-studio-btn)` | 1 | [`app.js:16465`](../../../app.js#L16465) |
| `getElementById(close-scheduler-btn)` | 1 | [`app.js:16833`](../../../app.js#L16833) |
| `getElementById(close-session-zero-btn)` | 1 | [`app.js:29618`](../../../app.js#L29618) |
| `getElementById(close-system-inject-btn)` | 1 | [`app.js:27586`](../../../app.js#L27586) |
| `getElementById(close-vector-memory-btn)` | 1 | [`app.js:52714`](../../../app.js#L52714) |
| `getElementById(close-vector-memory-ft-btn)` | 1 | [`app.js:52715`](../../../app.js#L52715) |
| `getElementById(close-vh-clips-btn)` | 1 | [`app.js:64629`](../../../app.js#L64629) |
| `getElementById(close-world-check-modal)` | 1 | [`app.js:27568`](../../../app.js#L27568) |
| `getElementById(close-world-clock-btn)` | 1 | [`app.js:27187`](../../../app.js#L27187) |
| `getElementById(close-world-ledger-btn)` | 1 | [`app.js:27280`](../../../app.js#L27280) |
| `getElementById(close-world-outfit-btn)` | 1 | [`app.js:27435`](../../../app.js#L27435) |
| `getElementById(close-world-quest-btn)` | 1 | [`app.js:27358`](../../../app.js#L27358) |
| `getElementById(close-world-stats-btn)` | 1 | [`app.js:27324`](../../../app.js#L27324) |
| `getElementById(close-world-studio-btn)` | 1 | [`app.js:16810`](../../../app.js#L16810) |
| `getElementById(companion-call-btn)` | 1 | [`app.js:68617`](../../../app.js#L68617) |
| `getElementById(companion-call-hangup-btn)` | 1 | [`app.js:68618`](../../../app.js#L68618) |
| `getElementById(companion-chat-back-btn)` | 1 | [`app.js:65430`](../../../app.js#L65430) |
| `getElementById(companion-chat-edit-btn)` | 1 | [`app.js:65431`](../../../app.js#L65431) |
| `getElementById(companion-chat-view)` | 1 | [`app.js:4599`](../../../app.js#L4599) |
| `getElementById(companion-clear-timeline-btn)` | 1 | [`app.js:65900`](../../../app.js#L65900) |
| `getElementById(companion-emoji-btn)` | 1 | [`app.js:68469`](../../../app.js#L68469) |
| `getElementById(companion-emoji-picker)` | 1 | [`app.js:68472`](../../../app.js#L68472) |
| `getElementById(companion-export-copy)` | 1 | [`app.js:57066`](../../../app.js#L57066) |
| `getElementById(companion-export-progress)` | 1 | [`app.js:57077`](../../../app.js#L57077) |
| `getElementById(companion-export-title)` | 1 | [`app.js:57065`](../../../app.js#L57065) |
| `getElementById(companion-messages)` | 1 | [`app.js:66967`](../../../app.js#L66967) |
| `getElementById(companion-player-photo-input)` | 1 | [`app.js:68473`](../../../app.js#L68473) |
| `getElementById(companion-player-voice-input)` | 1 | [`app.js:68474`](../../../app.js#L68474) |
| `getElementById(companion-send-btn)` | 1 | [`app.js:68468`](../../../app.js#L68468) |
| `getElementById(companion-simulation-btn)` | 1 | [`app.js:65432`](../../../app.js#L65432) |
| `getElementById(companion-simulation-content)` | 1 | [`app.js:65593`](../../../app.js#L65593) |
| `getElementById(companion-social-content)` | 1 | [`app.js:66570`](../../../app.js#L66570) |
| `getElementById(companion-timeline-meta)` | 1 | [`app.js:65574`](../../../app.js#L65574) |
| `getElementById(companion-typing-indicator)` | 1 | [`app.js:67182`](../../../app.js#L67182) |
| `getElementById(companion-typing-label)` | 1 | [`app.js:67183`](../../../app.js#L67183) |
| `getElementById(companions-grid)` | 1 | [`app.js:61943`](../../../app.js#L61943) |
| `getElementById(companions-view)` | 1 | [`app.js:4596`](../../../app.js#L4596) |
| `getElementById(confirm-cancel-btn)` | 1 | [`app.js:16172`](../../../app.js#L16172) |
| `getElementById(confirm-modal-overlay)` | 1 | [`app.js:16167`](../../../app.js#L16167) |
| `getElementById(confirm-msg)` | 1 | [`app.js:16169`](../../../app.js#L16169) |
| `getElementById(confirm-ok-btn)` | 1 | [`app.js:16171`](../../../app.js#L16171) |
| `getElementById(confirm-system-inject-btn)` | 1 | [`app.js:27594`](../../../app.js#L27594) |
| `getElementById(confirm-title)` | 1 | [`app.js:16168`](../../../app.js#L16168) |
| `getElementById(context-meter)` | 1 | [`app.js:9208`](../../../app.js#L9208) |
| `getElementById(continue-chat-btn)` | 1 | [`app.js:8368`](../../../app.js#L8368) |
| `getElementById(copy-serve-cmd)` | 1 | [`app.js:15286`](../../../app.js#L15286) |
| `getElementById(create-new-companion-btn)` | 1 | [`app.js:64645`](../../../app.js#L64645) |
| `getElementById(cs-appearance)` | 1 | [`app.js:62668`](../../../app.js#L62668) |
| `getElementById(cs-backstory)` | 1 | [`app.js:62671`](../../../app.js#L62671) |
| `getElementById(cs-behavior-examples)` | 1 | [`app.js:62670`](../../../app.js#L62670) |
| `getElementById(cs-body-library-count)` | 1 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-body-summary)` | 1 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-body-warnings)` | 1 | [`app.js:62325`](../../../app.js#L62325) |
| `getElementById(cs-browser-gender-col)` | 1 | [`app.js:62860`](../../../app.js#L62860) |
| `getElementById(cs-chat-avoid)` | 1 | [`app.js:62685`](../../../app.js#L62685) |
| `getElementById(cs-chat-examples)` | 1 | [`app.js:62684`](../../../app.js#L62684) |
| `getElementById(cs-cognition-summary)` | 1 | [`app.js:62364`](../../../app.js#L62364) |
| `getElementById(cs-connection-role)` | 1 | [`app.js:62730`](../../../app.js#L62730) |
| `getElementById(cs-contradictions)` | 1 | [`app.js:62688`](../../../app.js#L62688) |
| `getElementById(cs-conversation-style)` | 1 | [`app.js:62683`](../../../app.js#L62683) |
| `getElementById(cs-custom-timezone-offset-wrap)` | 1 | [`app.js:61604`](../../../app.js#L61604) |
| `getElementById(cs-google-image-controls)` | 1 | [`app.js:63478`](../../../app.js#L63478) |
| `getElementById(cs-habits)` | 1 | [`app.js:62691`](../../../app.js#L62691) |
| `getElementById(cs-image-capability-summary)` | 1 | [`app.js:63821`](../../../app.js#L63821) |
| `getElementById(cs-image-parameter-controls)` | 1 | [`app.js:63824`](../../../app.js#L63824) |
| `getElementById(cs-image-provider)` | 1 | [`app.js:63823`](../../../app.js#L63823) |
| `getElementById(cs-image-provider-options)` | 1 | [`app.js:63825`](../../../app.js#L63825) |
| `getElementById(cs-image-provider-wrap)` | 1 | [`app.js:63822`](../../../app.js#L63822) |
| `getElementById(cs-image-request-preview)` | 1 | [`app.js:63800`](../../../app.js#L63800) |
| `getElementById(cs-image-source-description)` | 1 | [`app.js:63473`](../../../app.js#L63473) |
| `getElementById(cs-initial-motive)` | 1 | [`app.js:62732`](../../../app.js#L62732) |
| `getElementById(cs-intimacy-boundaries)` | 1 | [`app.js:62726`](../../../app.js#L62726) |
| `getElementById(cs-kokoro-designer)` | 1 | [`app.js:62865`](../../../app.js#L62865) |
| `getElementById(cs-libido-controls)` | 1 | [`app.js:62302`](../../../app.js#L62302) |
| `getElementById(cs-libido-status)` | 1 | [`app.js:62303`](../../../app.js#L62303) |
| `getElementById(cs-life-builder-model-results)` | 1 | [`app.js:61608`](../../../app.js#L61608) |
| `getElementById(cs-life-builder-model-status)` | 1 | [`app.js:61561`](../../../app.js#L61561) |
| `getElementById(cs-life-overview)` | 1 | [`app.js:62276`](../../../app.js#L62276) |
| `getElementById(cs-location-attribution)` | 1 | [`app.js:61606`](../../../app.js#L61606) |
| `getElementById(cs-location-results)` | 1 | [`app.js:61599`](../../../app.js#L61599) |
| `getElementById(cs-location-status)` | 1 | [`app.js:61600`](../../../app.js#L61600) |
| `getElementById(cs-mcp-image-controls)` | 1 | [`app.js:63475`](../../../app.js#L63475) |
| `getElementById(cs-mcp-image-provider-label)` | 1 | [`app.js:63506`](../../../app.js#L63506) |
| `getElementById(cs-mcp-image-tool)` | 1 | [`app.js:63636`](../../../app.js#L63636) |
| `getElementById(cs-mcp-schema-controls)` | 1 | [`app.js:63526`](../../../app.js#L63526) |
| `getElementById(cs-memory-list)` | 1 | [`app.js:62885`](../../../app.js#L62885) |
| `getElementById(cs-mind-library-count)` | 1 | [`app.js:62395`](../../../app.js#L62395) |
| `getElementById(cs-mind-summary)` | 1 | [`app.js:62400`](../../../app.js#L62400) |
| `getElementById(cs-mind-trigger-add)` | 1 | [`app.js:62465`](../../../app.js#L62465) |
| `getElementById(cs-mind-trigger-aftermath)` | 1 | [`app.js:62473`](../../../app.js#L62473) |
| `getElementById(cs-mind-trigger-cooldown)` | 1 | [`app.js:62472`](../../../app.js#L62472) |
| `getElementById(cs-mind-trigger-cues)` | 1 | [`app.js:62467`](../../../app.js#L62467) |
| `getElementById(cs-mind-trigger-expression)` | 1 | [`app.js:62473`](../../../app.js#L62473) |
| `getElementById(cs-mind-trigger-intensity)` | 1 | [`app.js:62463`](../../../app.js#L62463) |
| `getElementById(cs-mind-trigger-intensity-out)` | 1 | [`app.js:62464`](../../../app.js#L62464) |
| `getElementById(cs-mind-trigger-label)` | 1 | [`app.js:62467`](../../../app.js#L62467) |
| `getElementById(cs-model-active-badges)` | 1 | [`app.js:63147`](../../../app.js#L63147) |
| `getElementById(cs-model-active-id)` | 1 | [`app.js:63146`](../../../app.js#L63146) |
| `getElementById(cs-model-active-name)` | 1 | [`app.js:63145`](../../../app.js#L63145) |
| `getElementById(cs-model-context-note)` | 1 | [`app.js:63019`](../../../app.js#L63019) |
| `getElementById(cs-model-context-size-value)` | 1 | [`app.js:63018`](../../../app.js#L63018) |
| `getElementById(cs-model-input-hint)` | 1 | [`app.js:63126`](../../../app.js#L63126) |
| `getElementById(cs-model-max-tokens)` | 1 | [`app.js:63001`](../../../app.js#L63001) |
| `getElementById(cs-model-provider-badge)` | 1 | [`app.js:63149`](../../../app.js#L63149) |
| `getElementById(cs-mood-live)` | 1 | [`app.js:62841`](../../../app.js#L62841) |
| `getElementById(cs-mood-live-box)` | 1 | [`app.js:62838`](../../../app.js#L62838) |
| `getElementById(cs-observer-model-hint)` | 1 | [`app.js:63100`](../../../app.js#L63100) |
| `getElementById(cs-observer-model-options)` | 1 | [`app.js:63098`](../../../app.js#L63098) |
| `getElementById(cs-occupation)` | 1 | [`app.js:62672`](../../../app.js#L62672) |
| `getElementById(cs-opening-message)` | 1 | [`app.js:62735`](../../../app.js#L62735) |
| `getElementById(cs-openrouter-tts-col)` | 1 | [`app.js:62858`](../../../app.js#L62858) |
| `getElementById(cs-openrouter-voice-col)` | 1 | [`app.js:62859`](../../../app.js#L62859) |
| `getElementById(cs-param-support-summary)` | 1 | [`app.js:63006`](../../../app.js#L63006) |
| `getElementById(cs-personality)` | 1 | [`app.js:62669`](../../../app.js#L62669) |
| `getElementById(cs-photo-capture-description)` | 1 | [`app.js:62262`](../../../app.js#L62262) |
| `getElementById(cs-photo-input)` | 1 | [`app.js:64663`](../../../app.js#L64663) |
| `getElementById(cs-photo-location-add)` | 1 | [`app.js:59590`](../../../app.js#L59590) |
| `getElementById(cs-photo-location-picker)` | 1 | [`app.js:59591`](../../../app.js#L59591) |
| `getElementById(cs-photo-locations)` | 1 | [`app.js:59542`](../../../app.js#L59542) |
| `getElementById(cs-photo-style-description)` | 1 | [`app.js:62256`](../../../app.js#L62256) |
| `getElementById(cs-photo-upload-area)` | 1 | [`app.js:64662`](../../../app.js#L64662) |
| `getElementById(cs-player-knowledge)` | 1 | [`app.js:62731`](../../../app.js#L62731) |
| `getElementById(cs-private-life)` | 1 | [`app.js:62725`](../../../app.js#L62725) |
| `getElementById(cs-pronouns)` | 1 | [`app.js:62667`](../../../app.js#L62667) |
| `getElementById(cs-provider-image-controls)` | 1 | [`app.js:63474`](../../../app.js#L63474) |
| `getElementById(cs-reasoning-section)` | 1 | [`app.js:62987`](../../../app.js#L62987) |
| `getElementById(cs-reference-input)` | 1 | [`app.js:64682`](../../../app.js#L64682) |
| `getElementById(cs-reference-upload-area)` | 1 | [`app.js:64681`](../../../app.js#L64681) |
| `getElementById(cs-refresh-image-models)` | 1 | [`app.js:65300`](../../../app.js#L65300) |
| `getElementById(cs-refresh-mcp-tools)` | 1 | [`app.js:65286`](../../../app.js#L65286) |
| `getElementById(cs-refresh-text-models)` | 1 | [`app.js:64845`](../../../app.js#L64845) |
| `getElementById(cs-refresh-tts-models)` | 1 | [`app.js:65304`](../../../app.js#L65304) |
| `getElementById(cs-relationship-context)` | 1 | [`app.js:62727`](../../../app.js#L62727) |
| `getElementById(cs-relationship-style)` | 1 | [`app.js:62690`](../../../app.js#L62690) |
| `getElementById(cs-repair-autonomy-health)` | 1 | [`app.js:62295`](../../../app.js#L62295) |
| `getElementById(cs-routine)` | 1 | [`app.js:62692`](../../../app.js#L62692) |
| `getElementById(cs-social-add-photo)` | 1 | [`app.js:65105`](../../../app.js#L65105) |
| `getElementById(cs-social-add-status)` | 1 | [`app.js:65101`](../../../app.js#L65101) |
| `getElementById(cs-social-apply-blueprint)` | 1 | [`app.js:65082`](../../../app.js#L65082) |
| `getElementById(cs-social-seed-count)` | 1 | [`app.js:66129`](../../../app.js#L66129) |
| `getElementById(cs-social-seed-list)` | 1 | [`app.js:66128`](../../../app.js#L66128) |
| `getElementById(cs-social-world)` | 1 | [`app.js:62673`](../../../app.js#L62673) |
| `getElementById(cs-starting-scenario)` | 1 | [`app.js:62733`](../../../app.js#L62733) |
| `getElementById(cs-text-model-results)` | 1 | [`app.js:63191`](../../../app.js#L63191) |
| `getElementById(cs-texting-style)` | 1 | [`app.js:62682`](../../../app.js#L62682) |
| `getElementById(cs-timezone-results)` | 1 | [`app.js:61602`](../../../app.js#L61602) |
| `getElementById(cs-timezone-status)` | 1 | [`app.js:61576`](../../../app.js#L61576) |
| `getElementById(cs-tts-provider-options)` | 1 | [`app.js:60711`](../../../app.js#L60711) |
| `getElementById(cs-tts-request-preview)` | 1 | [`app.js:60697`](../../../app.js#L60697) |
| `getElementById(cs-tts-response-format)` | 1 | [`app.js:60707`](../../../app.js#L60707) |
| `getElementById(cs-tts-speed)` | 1 | [`app.js:60708`](../../../app.js#L60708) |
| `getElementById(cs-tts-speed-value)` | 1 | [`app.js:60710`](../../../app.js#L60710) |
| `getElementById(cs-tts-speed-wrap)` | 1 | [`app.js:60709`](../../../app.js#L60709) |
| `getElementById(cs-tts-voice-status)` | 1 | [`app.js:60633`](../../../app.js#L60633) |
| `getElementById(cs-unlock-all-params)` | 1 | [`app.js:64849`](../../../app.js#L64849) |
| `getElementById(cs-use-global-model)` | 1 | [`app.js:64833`](../../../app.js#L64833) |
| `getElementById(cs-values)` | 1 | [`app.js:62687`](../../../app.js#L62687) |
| `getElementById(cs-video-enabled-label)` | 1 | [`app.js:62207`](../../../app.js#L62207) |
| `getElementById(cs-video-model-status)` | 1 | [`app.js:62203`](../../../app.js#L62203) |
| `getElementById(cs-video-starter-clips)` | 1 | [`app.js:62197`](../../../app.js#L62197) |
| `getElementById(cs-voice-builder)` | 1 | [`app.js:59511`](../../../app.js#L59511) |
| `getElementById(cs-vulnerabilities)` | 1 | [`app.js:62689`](../../../app.js#L62689) |
| `getElementById(cs-world-systems)` | 1 | [`app.js:59503`](../../../app.js#L59503) |
| `getElementById(custom-conn-result)` | 1 | [`app.js:14918`](../../../app.js#L14918) |
| `getElementById(customize-modal-btn)` | 1 | [`app.js:6171`](../../../app.js#L6171) |
| `getElementById(customize-modal-overlay)` | 1 | [`app.js:6172`](../../../app.js#L6172) |
| `getElementById(delete-char-btn)` | 1 | [`app.js:6802`](../../../app.js#L6802) |
| `getElementById(delete-companion-btn)` | 1 | [`app.js:65429`](../../../app.js#L65429) |
| `getElementById(delete-persona-btn)` | 1 | [`app.js:16309`](../../../app.js#L16309) |
| `getElementById(delete-world-btn)` | 1 | [`app.js:16827`](../../../app.js#L16827) |
| `getElementById(download-chat-btn)` | 1 | [`app.js:8431`](../../../app.js#L8431) |
| `getElementById(edit-ledger-btn)` | 1 | [`app.js:27274`](../../../app.js#L27274) |
| `getElementById(edit-outfit-btn)` | 1 | [`app.js:27429`](../../../app.js#L27429) |
| `getElementById(embedding-conn-result)` | 1 | [`app.js:14952`](../../../app.js#L14952) |
| `getElementById(export-companion-btn)` | 1 | [`app.js:65428`](../../../app.js#L65428) |
| `getElementById(export-companion-json-btn)` | 1 | [`app.js:64622`](../../../app.js#L64622) |
| `getElementById(export-companion-portable-btn)` | 1 | [`app.js:64623`](../../../app.js#L64623) |
| `getElementById(export-companion-template-btn)` | 1 | [`app.js:64621`](../../../app.js#L64621) |
| `getElementById(export-nexus-btn)` | 1 | [`app.js:6821`](../../../app.js#L6821) |
| `getElementById(export-world-btn)` | 1 | [`app.js:16880`](../../../app.js#L16880) |
| `getElementById(export-world-campaign-btn)` | 1 | [`app.js:16909`](../../../app.js#L16909) |
| `getElementById(fal-conn-result)` | 1 | [`app.js:14826`](../../../app.js#L14826) |
| `getElementById(fetch-model-btn)` | 1 | [`app.js:6792`](../../../app.js#L6792) |
| `getElementById(fetch-room-model-btn)` | 1 | [`app.js:16473`](../../../app.js#L16473) |
| `getElementById(force-archive-now-btn)` | 1 | [`app.js:52781`](../../../app.js#L52781) |
| `getElementById(gen-all-schedules-btn)` | 1 | [`app.js:16839`](../../../app.js#L16839) |
| `getElementById(global-comfy-duplicate-profile)` | 1 | [`app.js:841`](../../../app.js#L841) |
| `getElementById(global-comfy-new-profile)` | 1 | [`app.js:829`](../../../app.js#L829) |
| `getElementById(gptproto-conn-result)` | 1 | [`app.js:14727`](../../../app.js#L14727) |
| `getElementById(horde-fonts)` | 1 | [`app.js:6046`](../../../app.js#L6046) |
| `getElementById(hotapi-conn-result)` | 1 | [`app.js:14853`](../../../app.js#L14853) |
| `getElementById(hud-section-ledger)` | 1 | [`app.js:30675`](../../../app.js#L30675) |
| `getElementById(hud-section-living-world)` | 1 | [`app.js:30946`](../../../app.js#L30946) |
| `getElementById(hud-section-quests)` | 1 | [`app.js:30822`](../../../app.js#L30822) |
| `getElementById(hud-section-secrets)` | 1 | [`app.js:30910`](../../../app.js#L30910) |
| `getElementById(hud-section-threads)` | 1 | [`app.js:30924`](../../../app.js#L30924) |
| `getElementById(import-companion-btn)` | 1 | [`app.js:64637`](../../../app.js#L64637) |
| `getElementById(import-companion-input)` | 1 | [`app.js:64638`](../../../app.js#L64638) |
| `getElementById(import-nexus-btn)` | 1 | [`app.js:6822`](../../../app.js#L6822) |
| `getElementById(import-preset-btn)` | 1 | [`app.js:13975`](../../../app.js#L13975) |
| `getElementById(import-world-btn)` | 1 | [`app.js:17283`](../../../app.js#L17283) |
| `getElementById(kokoro-device)` | 1 | [`app.js:15016`](../../../app.js#L15016) |
| `getElementById(kokoro-provider-settings)` | 1 | [`app.js:15067`](../../../app.js#L15067) |
| `getElementById(kokoro-status)` | 1 | [`app.js:15018`](../../../app.js#L15018) |
| `getElementById(labs-guide-input)` | 1 | [`app.js:6329`](../../../app.js#L6329) |
| `getElementById(labs-modal-btn)` | 1 | [`app.js:5879`](../../../app.js#L5879) |
| `getElementById(launcher-command)` | 1 | [`app.js:15794`](../../../app.js#L15794) |
| `getElementById(launcher-platform-badge)` | 1 | [`app.js:15793`](../../../app.js#L15793) |
| `getElementById(lib-search)` | 1 | [`app.js:6250`](../../../app.js#L6250) |
| `getElementById(lib-sort)` | 1 | [`app.js:6251`](../../../app.js#L6251) |
| `getElementById(lib-tags-list)` | 1 | [`app.js:6510`](../../../app.js#L6510) |
| `getElementById(library-character-count)` | 1 | [`app.js:6436`](../../../app.js#L6436) |
| `getElementById(library-room-count)` | 1 | [`app.js:6437`](../../../app.js#L6437) |
| `getElementById(library-view)` | 1 | [`app.js:4583`](../../../app.js#L4583) |
| `getElementById(living-world-count)` | 1 | [`app.js:30945`](../../../app.js#L30945) |
| `getElementById(local-conn-result)` | 1 | [`app.js:15234`](../../../app.js#L15234) |
| `getElementById(local-image-engines-result)` | 1 | [`app.js:15197`](../../../app.js#L15197) |
| `getElementById(local-provider-tts-settings)` | 1 | [`app.js:15069`](../../../app.js#L15069) |
| `getElementById(local-tts-result)` | 1 | [`app.js:14992`](../../../app.js#L14992) |
| `getElementById(lore-list)` | 1 | [`app.js:7366`](../../../app.js#L7366) |
| `getElementById(m-quest-objectives)` | 1 | [`app.js:29383`](../../../app.js#L29383) |
| `getElementById(m-quest-rewards)` | 1 | [`app.js:29417`](../../../app.js#L29417) |
| `getElementById(manual-view)` | 1 | [`app.js:4587`](../../../app.js#L4587) |
| `getElementById(map-container)` | 1 | [`app.js:43296`](../../../app.js#L43296) |
| `getElementById(mcp-bridge-badge)` | 1 | [`app.js:14381`](../../../app.js#L14381) |
| `getElementById(memory-list)` | 1 | [`app.js:7473`](../../../app.js#L7473) |
| `getElementById(ming-install-status)` | 1 | [`app.js:15047`](../../../app.js#L15047) |
| `getElementById(ming-model)` | 1 | [`app.js:15045`](../../../app.js#L15045) |
| `getElementById(ming-provider-settings)` | 1 | [`app.js:15068`](../../../app.js#L15068) |
| `getElementById(model-detail-context)` | 1 | [`app.js:6990`](../../../app.js#L6990) |
| `getElementById(model-detail-json)` | 1 | [`app.js:6993`](../../../app.js#L6993) |
| `getElementById(model-detail-price)` | 1 | [`app.js:6991`](../../../app.js#L6991) |
| `getElementById(model-detail-tools)` | 1 | [`app.js:6992`](../../../app.js#L6992) |
| `getElementById(model-info-badges)` | 1 | [`app.js:6994`](../../../app.js#L6994) |
| `getElementById(model-info-id)` | 1 | [`app.js:6988`](../../../app.js#L6988) |
| `getElementById(model-info-name)` | 1 | [`app.js:6987`](../../../app.js#L6987) |
| `getElementById(model-info-params-list)` | 1 | [`app.js:6995`](../../../app.js#L6995) |
| `getElementById(model-verification-badge)` | 1 | [`app.js:6989`](../../../app.js#L6989) |
| `getElementById(multiplayer-campaign-list)` | 1 | [`app.js:25208`](../../../app.js#L25208) |
| `getElementById(multiplayer-copy-setup)` | 1 | [`app.js:25255`](../../../app.js#L25255) |
| `getElementById(multiplayer-hub-invite)` | 1 | [`app.js:25288`](../../../app.js#L25288) |
| `getElementById(multiplayer-hub-join)` | 1 | [`app.js:25286`](../../../app.js#L25286) |
| `getElementById(multiplayer-hub-name)` | 1 | [`app.js:25289`](../../../app.js#L25289) |
| `getElementById(multiplayer-session-view)` | 1 | [`app.js:4585`](../../../app.js#L4585) |
| `getElementById(multiplayer-source-list)` | 1 | [`app.js:25199`](../../../app.js#L25199) |
| `getElementById(multiplayer-view)` | 1 | [`app.js:4584`](../../../app.js#L4584) |
| `getElementById(nanogpt-conn-result)` | 1 | [`app.js:14755`](../../../app.js#L14755) |
| `getElementById(new-session-btn)` | 1 | [`app.js:8465`](../../../app.js#L8465) |
| `getElementById(new-session-continuity-mode)` | 1 | [`app.js:8537`](../../../app.js#L8537) |
| `getElementById(npc-dossier-content)` | 1 | [`app.js:29975`](../../../app.js#L29975) |
| `getElementById(npc-dossier-overlay)` | 1 | [`app.js:29958`](../../../app.js#L29958) |
| `getElementById(npc-dossier-title)` | 1 | [`app.js:29974`](../../../app.js#L29974) |
| `getElementById(open-companion-chat-btn)` | 1 | [`app.js:65427`](../../../app.js#L65427) |
| `getElementById(open-maps-setup)` | 1 | [`app.js:15219`](../../../app.js#L15219) |
| `getElementById(open-regex-btn)` | 1 | [`app.js:14680`](../../../app.js#L14680) |
| `getElementById(open-scheduler-btn)` | 1 | [`app.js:16829`](../../../app.js#L16829) |
| `getElementById(open-vector-memory-btn)` | 1 | [`app.js:52712`](../../../app.js#L52712) |
| `getElementById(open-vh-clips-btn)` | 1 | [`app.js:64628`](../../../app.js#L64628) |
| `getElementById(pause-all-agency-btn)` | 1 | [`app.js:68141`](../../../app.js#L68141) |
| `getElementById(pause-all-agency-label)` | 1 | [`app.js:68142`](../../../app.js#L68142) |
| `getElementById(persona-input)` | 1 | [`app.js:16290`](../../../app.js#L16290) |
| `getElementById(persona-upload-area)` | 1 | [`app.js:16289`](../../../app.js#L16289) |
| `getElementById(personas-modal-btn)` | 1 | [`app.js:16225`](../../../app.js#L16225) |
| `getElementById(personas-modal-overlay)` | 1 | [`app.js:16226`](../../../app.js#L16226) |
| `getElementById(pip-view)` | 1 | [`app.js:4586`](../../../app.js#L4586) |
| `getElementById(preset-blocks-container)` | 1 | [`app.js:14097`](../../../app.js#L14097) |
| `getElementById(preset-editor-title)` | 1 | [`app.js:14096`](../../../app.js#L14096) |
| `getElementById(preset-file-input)` | 1 | [`app.js:13976`](../../../app.js#L13976) |
| `getElementById(profile-input)` | 1 | [`app.js:6725`](../../../app.js#L6725) |
| `getElementById(profile-upload-area)` | 1 | [`app.js:6724`](../../../app.js#L6724) |
| `getElementById(purge-data-btn)` | 1 | [`app.js:14676`](../../../app.js#L14676) |
| `getElementById(quest-manage-btn)` | 1 | [`app.js:27357`](../../../app.js#L27357) |
| `getElementById(regex-count)` | 1 | [`app.js:9299`](../../../app.js#L9299) |
| `getElementById(regex-list)` | 1 | [`app.js:9309`](../../../app.js#L9309) |
| `getElementById(rename-session-btn)` | 1 | [`app.js:8466`](../../../app.js#L8466) |
| `getElementById(reroll-chat-btn)` | 1 | [`app.js:8362`](../../../app.js#L8362) |
| `getElementById(reset-customize-btn)` | 1 | [`app.js:6175`](../../../app.js#L6175) |
| `getElementById(restore-all-btn)` | 1 | [`app.js:15301`](../../../app.js#L15301) |
| `getElementById(restore-all-input)` | 1 | [`app.js:15302`](../../../app.js#L15302) |
| `getElementById(roll-dice-btn)` | 1 | [`app.js:8420`](../../../app.js#L8420) |
| `getElementById(room-bgm-template)` | 1 | [`app.js:19861`](../../../app.js#L19861) |
| `getElementById(room-char-selection)` | 1 | [`app.js:16571`](../../../app.js#L16571) |
| `getElementById(room-grid)` | 1 | [`app.js:16632`](../../../app.js#L16632) |
| `getElementById(room-lore-entries)` | 1 | [`app.js:16592`](../../../app.js#L16592) |
| `getElementById(run-world-audit-btn)` | 1 | [`app.js:16866`](../../../app.js#L16866) |
| `getElementById(save-chat-studio-btn)` | 1 | [`app.js:6794`](../../../app.js#L6794) |
| `getElementById(save-companion-btn)` | 1 | [`app.js:65425`](../../../app.js#L65425) |
| `getElementById(save-customize-btn)` | 1 | [`app.js:6174`](../../../app.js#L6174) |
| `getElementById(save-global-settings)` | 1 | [`app.js:14511`](../../../app.js#L14511) |
| `getElementById(save-persona-btn)` | 1 | [`app.js:16275`](../../../app.js#L16275) |
| `getElementById(save-play-world-btn)` | 1 | [`app.js:16819`](../../../app.js#L16819) |
| `getElementById(save-preset-overrides-btn)` | 1 | [`app.js:14016`](../../../app.js#L14016) |
| `getElementById(save-regex-btn)` | 1 | [`app.js:14689`](../../../app.js#L14689) |
| `getElementById(save-room-btn)` | 1 | [`app.js:16475`](../../../app.js#L16475) |
| `getElementById(save-scheduler-btn)` | 1 | [`app.js:16834`](../../../app.js#L16834) |
| `getElementById(save-studio-btn)` | 1 | [`app.js:6793`](../../../app.js#L6793) |
| `getElementById(save-world-btn)` | 1 | [`app.js:16811`](../../../app.js#L16811) |
| `getElementById(save-world-clock-btn)` | 1 | [`app.js:27211`](../../../app.js#L27211) |
| `getElementById(save-world-ledger-btn)` | 1 | [`app.js:27282`](../../../app.js#L27282) |
| `getElementById(save-world-outfit-btn)` | 1 | [`app.js:27437`](../../../app.js#L27437) |
| `getElementById(save-world-quest-btn)` | 1 | [`app.js:27360`](../../../app.js#L27360) |
| `getElementById(save-world-stats-btn)` | 1 | [`app.js:27326`](../../../app.js#L27326) |
| `getElementById(scheduler-npc-list)` | 1 | [`app.js:48007`](../../../app.js#L48007) |
| `getElementById(secret-count)` | 1 | [`app.js:30915`](../../../app.js#L30915) |
| `getElementById(set-active-persona-btn)` | 1 | [`app.js:16281`](../../../app.js#L16281) |
| `getElementById(settings-search-shortcut)` | 1 | [`app.js:15739`](../../../app.js#L15739) |
| `getElementById(sidebar-home-btn)` | 1 | [`app.js:6270`](../../../app.js#L6270) |
| `getElementById(startup-recovery-screen)` | 1 | [`app.js:43315`](../../../app.js#L43315) |
| `getElementById(stop-horde-server-status)` | 1 | [`app.js:14493`](../../../app.js#L14493) |
| `getElementById(studio-add-chat-meter)` | 1 | [`app.js:6774`](../../../app.js#L6774) |
| `getElementById(studio-chat-capability-hint)` | 1 | [`app.js:7192`](../../../app.js#L7192) |
| `getElementById(studio-chat-capability-status)` | 1 | [`app.js:7191`](../../../app.js#L7191) |
| `getElementById(studio-chat-hud-meter-list)` | 1 | [`app.js:6680`](../../../app.js#L6680) |
| `getElementById(studio-chat-hud-settings)` | 1 | [`app.js:6679`](../../../app.js#L6679) |
| `getElementById(studio-chat-image-generation-settings)` | 1 | [`app.js:7158`](../../../app.js#L7158) |
| `getElementById(studio-token-count)` | 1 | [`app.js:6867`](../../../app.js#L6867) |
| `getElementById(studio-view)` | 1 | [`app.js:4589`](../../../app.js#L4589) |
| `getElementById(summarize-chat-btn)` | 1 | [`app.js:8463`](../../../app.js#L8463) |
| `getElementById(summarize-memory-btn)` | 1 | [`app.js:6820`](../../../app.js#L6820) |
| `getElementById(system-inject-input)` | 1 | [`app.js:27577`](../../../app.js#L27577) |
| `getElementById(system-inject-modal-overlay)` | 1 | [`app.js:27576`](../../../app.js#L27576) |
| `getElementById(sz-attribute-list)` | 1 | [`app.js:29572`](../../../app.js#L29572) |
| `getElementById(sz-begin-btn)` | 1 | [`app.js:29617`](../../../app.js#L29617) |
| `getElementById(sz-equipment-list)` | 1 | [`app.js:29568`](../../../app.js#L29568) |
| `getElementById(sz-equipment-section)` | 1 | [`app.js:29561`](../../../app.js#L29561) |
| `getElementById(sz-focus)` | 1 | [`app.js:29613`](../../../app.js#L29613) |
| `getElementById(sz-notes)` | 1 | [`app.js:29615`](../../../app.js#L29615) |
| `getElementById(sz-origin-list)` | 1 | [`app.js:29621`](../../../app.js#L29621) |
| `getElementById(sz-origin-section)` | 1 | [`app.js:29620`](../../../app.js#L29620) |
| `getElementById(sz-pacing)` | 1 | [`app.js:29614`](../../../app.js#L29614) |
| `getElementById(sz-persona-preview)` | 1 | [`app.js:29623`](../../../app.js#L29623) |
| `getElementById(sz-persona-select)` | 1 | [`app.js:29622`](../../../app.js#L29622) |
| `getElementById(sz-role-summary)` | 1 | [`app.js:29599`](../../../app.js#L29599) |
| `getElementById(sz-save-status)` | 1 | [`app.js:29619`](../../../app.js#L29619) |
| `getElementById(sz-session-summary)` | 1 | [`app.js:29657`](../../../app.js#L29657) |
| `getElementById(sz-skill-list)` | 1 | [`app.js:29562`](../../../app.js#L29562) |
| `getElementById(sz-skill-section)` | 1 | [`app.js:29559`](../../../app.js#L29559) |
| `getElementById(sz-skip-btn)` | 1 | [`app.js:29616`](../../../app.js#L29616) |
| `getElementById(sz-starting-situation)` | 1 | [`app.js:29658`](../../../app.js#L29658) |
| `getElementById(sz-tone)` | 1 | [`app.js:29612`](../../../app.js#L29612) |
| `getElementById(sz-trait-list)` | 1 | [`app.js:29565`](../../../app.js#L29565) |
| `getElementById(sz-trait-section)` | 1 | [`app.js:29560`](../../../app.js#L29560) |
| `getElementById(test-custom-conn-btn)` | 1 | [`app.js:14916`](../../../app.js#L14916) |
| `getElementById(test-embedding-conn-btn)` | 1 | [`app.js:14950`](../../../app.js#L14950) |
| `getElementById(test-fal-conn-btn)` | 1 | [`app.js:14824`](../../../app.js#L14824) |
| `getElementById(test-gptproto-conn-btn)` | 1 | [`app.js:14725`](../../../app.js#L14725) |
| `getElementById(test-hotapi-conn-btn)` | 1 | [`app.js:14851`](../../../app.js#L14851) |
| `getElementById(test-kokoro-btn)` | 1 | [`app.js:15017`](../../../app.js#L15017) |
| `getElementById(test-local-conn-btn)` | 1 | [`app.js:15232`](../../../app.js#L15232) |
| `getElementById(test-local-image-engines-btn)` | 1 | [`app.js:15195`](../../../app.js#L15195) |
| `getElementById(test-local-tts-btn)` | 1 | [`app.js:14990`](../../../app.js#L14990) |
| `getElementById(test-mcp-bridge-btn)` | 1 | [`app.js:15221`](../../../app.js#L15221) |
| `getElementById(test-nanogpt-conn-btn)` | 1 | [`app.js:14753`](../../../app.js#L14753) |
| `getElementById(thread-count)` | 1 | [`app.js:30923`](../../../app.js#L30923) |
| `getElementById(toggle-headers-btn)` | 1 | [`app.js:8474`](../../../app.js#L8474) |
| `getElementById(tts-provider)` | 1 | [`app.js:15044`](../../../app.js#L15044) |
| `getElementById(tts-provider-status)` | 1 | [`app.js:15046`](../../../app.js#L15046) |
| `getElementById(unlock-all-params-btn)` | 1 | [`app.js:6839`](../../../app.js#L6839) |
| `getElementById(vector-fallback-banner)` | 1 | [`app.js:488`](../../../app.js#L488) |
| `getElementById(vector-memory-list)` | 1 | [`app.js:52857`](../../../app.js#L52857) |
| `getElementById(vector-memory-modal-overlay)` | 1 | [`app.js:52716`](../../../app.js#L52716) |
| `getElementById(vector-test-query)` | 1 | [`app.js:52722`](../../../app.js#L52722) |
| `getElementById(vector-test-search-btn)` | 1 | [`app.js:52721`](../../../app.js#L52721) |
| `getElementById(vh-available-count)` | 1 | [`app.js:61952`](../../../app.js#L61952) |
| `getElementById(vh-clips-discovery-content)` | 1 | [`app.js:61483`](../../../app.js#L61483) |
| `getElementById(vh-human-unit)` | 1 | [`app.js:61951`](../../../app.js#L61951) |
| `getElementById(vh-save-status)` | 1 | [`app.js:65389`](../../../app.js#L65389) |
| `getElementById(vh-total-count)` | 1 | [`app.js:61950`](../../../app.js#L61950) |
| `getElementById(vh-workspace-view)` | 1 | [`app.js:4598`](../../../app.js#L4598) |
| `getElementById(video-world-play-view)` | 1 | [`app.js:4595`](../../../app.js#L4595) |
| `getElementById(video-world-studio-view)` | 1 | [`app.js:4594`](../../../app.js#L4594) |
| `getElementById(video-worlds-view)` | 1 | [`app.js:4593`](../../../app.js#L4593) |
| `getElementById(w-architect-batch-size)` | 1 | [`app.js:49211`](../../../app.js#L49211) |
| `getElementById(w-architect-detail)` | 1 | [`app.js:49210`](../../../app.js#L49210) |
| `getElementById(w-architect-job)` | 1 | [`app.js:49153`](../../../app.js#L49153) |
| `getElementById(w-architect-model-options)` | 1 | [`app.js:49123`](../../../app.js#L49123) |
| `getElementById(w-architect-model-status)` | 1 | [`app.js:49124`](../../../app.js#L49124) |
| `getElementById(w-architect-plan-btn)` | 1 | [`app.js:49418`](../../../app.js#L49418) |
| `getElementById(w-architect-refresh-models)` | 1 | [`app.js:49422`](../../../app.js#L49422) |
| `getElementById(w-architect-scope)` | 1 | [`app.js:49208`](../../../app.js#L49208) |
| `getElementById(w-banner-input)` | 1 | [`app.js:17110`](../../../app.js#L17110) |
| `getElementById(w-banner-upload-area)` | 1 | [`app.js:17109`](../../../app.js#L17109) |
| `getElementById(w-builder-apply-btn)` | 1 | [`app.js:5571`](../../../app.js#L5571) |
| `getElementById(w-builder-code-output)` | 1 | [`app.js:5371`](../../../app.js#L5371) |
| `getElementById(w-builder-generate-btn)` | 1 | [`app.js:5347`](../../../app.js#L5347) |
| `getElementById(w-builder-merge-btn)` | 1 | [`app.js:5599`](../../../app.js#L5599) |
| `getElementById(w-builder-prompt)` | 1 | [`app.js:5350`](../../../app.js#L5350) |
| `getElementById(w-builder-recovery-reparse-btn)` | 1 | [`app.js:5787`](../../../app.js#L5787) |
| `getElementById(w-factions-list)` | 1 | [`app.js:23258`](../../../app.js#L23258) |
| `getElementById(w-fetch-model-btn)` | 1 | [`app.js:16969`](../../../app.js#L16969) |
| `getElementById(w-hud-adjust-time-btn)` | 1 | [`app.js:27163`](../../../app.js#L27163) |
| `getElementById(w-hud-stats-list)` | 1 | [`app.js:24622`](../../../app.js#L24622) |
| `getElementById(w-import-preset-btn)` | 1 | [`app.js:17148`](../../../app.js#L17148) |
| `getElementById(w-lore-browser)` | 1 | [`app.js:24146`](../../../app.js#L24146) |
| `getElementById(w-lore-list)` | 1 | [`app.js:24150`](../../../app.js#L24150) |
| `getElementById(w-model-detail-context)` | 1 | [`app.js:6979`](../../../app.js#L6979) |
| `getElementById(w-model-detail-json)` | 1 | [`app.js:6982`](../../../app.js#L6982) |
| `getElementById(w-model-detail-price)` | 1 | [`app.js:6980`](../../../app.js#L6980) |
| `getElementById(w-model-detail-tools)` | 1 | [`app.js:6981`](../../../app.js#L6981) |
| `getElementById(w-model-info-badges)` | 1 | [`app.js:6983`](../../../app.js#L6983) |
| `getElementById(w-model-info-card)` | 1 | [`app.js:6975`](../../../app.js#L6975) |
| `getElementById(w-model-info-id)` | 1 | [`app.js:6977`](../../../app.js#L6977) |
| `getElementById(w-model-info-name)` | 1 | [`app.js:6976`](../../../app.js#L6976) |
| `getElementById(w-model-info-params-list)` | 1 | [`app.js:6984`](../../../app.js#L6984) |
| `getElementById(w-model-verification-badge)` | 1 | [`app.js:6978`](../../../app.js#L6978) |
| `getElementById(w-preset-file-input)` | 1 | [`app.js:17149`](../../../app.js#L17149) |
| `getElementById(w-rules-add-item)` | 1 | [`app.js:24399`](../../../app.js#L24399) |
| `getElementById(w-rules-item-catalog)` | 1 | [`app.js:24381`](../../../app.js#L24381) |
| `getElementById(w-rules-profile-description)` | 1 | [`app.js:24449`](../../../app.js#L24449) |
| `getElementById(w-sandbox-calendar)` | 1 | [`app.js:23532`](../../../app.js#L23532) |
| `getElementById(w-sandbox-principles)` | 1 | [`app.js:23534`](../../../app.js#L23534) |
| `getElementById(w-sandbox-scale)` | 1 | [`app.js:23531`](../../../app.js#L23531) |
| `getElementById(w-sandbox-season-days)` | 1 | [`app.js:23533`](../../../app.js#L23533) |
| `getElementById(w-starting-quests-list)` | 1 | [`app.js:24265`](../../../app.js#L24265) |
| `getElementById(w-starting-quests-warning)` | 1 | [`app.js:24268`](../../../app.js#L24268) |
| `getElementById(w-studio-token-count)` | 1 | [`app.js:21094`](../../../app.js#L21094) |
| `getElementById(w-unlock-all-params-btn)` | 1 | [`app.js:17008`](../../../app.js#L17008) |
| `getElementById(w-visual-image-model)` | 1 | [`app.js:18869`](../../../app.js#L18869) |
| `getElementById(w-visual-image-model-results)` | 1 | [`app.js:18870`](../../../app.js#L18870) |
| `getElementById(w-visual-image-model-status)` | 1 | [`app.js:18871`](../../../app.js#L18871) |
| `getElementById(w-world-origins-list)` | 1 | [`app.js:23520`](../../../app.js#L23520) |
| `getElementById(world-audio-toggle)` | 1 | [`app.js:27055`](../../../app.js#L27055) |
| `getElementById(world-check-pending-note)` | 1 | [`app.js:24847`](../../../app.js#L24847) |
| `getElementById(world-check-preview)` | 1 | [`app.js:24995`](../../../app.js#L24995) |
| `getElementById(world-check-title)` | 1 | [`app.js:24852`](../../../app.js#L24852) |
| `getElementById(world-clear-btn)` | 1 | [`app.js:27631`](../../../app.js#L27631) |
| `getElementById(world-context-label)` | 1 | [`app.js:31114`](../../../app.js#L31114) |
| `getElementById(world-continue-btn)` | 1 | [`app.js:27551`](../../../app.js#L27551) |
| `getElementById(world-correct-state-btn)` | 1 | [`app.js:27272`](../../../app.js#L27272) |
| `getElementById(world-debug-goal-filter)` | 1 | [`app.js:26043`](../../../app.js#L26043) |
| `getElementById(world-debug-location)` | 1 | [`app.js:26042`](../../../app.js#L26042) |
| `getElementById(world-debug-search)` | 1 | [`app.js:26041`](../../../app.js#L26041) |
| `getElementById(world-debug-summary)` | 1 | [`app.js:26034`](../../../app.js#L26034) |
| `getElementById(world-debug-technical-summary)` | 1 | [`app.js:26570`](../../../app.js#L26570) |
| `getElementById(world-del-session-btn)` | 1 | [`app.js:27482`](../../../app.js#L27482) |
| `getElementById(world-director-debug-controls)` | 1 | [`app.js:26649`](../../../app.js#L26649) |
| `getElementById(world-director-health)` | 1 | [`app.js:26548`](../../../app.js#L26548) |
| `getElementById(world-director-latency-summary)` | 1 | [`app.js:26594`](../../../app.js#L26594) |
| `getElementById(world-director-model-attempts)` | 1 | [`app.js:26611`](../../../app.js#L26611) |
| `getElementById(world-director-model-summary)` | 1 | [`app.js:26569`](../../../app.js#L26569) |
| `getElementById(world-director-version)` | 1 | [`app.js:26546`](../../../app.js#L26546) |
| `getElementById(world-dm-typing-label)` | 1 | [`app.js:36833`](../../../app.js#L36833) |
| `getElementById(world-download-btn)` | 1 | [`app.js:27607`](../../../app.js#L27607) |
| `getElementById(world-download-snapshot-backup)` | 1 | [`app.js:26975`](../../../app.js#L26975) |
| `getElementById(world-exit-btn)` | 1 | [`app.js:27053`](../../../app.js#L27053) |
| `getElementById(world-floor-datalist)` | 1 | [`app.js:20260`](../../../app.js#L20260) |
| `getElementById(world-grid)` | 1 | [`app.js:24723`](../../../app.js#L24723) |
| `getElementById(world-history-count)` | 1 | [`app.js:25956`](../../../app.js#L25956) |
| `getElementById(world-history-health)` | 1 | [`app.js:25940`](../../../app.js#L25940) |
| `getElementById(world-history-page)` | 1 | [`app.js:25958`](../../../app.js#L25958) |
| `getElementById(world-item-editor-overlay)` | 1 | [`app.js:24407`](../../../app.js#L24407) |
| `getElementById(world-kokoro-enable)` | 1 | [`app.js:17499`](../../../app.js#L17499) |
| `getElementById(world-ledger-modal-overlay)` | 1 | [`app.js:27273`](../../../app.js#L27273) |
| `getElementById(world-living-world-list)` | 1 | [`app.js:30944`](../../../app.js#L30944) |
| `getElementById(world-location-datalist)` | 1 | [`app.js:20240`](../../../app.js#L20240) |
| `getElementById(world-lore-debug-btn)` | 1 | [`app.js:26914`](../../../app.js#L26914) |
| `getElementById(world-migration-apply-btn)` | 1 | [`app.js:51480`](../../../app.js#L51480) |
| `getElementById(world-migration-backup-btn)` | 1 | [`app.js:51478`](../../../app.js#L51478) |
| `getElementById(world-mobile-exit-count)` | 1 | [`app.js:30601`](../../../app.js#L30601) |
| `getElementById(world-mobile-exits-list)` | 1 | [`app.js:30598`](../../../app.js#L30598) |
| `getElementById(world-mobile-loc-name)` | 1 | [`app.js:30594`](../../../app.js#L30594) |
| `getElementById(world-multiplayer-overlay)` | 1 | [`app.js:25268`](../../../app.js#L25268) |
| `getElementById(world-narrator-designer)` | 1 | [`app.js:17505`](../../../app.js#L17505) |
| `getElementById(world-narrator-hint)` | 1 | [`app.js:17506`](../../../app.js#L17506) |
| `getElementById(world-new-session-btn)` | 1 | [`app.js:27447`](../../../app.js#L27447) |
| `getElementById(world-open-vector-memory-btn)` | 1 | [`app.js:52713`](../../../app.js#L52713) |
| `getElementById(world-optimize-snapshots-status)` | 1 | [`app.js:26959`](../../../app.js#L26959) |
| `getElementById(world-outfit-modal-overlay)` | 1 | [`app.js:27428`](../../../app.js#L27428) |
| `getElementById(world-party-online-help)` | 1 | [`app.js:25267`](../../../app.js#L25267) |
| `getElementById(world-people-count)` | 1 | [`app.js:25809`](../../../app.js#L25809) |
| `getElementById(world-record-close)` | 1 | [`app.js:16806`](../../../app.js#L16806) |
| `getElementById(world-record-done)` | 1 | [`app.js:16807`](../../../app.js#L16807) |
| `getElementById(world-record-kicker)` | 1 | [`app.js:19525`](../../../app.js#L19525) |
| `getElementById(world-record-subtitle)` | 1 | [`app.js:19528`](../../../app.js#L19528) |
| `getElementById(world-record-tabs)` | 1 | [`app.js:19508`](../../../app.js#L19508) |
| `getElementById(world-region-datalist)` | 1 | [`app.js:20252`](../../../app.js#L20252) |
| `getElementById(world-rename-session-btn)` | 1 | [`app.js:27469`](../../../app.js#L27469) |
| `getElementById(world-reroll-btn)` | 1 | [`app.js:27603`](../../../app.js#L27603) |
| `getElementById(world-secrets-list)` | 1 | [`app.js:30911`](../../../app.js#L30911) |
| `getElementById(world-session-zero-btn)` | 1 | [`app.js:27546`](../../../app.js#L27546) |
| `getElementById(world-session-zero-overlay)` | 1 | [`app.js:29608`](../../../app.js#L29608) |
| `getElementById(world-stats-modal-overlay)` | 1 | [`app.js:27297`](../../../app.js#L27297) |
| `getElementById(world-studio-btn)` | 1 | [`app.js:27637`](../../../app.js#L27637) |
| `getElementById(world-studio-view)` | 1 | [`app.js:4591`](../../../app.js#L4591) |
| `getElementById(world-summarize-btn)` | 1 | [`app.js:27602`](../../../app.js#L27602) |
| `getElementById(world-system-btn)` | 1 | [`app.js:27579`](../../../app.js#L27579) |
| `getElementById(world-thread-list)` | 1 | [`app.js:30922`](../../../app.js#L30922) |
| `getElementById(world-timeline-actions)` | 1 | [`app.js:27027`](../../../app.js#L27027) |
| `getElementById(world-timeline-btn)` | 1 | [`app.js:27026`](../../../app.js#L27026) |
| `getElementById(world-toggle-headers-btn)` | 1 | [`app.js:27558`](../../../app.js#L27558) |
| `getElementById(world-total-count)` | 1 | [`app.js:24730`](../../../app.js#L24730) |
| `getElementById(world-turn-error-dismiss)` | 1 | [`app.js:15875`](../../../app.js#L15875) |
| `getElementById(world-turn-error-text)` | 1 | [`app.js:15858`](../../../app.js#L15858) |
| `getElementById(world-urgent-stakes)` | 1 | [`app.js:30463`](../../../app.js#L30463) |
| `getElementById(world-vector-fallback-banner)` | 1 | [`app.js:489`](../../../app.js#L489) |
| `getElementById(world-visible-count)` | 1 | [`app.js:24729`](../../../app.js#L24729) |
| `getElementById(world-visual-canvas)` | 1 | [`app.js:22159`](../../../app.js#L22159) |
| `getElementById(world-voice-designer)` | 1 | [`app.js:17503`](../../../app.js#L17503) |
| `getElementById(worldBgm)` | 1 | [`app.js:19951`](../../../app.js#L19951) |
| `getElementById(worlds-view)` | 1 | [`app.js:4590`](../../../app.js#L4590) |
| `querySelector(#bgmCurrent)` | 1 | [`app.js:19869`](../../../app.js#L19869) |
| `querySelector(#bgmDropzone)` | 1 | [`app.js:19867`](../../../app.js#L19867) |
| `querySelector(#bgmFileInput)` | 1 | [`app.js:19868`](../../../app.js#L19868) |
| `querySelector(#calibrate-apply-all-btn)` | 1 | [`app.js:51607`](../../../app.js#L51607) |
| `querySelector(#calibrate-pass-apply-all)` | 1 | [`app.js:51712`](../../../app.js#L51712) |
| `querySelector(#calibrate-pass-clear)` | 1 | [`app.js:51744`](../../../app.js#L51744) |
| `querySelector(#calibrate-pass-dismiss-all)` | 1 | [`app.js:51738`](../../../app.js#L51738) |
| `querySelector(#calibrate-pass-results)` | 1 | [`app.js:51624`](../../../app.js#L51624) |
| `querySelector(#chat-view .input-wrap)` | 1 | [`app.js:8040`](../../../app.js#L8040) |
| `querySelector(#companion-studio-view .studio-content-wrap)` | 1 | [`app.js:62162`](../../../app.js#L62162) |
| `querySelector(#correction-actor)` | 1 | [`app.js:24917`](../../../app.js#L24917) |
| `querySelector(#correction-day)` | 1 | [`app.js:24928`](../../../app.js#L24928) |
| `querySelector(#correction-location)` | 1 | [`app.js:24917`](../../../app.js#L24917) |
| `querySelector(#correction-reason)` | 1 | [`app.js:24929`](../../../app.js#L24929) |
| `querySelector(#correction-time)` | 1 | [`app.js:24925`](../../../app.js#L24925) |
| `querySelector(#dossier-dispo-slider)` | 1 | [`app.js:30034`](../../../app.js#L30034) |
| `querySelector(#dossier-dispo-val)` | 1 | [`app.js:30035`](../../../app.js#L30035) |
| `querySelector(#dossier-goal)` | 1 | [`app.js:30056`](../../../app.js#L30056) |
| `querySelector(#dossier-goal-autonomy)` | 1 | [`app.js:30064`](../../../app.js#L30064) |
| `querySelector(#dossier-goal-progress)` | 1 | [`app.js:30050`](../../../app.js#L30050) |
| `querySelector(#dossier-goal-progress-val)` | 1 | [`app.js:30051`](../../../app.js#L30051) |
| `querySelector(#dossier-goal-why)` | 1 | [`app.js:30057`](../../../app.js#L30057) |
| `querySelector(#dossier-obs-list)` | 1 | [`app.js:30083`](../../../app.js#L30083) |
| `querySelector(#dossier-save-goal)` | 1 | [`app.js:30053`](../../../app.js#L30053) |
| `querySelector(#roomBgmClearAssign)` | 1 | [`app.js:19961`](../../../app.js#L19961) |
| `querySelector(#roomBgmDeleteFile)` | 1 | [`app.js:19966`](../../../app.js#L19966) |
| `querySelector(#roomBgmLoop)` | 1 | [`app.js:19866`](../../../app.js#L19866) |
| `querySelector(#roomBgmPreview)` | 1 | [`app.js:19957`](../../../app.js#L19957) |
| `querySelector(#roomBgmSrc)` | 1 | [`app.js:19863`](../../../app.js#L19863) |
| `querySelector(#roomBgmStop)` | 1 | [`app.js:19959`](../../../app.js#L19959) |
| `querySelector(#roomBgmVol)` | 1 | [`app.js:19864`](../../../app.js#L19864) |
| `querySelector(#roomBgmVolValue)` | 1 | [`app.js:19865`](../../../app.js#L19865) |
| `querySelector(#structured-model-custom)` | 1 | [`app.js:51545`](../../../app.js#L51545) |
| `querySelector(#structured-model-picker)` | 1 | [`app.js:51544`](../../../app.js#L51544) |
| `querySelector(#structured-model-refresh)` | 1 | [`app.js:51565`](../../../app.js#L51565) |
| `querySelector(#structured-model-status)` | 1 | [`app.js:51564`](../../../app.js#L51564) |
| `querySelector(#studio-view .studio-tab[data-tab="basics"])` | 1 | [`app.js:5339`](../../../app.js#L5339) |
| `querySelector(#sz-role-section .session-role-columns)` | 1 | [`app.js:29575`](../../../app.js#L29575) |
| `querySelector(#tab-w-visual-map > .form-body)` | 1 | [`app.js:17568`](../../../app.js#L17568) |
| `querySelector(#test-world-lore-model-btn)` | 1 | [`app.js:24130`](../../../app.js#L24130) |
| `querySelector(#test-world-lore-model-status)` | 1 | [`app.js:24131`](../../../app.js#L24131) |
| `querySelector(#vh-activity-kind)` | 1 | [`app.js:65793`](../../../app.js#L65793) |
| `querySelector(#vh-activity-label)` | 1 | [`app.js:65795`](../../../app.js#L65795) |
| `querySelector(#vh-add-activity)` | 1 | [`app.js:65792`](../../../app.js#L65792) |
| `querySelector(#w-starting-quests-list .world-starting-quest-card:last-child .world-starting-quest-title)` | 1 | [`app.js:24260`](../../../app.js#L24260) |
| `querySelector(#world-play-view .world-toolbar-secondary)` | 1 | [`app.js:27088`](../../../app.js#L27088) |
| `querySelector(.add-block-btn)` | 1 | [`app.js:48071`](../../../app.js#L48071) |
| `querySelector(.add-exit-btn)` | 1 | [`app.js:20972`](../../../app.js#L20972) |
| `querySelector(.add-origin-relationship)` | 1 | [`app.js:23676`](../../../app.js#L23676) |
| `querySelector(.add-shop-item-btn)` | 1 | [`app.js:20599`](../../../app.js#L20599) |
| `querySelector(.app-update-dismiss)` | 1 | [`app.js:15913`](../../../app.js#L15913) |
| `querySelector(.app-update-notice)` | 1 | [`app.js:15900`](../../../app.js#L15900) |
| `querySelector(.char-card-edit)` | 1 | [`app.js:6498`](../../../app.js#L6498) |
| `querySelector(.char-card-fav-btn)` | 1 | [`app.js:6486`](../../../app.js#L6486) |
| `querySelector(.char-card-play)` | 1 | [`app.js:6494`](../../../app.js#L6494) |
| `querySelector(.chat-citations)` | 1 | [`app.js:9071`](../../../app.js#L9071) |
| `querySelector(.chat-message-media)` | 1 | [`app.js:9070`](../../../app.js#L9070) |
| `querySelector(.clear-world-search-btn)` | 1 | [`app.js:24805`](../../../app.js#L24805) |
| `querySelector(.companion-bubble)` | 1 | [`app.js:67142`](../../../app.js#L67142) |
| `querySelector(.companion-clip-request-overlay)` | 1 | [`app.js:58257`](../../../app.js#L58257) |
| `querySelector(.companion-clips-empty [data-request-companion-clip])` | 1 | [`app.js:66657`](../../../app.js#L66657) |
| `querySelector(.companion-clips-feed)` | 1 | [`app.js:66026`](../../../app.js#L66026) |
| `querySelector(.companion-social-head-copy .vh-eyebrow)` | 1 | [`app.js:66597`](../../../app.js#L66597) |
| `querySelector(.companion-social-lightbox)` | 1 | [`app.js:66491`](../../../app.js#L66491) |
| `querySelector(.companion-social-tabs)` | 1 | [`app.js:66585`](../../../app.js#L66585) |
| `querySelector(.companion-studio-tab.active)` | 1 | [`app.js:62851`](../../../app.js#L62851) |
| `querySelector(.companion-thread-menu)` | 1 | [`app.js:65818`](../../../app.js#L65818) |
| `querySelector(.correction-cancel)` | 1 | [`app.js:24920`](../../../app.js#L24920) |
| `querySelector(.correction-error)` | 1 | [`app.js:24931`](../../../app.js#L24931) |
| `querySelector(.del-ent)` | 1 | [`app.js:23194`](../../../app.js#L23194) |
| `querySelector(.del-faction)` | 1 | [`app.js:23465`](../../../app.js#L23465) |
| `querySelector(.del-loc)` | 1 | [`app.js:20978`](../../../app.js#L20978) |
| `querySelector(.del-lore)` | 1 | [`app.js:24171`](../../../app.js#L24171) |
| `querySelector(.del-msg)` | 1 | [`app.js:9103`](../../../app.js#L9103) |
| `querySelector(.del-secret)` | 1 | [`app.js:21059`](../../../app.js#L21059) |
| `querySelector(.del-stat)` | 1 | [`app.js:24710`](../../../app.js#L24710) |
| `querySelector(.delete-origin)` | 1 | [`app.js:23702`](../../../app.js#L23702) |
| `querySelector(.discard-world-recovery-btn)` | 1 | [`app.js:24790`](../../../app.js#L24790) |
| `querySelector(.edit-loc-id)` | 1 | [`app.js:20646`](../../../app.js#L20646) |
| `querySelector(.edit-msg)` | 1 | [`app.js:9102`](../../../app.js#L9102) |
| `querySelector(.edit-room-bottom-btn)` | 1 | [`app.js:16648`](../../../app.js#L16648) |
| `querySelector(.edit-world-btn)` | 1 | [`app.js:24750`](../../../app.js#L24750) |
| `querySelector(.ent-add-relation-btn)` | 1 | [`app.js:23129`](../../../app.js#L23129) |
| `querySelector(.ent-add-relation-search)` | 1 | [`app.js:23112`](../../../app.js#L23112) |
| `querySelector(.ent-container)` | 1 | [`app.js:23185`](../../../app.js#L23185) |
| `querySelector(.ent-contents-mode)` | 1 | [`app.js:23181`](../../../app.js#L23181) |
| `querySelector(.ent-create-group)` | 1 | [`app.js:23097`](../../../app.js#L23097) |
| `querySelector(.ent-desc)` | 1 | [`app.js:22669`](../../../app.js#L22669) |
| `querySelector(.ent-dialogue-color)` | 1 | [`app.js:22677`](../../../app.js#L22677) |
| `querySelector(.ent-faction)` | 1 | [`app.js:23161`](../../../app.js#L23161) |
| `querySelector(.ent-generate-beats)` | 1 | [`app.js:23080`](../../../app.js#L23080) |
| `querySelector(.ent-goal)` | 1 | [`app.js:23056`](../../../app.js#L23056) |
| `querySelector(.ent-goal-autonomy)` | 1 | [`app.js:23057`](../../../app.js#L23057) |
| `querySelector(.ent-goal-deadline)` | 1 | [`app.js:23075`](../../../app.js#L23075) |
| `querySelector(.ent-goal-difficulty)` | 1 | [`app.js:23070`](../../../app.js#L23070) |
| `querySelector(.ent-goal-pool)` | 1 | [`app.js:23066`](../../../app.js#L23066) |
| `querySelector(.ent-goal-steps)` | 1 | [`app.js:23062`](../../../app.js#L23062) |
| `querySelector(.ent-home)` | 1 | [`app.js:23192`](../../../app.js#L23192) |
| `querySelector(.ent-kokoro-name)` | 1 | [`app.js:22739`](../../../app.js#L22739) |
| `querySelector(.ent-kokoro-save)` | 1 | [`app.js:22740`](../../../app.js#L22740) |
| `querySelector(.ent-kokoro-saved)` | 1 | [`app.js:22738`](../../../app.js#L22738) |
| `querySelector(.ent-loc)` | 1 | [`app.js:23167`](../../../app.js#L23167) |
| `querySelector(.ent-local-tts-settings)` | 1 | [`app.js:23014`](../../../app.js#L23014) |
| `querySelector(.ent-ming-settings)` | 1 | [`app.js:22945`](../../../app.js#L22945) |
| `querySelector(.ent-name)` | 1 | [`app.js:22668`](../../../app.js#L22668) |
| `querySelector(.ent-new-group-name)` | 1 | [`app.js:23098`](../../../app.js#L23098) |
| `querySelector(.ent-new-group-type)` | 1 | [`app.js:23101`](../../../app.js#L23101) |
| `querySelector(.ent-persona)` | 1 | [`app.js:22726`](../../../app.js#L22726) |
| `querySelector(.ent-playable)` | 1 | [`app.js:22722`](../../../app.js#L22722) |
| `querySelector(.ent-portrait-clear)` | 1 | [`app.js:22712`](../../../app.js#L22712) |
| `querySelector(.ent-portrait-generate)` | 1 | [`app.js:22696`](../../../app.js#L22696) |
| `querySelector(.ent-portrait-input)` | 1 | [`app.js:22681`](../../../app.js#L22681) |
| `querySelector(.ent-portrait-upload)` | 1 | [`app.js:22682`](../../../app.js#L22682) |
| `querySelector(.ent-quantity)` | 1 | [`app.js:23172`](../../../app.js#L23172) |
| `querySelector(.ent-simulation-depth)` | 1 | [`app.js:22717`](../../../app.js#L22717) |
| `querySelector(.ent-tags)` | 1 | [`app.js:22670`](../../../app.js#L22670) |
| `querySelector(.ent-vendor)` | 1 | [`app.js:23084`](../../../app.js#L23084) |
| `querySelector(.ent-voice-ai)` | 1 | [`app.js:22731`](../../../app.js#L22731) |
| `querySelector(.ent-voice-ai-note)` | 1 | [`app.js:22732`](../../../app.js#L22732) |
| `querySelector(.ent-voice-designer)` | 1 | [`app.js:22733`](../../../app.js#L22733) |
| `querySelector(.ent-voice-hint)` | 1 | [`app.js:22737`](../../../app.js#L22737) |
| `querySelector(.ent-voice-settings)` | 1 | [`app.js:22728`](../../../app.js#L22728) |
| `querySelector(.ent-voice-source)` | 1 | [`app.js:22730`](../../../app.js#L22730) |
| `querySelector(.ent-voice-world-play)` | 1 | [`app.js:22735`](../../../app.js#L22735) |
| `querySelector(.ent-voice-world-preview)` | 1 | [`app.js:22734`](../../../app.js#L22734) |
| `querySelector(.ent-voice-world-status)` | 1 | [`app.js:22736`](../../../app.js#L22736) |
| `querySelector(.enter-room-btn)` | 1 | [`app.js:16652`](../../../app.js#L16652) |
| `querySelector(.enter-world-btn)` | 1 | [`app.js:24754`](../../../app.js#L24754) |
| `querySelector(.epi-del-btn)` | 1 | [`app.js:53107`](../../../app.js#L53107) |
| `querySelector(.epi-edit-box)` | 1 | [`app.js:53105`](../../../app.js#L53105) |
| `querySelector(.epi-edit-btn)` | 1 | [`app.js:53106`](../../../app.js#L53106) |
| `querySelector(.epi-pin-btn)` | 1 | [`app.js:53108`](../../../app.js#L53108) |
| `querySelector(.epi-text)` | 1 | [`app.js:53104`](../../../app.js#L53104) |
| `querySelector(.exit-check-unlock)` | 1 | [`app.js:20889`](../../../app.js#L20889) |
| `querySelector(.exit-lock-key)` | 1 | [`app.js:20887`](../../../app.js#L20887) |
| `querySelector(.exit-lockable)` | 1 | [`app.js:20886`](../../../app.js#L20886) |
| `querySelector(.exit-locked-initially)` | 1 | [`app.js:20888`](../../../app.js#L20888) |
| `querySelector(.faction-desc)` | 1 | [`app.js:23419`](../../../app.js#L23419) |
| `querySelector(.faction-goal)` | 1 | [`app.js:23423`](../../../app.js#L23423) |
| `querySelector(.faction-goal-pool)` | 1 | [`app.js:23427`](../../../app.js#L23427) |
| `querySelector(.faction-resources)` | 1 | [`app.js:23432`](../../../app.js#L23432) |
| `querySelector(.faction-status)` | 1 | [`app.js:23418`](../../../app.js#L23418) |
| `querySelector(.faction-territory-filter)` | 1 | [`app.js:23408`](../../../app.js#L23408) |
| `querySelector(.faction-territory-list)` | 1 | [`app.js:23350`](../../../app.js#L23350) |
| `querySelector(.form-label, label)` | 1 | [`app.js:8811`](../../../app.js#L8811) |
| `querySelector(.gen-sched-btn)` | 1 | [`app.js:48077`](../../../app.js#L48077) |
| `querySelector(.group-delete)` | 1 | [`app.js:22278`](../../../app.js#L22278) |
| `querySelector(.group-description)` | 1 | [`app.js:22252`](../../../app.js#L22252) |
| `querySelector(.group-home)` | 1 | [`app.js:22251`](../../../app.js#L22251) |
| `querySelector(.group-merge)` | 1 | [`app.js:22269`](../../../app.js#L22269) |
| `querySelector(.group-merge-target)` | 1 | [`app.js:22270`](../../../app.js#L22270) |
| `querySelector(.group-name)` | 1 | [`app.js:22241`](../../../app.js#L22241) |
| `querySelector(.group-tags)` | 1 | [`app.js:22253`](../../../app.js#L22253) |
| `querySelector(.group-type)` | 1 | [`app.js:22242`](../../../app.js#L22242) |
| `querySelector(.inv-chip-drop)` | 1 | [`app.js:30725`](../../../app.js#L30725) |
| `querySelector(.inv-chip-equip)` | 1 | [`app.js:30704`](../../../app.js#L30704) |
| `querySelector(.inv-chip-name)` | 1 | [`app.js:30702`](../../../app.js#L30702) |
| `querySelector(.loc-access-default)` | 1 | [`app.js:20736`](../../../app.js#L20736) |
| `querySelector(.loc-add-child-room)` | 1 | [`app.js:20701`](../../../app.js#L20701) |
| `querySelector(.loc-awareness-children)` | 1 | [`app.js:20779`](../../../app.js#L20779) |
| `querySelector(.loc-awareness-search)` | 1 | [`app.js:20775`](../../../app.js#L20775) |
| `querySelector(.loc-background-clear)` | 1 | [`app.js:20592`](../../../app.js#L20592) |
| `querySelector(.loc-background-download)` | 1 | [`app.js:20576`](../../../app.js#L20576) |
| `querySelector(.loc-background-generate)` | 1 | [`app.js:20560`](../../../app.js#L20560) |
| `querySelector(.loc-background-input)` | 1 | [`app.js:20543`](../../../app.js#L20543) |
| `querySelector(.loc-background-upload)` | 1 | [`app.js:20544`](../../../app.js#L20544) |
| `querySelector(.loc-hidden-desc)` | 1 | [`app.js:20731`](../../../app.js#L20731) |
| `querySelector(.loc-id)` | 1 | [`app.js:20645`](../../../app.js#L20645) |
| `querySelector(.loc-items)` | 1 | [`app.js:20715`](../../../app.js#L20715) |
| `querySelector(.loc-map-floor)` | 1 | [`app.js:20710`](../../../app.js#L20710) |
| `querySelector(.loc-map-parent)` | 1 | [`app.js:20690`](../../../app.js#L20690) |
| `querySelector(.loc-map-type)` | 1 | [`app.js:20685`](../../../app.js#L20685) |
| `querySelector(.loc-name)` | 1 | [`app.js:20670`](../../../app.js#L20670) |
| `querySelector(.loc-region)` | 1 | [`app.js:20671`](../../../app.js#L20671) |
| `querySelector(.loc-tags)` | 1 | [`app.js:20732`](../../../app.js#L20732) |
| `querySelector(.lore-key)` | 1 | [`app.js:24169`](../../../app.js#L24169) |
| `querySelector(.lore-text)` | 1 | [`app.js:24170`](../../../app.js#L24170) |
| `querySelector(.memory-edit-box)` | 1 | [`app.js:7500`](../../../app.js#L7500) |
| `querySelector(.memory-entry-full)` | 1 | [`app.js:7499`](../../../app.js#L7499) |
| `querySelector(.message-actions)` | 1 | [`app.js:9175`](../../../app.js#L9175) |
| `querySelector(.message-content)` | 1 | [`app.js:9181`](../../../app.js#L9181) |
| `querySelector(.message-edit-area)` | 1 | [`app.js:9104`](../../../app.js#L9104) |
| `querySelector(.modal)` | 1 | [`app.js:16178`](../../../app.js#L16178) |
| `querySelector(.modal-body-dynamic)` | 1 | [`app.js:27307`](../../../app.js#L27307) |
| `querySelector(.modal-close, [id^="close-"], [id^="cancel-"])` | 1 | [`app.js:8874`](../../../app.js#L8874) |
| `querySelector(.msg-actions)` | 1 | [`app.js:32032`](../../../app.js#L32032) |
| `querySelector(.msg-del-btn)` | 1 | [`app.js:31904`](../../../app.js#L31904) |
| `querySelector(.msg-edit-area)` | 1 | [`app.js:31905`](../../../app.js#L31905) |
| `querySelector(.msg-edit-btn)` | 1 | [`app.js:31903`](../../../app.js#L31903) |
| `querySelector(.msg:not([data-world-message-id]))` | 1 | [`app.js:31650`](../../../app.js#L31650) |
| `querySelector(.multiplayer-online-setup)` | 1 | [`app.js:25275`](../../../app.js#L25275) |
| `querySelector(.next-ver)` | 1 | [`app.js:31930`](../../../app.js#L31930) |
| `querySelector(.origin-faction-rep)` | 1 | [`app.js:23683`](../../../app.js#L23683) |
| `querySelector(.origin-relationship-label)` | 1 | [`app.js:23663`](../../../app.js#L23663) |
| `querySelector(.origin-relationship-list)` | 1 | [`app.js:23645`](../../../app.js#L23645) |
| `querySelector(.origin-relationship-person)` | 1 | [`app.js:23656`](../../../app.js#L23656) |
| `querySelector(.persona-list-item-name)` | 1 | [`app.js:16402`](../../../app.js#L16402) |
| `querySelector(.preset-block-text)` | 1 | [`app.js:14051`](../../../app.js#L14051) |
| `querySelector(.preset-block-toggle)` | 1 | [`app.js:14050`](../../../app.js#L14050) |
| `querySelector(.prev-ver)` | 1 | [`app.js:31910`](../../../app.js#L31910) |
| `querySelector(.recover-world-card-btn)` | 1 | [`app.js:24778`](../../../app.js#L24778) |
| `querySelector(.region-add-location)` | 1 | [`app.js:20056`](../../../app.js#L20056) |
| `querySelector(.region-awareness-children)` | 1 | [`app.js:20046`](../../../app.js#L20046) |
| `querySelector(.region-awareness-search)` | 1 | [`app.js:20041`](../../../app.js#L20041) |
| `querySelector(.region-delete)` | 1 | [`app.js:20088`](../../../app.js#L20088) |
| `querySelector(.region-name)` | 1 | [`app.js:20033`](../../../app.js#L20033) |
| `querySelector(.region-tags)` | 1 | [`app.js:20039`](../../../app.js#L20039) |
| `querySelector(.remove-origin-relationship)` | 1 | [`app.js:23665`](../../../app.js#L23665) |
| `querySelector(.room-lore-del)` | 1 | [`app.js:16623`](../../../app.js#L16623) |
| `querySelector(.room-lore-kw)` | 1 | [`app.js:16619`](../../../app.js#L16619) |
| `querySelector(.room-lore-txt)` | 1 | [`app.js:16621`](../../../app.js#L16621) |
| `querySelector(.room-lore-wt)` | 1 | [`app.js:16620`](../../../app.js#L16620) |
| `querySelector(.rx-del)` | 1 | [`app.js:9342`](../../../app.js#L9342) |
| `querySelector(.rx-enabled)` | 1 | [`app.js:9336`](../../../app.js#L9336) |
| `querySelector(.rx-find)` | 1 | [`app.js:9339`](../../../app.js#L9339) |
| `querySelector(.rx-flags)` | 1 | [`app.js:9341`](../../../app.js#L9341) |
| `querySelector(.rx-name)` | 1 | [`app.js:9337`](../../../app.js#L9337) |
| `querySelector(.rx-replace)` | 1 | [`app.js:9340`](../../../app.js#L9340) |
| `querySelector(.rx-target)` | 1 | [`app.js:9338`](../../../app.js#L9338) |
| `querySelector(.secret-hint)` | 1 | [`app.js:21057`](../../../app.js#L21057) |
| `querySelector(.secret-label)` | 1 | [`app.js:21056`](../../../app.js#L21056) |
| `querySelector(.secret-truth)` | 1 | [`app.js:21058`](../../../app.js#L21058) |
| `querySelector(.set-start-btn)` | 1 | [`app.js:20991`](../../../app.js#L20991) |
| `querySelector(.settings-provider-state)` | 1 | [`app.js:14375`](../../../app.js#L14375) |
| `querySelector(.step-icon)` | 1 | [`app.js:4899`](../../../app.js#L4899) |
| `querySelector(.studio-page-next)` | 1 | [`app.js:19602`](../../../app.js#L19602) |
| `querySelector(.studio-page-prev)` | 1 | [`app.js:19601`](../../../app.js#L19601) |
| `querySelector(.travel-connect)` | 1 | [`app.js:20058`](../../../app.js#L20058) |
| `querySelector(.travel-cost)` | 1 | [`app.js:20066`](../../../app.js#L20066) |
| `querySelector(.travel-minutes)` | 1 | [`app.js:20064`](../../../app.js#L20064) |
| `querySelector(.travel-mode)` | 1 | [`app.js:20063`](../../../app.js#L20063) |
| `querySelector(.travel-one-way input)` | 1 | [`app.js:20067`](../../../app.js#L20067) |
| `querySelector(.travel-origin)` | 1 | [`app.js:20059`](../../../app.js#L20059) |
| `querySelector(.travel-route)` | 1 | [`app.js:20065`](../../../app.js#L20065) |
| `querySelector(.travel-target)` | 1 | [`app.js:20060`](../../../app.js#L20060) |
| `querySelector(.ver-next)` | 1 | [`app.js:9098`](../../../app.js#L9098) |
| `querySelector(.ver-prev)` | 1 | [`app.js:9097`](../../../app.js#L9097) |
| `querySelector(.vh-clips-feed)` | 1 | [`app.js:61396`](../../../app.js#L61396) |
| `querySelector(.vh-discovery-video-slot)` | 1 | [`app.js:61441`](../../../app.js#L61441) |
| `querySelector(.world-directory-group)` | 1 | [`app.js:22363`](../../../app.js#L22363) |
| `querySelector(.world-group-add-member button)` | 1 | [`app.js:22262`](../../../app.js#L22262) |
| `querySelector(.world-group-add-member select)` | 1 | [`app.js:22261`](../../../app.js#L22261) |
| `querySelector(.world-group-card-list)` | 1 | [`app.js:22224`](../../../app.js#L22224) |
| `querySelector(.world-group-create-btn)` | 1 | [`app.js:22287`](../../../app.js#L22287) |
| `querySelector(.world-group-new-name)` | 1 | [`app.js:22288`](../../../app.js#L22288) |
| `querySelector(.world-group-new-type)` | 1 | [`app.js:22290`](../../../app.js#L22290) |
| `querySelector(.world-message-debug-link)` | 1 | [`app.js:31888`](../../../app.js#L31888) |
| `querySelector(.world-new-location)` | 1 | [`app.js:20124`](../../../app.js#L20124) |
| `querySelector(.world-new-region)` | 1 | [`app.js:20123`](../../../app.js#L20123) |
| `querySelector(.world-region-add-place)` | 1 | [`app.js:20127`](../../../app.js#L20127) |
| `querySelector(.world-region-card-main)` | 1 | [`app.js:20126`](../../../app.js#L20126) |
| `querySelector(.world-starting-quest-add-objective)` | 1 | [`app.js:24314`](../../../app.js#L24314) |
| `querySelector(.world-starting-quest-delete)` | 1 | [`app.js:24310`](../../../app.js#L24310) |
| `querySelector(.world-starting-quest-objective-delete)` | 1 | [`app.js:24348`](../../../app.js#L24348) |
| `querySelector(.world-starting-quest-objective-expected)` | 1 | [`app.js:24345`](../../../app.js#L24345) |
| `querySelector(.world-starting-quest-objective-expected-wrap)` | 1 | [`app.js:24341`](../../../app.js#L24341) |
| `querySelector(.world-starting-quest-objective-optional input)` | 1 | [`app.js:24347`](../../../app.js#L24347) |
| `querySelector(.world-starting-quest-objective-required)` | 1 | [`app.js:24346`](../../../app.js#L24346) |
| `querySelector(.world-starting-quest-objective-required-wrap)` | 1 | [`app.js:24342`](../../../app.js#L24342) |
| `querySelector(.world-starting-quest-objective-target)` | 1 | [`app.js:24344`](../../../app.js#L24344) |
| `querySelector(.world-starting-quest-objective-target-wrap)` | 1 | [`app.js:24340`](../../../app.js#L24340) |
| `querySelector(.world-starting-quest-objective-text)` | 1 | [`app.js:24337`](../../../app.js#L24337) |
| `querySelector(.world-starting-quest-objectives)` | 1 | [`app.js:24322`](../../../app.js#L24322) |
| `querySelector(.world-starting-quest-reward-items)` | 1 | [`app.js:24303`](../../../app.js#L24303) |
| `querySelector(.world-starting-quest-reward-stats)` | 1 | [`app.js:24306`](../../../app.js#L24306) |
| `querySelector(.world-studio-tab[data-tab="w-basics"])` | 1 | [`app.js:5591`](../../../app.js#L5591) |
| `querySelector([data-action="export"])` | 1 | [`app.js:15438`](../../../app.js#L15438) |
| `querySelector([data-build-chat-style])` | 1 | [`app.js:59514`](../../../app.js#L59514) |
| `querySelector([data-chat-profile])` | 1 | [`app.js:66857`](../../../app.js#L66857) |
| `querySelector([data-clip-like])` | 1 | [`app.js:66090`](../../../app.js#L66090) |
| `querySelector([data-clip-next])` | 1 | [`app.js:66105`](../../../app.js#L66105) |
| `querySelector([data-clip-playback-progress])` | 1 | [`app.js:66065`](../../../app.js#L66065) |
| `querySelector([data-clip-prev])` | 1 | [`app.js:66104`](../../../app.js#L66104) |
| `querySelector([data-clip-time])` | 1 | [`app.js:66067`](../../../app.js#L66067) |
| `querySelector([data-clip-toggle-play])` | 1 | [`app.js:66084`](../../../app.js#L66084) |
| `querySelector([data-clips])` | 1 | [`app.js:66231`](../../../app.js#L66231) |
| `querySelector([data-connect])` | 1 | [`app.js:59536`](../../../app.js#L59536) |
| `querySelector([data-current-life])` | 1 | [`app.js:59507`](../../../app.js#L59507) |
| `querySelector([data-disable-social-feed])` | 1 | [`app.js:66365`](../../../app.js#L66365) |
| `querySelector([data-discovery-like])` | 1 | [`app.js:61451`](../../../app.js#L61451) |
| `querySelector([data-discovery-next])` | 1 | [`app.js:61471`](../../../app.js#L61471) |
| `querySelector([data-discovery-open-human])` | 1 | [`app.js:61465`](../../../app.js#L61465) |
| `querySelector([data-discovery-play])` | 1 | [`app.js:61445`](../../../app.js#L61445) |
| `querySelector([data-discovery-prev])` | 1 | [`app.js:61470`](../../../app.js#L61470) |
| `querySelector([data-discovery-progress])` | 1 | [`app.js:61432`](../../../app.js#L61432) |
| `querySelector([data-existing])` | 1 | [`app.js:66230`](../../../app.js#L66230) |
| `querySelector([data-file])` | 1 | [`app.js:66228`](../../../app.js#L66228) |
| `querySelector([data-gift-item-label])` | 1 | [`app.js:59533`](../../../app.js#L59533) |
| `querySelector([data-gift-permission])` | 1 | [`app.js:59534`](../../../app.js#L59534) |
| `querySelector([data-gift-upload-label])` | 1 | [`app.js:59533`](../../../app.js#L59533) |
| `querySelector([data-gift-upload])` | 1 | [`app.js:59538`](../../../app.js#L59538) |
| `querySelector([data-gift-value])` | 1 | [`app.js:59537`](../../../app.js#L59537) |
| `querySelector([data-item-cancel])` | 1 | [`app.js:24424`](../../../app.js#L24424) |
| `querySelector([data-item-close])` | 1 | [`app.js:24424`](../../../app.js#L24424) |
| `querySelector([data-item-save])` | 1 | [`app.js:24425`](../../../app.js#L24425) |
| `querySelector([data-key])` | 1 | [`app.js:63483`](../../../app.js#L63483) |
| `querySelector([data-mcp-argument])` | 1 | [`app.js:63597`](../../../app.js#L63597) |
| `querySelector([data-model])` | 1 | [`app.js:63483`](../../../app.js#L63483) |
| `querySelector([data-new-persona-chat])` | 1 | [`app.js:67102`](../../../app.js#L67102) |
| `querySelector([data-open-parent])` | 1 | [`app.js:20704`](../../../app.js#L20704) |
| `querySelector([data-people-ai])` | 1 | [`app.js:59506`](../../../app.js#L59506) |
| `querySelector([data-place-file])` | 1 | [`app.js:59566`](../../../app.js#L59566) |
| `querySelector([data-place-generate])` | 1 | [`app.js:59574`](../../../app.js#L59574) |
| `querySelector([data-place-remove])` | 1 | [`app.js:59588`](../../../app.js#L59588) |
| `querySelector([data-place-upload])` | 1 | [`app.js:59567`](../../../app.js#L59567) |
| `querySelector([data-profile-save-status])` | 1 | [`app.js:66857`](../../../app.js#L66857) |
| `querySelector([data-request-companion-clip])` | 1 | [`app.js:66655`](../../../app.js#L66655) |
| `querySelector([data-retry-starters])` | 1 | [`app.js:66656`](../../../app.js#L66656) |
| `querySelector([data-save-chat-profile])` | 1 | [`app.js:66857`](../../../app.js#L66857) |
| `querySelector([data-settings-target="accounts"])` | 1 | [`app.js:5886`](../../../app.js#L5886) |
| `querySelector([data-sim-tab="activities"])` | 1 | [`app.js:65790`](../../../app.js#L65790) |
| `querySelector([data-social-content-type])` | 1 | [`app.js:62565`](../../../app.js#L62565) |
| `querySelector([data-social-follow])` | 1 | [`app.js:66395`](../../../app.js#L66395) |
| `querySelector([data-social-photo-posts])` | 1 | [`app.js:66341`](../../../app.js#L66341) |
| `querySelector([data-social-post-now])` | 1 | [`app.js:66346`](../../../app.js#L66346) |
| `querySelector([data-social-seed-age])` | 1 | [`app.js:66179`](../../../app.js#L66179) |
| `querySelector([data-social-seed-category])` | 1 | [`app.js:66163`](../../../app.js#L66163) |
| `querySelector([data-social-seed-delete])` | 1 | [`app.js:66184`](../../../app.js#L66184) |
| `querySelector([data-social-seed-file])` | 1 | [`app.js:66189`](../../../app.js#L66189) |
| `querySelector([data-social-seed-kind])` | 1 | [`app.js:66162`](../../../app.js#L66162) |
| `querySelector([data-social-seed-price-row])` | 1 | [`app.js:66165`](../../../app.js#L66165) |
| `querySelector([data-social-seed-price])` | 1 | [`app.js:66176`](../../../app.js#L66176) |
| `querySelector([data-social-seed-scene])` | 1 | [`app.js:66166`](../../../app.js#L66166) |
| `querySelector([data-social-seed-upload])` | 1 | [`app.js:66190`](../../../app.js#L66190) |
| `querySelector([data-social-seed-visibility])` | 1 | [`app.js:66164`](../../../app.js#L66164) |
| `querySelector([data-social-subscribe])` | 1 | [`app.js:66404`](../../../app.js#L66404) |
| `querySelector([data-social-unfollow])` | 1 | [`app.js:66400`](../../../app.js#L66400) |
| `querySelector([data-upload])` | 1 | [`app.js:66228`](../../../app.js#L66228) |
| `querySelector([data-vh-chat])` | 1 | [`app.js:62026`](../../../app.js#L62026) |
| `querySelector([data-vh-delete])` | 1 | [`app.js:62049`](../../../app.js#L62049) |
| `querySelector([data-vh-edit])` | 1 | [`app.js:62038`](../../../app.js#L62038) |
| `querySelector([data-vh-export])` | 1 | [`app.js:62057`](../../../app.js#L62057) |
| `querySelector([data-vh-image-activity])` | 1 | [`app.js:62045`](../../../app.js#L62045) |
| `querySelector([data-vh-life-notice])` | 1 | [`app.js:62044`](../../../app.js#L62044) |
| `querySelector([data-vh-life])` | 1 | [`app.js:62043`](../../../app.js#L62043) |
| `querySelector([data-world-item-delete])` | 1 | [`app.js:24393`](../../../app.js#L24393) |
| `querySelector([data-world-item-edit])` | 1 | [`app.js:24392`](../../../app.js#L24392) |
| `querySelector([data-world-window-action="latest"])` | 1 | [`app.js:31715`](../../../app.js#L31715) |
| `querySelector([data-world-window-action="older"])` | 1 | [`app.js:31686`](../../../app.js#L31686) |
| `querySelector([type="submit"])` | 1 | [`app.js:24924`](../../../app.js#L24924) |
| `querySelector([type=submit])` | 1 | [`app.js:58224`](../../../app.js#L58224) |
| `querySelector(button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"])` | 1 | [`app.js:8857`](../../../app.js#L8857) |
| `querySelector(dialog[open])` | 1 | [`app.js:66792`](../../../app.js#L66792) |
| `querySelector(h1, h2, h3, .modal-title-sm)` | 1 | [`app.js:8819`](../../../app.js#L8819) |
| `querySelector(input[name="studio_mode"]:checked)` | 1 | [`app.js:7556`](../../../app.js#L7556) |
| `querySelector(label[for="studio-system-preset"])` | 1 | [`app.js:7333`](../../../app.js#L7333) |
| `querySelector(output)` | 1 | [`app.js:62457`](../../../app.js#L62457) |
| `querySelector(small)` | 1 | [`app.js:62374`](../../../app.js#L62374) |
| `querySelector(strong)` | 1 | [`app.js:15460`](../../../app.js#L15460) |
| `querySelectorAll(#companion-studio-view .studio-panel)` | 1 | [`app.js:62159`](../../../app.js#L62159) |
| `querySelectorAll(#library-view .tab)` | 1 | [`app.js:16414`](../../../app.js#L16414) |
| `querySelectorAll(#studio-view .studio-panel)` | 1 | [`app.js:6707`](../../../app.js#L6707) |
| `querySelectorAll(#studio-view .studio-tab)` | 1 | [`app.js:6706`](../../../app.js#L6706) |
| `querySelectorAll(#w-hud-stats-list .studio-card)` | 1 | [`app.js:24580`](../../../app.js#L24580) |
| `querySelectorAll(#w-starting-quests-list .world-starting-quest-card)` | 1 | [`app.js:24318`](../../../app.js#L24318) |
| `querySelectorAll(#w-starting-quests-list .world-starting-quest-title)` | 1 | [`app.js:24214`](../../../app.js#L24214) |
| `querySelectorAll(#world-play-view [data-world-status-tab])` | 1 | [`app.js:26931`](../../../app.js#L26931) |
| `querySelectorAll(#world-record-body [data-inspector-section])` | 1 | [`app.js:19491`](../../../app.js#L19491) |
| `querySelectorAll(#world-record-tabs .world-record-tab)` | 1 | [`app.js:19485`](../../../app.js#L19485) |
| `querySelectorAll(#world-studio-view .studio-panel)` | 1 | [`app.js:16743`](../../../app.js#L16743) |
| `querySelectorAll(.ai-fix-btn)` | 1 | [`app.js:52237`](../../../app.js#L52237) |
| `querySelectorAll(.block-act)` | 1 | [`app.js:48119`](../../../app.js#L48119) |
| `querySelectorAll(.block-day)` | 1 | [`app.js:48099`](../../../app.js#L48099) |
| `querySelectorAll(.block-loc)` | 1 | [`app.js:48096`](../../../app.js#L48096) |
| `querySelectorAll(.block-time)` | 1 | [`app.js:48093`](../../../app.js#L48093) |
| `querySelectorAll(.calibrate-one-btn)` | 1 | [`app.js:51616`](../../../app.js#L51616) |
| `querySelectorAll(.calibrate-pass-dismiss)` | 1 | [`app.js:51732`](../../../app.js#L51732) |
| `querySelectorAll(.calibrate-pass-one)` | 1 | [`app.js:51724`](../../../app.js#L51724) |
| `querySelectorAll(.char-card, .tag-pill, .persona-list-item, .reroll-nav-btn)` | 1 | [`app.js:8828`](../../../app.js#L8828) |
| `querySelectorAll(.companion-clip-card.ready)` | 1 | [`app.js:66028`](../../../app.js#L66028) |
| `querySelectorAll(.companion-message-entry)` | 1 | [`app.js:67139`](../../../app.js#L67139) |
| `querySelectorAll(.del-block-btn)` | 1 | [`app.js:48122`](../../../app.js#L48122) |
| `querySelectorAll(.del-exit)` | 1 | [`app.js:20958`](../../../app.js#L20958) |
| `querySelectorAll(.del-rel)` | 1 | [`app.js:23151`](../../../app.js#L23151) |
| `querySelectorAll(.del-shop-item)` | 1 | [`app.js:20634`](../../../app.js#L20634) |
| `querySelectorAll(.ent-group)` | 1 | [`app.js:23090`](../../../app.js#L23090) |
| `querySelectorAll(.ent-group:checked)` | 1 | [`app.js:23092`](../../../app.js#L23092) |
| `querySelectorAll(.exit-autocomplete-item)` | 1 | [`app.js:20829`](../../../app.js#L20829) |
| `querySelectorAll(.exit-cost)` | 1 | [`app.js:20931`](../../../app.js#L20931) |
| `querySelectorAll(.exit-lockable, .exit-lock-key, .exit-locked-initially, .exit-check-unlock)` | 1 | [`app.js:20878`](../../../app.js#L20878) |
| `querySelectorAll(.exit-mode)` | 1 | [`app.js:20915`](../../../app.js#L20915) |
| `querySelectorAll(.exit-oneway)` | 1 | [`app.js:20939`](../../../app.js#L20939) |
| `querySelectorAll(.exit-route)` | 1 | [`app.js:20923`](../../../app.js#L20923) |
| `querySelectorAll(.exit-time)` | 1 | [`app.js:20898`](../../../app.js#L20898) |
| `querySelectorAll(.exit-val)` | 1 | [`app.js:20790`](../../../app.js#L20790) |
| `querySelectorAll(.faction-region-all)` | 1 | [`app.js:23394`](../../../app.js#L23394) |
| `querySelectorAll(.faction-relation)` | 1 | [`app.js:23445`](../../../app.js#L23445) |
| `querySelectorAll(.faction-territory)` | 1 | [`app.js:23382`](../../../app.js#L23382) |
| `querySelectorAll(.fix-ref-btn)` | 1 | [`app.js:51998`](../../../app.js#L51998) |
| `querySelectorAll(.inv-chip-btn:not(.inv-chip-drop):not(.inv-chip-equip))` | 1 | [`app.js:30703`](../../../app.js#L30703) |
| `querySelectorAll(.loc-access-faction)` | 1 | [`app.js:20763`](../../../app.js#L20763) |
| `querySelectorAll(.loc-access-person)` | 1 | [`app.js:20752`](../../../app.js#L20752) |
| `querySelectorAll(.loc-awareness-row)` | 1 | [`app.js:20777`](../../../app.js#L20777) |
| `querySelectorAll(.m-quest-objective-status)` | 1 | [`app.js:27395`](../../../app.js#L27395) |
| `querySelectorAll(.m-stat-input)` | 1 | [`app.js:27335`](../../../app.js#L27335) |
| `querySelectorAll(.nav-item)` | 1 | [`app.js:4602`](../../../app.js#L4602) |
| `querySelectorAll(.origin-group-id:checked)` | 1 | [`app.js:23638`](../../../app.js#L23638) |
| `querySelectorAll(.origin-stat-override)` | 1 | [`app.js:23687`](../../../app.js#L23687) |
| `querySelectorAll(.preset-block-editor)` | 1 | [`app.js:14044`](../../../app.js#L14044) |
| `querySelectorAll(.region-awareness-row)` | 1 | [`app.js:20043`](../../../app.js#L20043) |
| `querySelectorAll(.rel-label)` | 1 | [`app.js:23136`](../../../app.js#L23136) |
| `querySelectorAll(.rel-score)` | 1 | [`app.js:23143`](../../../app.js#L23143) |
| `querySelectorAll(.room-char-checkbox input)` | 1 | [`app.js:16502`](../../../app.js#L16502) |
| `querySelectorAll(.semantic-map-node.is-selected)` | 1 | [`app.js:22131`](../../../app.js#L22131) |
| `querySelectorAll(.settings-provider-card[data-provider])` | 1 | [`app.js:14368`](../../../app.js#L14368) |
| `querySelectorAll(.vh-discovery-clip)` | 1 | [`app.js:61397`](../../../app.js#L61397) |
| `querySelectorAll(.vh-discovery-video-slot)` | 1 | [`app.js:61503`](../../../app.js#L61503) |
| `querySelectorAll(.world-record-tab)` | 1 | [`app.js:19512`](../../../app.js#L19512) |
| `querySelectorAll(.world-starting-quest-objective-text)` | 1 | [`app.js:24318`](../../../app.js#L24318) |
| `querySelectorAll(.world-studio-tab)` | 1 | [`app.js:16742`](../../../app.js#L16742) |
| `querySelectorAll([data-abandon-goal])` | 1 | [`app.js:65801`](../../../app.js#L65801) |
| `querySelectorAll([data-chat-studio-target])` | 1 | [`app.js:6718`](../../../app.js#L6718) |
| `querySelectorAll([data-clip-cancel])` | 1 | [`app.js:58275`](../../../app.js#L58275) |
| `querySelectorAll([data-comment-social-post])` | 1 | [`app.js:66474`](../../../app.js#L66474) |
| `querySelectorAll([data-companion-immersion-preset])` | 1 | [`app.js:65847`](../../../app.js#L65847) |
| `querySelectorAll([data-companion-photo])` | 1 | [`app.js:67164`](../../../app.js#L67164) |
| `querySelectorAll([data-companion-studio-target])` | 1 | [`app.js:62110`](../../../app.js#L62110) |
| `querySelectorAll([data-companion-text-model])` | 1 | [`app.js:63221`](../../../app.js#L63221) |
| `querySelectorAll([data-del-mem])` | 1 | [`app.js:62895`](../../../app.js#L62895) |
| `querySelectorAll([data-delete-clip])` | 1 | [`app.js:66659`](../../../app.js#L66659) |
| `querySelectorAll([data-dismiss-fallback])` | 1 | [`app.js:6272`](../../../app.js#L6272) |
| `querySelectorAll([data-edit-clip-caption])` | 1 | [`app.js:66658`](../../../app.js#L66658) |
| `querySelectorAll([data-edit-mem])` | 1 | [`app.js:62906`](../../../app.js#L62906) |
| `querySelectorAll([data-field])` | 1 | [`app.js:6692`](../../../app.js#L6692) |
| `querySelectorAll([data-generate-clip])` | 1 | [`app.js:66660`](../../../app.js#L66660) |
| `querySelectorAll([data-group-remove-member])` | 1 | [`app.js:22254`](../../../app.js#L22254) |
| `querySelectorAll([data-hud-adjust])` | 1 | [`app.js:8626`](../../../app.js#L8626) |
| `querySelectorAll([data-image-param])` | 1 | [`app.js:63875`](../../../app.js#L63875) |
| `querySelectorAll([data-image-provider-option])` | 1 | [`app.js:63898`](../../../app.js#L63898) |
| `querySelectorAll([data-like-social-post])` | 1 | [`app.js:66722`](../../../app.js#L66722) |
| `querySelectorAll([data-mcp-argument])` | 1 | [`app.js:63601`](../../../app.js#L63601) |
| `querySelectorAll([data-mcp-image-tool])` | 1 | [`app.js:63652`](../../../app.js#L63652) |
| `querySelectorAll([data-mcp-provider-card])` | 1 | [`app.js:14414`](../../../app.js#L14414) |
| `querySelectorAll([data-mp-campaign])` | 1 | [`app.js:25216`](../../../app.js#L25216) |
| `querySelectorAll([data-open-child])` | 1 | [`app.js:20707`](../../../app.js#L20707) |
| `querySelectorAll([data-open-social-photo])` | 1 | [`app.js:66539`](../../../app.js#L66539) |
| `querySelectorAll([data-photo-location])` | 1 | [`app.js:59560`](../../../app.js#L59560) |
| `querySelectorAll([data-play-voice])` | 1 | [`app.js:67145`](../../../app.js#L67145) |
| `querySelectorAll([data-region-card])` | 1 | [`app.js:20125`](../../../app.js#L20125) |
| `querySelectorAll([data-region-location])` | 1 | [`app.js:20057`](../../../app.js#L20057) |
| `querySelectorAll([data-remove-region-travel])` | 1 | [`app.js:20072`](../../../app.js#L20072) |
| `querySelectorAll([data-remove])` | 1 | [`app.js:6699`](../../../app.js#L6699) |
| `querySelectorAll([data-repair-companion-reply])` | 1 | [`app.js:67161`](../../../app.js#L67161) |
| `querySelectorAll([data-retry-photo])` | 1 | [`app.js:67151`](../../../app.js#L67151) |
| `querySelectorAll([data-retry-social-photo])` | 1 | [`app.js:66520`](../../../app.js#L66520) |
| `querySelectorAll([data-rule-detail])` | 1 | [`app.js:24487`](../../../app.js#L24487) |
| `querySelectorAll([data-sim-panel])` | 1 | [`app.js:65785`](../../../app.js#L65785) |
| `querySelectorAll([data-social-seed-id])` | 1 | [`app.js:66159`](../../../app.js#L66159) |
| `querySelectorAll([data-tip-amount])` | 1 | [`app.js:66759`](../../../app.js#L66759) |
| `querySelectorAll([data-tip-social-post])` | 1 | [`app.js:66735`](../../../app.js#L66735) |
| `querySelectorAll([data-tts-provider-option])` | 1 | [`app.js:60753`](../../../app.js#L60753) |
| `querySelectorAll([data-unlock-social-post])` | 1 | [`app.js:66738`](../../../app.js#L66738) |
| `querySelectorAll([data-voice])` | 1 | [`app.js:59515`](../../../app.js#L59515) |
| `querySelectorAll([data-world-architect-action])` | 1 | [`app.js:49198`](../../../app.js#L49198) |
| `querySelectorAll([data-world-architect-operation])` | 1 | [`app.js:49191`](../../../app.js#L49191) |
| `querySelectorAll([data-world-architect-quick])` | 1 | [`app.js:49423`](../../../app.js#L49423) |
| `querySelectorAll([data-world-item-id])` | 1 | [`app.js:24390`](../../../app.js#L24390) |
| `querySelectorAll([data-world-lore-model-controls])` | 1 | [`app.js:23837`](../../../app.js#L23837) |
| `querySelectorAll([data-world-status-tab])` | 1 | [`app.js:25748`](../../../app.js#L25748) |
| `querySelectorAll([data-world-structure-mode-label])` | 1 | [`app.js:23833`](../../../app.js#L23833) |
| `querySelectorAll([data-world-studio-target])` | 1 | [`app.js:16764`](../../../app.js#L16764) |
| `querySelectorAll(button)` | 1 | [`app.js:68576`](../../../app.js#L68576) |
| `querySelectorAll(button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"])` | 1 | [`app.js:8880`](../../../app.js#L8880) |
| `querySelectorAll(img)` | 1 | [`app.js:66530`](../../../app.js#L66530) |
| `querySelectorAll(input)` | 1 | [`app.js:29602`](../../../app.js#L29602) |
| `querySelectorAll(input, select, button)` | 1 | [`app.js:24490`](../../../app.js#L24490) |
| `querySelectorAll(input, select, textarea, button)` | 1 | [`app.js:14319`](../../../app.js#L14319) |
| `querySelectorAll(input[name="studio_mode"])` | 1 | [`app.js:6782`](../../../app.js#L6782) |
| `querySelectorAll(label)` | 1 | [`app.js:8783`](../../../app.js#L8783) |

## Script loading order

| HTML-Line | Script |
|---:|---|
| `index.html:5469` | `boot-diagnostics.js` |
| `index.html:5470` | `presets.js` |
| `index.html:5471` | `policy-panic-world.js` |
| `index.html:5472` | `labs-needle.js?v=20260822-v161` |
| `index.html:5473` | `labs-embedded.js?v=20260810-pip-conversation-v2` |
| `index.html:5474` | `labs-core.js?v=20260822-v161` |
| `index.html:5475` | `labs-tasks.js?v=20260822-v161` |
| `index.html:5476` | `horde-handbook.js?v=20261010-rag` |
| `index.html:5477` | `horde-manual.js?v=20261010` |
| `index.html:5478` | `pip-knowledge.js?v=20261010-rag` |
| `index.html:5479` | `pip-assistant.js?v=20261010-rag` |
| `index.html:5480` | `labs-guide.js?v=20261010-rag` |
| `index.html:5481` | `help-system.js?v=20261211-living-worlds` |
| `index.html:5482` | `labs-ui.js?v=20261010-pip` |
| `index.html:5483` | `rpg-mechanics.js?v=20260823-v166-rpg-release` |
| `index.html:5484` | `multiplayer-engine.js?v=20261010-world-lore-ai-4` |
| `index.html:5485` | `multiplayer.js?v=20261010-world-lore-ai-4` |
| `index.html:5486` | `video-worlds.js?v=20261010-world-lore-ai-4` |
| `index.html:5487` | `virtual_humans/engine/vh-conversation-engine.js?v=20260910-vh2-history` |
| `index.html:5488` | `virtual_humans/engine/vh-activity-engine.js?v=20260912-consolidated-life` |
| `index.html:5489` | `virtual_humans/engine/vh-world-engine.js?v=20260912-wardrobe-colors` |
| `index.html:5490` | `virtual_humans/engine/vh-simulation-core.js?v=20260912-wardrobe-colors` |
| `index.html:5491` | `virtual_humans/engine/vh-embodiment-library.js?v=20260920-body-access` |
| `index.html:5492` | `virtual_humans/engine/vh-embodiment-engine.js?v=20260920-body-access` |
| `index.html:5493` | `virtual_humans/engine/vh-cognition-engine.js?v=20260920-cognition` |
| `index.html:5494` | `virtual_humans/engine/vh-mind-library.js?v=20260920-expanded-library` |
| `index.html:5495` | `virtual_humans/engine/vh-mind-engine.js?v=20260920-expanded-library` |
| `index.html:5496` | `virtual_humans/engine/vh-life-schema.js?v=20260913-v18-storage` |
| `index.html:5497` | `virtual_humans/frontend/vh2-horde-integration.js?v=20261010-world-lore-ai-4` |
| `index.html:5498` | `virtual_humans/frontend/kokoro-voice-designer.js?v=20261017-54voices` |
| `index.html:5499` | `virtual_humans/frontend/kokoro-world-bridge.js?v=20261017-54voices` |
| `index.html:5500` | `virtual_humans/frontend/ming-world-bridge.js?v=20261029` |
| `index.html:5501` | `virtual_humans/frontend/vh-workspace.js?v=20261017-54voices` |
| `index.html:5502` | `virtual_humans/frontend/vh-assistant-ui.js?v=20260925-v182` |
| `index.html:5503` | `virtual_humans/frontend/vh-setup-ui.js?v=20261009-clock-recovery` |
| `index.html:5504` | `virtual_humans/frontend/vh-page-builder.js?v=20260925-v182` |
| `index.html:5505` | `bundled-humans.js?v=20260913-v18-storage` |
| `index.html:5506` | `human-package.js?v=20260913-v18-storage` |
| `index.html:5507` | `large-archive.js?v=20261008-worlds-release` |
| `index.html:5508` | `assets/worlds/world-lore.js?v=20261013-map-lock-config` |
| `index.html:5509` | `assets/worlds/world-lore-ui.js?v=20261011-place-index-4` |
| `index.html:5510` | `worlds/model-client.js?v=20261111-generalized-intent` |
| `index.html:5511` | `worlds/working-state.js?v=20261018-server-bound-turns` |
| `index.html:5512` | `worlds/effect-registry.js?v=20261030-p43h` |
| `index.html:5513` | `worlds/universal-checks.js?v=20261025-p41` |
| `index.html:5514` | `worlds/dynamic-object-discovery.js?v=20261030-p43h` |
| `index.html:5515` | `worlds/contextual-object-resolution.js?v=20261122-living-worlds` |
| `index.html:5516` | `worlds/linked-world-actions.js?v=20261030-p43h` |
| `index.html:5517` | `worlds/resolved-intent.js?v=20261111-generalized-intent` |
| `index.html:5518` | `worlds/perception.js?v=20261024-p27a` |
| `index.html:5519` | `worlds/npc-goal-actions.js?v=20261030-p43h` |
| `index.html:5520` | `worlds/scene-draft.js?v=20261111-generalized-intent` |
| `index.html:5521` | `worlds/turn-binding.js?v=20261111-generalized-intent` |
| `index.html:5522` | `worlds/turn-context.js?v=20261020-worlds-context-budget` |
| `index.html:5523` | `worlds/horde-client.js?v=20261111-communication` |
| `index.html:5524` | `worlds/world-time.js?v=20261020-world-time` |
| `index.html:5525` | `worlds/background-sim.js?v=20261020-world-time` |
| `index.html:5526` | `assets/worlds/map-editor.js?v=20261014-map-markers` |
| `index.html:5527` | `app.js?v=20261211-living-worlds` |

## Migration rules

Register listeners at the owning view or service boundary; return a disposer or use an `AbortSignal`. Mount/unmount must not duplicate listeners. Timers, observers and media resources need explicit owners. Keep established event names and DOM IDs until the affected view passes regression checks. DOM access at script evaluation time requires the same HTML ordering as today.

## Event-property assignments

| Line | Property |
|---:|---|
| `app.js:88` | `.onerror` |
| `app.js:96` | `.onupgradeneeded` |
| `app.js:109` | `.onsuccess` |
| `app.js:115` | `.onblocked` |
| `app.js:131` | `.onsuccess` |
| `app.js:134` | `.onsuccess` |
| `app.js:142` | `.oncomplete` |
| `app.js:143` | `.onerror` |
| `app.js:143` | `.onabort` |
| `app.js:180` | `.onversionchange` |
| `app.js:186` | `.onclose` |
| `app.js:249` | `.oncomplete` |
| `app.js:250` | `.onerror` |
| `app.js:250` | `.onabort` |
| `app.js:264` | `.onsuccess` |
| `app.js:266` | `.oncomplete` |
| `app.js:267` | `.onerror` |
| `app.js:267` | `.onabort` |
| `app.js:287` | `.onsuccess` |
| `app.js:288` | `.oncomplete` |
| `app.js:289` | `.onerror` |
| `app.js:290` | `.onerror` |
| `app.js:290` | `.onabort` |
| `app.js:303` | `.oncomplete` |
| `app.js:304` | `.onerror` |
| `app.js:305` | `.onabort` |
| `app.js:312` | `.oncomplete` |
| `app.js:313` | `.onerror` |
| `app.js:314` | `.onabort` |
| `app.js:339` | `.onsuccess` |
| `app.js:351` | `.oncomplete` |
| `app.js:356` | `.onerror` |
| `app.js:357` | `.onabort` |
| `app.js:828` | `.onchange` |
| `app.js:829` | `.onclick` |
| `app.js:841` | `.onclick` |
| `app.js:855` | `.onclick` |
| `app.js:3744` | `.onerror` |
| `app.js:4382` | `.onload` |
| `app.js:4420` | `.onerror` |
| `app.js:4431` | `.onload` |
| `app.js:4432` | `.onerror` |
| `app.js:4756` | `.onfocus` |
| `app.js:4767` | `.oninput` |
| `app.js:4803` | `.onclick` |
| `app.js:4824` | `.onfocus` |
| `app.js:4835` | `.oninput` |
| `app.js:4873` | `.onclick` |
| `app.js:5151` | `.oninput` |
| `app.js:5152` | `.onchange` |
| `app.js:5158` | `.onclick` |
| `app.js:5326` | `.onclick` |
| `app.js:5349` | `.onclick` |
| `app.js:5573` | `.onclick` |
| `app.js:5601` | `.onclick` |
| `app.js:5758` | `.onclick` |
| `app.js:5789` | `.onclick` |
| `app.js:5879` | `.onclick` |
| `app.js:6219` | `.onclick` |
| `app.js:6223` | `.onclick` |
| `app.js:6225` | `.onclick` |
| `app.js:6241` | `.onclick` |
| `app.js:6253` | `.oninput` |
| `app.js:6258` | `.onchange` |
| `app.js:6267` | `.onclick` |
| `app.js:6271` | `.onclick` |
| `app.js:6273` | `.onclick` |
| `app.js:6276` | `.onclick` |
| `app.js:6283` | `.onclick` |
| `app.js:6451` | `.onclick` |
| `app.js:6486` | `.onclick` |
| `app.js:6494` | `.onclick` |
| `app.js:6498` | `.onclick` |
| `app.js:6517` | `.onclick` |
| `app.js:6524` | `.onclick` |
| `app.js:6692` | `.onchange` |
| `app.js:6699` | `.onclick` |
| `app.js:6710` | `.onclick` |
| `app.js:6719` | `.onclick` |
| `app.js:6728` | `.onclick` |
| `app.js:6729` | `.onchange` |
| `app.js:6743` | `.onchange` |
| `app.js:6758` | `.oninput` |
| `app.js:6759` | `.oninput` |
| `app.js:6760` | `.oninput` |
| `app.js:6761` | `.oninput` |
| `app.js:6762` | `.oninput` |
| `app.js:6763` | `.oninput` |
| `app.js:6764` | `.onchange` |
| `app.js:6769` | `.onchange` |
| `app.js:6773` | `.onchange` |
| `app.js:6774` | `.onclick` |
| `app.js:6792` | `.onclick` |
| `app.js:6793` | `.onclick` |
| `app.js:6794` | `.onclick` |
| `app.js:6801` | `.onclick` |
| `app.js:6802` | `.onclick` |
| `app.js:6818` | `.onclick` |
| `app.js:6819` | `.onclick` |
| `app.js:6820` | `.onclick` |
| `app.js:6821` | `.onclick` |
| `app.js:6822` | `.onclick` |
| `app.js:6826` | `.onchange` |
| `app.js:6830` | `.onclick` |
| `app.js:6841` | `.onclick` |
| `app.js:7167` | `.oninput` |
| `app.js:7387` | `.onclick` |
| `app.js:7388` | `.onclick` |
| `app.js:7491` | `.onclick` |
| `app.js:7492` | `.onclick` |
| `app.js:7991` | `.onclick` |
| `app.js:8082` | `.onclick` |
| `app.js:8087` | `.onclick` |
| `app.js:8095` | `.onchange` |
| `app.js:8100` | `.onclick` |
| `app.js:8105` | `.onclick` |
| `app.js:8125` | `.onload` |
| `app.js:8126` | `.onerror` |
| `app.js:8348` | `.oninput` |
| `app.js:8354` | `.onclick` |
| `app.js:8362` | `.onclick` |
| `app.js:8368` | `.onclick` |
| `app.js:8387` | `.onclick` |
| `app.js:8389` | `.onkeydown` |
| `app.js:8397` | `.onclick` |
| `app.js:8420` | `.onclick` |
| `app.js:8431` | `.onclick` |
| `app.js:8463` | `.onclick` |
| `app.js:8465` | `.onclick` |
| `app.js:8466` | `.onclick` |
| `app.js:8467` | `.onchange` |
| `app.js:8476` | `.onclick` |
| `app.js:8481` | `.onclick` |
| `app.js:8626` | `.onclick` |
| `app.js:8663` | `.onclick` |
| `app.js:9097` | `.onclick` |
| `app.js:9098` | `.onclick` |
| `app.js:9106` | `.onclick` |
| `app.js:9124` | `.onclick` |
| `app.js:9136` | `.onclick` |
| `app.js:9142` | `.onclick` |
| `app.js:9153` | `.onclick` |
| `app.js:9336` | `.onchange` |
| `app.js:9337` | `.oninput` |
| `app.js:9338` | `.onchange` |
| `app.js:9339` | `.oninput` |
| `app.js:9340` | `.oninput` |
| `app.js:9341` | `.oninput` |
| `app.js:9342` | `.onclick` |
| `app.js:13920` | `.onload` |
| `app.js:13979` | `.onclick` |
| `app.js:13980` | `.onchange` |
| `app.js:13985` | `.onload` |
| `app.js:14018` | `.onclick` |
| `app.js:14025` | `.onclick` |
| `app.js:14037` | `.onclick` |
| `app.js:14039` | `.onclick` |
| `app.js:14070` | `.onchange` |
| `app.js:14259` | `.onload` |
| `app.js:14336` | `.onclick` |
| `app.js:14339` | `.oninput` |
| `app.js:14341` | `.onclick` |
| `app.js:14484` | `.onclick` |
| `app.js:14485` | `.onclick` |
| `app.js:14487` | `.onclick` |
| `app.js:14511` | `.onclick` |
| `app.js:14677` | `.onclick` |
| `app.js:14681` | `.onclick` |
| `app.js:14683` | `.onclick` |
| `app.js:14685` | `.onclick` |
| `app.js:14690` | `.onclick` |
| `app.js:14703` | `.onchange` |
| `app.js:14726` | `.onclick` |
| `app.js:14754` | `.onclick` |
| `app.js:14825` | `.onclick` |
| `app.js:14852` | `.onclick` |
| `app.js:14881` | `.onclick` |
| `app.js:14917` | `.onclick` |
| `app.js:14951` | `.onclick` |
| `app.js:14991` | `.onclick` |
| `app.js:15022` | `.onchange` |
| `app.js:15029` | `.onclick` |
| `app.js:15055` | `.oninput` |
| `app.js:15056` | `.oninput` |
| `app.js:15057` | `.onchange` |
| `app.js:15058` | `.onchange` |
| `app.js:15108` | `.onchange` |
| `app.js:15122` | `.onchange` |
| `app.js:15137` | `.onclick` |
| `app.js:15160` | `.onclick` |
| `app.js:15175` | `.onclick` |
| `app.js:15180` | `.onclick` |
| `app.js:15196` | `.onclick` |
| `app.js:15219` | `.onclick` |
| `app.js:15222` | `.onclick` |
| `app.js:15228` | `.onclick` |
| `app.js:15233` | `.onclick` |
| `app.js:15287` | `.onclick` |
| `app.js:15297` | `.onclick` |
| `app.js:15299` | `.onclick` |
| `app.js:15304` | `.onclick` |
| `app.js:15305` | `.onchange` |
| `app.js:15438` | `.onclick` |
| `app.js:15443` | `.onclick` |
| `app.js:15713` | `.onsuccess` |
| `app.js:15714` | `.onerror` |
| `app.js:15715` | `.onblocked` |
| `app.js:15865` | `.onclick` |
| `app.js:15876` | `.onclick` |
| `app.js:15913` | `.onclick` |
| `app.js:16183` | `.onclick` |
| `app.js:16188` | `.onclick` |
| `app.js:16239` | `.onclick` |
| `app.js:16243` | `.onclick` |
| `app.js:16245` | `.onclick` |
| `app.js:16253` | `.oninput` |
| `app.js:16257` | `.onblur` |
| `app.js:16259` | `.oninput` |
| `app.js:16263` | `.oninput` |
| `app.js:16269` | `.oninput` |
| `app.js:16275` | `.onclick` |
| `app.js:16281` | `.onclick` |
| `app.js:16292` | `.onclick` |
| `app.js:16293` | `.onchange` |
| `app.js:16309` | `.onclick` |
| `app.js:16352` | `.onclick` |
| `app.js:16416` | `.onclick` |
| `app.js:16436` | `.onclick` |
| `app.js:16465` | `.onclick` |
| `app.js:16467` | `.onclick` |
| `app.js:16473` | `.onclick` |
| `app.js:16475` | `.onclick` |
| `app.js:16521` | `.onclick` |
| `app.js:16619` | `.onchange` |
| `app.js:16620` | `.onchange` |
| `app.js:16621` | `.onchange` |
| `app.js:16623` | `.onclick` |
| `app.js:16648` | `.onclick` |
| `app.js:16652` | `.onclick` |
| `app.js:16669` | `.onclick` |
| `app.js:16677` | `.oninput` |
| `app.js:16746` | `.onclick` |
| `app.js:16765` | `.onclick` |
| `app.js:16806` | `.onclick` |
| `app.js:16807` | `.onclick` |
| `app.js:16808` | `.onclick` |
| `app.js:16810` | `.onclick` |
| `app.js:16811` | `.onclick` |
| `app.js:16819` | `.onclick` |
| `app.js:16827` | `.onclick` |
| `app.js:16829` | `.onclick` |
| `app.js:16833` | `.onclick` |
| `app.js:16834` | `.onclick` |
| `app.js:16839` | `.onclick` |
| `app.js:16866` | `.onclick` |
| `app.js:16871` | `.onclick` |
| `app.js:16874` | `.onclick` |
| `app.js:16878` | `.onclick` |
| `app.js:16880` | `.onclick` |
| `app.js:16909` | `.onclick` |
| `app.js:16958` | `.onclick` |
| `app.js:16959` | `.onclick` |
| `app.js:16960` | `.onclick` |
| `app.js:16961` | `.onclick` |
| `app.js:16962` | `.onclick` |
| `app.js:16963` | `.onclick` |
| `app.js:16964` | `.onclick` |
| `app.js:16965` | `.onclick` |
| `app.js:16966` | `.onclick` |
| `app.js:16967` | `.onclick` |
| `app.js:16969` | `.onclick` |
| `app.js:17001` | `.oninput` |
| `app.js:17004` | `.onchange` |
| `app.js:17010` | `.onclick` |
| `app.js:17017` | `.onchange` |
| `app.js:17018` | `.onchange` |
| `app.js:17019` | `.onchange` |
| `app.js:17020` | `.onchange` |
| `app.js:17021` | `.onchange` |
| `app.js:17030` | `.onchange` |
| `app.js:17037` | `.onchange` |
| `app.js:17048` | `.onchange` |
| `app.js:17061` | `.onchange` |
| `app.js:17085` | `.oninput` |
| `app.js:17090` | `.oninput` |
| `app.js:17095` | `.oninput` |
| `app.js:17099` | `.onchange` |
| `app.js:17103` | `.onchange` |
| `app.js:17112` | `.onclick` |
| `app.js:17113` | `.onchange` |
| `app.js:17135` | `.onchange` |
| `app.js:17151` | `.onclick` |
| `app.js:17152` | `.onchange` |
| `app.js:17156` | `.onload` |
| `app.js:17286` | `.onclick` |
| `app.js:17290` | `.onchange` |
| `app.js:17538` | `.onchange` |
| `app.js:17546` | `.onchange` |
| `app.js:18698` | `.onmousedown` |
| `app.js:18944` | `.onclick` |
| `app.js:18945` | `.onchange` |
| `app.js:18960` | `.onclick` |
| `app.js:18978` | `.onclick` |
| `app.js:18987` | `.onchange` |
| `app.js:18997` | `.onchange` |
| `app.js:19012` | `.onfocus` |
| `app.js:19013` | `.oninput` |
| `app.js:19017` | `.onkeydown` |
| `app.js:19020` | `.onblur` |
| `app.js:19022` | `.onclick` |
| `app.js:19041` | `.oninput` |
| `app.js:19045` | `.oninput` |
| `app.js:19512` | `.onclick` |
| `app.js:19592` | `.oninput` |
| `app.js:19601` | `.onclick` |
| `app.js:19602` | `.onclick` |
| `app.js:19938` | `.onclick` |
| `app.js:19939` | `.ondragover` |
| `app.js:19940` | `.ondragleave` |
| `app.js:19941` | `.ondrop` |
| `app.js:19946` | `.onchange` |
| `app.js:19947` | `.onchange` |
| `app.js:19948` | `.oninput` |
| `app.js:19956` | `.onchange` |
| `app.js:19957` | `.onclick` |
| `app.js:19959` | `.onclick` |
| `app.js:19961` | `.onclick` |
| `app.js:19966` | `.onclick` |
| `app.js:20033` | `.onchange` |
| `app.js:20039` | `.onchange` |
| `app.js:20040` | `.onchange` |
| `app.js:20041` | `.oninput` |
| `app.js:20046` | `.onchange` |
| `app.js:20048` | `.onchange` |
| `app.js:20056` | `.onclick` |
| `app.js:20057` | `.onclick` |
| `app.js:20058` | `.onclick` |
| `app.js:20072` | `.onclick` |
| `app.js:20088` | `.onclick` |
| `app.js:20123` | `.onclick` |
| `app.js:20124` | `.onclick` |
| `app.js:20126` | `.onclick` |
| `app.js:20127` | `.onclick` |
| `app.js:20164` | `.onclick` |
| `app.js:20208` | `.oninput` |
| `app.js:20216` | `.onchange` |
| `app.js:20537` | `.onclick` |
| `app.js:20544` | `.onclick` |
| `app.js:20545` | `.onchange` |
| `app.js:20560` | `.onclick` |
| `app.js:20577` | `.onclick` |
| `app.js:20592` | `.onclick` |
| `app.js:20599` | `.onclick` |
| `app.js:20605` | `.onchange` |
| `app.js:20635` | `.onclick` |
| `app.js:20646` | `.onclick` |
| `app.js:20652` | `.onchange` |
| `app.js:20670` | `.onchange` |
| `app.js:20671` | `.onchange` |
| `app.js:20685` | `.onchange` |
| `app.js:20690` | `.onchange` |
| `app.js:20701` | `.onclick` |
| `app.js:20707` | `.onclick` |
| `app.js:20710` | `.onchange` |
| `app.js:20714` | `.oninput` |
| `app.js:20715` | `.onchange` |
| `app.js:20731` | `.oninput` |
| `app.js:20732` | `.onchange` |
| `app.js:20736` | `.onchange` |
| `app.js:20752` | `.onchange` |
| `app.js:20763` | `.onchange` |
| `app.js:20775` | `.oninput` |
| `app.js:20779` | `.onchange` |
| `app.js:20781` | `.onchange` |
| `app.js:20791` | `.oninput` |
| `app.js:20814` | `.onfocus` |
| `app.js:20818` | `.onblur` |
| `app.js:20824` | `.onkeydown` |
| `app.js:20856` | `.onchange` |
| `app.js:20879` | `.onchange` |
| `app.js:20899` | `.onchange` |
| `app.js:20916` | `.onchange` |
| `app.js:20924` | `.onchange` |
| `app.js:20932` | `.onchange` |
| `app.js:20940` | `.onchange` |
| `app.js:20959` | `.onclick` |
| `app.js:20972` | `.onclick` |
| `app.js:20978` | `.onclick` |
| `app.js:20991` | `.onclick` |
| `app.js:21056` | `.oninput` |
| `app.js:21057` | `.oninput` |
| `app.js:21058` | `.oninput` |
| `app.js:21059` | `.onclick` |
| `app.js:21920` | `.onclick` |
| `app.js:22135` | `.onclick` |
| `app.js:22136` | `.onkeydown` |
| `app.js:22241` | `.oninput` |
| `app.js:22242` | `.onchange` |
| `app.js:22251` | `.onchange` |
| `app.js:22252` | `.oninput` |
| `app.js:22253` | `.onchange` |
| `app.js:22254` | `.onclick` |
| `app.js:22262` | `.onclick` |
| `app.js:22269` | `.onclick` |
| `app.js:22278` | `.onclick` |
| `app.js:22287` | `.onclick` |
| `app.js:22346` | `.onclick` |
| `app.js:22353` | `.oninput` |
| `app.js:22362` | `.onchange` |
| `app.js:22363` | `.onchange` |
| `app.js:22662` | `.onclick` |
| `app.js:22668` | `.oninput` |
| `app.js:22669` | `.oninput` |
| `app.js:22670` | `.onchange` |
| `app.js:22677` | `.oninput` |
| `app.js:22682` | `.onclick` |
| `app.js:22683` | `.onchange` |
| `app.js:22696` | `.onclick` |
| `app.js:22712` | `.onclick` |
| `app.js:22717` | `.onchange` |
| `app.js:22722` | `.onchange` |
| `app.js:22727` | `.oninput` |
| `app.js:22751` | `.onchange` |
| `app.js:22759` | `.onclick` |
| `app.js:22803` | `.oninput` |
| `app.js:22804` | `.onchange` |
| `app.js:22805` | `.onclick` |
| `app.js:22817` | `.onclick` |
| `app.js:22874` | `.onchange` |
| `app.js:22891` | `.oninput` |
| `app.js:22896` | `.onclick` |
| `app.js:22913` | `.onclick` |
| `app.js:22960` | `.onchange` |
| `app.js:22970` | `.oninput` |
| `app.js:22971` | `.onchange` |
| `app.js:22972` | `.onclick` |
| `app.js:23004` | `.onclick` |
| `app.js:23025` | `.oninput` |
| `app.js:23026` | `.onclick` |
| `app.js:23044` | `.onclick` |
| `app.js:23056` | `.oninput` |
| `app.js:23057` | `.onchange` |
| `app.js:23062` | `.oninput` |
| `app.js:23066` | `.oninput` |
| `app.js:23070` | `.onchange` |
| `app.js:23075` | `.onchange` |
| `app.js:23080` | `.onclick` |
| `app.js:23085` | `.onchange` |
| `app.js:23091` | `.onchange` |
| `app.js:23097` | `.onclick` |
| `app.js:23129` | `.onclick` |
| `app.js:23130` | `.onkeydown` |
| `app.js:23137` | `.oninput` |
| `app.js:23144` | `.oninput` |
| `app.js:23152` | `.onclick` |
| `app.js:23162` | `.onchange` |
| `app.js:23168` | `.onchange` |
| `app.js:23172` | `.onchange` |
| `app.js:23181` | `.onchange` |
| `app.js:23185` | `.onchange` |
| `app.js:23193` | `.onchange` |
| `app.js:23194` | `.onclick` |
| `app.js:23383` | `.onchange` |
| `app.js:23395` | `.onchange` |
| `app.js:23408` | `.oninput` |
| `app.js:23411` | `.oninput` |
| `app.js:23417` | `.onchange` |
| `app.js:23418` | `.onchange` |
| `app.js:23419` | `.oninput` |
| `app.js:23423` | `.oninput` |
| `app.js:23427` | `.oninput` |
| `app.js:23432` | `.onchange` |
| `app.js:23439` | `.oninput` |
| `app.js:23446` | `.oninput` |
| `app.js:23462` | `.onchange` |
| `app.js:23465` | `.onclick` |
| `app.js:23611` | `.oninput` |
| `app.js:23628` | `.onchange` |
| `app.js:23629` | `.onchange` |
| `app.js:23630` | `.onchange` |
| `app.js:23637` | `.onchange` |
| `app.js:23656` | `.onchange` |
| `app.js:23663` | `.oninput` |
| `app.js:23664` | `.onchange` |
| `app.js:23665` | `.onclick` |
| `app.js:23676` | `.onclick` |
| `app.js:23682` | `.onchange` |
| `app.js:23683` | `.onchange` |
| `app.js:23688` | `.onchange` |
| `app.js:23702` | `.onclick` |
| `app.js:23734` | `.onload` |
| `app.js:23735` | `.onerror` |
| `app.js:23843` | `.onchange` |
| `app.js:23847` | `.onchange` |
| `app.js:23849` | `.onclick` |
| `app.js:23855` | `.onclick` |
| `app.js:24132` | `.onclick` |
| `app.js:24169` | `.oninput` |
| `app.js:24170` | `.oninput` |
| `app.js:24171` | `.onclick` |
| `app.js:24299` | `.oninput` |
| `app.js:24303` | `.oninput` |
| `app.js:24306` | `.oninput` |
| `app.js:24310` | `.onclick` |
| `app.js:24314` | `.onclick` |
| `app.js:24337` | `.oninput` |
| `app.js:24338` | `.onchange` |
| `app.js:24344` | `.oninput` |
| `app.js:24345` | `.oninput` |
| `app.js:24346` | `.oninput` |
| `app.js:24347` | `.onchange` |
| `app.js:24348` | `.onclick` |
| `app.js:24392` | `.onclick` |
| `app.js:24393` | `.onclick` |
| `app.js:24400` | `.onclick` |
| `app.js:24424` | `.onclick` |
| `app.js:24424` | `.onclick` |
| `app.js:24425` | `.onclick` |
| `app.js:24689` | `.oninput` |
| `app.js:24696` | `.oninput` |
| `app.js:24700` | `.oninput` |
| `app.js:24701` | `.oninput` |
| `app.js:24702` | `.oninput` |
| `app.js:24703` | `.oninput` |
| `app.js:24705` | `.onchange` |
| `app.js:24706` | `.onchange` |
| `app.js:24707` | `.onchange` |
| `app.js:24708` | `.oninput` |
| `app.js:24709` | `.oninput` |
| `app.js:24710` | `.onclick` |
| `app.js:24750` | `.onclick` |
| `app.js:24754` | `.onclick` |
| `app.js:24778` | `.onclick` |
| `app.js:24790` | `.onclick` |
| `app.js:24806` | `.onclick` |
| `app.js:24919` | `.onchange` |
| `app.js:24920` | `.onclick` |
| `app.js:24921` | `.onclose` |
| `app.js:24922` | `.onsubmit` |
| `app.js:25217` | `.onclick` |
| `app.js:25234` | `.onclick` |
| `app.js:25244` | `.onclick` |
| `app.js:25278` | `.onclick` |
| `app.js:25835` | `.onclick` |
| `app.js:25996` | `.onclick` |
| `app.js:26084` | `.onclick` |
| `app.js:26420` | `.onclick` |
| `app.js:26461` | `.onclick` |
| `app.js:26463` | `.onclick` |
| `app.js:26660` | `.onclick` |
| `app.js:26670` | `.onclick` |
| `app.js:26684` | `.onclick` |
| `app.js:26879` | `.onclick` |
| `app.js:26914` | `.onclick` |
| `app.js:26932` | `.onclick` |
| `app.js:26934` | `.oninput` |
| `app.js:26941` | `.onclick` |
| `app.js:26947` | `.onclick` |
| `app.js:26953` | `.onclick` |
| `app.js:26983` | `.onsuccess` |
| `app.js:26984` | `.onerror` |
| `app.js:26990` | `.onclick` |
| `app.js:27034` | `.onclick` |
| `app.js:27053` | `.onclick` |
| `app.js:27054` | `.onclick` |
| `app.js:27064` | `.onclick` |
| `app.js:27103` | `.onclick` |
| `app.js:27111` | `.onkeydown` |
| `app.js:27128` | `.onkeydown` |
| `app.js:27138` | `.onclick` |
| `app.js:27154` | `.onclick` |
| `app.js:27161` | `.onclick` |
| `app.js:27163` | `.onclick` |
| `app.js:27187` | `.onclick` |
| `app.js:27191` | `.onclick` |
| `app.js:27195` | `.onclick` |
| `app.js:27211` | `.onclick` |
| `app.js:27251` | `.onclick` |
| `app.js:27259` | `.onkeydown` |
| `app.js:27272` | `.onclick` |
| `app.js:27274` | `.onclick` |
| `app.js:27280` | `.onclick` |
| `app.js:27281` | `.onclick` |
| `app.js:27282` | `.onclick` |
| `app.js:27298` | `.onclick` |
| `app.js:27324` | `.onclick` |
| `app.js:27325` | `.onclick` |
| `app.js:27326` | `.onclick` |
| `app.js:27357` | `.onclick` |
| `app.js:27358` | `.onclick` |
| `app.js:27359` | `.onclick` |
| `app.js:27360` | `.onclick` |
| `app.js:27412` | `.onclick` |
| `app.js:27429` | `.onclick` |
| `app.js:27435` | `.onclick` |
| `app.js:27436` | `.onclick` |
| `app.js:27437` | `.onclick` |
| `app.js:27447` | `.onclick` |
| `app.js:27460` | `.onclick` |
| `app.js:27469` | `.onclick` |
| `app.js:27482` | `.onclick` |
| `app.js:27520` | `.onchange` |
| `app.js:27533` | `.onchange` |
| `app.js:27546` | `.onclick` |
| `app.js:27551` | `.onclick` |
| `app.js:27558` | `.onclick` |
| `app.js:27567` | `.onclick` |
| `app.js:27568` | `.onclick` |
| `app.js:27569` | `.onclick` |
| `app.js:27570` | `.onclick` |
| `app.js:27572` | `.oninput` |
| `app.js:27573` | `.onchange` |
| `app.js:27579` | `.onclick` |
| `app.js:27584` | `.onclick` |
| `app.js:27586` | `.onclick` |
| `app.js:27590` | `.onclick` |
| `app.js:27594` | `.onclick` |
| `app.js:27602` | `.onclick` |
| `app.js:27603` | `.onclick` |
| `app.js:27607` | `.onclick` |
| `app.js:27631` | `.onclick` |
| `app.js:27637` | `.onclick` |
| `app.js:29712` | `.onchange` |
| `app.js:29752` | `.onclick` |
| `app.js:29799` | `.oninput` |
| `app.js:29800` | `.onchange` |
| `app.js:29801` | `.onchange` |
| `app.js:29802` | `.onchange` |
| `app.js:29803` | `.onchange` |
| `app.js:29804` | `.oninput` |
| `app.js:29945` | `.onclick` |
| `app.js:29946` | `.onclick` |
| `app.js:29947` | `.onclick` |
| `app.js:30037` | `.oninput` |
| `app.js:30052` | `.oninput` |
| `app.js:30053` | `.onclick` |
| `app.js:30091` | `.onclick` |
| `app.js:30099` | `.onclick` |
| `app.js:30632` | `.onclick` |
| `app.js:30659` | `.onclick` |
| `app.js:30702` | `.onclick` |
| `app.js:30703` | `.onclick` |
| `app.js:30725` | `.onclick` |
| `app.js:30756` | `.onclick` |
| `app.js:30757` | `.onmouseenter` |
| `app.js:30758` | `.onmouseleave` |
| `app.js:30798` | `.onclick` |
| `app.js:30799` | `.onclick` |
| `app.js:30808` | `.onchange` |
| `app.js:30815` | `.onblur` |
| `app.js:30839` | `.onclick` |
| `app.js:30903` | `.onclick` |
| `app.js:31691` | `.onclick` |
| `app.js:31720` | `.onclick` |
| `app.js:31892` | `.onclick` |
| `app.js:31910` | `.onclick` |
| `app.js:31930` | `.onclick` |
| `app.js:31952` | `.onclick` |
| `app.js:31980` | `.onclick` |
| `app.js:32022` | `.onclick` |
| `app.js:43343` | `.onclick` |
| `app.js:43348` | `.onclick` |
| `app.js:43349` | `.onchange` |
| `app.js:48071` | `.onclick` |
| `app.js:48077` | `.onclick` |
| `app.js:48094` | `.onchange` |
| `app.js:48097` | `.onchange` |
| `app.js:48100` | `.onchange` |
| `app.js:48120` | `.oninput` |
| `app.js:48123` | `.onclick` |
| `app.js:49191` | `.onchange` |
| `app.js:49198` | `.onclick` |
| `app.js:49421` | `.onclick` |
| `app.js:49422` | `.onclick` |
| `app.js:49423` | `.onclick` |
| `app.js:51479` | `.onclick` |
| `app.js:51482` | `.onclick` |
| `app.js:51554` | `.onchange` |
| `app.js:51555` | `.onchange` |
| `app.js:51590` | `.onclick` |
| `app.js:51609` | `.onclick` |
| `app.js:51617` | `.onclick` |
| `app.js:51635` | `.onclick` |
| `app.js:51714` | `.onclick` |
| `app.js:51725` | `.onclick` |
| `app.js:51733` | `.onclick` |
| `app.js:51739` | `.onclick` |
| `app.js:51745` | `.onclick` |
| `app.js:51948` | `.onclick` |
| `app.js:51991` | `.onclick` |
| `app.js:51999` | `.onclick` |
| `app.js:52238` | `.onclick` |
| `app.js:52725` | `.onclick` |
| `app.js:52734` | `.onclick` |
| `app.js:52747` | `.onclick` |
| `app.js:52748` | `.onclick` |
| `app.js:52751` | `.onclick` |
| `app.js:52759` | `.onclick` |
| `app.js:52767` | `.onclick` |
| `app.js:52772` | `.onkeydown` |
| `app.js:52783` | `.onclick` |
| `app.js:53049` | `.onmouseenter` |
| `app.js:53053` | `.onmouseleave` |
| `app.js:53110` | `.onclick` |
| `app.js:53117` | `.onclick` |
| `app.js:53126` | `.onclick` |
| `app.js:56860` | `.onload` |
| `app.js:56868` | `.onerror` |
| `app.js:58222` | `.onclick` |
| `app.js:58224` | `.onsubmit` |
| `app.js:58275` | `.onclick` |
| `app.js:58276` | `.onclick` |
| `app.js:58277` | `.onsubmit` |
| `app.js:59506` | `.onclick` |
| `app.js:59507` | `.onclick` |
| `app.js:59514` | `.onclick` |
| `app.js:59515` | `.onchange` |
| `app.js:59518` | `.onclick` |
| `app.js:59520` | `.onclick` |
| `app.js:59520` | `.onclick` |
| `app.js:59535` | `.onclick` |
| `app.js:59535` | `.onclick` |
| `app.js:59546` | `.onclick` |
| `app.js:59563` | `.onchange` |
| `app.js:59564` | `.oninput` |
| `app.js:59565` | `.onchange` |
| `app.js:59567` | `.onclick` |
| `app.js:59568` | `.onchange` |
| `app.js:59574` | `.onclick` |
| `app.js:59588` | `.onclick` |
| `app.js:59596` | `.onclick` |
| `app.js:59832` | `.onload` |
| `app.js:59833` | `.onerror` |
| `app.js:59835` | `.onload` |
| `app.js:59840` | `.onerror` |
| `app.js:60336` | `.onload` |
| `app.js:60337` | `.onerror` |
| `app.js:60743` | `.onchange` |
| `app.js:60748` | `.oninput` |
| `app.js:60754` | `.oninput` |
| `app.js:60922` | `.onload` |
| `app.js:60923` | `.onerror` |
| `app.js:60985` | `.onload` |
| `app.js:60986` | `.onerror` |
| `app.js:61082` | `.onended` |
| `app.js:61088` | `.onerror` |
| `app.js:61138` | `.onended` |
| `app.js:61139` | `.onerror` |
| `app.js:61160` | `.onended` |
| `app.js:61538` | `.onclick` |
| `app.js:61754` | `.onfocus` |
| `app.js:61769` | `.onfocus` |
| `app.js:61779` | `.onfocus` |
| `app.js:61790` | `.onchange` |
| `app.js:61804` | `.onchange` |
| `app.js:62026` | `.onclick` |
| `app.js:62049` | `.onclick` |
| `app.js:62057` | `.onclick` |
| `app.js:62105` | `.onclick` |
| `app.js:62111` | `.onclick` |
| `app.js:62117` | `.onclick` |
| `app.js:62124` | `.onchange` |
| `app.js:62134` | `.onchange` |
| `app.js:62141` | `.onchange` |
| `app.js:62148` | `.onchange` |
| `app.js:62197` | `.onclick` |
| `app.js:62295` | `.onclick` |
| `app.js:62896` | `.onclick` |
| `app.js:62907` | `.onclick` |
| `app.js:63222` | `.onclick` |
| `app.js:63484` | `.oninput` |
| `app.js:63485` | `.onclick` |
| `app.js:63653` | `.onclick` |
| `app.js:63883` | `.onchange` |
| `app.js:63884` | `.oninput` |
| `app.js:63899` | `.oninput` |
| `app.js:63909` | `.onchange` |
| `app.js:64639` | `.onclick` |
| `app.js:64640` | `.onchange` |
| `app.js:64645` | `.onclick` |
| `app.js:64664` | `.onclick` |
| `app.js:64665` | `.onchange` |
| `app.js:64683` | `.onclick` |
| `app.js:64684` | `.onchange` |
| `app.js:64708` | `.oninput` |
| `app.js:64711` | `.oninput` |
| `app.js:64724` | `.onchange` |
| `app.js:64735` | `.onchange` |
| `app.js:64753` | `.oninput` |
| `app.js:64765` | `.oninput` |
| `app.js:64776` | `.onchange` |
| `app.js:64780` | `.onchange` |
| `app.js:64784` | `.onchange` |
| `app.js:64785` | `.onchange` |
| `app.js:64786` | `.onchange` |
| `app.js:64787` | `.onchange` |
| `app.js:64794` | `.onchange` |
| `app.js:64801` | `.onchange` |
| `app.js:64805` | `.oninput` |
| `app.js:64809` | `.oninput` |
| `app.js:64822` | `.onchange` |
| `app.js:64833` | `.onclick` |
| `app.js:64845` | `.onclick` |
| `app.js:64849` | `.onclick` |
| `app.js:64857` | `.onchange` |
| `app.js:64861` | `.onchange` |
| `app.js:64866` | `.oninput` |
| `app.js:64875` | `.oninput` |
| `app.js:64885` | `.oninput` |
| `app.js:64889` | `.onchange` |
| `app.js:64895` | `.onchange` |
| `app.js:64899` | `.oninput` |
| `app.js:64909` | `.onchange` |
| `app.js:64913` | `.oninput` |
| `app.js:64922` | `.onchange` |
| `app.js:64926` | `.onchange` |
| `app.js:64930` | `.onchange` |
| `app.js:64934` | `.onchange` |
| `app.js:64938` | `.onchange` |
| `app.js:64942` | `.onchange` |
| `app.js:64946` | `.onchange` |
| `app.js:64950` | `.onchange` |
| `app.js:64954` | `.onchange` |
| `app.js:64970` | `.onchange` |
| `app.js:64974` | `.onchange` |
| `app.js:64978` | `.onchange` |
| `app.js:64982` | `.onchange` |
| `app.js:64986` | `.onchange` |
| `app.js:64990` | `.onchange` |
| `app.js:64994` | `.onchange` |
| `app.js:65001` | `.onchange` |
| `app.js:65005` | `.onchange` |
| `app.js:65014` | `.onclick` |
| `app.js:65026` | `.onchange` |
| `app.js:65030` | `.onchange` |
| `app.js:65037` | `.onchange` |
| `app.js:65041` | `.onchange` |
| `app.js:65045` | `.onchange` |
| `app.js:65049` | `.oninput` |
| `app.js:65055` | `.oninput` |
| `app.js:65062` | `.onchange` |
| `app.js:65082` | `.onclick` |
| `app.js:65101` | `.onclick` |
| `app.js:65105` | `.onclick` |
| `app.js:65109` | `.onclick` |
| `app.js:65130` | `.onclick` |
| `app.js:65153` | `.onclick` |
| `app.js:65178` | `.onclick` |
| `app.js:65191` | `.onclick` |
| `app.js:65195` | `.onchange` |
| `app.js:65203` | `.onchange` |
| `app.js:65207` | `.onchange` |
| `app.js:65211` | `.onchange` |
| `app.js:65227` | `.onchange` |
| `app.js:65236` | `.onchange` |
| `app.js:65244` | `.oninput` |
| `app.js:65249` | `.oninput` |
| `app.js:65255` | `.onchange` |
| `app.js:65267` | `.onchange` |
| `app.js:65282` | `.oninput` |
| `app.js:65286` | `.onclick` |
| `app.js:65290` | `.onchange` |
| `app.js:65300` | `.onclick` |
| `app.js:65306` | `.onclick` |
| `app.js:65311` | `.onclick` |
| `app.js:65370` | `.onclick` |
| `app.js:65434` | `.onclick` |
| `app.js:65435` | `.onclick` |
| `app.js:65439` | `.onclick` |
| `app.js:65452` | `.onclick` |
| `app.js:65457` | `.onclick` |
| `app.js:65466` | `.onclick` |
| `app.js:65467` | `.onclick` |
| `app.js:65470` | `.onclick` |
| `app.js:65471` | `.onclick` |
| `app.js:65783` | `.onclick` |
| `app.js:65792` | `.onclick` |
| `app.js:65801` | `.onclick` |
| `app.js:65810` | `.onclick` |
| `app.js:65811` | `.onkeydown` |
| `app.js:65845` | `.onchange` |
| `app.js:65848` | `.onclick` |
| `app.js:65850` | `.onchange` |
| `app.js:65862` | `.onclick` |
| `app.js:65875` | `.onclick` |
| `app.js:65887` | `.onclick` |
| `app.js:65900` | `.onclick` |
| `app.js:65913` | `.onclick` |
| `app.js:65927` | `.onclick` |
| `app.js:65943` | `.onclick` |
| `app.js:66167` | `.onchange` |
| `app.js:66171` | `.onchange` |
| `app.js:66172` | `.onchange` |
| `app.js:66176` | `.oninput` |
| `app.js:66179` | `.oninput` |
| `app.js:66182` | `.oninput` |
| `app.js:66183` | `.oninput` |
| `app.js:66184` | `.onclick` |
| `app.js:66190` | `.onclick` |
| `app.js:66191` | `.onchange` |
| `app.js:66228` | `.onclick` |
| `app.js:66228` | `.onchange` |
| `app.js:66230` | `.onchange` |
| `app.js:66236` | `.onchange` |
| `app.js:66236` | `.onchange` |
| `app.js:66237` | `.onclick` |
| `app.js:66342` | `.onchange` |
| `app.js:66347` | `.onclick` |
| `app.js:66366` | `.onclick` |
| `app.js:66396` | `.onclick` |
| `app.js:66401` | `.onclick` |
| `app.js:66405` | `.onclick` |
| `app.js:66475` | `.onsubmit` |
| `app.js:66511` | `.onclick` |
| `app.js:66512` | `.onclick` |
| `app.js:66521` | `.onclick` |
| `app.js:66540` | `.onclick` |
| `app.js:66559` | `.onclick` |
| `app.js:66658` | `.onclick` |
| `app.js:66659` | `.onclick` |
| `app.js:66661` | `.onclick` |
| `app.js:66691` | `.onclick` |
| `app.js:66697` | `.onclick` |
| `app.js:66723` | `.onclick` |
| `app.js:66736` | `.onclick` |
| `app.js:66739` | `.onclick` |
| `app.js:66760` | `.onclick` |
| `app.js:66783` | `.onclick` |
| `app.js:66790` | `.onclick` |
| `app.js:66794` | `.onclick` |
| `app.js:66806` | `.onclick` |
| `app.js:66857` | `.onclick` |
| `app.js:66860` | `.onchange` |
| `app.js:67102` | `.onclick` |
| `app.js:67146` | `.onclick` |
| `app.js:67152` | `.onclick` |
| `app.js:67162` | `.onclick` |
| `app.js:67165` | `.onerror` |
| `app.js:68164` | `.onclick` |
| `app.js:68178` | `.onclick` |
| `app.js:68182` | `.onclick` |
| `app.js:68190` | `.onchange` |
| `app.js:68451` | `.onload` |
| `app.js:68452` | `.onerror` |
| `app.js:68483` | `.onclick` |
| `app.js:68484` | `.onclick` |
| `app.js:68489` | `.onclick` |
| `app.js:68508` | `.ondataavailable` |
| `app.js:68509` | `.onerror` |
| `app.js:68510` | `.onstop` |
| `app.js:68545` | `.onchange` |
| `app.js:68559` | `.onchange` |
| `app.js:68575` | `.onclick` |
| `app.js:68577` | `.onclick` |
| `app.js:68617` | `.onclick` |
| `app.js:68618` | `.onclick` |
| `app.js:68633` | `.onclick` |

## Custom events across modules

`app.js` creates no `CustomEvent` instance; five direct `dispatchEvent` sites send Browser `Event`/`MouseEvent` (`app.js:6912`, `13791`, `20852`, `59538`, `62079`). The existing VH frontend publishes `vh-author-saved` (`virtual_humans/frontend/vh-workspace.js:854`, `1003`) and removes temporary dialog listeners (`:1072`, `:1086`). Keep that event as a VH2 integration contract.
