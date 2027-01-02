(function () {
    'use strict';

    // TinyBrain 3 is an English-only CPU intent/slot classifier (two-head
    // BERT checkpoint, INT8 weights). It is NOT a generative model and it
    // never writes state. This adapter only turns its labels/spans into a
    // candidate for the existing world_micro_frame task, whose allowlist and
    // evidence validator, and the turn controller's trusted-move gates,
    // remain authoritative. Any doubt abstains: the regular deterministic
    // pipeline then runs unchanged.
    //
    // The model itself is deliberately not distributed with this build: the
    // pinned SHA-256 below is verified only against the local test artifact,
    // and no upstream LICENSE.txt was present locally to clear redistribution.
    // classifyWorld therefore abstains until a verified provider bundle sets
    // window.HordeTinyBrain3Provider.classify(mode, text).
    const MODEL_ID = 'tinybrain3-mini6';
    const EXPECTED_SHA256 = 'd9141e4289083aed5bb58cb1bde3d4cbe21430f1fdd24520700c8fb99aaa1d10';
    const ENGINE_SHA256 = '6b3c0fd3b7e0555b682ef08c7a6c1dfb57bc1d5ba08a5b96d54caa2ccdb706eb';
    const CUTOFF = 0.88;

    const WORLD_LABELS = Object.freeze([
        'travel', 'look', 'inspect', 'wait', 'take', 'place', 'open', 'close',
        'lock', 'unlock', 'ask', 'invite', 'offer', 'recall', 'wear', 'remove',
        'sequence', 'clarify'
    ]);

    function normalizeText(value) {
        return String(value || '').toLowerCase().normalize('NFD')
            .replace(/\p{Mn}/gu, '').replace(/\s+/g, ' ').trim();
    }

    // Conservative mirror of the engine tokenizer's language gate: anything
    // with a non-ASCII letter (German umlauts, ß, ...) abstains before the
    // model is consulted. Abstention is always safe; a wrong label is not.
    function needsAbstention(text) {
        const raw = String(text || '');
        if (!raw.trim() || raw.length > 512) return true;
        return [...raw].some(char => char.codePointAt(0) > 127 && /\p{L}/u.test(char));
    }

    function firstSpan(spans, role) {
        const chunks = Array.isArray(spans?.[role]) ? spans[role] : [];
        return String(chunks[0] || '').trim();
    }

    // Grounding: a free-text place span only becomes a destinationId when it
    // exactly matches an authored location name from the envelope. No fuzzy
    // matching here -- trustedWorldMicroMove re-resolves the route anyway.
    function resolvePlace(spans, envelope) {
        const wanted = normalizeText(firstSpan(spans, 'place'));
        if (!wanted) return '';
        for (const location of Array.isArray(envelope.locations) ? envelope.locations : []) {
            if (normalizeText(location.name) === wanted) return String(location.id || '');
        }
        return '';
    }

    function evidenceFor(result, envelope) {
        const rawText = String(envelope.text || '');
        for (const span of [firstSpan(result.spans, 'place'), firstSpan(result.spans, 'item'),
            firstSpan(result.spans, 'person'), firstSpan(result.spans, 'surface')]) {
            if (span && rawText.toLowerCase().includes(span.toLowerCase())) return span.slice(0, 220);
        }
        return rawText.slice(0, 220);
    }

    // Returns a world_micro_frame-shaped candidate, or null to abstain.
    function mapWorldResult(result, envelope) {
        if (!result || typeof result !== 'object') return null;
        const label = String(result.label || '');
        const score = Number(result.score);
        if (label === 'none' || label === 'clarify' || !Number.isFinite(score) || score < CUTOFF) return null;
        if (!WORLD_LABELS.includes(label)) return null;
        // Multi-step lines stay with the resolved-intent/scene-controls
        // multi-step path; the classifier's own clause splitting must not
        // become a second intent pipeline.
        if (label === 'sequence') return null;
        const base = {
            actorId: 'player', intent: 'other', destinationId: '', targetId: '',
            phase: 'intended', outfitOperation: 'none', outfitText: '',
            durationMinutes: 0, evidence: evidenceFor(result, envelope),
            confidence: Math.max(0, Math.min(1, score))
        };
        switch (label) {
            case 'travel': {
                const destinationId = resolvePlace(result.spans, envelope);
                const destination = (Array.isArray(envelope.locations) ? envelope.locations : [])
                    .find(location => String(location.id || '') === destinationId);
                if (!destinationId || !destination) return { ...base, intent: 'other', confidence: 0 };
                // Only an exactly grounded destination is proposed as a
                // completed move; the controller still requires a real route
                // and re-resolves the evidence target before acting.
                return { ...base, intent: 'move', destinationId, phase: 'completed' };
            }
            case 'look': return { ...base, intent: 'look' };
            case 'inspect': return { ...base, intent: 'inspect' };
            case 'wait': return { ...base, intent: 'wait' };
            case 'wear': {
                const item = firstSpan(result.spans, 'item');
                return { ...base, intent: 'outfit', outfitText:
                    item && String(envelope.text || '').toLowerCase().includes(item.toLowerCase()) ? item : '' };
            }
            case 'ask': case 'invite': case 'offer': return { ...base, intent: 'speak' };
            case 'take': case 'place': case 'open': case 'close': case 'lock':
            case 'unlock': case 'remove': return { ...base, intent: 'interact' };
            default: return null; // recall and any future label: abstain.
        }
    }

    async function classifyWorld(envelope, signal) {
        const text = String(envelope?.text || '');
        if (signal?.aborted) throw new Error('TinyBrain 3 request aborted.');
        if (needsAbstention(text)) return { abstained: true, reason: 'unsupported-language' };
        const provider = window.HordeTinyBrain3Provider;
        if (!provider || typeof provider.classify !== 'function') {
            return { abstained: true, reason: 'model-not-installed' };
        }
        const result = await provider.classify('world', text);
        if (signal?.aborted) throw new Error('TinyBrain 3 request aborted.');
        const candidate = mapWorldResult(result, envelope);
        return candidate
            ? { abstained: false, candidate }
            : { abstained: true, reason: result?.reason || 'below-cutoff-or-unsupported' };
    }

    // Translate a classifier proposal into the local resolved_intent_v1
    // contract. This binds names to live references; it never executes an
    // action. The controller runs its normal validation and transaction.
    function bindAction(result, input, references) {
        const text = String(input || '').trim();
        if (needsAbstention(text) || !/^I\s+/i.test(text)
            || /[?"“”;:\n]|\b(?:not|never|don't|if|unless|or|instead|maybe|perhaps|would|could|should|want|plan|try|ask|tell|say|remember|pretend|tomorrow)\b/i.test(text)) return null;
        const parts = result?.label === 'sequence' ? result.steps : [result];
        if (!Array.isArray(parts) || !parts.length || parts.length > 3
            || result.score < CUTOFF || result.score > 1) return null;
        const clauses = parts.length === 1 ? [text]
            : text.split(/\s+\b(?:and|then)\b\s+/i).map(value => value.trim());
        if (clauses.length !== parts.length) return null;
        const verbs = {
            travel: /^(?:i\s+)?(?:go|walk|head|step|enter|travel|move|run|climb)\b/i,
            look: /^(?:i\s+)?(?:look|scan|survey)\b/i,
            inspect: /^(?:i\s+)?(?:inspect|examine|read|check)\b/i,
            wait: /^(?:i\s+)?wait\b/i,
            take: /^(?:i\s+)?(?:take|pick up|grab|collect)\b/i,
            place: /^(?:i\s+)?(?:put|place|set)\b/i,
            open: /^(?:i\s+)?open\b/i,
            close: /^(?:i\s+)?close\b/i,
            lock: /^(?:i\s+)?lock\b/i,
            unlock: /^(?:i\s+)?unlock\b/i,
            wear: /^(?:i\s+)?(?:wear|put on)\b/i,
            remove: /^(?:i\s+)?(?:remove|take off)\b/i
        };
        const key = value => normalizeText(value).replace(/^(?:the|a|an|my) /, '');
        const named = (rows, value) => {
            const wanted = key(value);
            if (!wanted) return null;
            const matches = (rows || []).filter(row => [row?.name, row?.id,
                ...(Array.isArray(row?.aliases) ? row.aliases : [])].some(name => key(name) === wanted));
            const distinct = [...new Map(matches.map(row => [row.id || row.name, row])).values()];
            return distinct.length === 1 ? distinct[0] : null;
        };
        const mentioned = (clause, value) => {
            const wanted = key(value);
            return !!wanted && (` ${key(clause)} `).includes(` ${wanted} `);
        };
        const steps = [];
        const source = String(input || '');
        let cursor = 0;
        let locationId = references?.currentLocation?.id;
        const held = new Set((references?.playerInventory || []).map(item => item?.id || item?.name || item));
        let lastTakenItemId = '';
        for (const [index, part] of parts.entries()) {
            if (!part || !Number.isFinite(part.score) || part.score < CUTOFF || part.score > 1
                || !part.spans || !['travel', 'look', 'inspect', 'wait', 'take', 'place',
                    'open', 'close', 'lock', 'unlock', 'wear', 'remove'].includes(part.label)) return null;
            const clause = clauses[index];
            if (!clause || !verbs[part.label].test(clause)
                || /[?"“”;:\n]|\b(?:not|never|if|unless|or|instead|maybe|would|could|should|want|plan|try|ask|tell|say)\b/i.test(clause)) return null;
            const modeled = normalizeText(part.text || clause).replace(/^i\s+/, '').replace(/[.!]$/, '');
            const spoken = normalizeText(clause).replace(/^i\s+/, '').replace(/[.!]$/, '');
            if (!modeled || !spoken || (modeled !== spoken
                && !(part.pronoun && part.label === 'place' && lastTakenItemId))) return null;
            const at = source.toLowerCase().indexOf(clause.toLowerCase(), cursor);
            if (at < 0) return null;
            const quote = source.slice(at, at + clause.length);
            cursor = at + clause.length;
            const span = role => String(part.spans[role]?.[0] || '').trim();
            for (const role of ['place', 'item', 'surface', 'person', 'time'])
                if (part.spans[role]?.some(value => !mentioned(quote, value)
                    && !(role === 'item' && part.pronoun && part.label === 'place'
                        && lastTakenItemId && /\bit\b/i.test(quote)))) return null;
            if (part.spans.person?.length || part.spans.link?.length) return null;
            const step = { source_quote: quote, actor_id: 'player' };
            if (part.label === 'travel') {
                const place = named((references?.locations || []).filter(row =>
                    (references?.currentLocation?.exits || []).some(exit => exit.targetId === row.id)), span('place'));
                const routes = (references?.currentLocation?.exits || []).filter(exit => exit.targetId === place?.id);
                if (!place || routes.length !== 1 || routes[0].fare || routes[0].costText
                    || routes[0].mode === 'swim' || place.id === locationId) return null;
                Object.assign(step, { kind: 'travel', destination_id: place.id, exit_index: routes[0].exitIndex });
                locationId = place.id;
            } else if (part.label === 'look' || part.label === 'inspect') {
                const item = span('item');
                const target = item && named([...(references?.currentLocation?.items || []),
                    ...(references?.playerInventory || [])], item);
                if (item && !target?.id) return null;
                Object.assign(step, { kind: 'observation', ...(target ? { target_id: target.id } : {}) });
            } else if (part.label === 'wait') {
                const duration = /^(\d+|one|two|five|ten|fifteen|thirty)\s+(minutes?|hours?)$/i.exec(span('time'));
                if (!duration) return null;
                const count = Number(duration[1]) || ({ one: 1, two: 2, five: 5, ten: 10, fifteen: 15, thirty: 30 })[duration[1].toLowerCase()];
                const minutes = count * (/^hour/i.test(duration[2]) ? 60 : 1);
                if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return null;
                Object.assign(step, { kind: 'wait', minutes });
            } else if (part.label === 'take' || part.label === 'place') {
                const item = named(references?.items, span('item'));
                if (!item?.id) return null;
                if (part.label === 'take') {
                    if (item.locationId !== locationId || item.ownerId || item.containerId
                        || !references?.visibleEntityIds?.includes(item.id)) return null;
                    Object.assign(step, { kind: 'transfer', operation: 'take', item_id: item.id });
                    held.add(item.id);
                    lastTakenItemId = item.id;
                } else {
                    const surface = named(references?.anchors, span('surface'));
                    if (!held.has(item.id) || !surface?.id
                        || part.pronoun && (item.id !== lastTakenItemId || !/\bit\b/i.test(quote))
                        || !references?.visibleEntityIds?.includes(surface.id)
                        || !/\b(?:on|onto)\b/i.test(quote)) return null;
                    Object.assign(step, { kind: 'transfer', operation: 'drop', item_id: item.id,
                        anchor_id: surface.id, relation: 'on' });
                    held.delete(item.id);
                }
            } else if (['open', 'close', 'lock', 'unlock'].includes(part.label)) {
                const target = named(references?.interactables, span('item'));
                const to = { open: 'open', close: 'closed', lock: 'locked', unlock: 'open' }[part.label];
                const door = !target && named((references?.currentLocation?.exits || [])
                    .filter(exit => exit.doorId).map(exit => ({ ...exit,
                        id: exit.doorId, name: exit.label })), span('item') || span('place'));
                if (target && references?.visibleEntityIds?.includes(target.id)
                    && (target.transitions || []).some(transition => transition.to === to))
                    Object.assign(step, { kind: 'interaction', operation: part.label,
                        target_id: target.id, to_state: to });
                else if (door && !door.fare && !door.costText)
                    Object.assign(step, { kind: 'interaction', operation: part.label,
                        target_id: door.id, to_state: to });
                else return null;
            } else {
                // Appearance text alone cannot safely update equipment or a
                // multi-garment outfit. Keep these cases with the normal binder.
                return null;
            }
            steps.push(step);
        }
        if (source.slice(cursor).trim() && !/^[.!\s]*$/.test(source.slice(cursor))) return null;
        if (parts.length > 1 && !/\b(?:and|then)\b/i.test(source)) return null;
        return { protocol: 'resolved_intent_v1', steps };
    }

    async function classifyAction(input, references) {
        if (!window.HordeLabsTinyBrain3Provider?.isVerified?.() || needsAbstention(input)) return null;
        const result = await window.HordeTinyBrain3Provider.classify('world', input);
        const intent = bindAction(result, input, references);
        const parts = result?.label === 'sequence' ? result.steps : [result];
        const automatic = !!intent && Number(result.score) >= 0.99
            && parts.length === intent.steps.length && parts.every((part, index) => {
                const quote = normalizeText(intent.steps[index].source_quote).replace(/[.!]$/, '');
                const item = normalizeText(part.spans?.item?.[0]);
                const place = normalizeText(part.spans?.place?.[0]);
                const options = {
                    travel: [`i go to ${place}`, `i go to the ${place}`,
                        `i walk to ${place}`, `i walk to the ${place}`,
                        `i enter ${place}`, `i enter the ${place}`],
                    take: [`i take ${item}`, `i take the ${item}`, `i pick up ${item}`,
                        `i pick up the ${item}`],
                    open: [`i open ${item}`, `i open the ${item}`],
                    close: [`i close ${item}`, `i close the ${item}`],
                    lock: [`i lock ${item}`, `i lock the ${item}`],
                    unlock: [`i unlock ${item}`, `i unlock the ${item}`],
                    look: ['i look around'],
                    inspect: [`i inspect ${item}`, `i inspect the ${item}`]
                }[part.label] || [];
                return options.includes(quote);
            });
        return { intent, result, automatic };
    }

    window.HordeLabsTinyBrain3 = Object.freeze({
        MODEL_ID, EXPECTED_SHA256, ENGINE_SHA256, CUTOFF, WORLD_LABELS,
        needsAbstention, mapWorldResult, classifyWorld, bindAction, classifyAction
    });
})();
