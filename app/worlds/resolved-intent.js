/* Minimal, model-neutral interpretation contract for World turns.
 * It carries ordered source spans and references only; it has no state-write
 * authority. Execution remains owned by the existing linked action engine. */
(function (root) {
'use strict';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const kinds = ['travel', 'interaction', 'transfer', 'speech', 'question', 'observation',
    'wait', 'gesture', 'appearance', 'activity', 'other', 'context'];
const operations = ['move', 'take', 'drop', 'give', 'consume', 'open', 'close', 'lock',
    'unlock', 'use', 'interact', 'approach', 'speak', 'ask', 'observe', 'wait', 'gesture', 'other'];
const fieldsByKind = {
    travel: ['actor_id', 'destination_id', 'exit_index'],
    interaction: ['actor_id', 'target_id', 'target_ids', 'operation', 'to_state'],
    transfer: ['actor_id', 'item_id', 'operation', 'recipient_id', 'container_id',
        'anchor_id', 'from_anchor_id', 'relation', 'quantity'],
    speech: ['actor_id', 'target_ids', 'recipient_id', 'utterance', 'social_purpose'],
    question: ['actor_id', 'target_ids', 'recipient_id', 'utterance', 'social_purpose'],
    observation: ['actor_id', 'target_id', 'target_ids'],
    wait: ['actor_id', 'minutes', 'target_ids'], gesture: ['actor_id', 'target_ids'],
    appearance: ['actor_id', 'outfit'], activity: ['actor_id', 'activity'],
    other: ['actor_id'], context: []
};
const id = value => typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,119}$/.test(value);
const referenceKey = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim();
// Resolve a name only when the authored reference set has one canonical ID.
// A compound place name may be addressed by its final word (shed for
// toolshed); this never creates a place or authorizes a movement.
function uniqueReference(value, entries, suffix = false) {
    const key = referenceKey(value);
    if (!key) return { id: null };
    const finalWord = suffix ? key.split(/[^\p{L}\p{N}]+/u).filter(Boolean).at(-1) : '';
    const finalForms = finalWord && finalWord !== key
        ? [finalWord, ...(finalWord.endsWith('s') && finalWord.length > 4
            ? [finalWord.slice(0, -1)] : [])] : [];
    const matching = entries.filter(entry => [entry.id, entry.name,
        ...(Array.isArray(entry.aliases) ? entry.aliases : [])].some(label => {
        const name = referenceKey(label);
        return name === key || suffix && name.endsWith(key)
            && name.length > key.length && !/[\p{L}\p{N}]/u.test(name[name.length - key.length - 1])
            || finalForms.some(form => name === form || name.endsWith(form)
                && name.length > form.length
                && !/[\p{L}\p{N}]/u.test(name[name.length - form.length - 1]));
    }));
    const ids = [...new Set(matching.map(entry => entry.id).filter(id))];
    return { id: ids.length === 1 ? ids[0] : null, ambiguous: ids.length > 1 };
}
// A failed model partition can be reconstructed for an unambiguous, purely
// conversational utterance. The complete original text stays the source span.
function recoverDialogue(input, references = []) {
    const source = String(input || '').trim();
    if (!source) return null;
    const quotations = [...source.matchAll(/[„“"]([^„“”"]{1,4000})[“”"]|«([^»]{1,4000})»/gu)];
    if (quotations.length > 1) return null;
    const quoted = quotations[0]?.[1] || quotations[0]?.[2] || '';
    const outside = quoted ? source.replace(quotations[0][0], ' ') : source;
    if (/\b(?:gehe|laufe|betrete|renne|nehme|öffne|schließe|drehe|ziehe|schiebe|schaue|beobachte|untersuche|move|walk|enter|take|open|close|inspect|look)\b/iu.test(outside))
        return null;
    const address = /\b(?:frage|frag|begrüße|sage|spreche|rufe|ask|greet|tell|say\s+to)\b/iu.test(outside);
    if (!address && !quoted) return null;
    const npcs = references.filter(entry => entry?.type === 'npc' && id(entry.id)
        && typeof entry.name === 'string' && entry.name.trim());
    const names = new Map();
    for (const npc of npcs) for (const label of [npc.name,
        npc.name.trim().split(/\s+/u)[0], ...(npc.aliases || [])]) {
        const key = referenceKey(label);
        if (key) names.set(key, new Set([...(names.get(key) || []), npc.id]));
    }
    const addressText = address ? outside.replace(/^.*?\b(?:frage|frag|begrüße|sage|spreche|rufe|ask|greet|tell|say\s+to)\b/iu, '')
        : quoted.replace(/^(?:hallo|hello|hey)\s+/iu, '').split(/[,:!?]/u, 1)[0];
    const targets = [];
    for (const [label, ids] of [...names].sort((a, b) => b[0].length - a[0].length)) {
        if (ids.size !== 1) continue;
        const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(addressText))
            targets.push([...ids][0]);
    }
    const unique = [...new Set(targets)];
    if (!unique.length || unique.length > 8) return null;
    const utterance = quoted || source;
    return { protocol: 'resolved_intent_v1', steps: [{ source_quote: source,
        kind: /\?|\b(?:frage|frag|ask)\b/iu.test(source) ? 'question' : 'speech',
        target_ids: unique, utterance, social_purpose: 'conversation' }] };
}
// Match typography/whitespace only; never translate or paraphrase source text.
// The result always uses the player's original spelling and Unicode characters.
function sourceSpan(input, quote, cursor = 0) {
    if (typeof quote !== 'string' || !quote.trim()) return null;
    const exact = input.indexOf(quote, cursor);
    if (exact >= 0) return { start: exact, end: exact + quote.length };
    const fold = text => {
        let value = ''; const starts = [], ends = [];
        for (const match of text.matchAll(/[^\r\n]\p{M}*|[\r\n]/gu)) {
            const part = match[0].normalize('NFC').replace(/[“”„«»]/gu, '"')
                .replace(/[‘’]/gu, "'").replace(/\s/gu, ' ');
            if (part === ' ' && value.endsWith(' ')) { ends[ends.length - 1] = match.index + match[0].length; continue; }
            for (const char of part) {
                value += char;
                for (let unit = 0; unit < char.length; unit++) {
                    starts.push(match.index); ends.push(match.index + match[0].length);
                }
            }
        }
        return { value, starts, ends };
    };
    const source = fold(input.slice(cursor)), target = fold(quote).value;
    const at = source.value.indexOf(target);
    if (at < 0 || source.value.indexOf(target, at + 1) >= 0) return null;
    return { start: cursor + source.starts[at], end: cursor + source.ends[at + target.length - 1] };
}
function itemUseReachFailure(step, items, position, locationId) {
    if (!object(step) || !['other', 'interaction'].includes(step.kind)
        || step.kind === 'interaction' && !['use', 'interact'].includes(step.operation)
        || !/\b(?:benutz\w*|nutz\w*|verwend\w*|gebrauch\w*|einsetz\w*|use|using|utilis\w*)\b/iu
            .test(String(step.source_quote || ''))) return null;
    const source = String(step.source_quote).normalize('NFKC').toLocaleLowerCase();
    const mentioned = name => {
        if (typeof name !== 'string' || !name.trim()) return false;
        const needle = name.normalize('NFKC').toLocaleLowerCase().trim();
        let at = source.indexOf(needle);
        while (at >= 0) {
            const before = source[at - 1] || '';
            const after = source[at + needle.length] || '';
            if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after))
                return true;
            at = source.indexOf(needle, at + 1);
        }
        return false;
    };
    for (const item of (items || []).filter(entry => entry?.type === 'item')) {
        if (![item.name, ...(Array.isArray(item.aliases) ? item.aliases : [])]
            .some(mentioned)) continue;
        const where = position(item);
        if (where?.ownerId !== 'player' && (where?.ownerId
            || where?.locationId !== locationId))
            return { reason: 'item_use_out_of_reach', item_id: item.id };
    }
    return null;
}
// A descriptive continuation is still part of the player's observation, even
// when an interpreter labels the dependent clause as context. Only an authored
// reference can introduce a different target; pronouns keep the prior target.
function observationReference(source, references) {
    const text = referenceKey(source);
    const found = new Set();
    for (const entry of references.filter(item => object(item) && id(item.id)))
        for (const label of [entry.name,
        ...(Array.isArray(entry.aliases) ? entry.aliases : [])]) {
        const key = referenceKey(label);
        if (!key || key.length < 3) continue;
        const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(text))
            found.add(entry.id);
    }
    return found.size === 1 ? [...found][0] : '';
}
function observationLanguage(source) {
    return /\b(?:beschr(?:ei|ie)b\w*|beschreib\w*|description|describe\w*|look|watch\w*|inspect\w*|observe\w*|schau\w*|seh\w*|sieh\w*|betracht\w*|beobacht\w*|ausseh\w*|aussieht|trägt|tragen|wear\w*)\b|\bwas\b.{0,80}\b(?:an\s*hat|anhat)\b/iu.test(source)
        || /^\s*(?:und|and|et|y)\s+(?:sein\w*|ihr\w*|his|her|its|their|d(?:ie|as|er)|the)\s+(?:kleidung|bekleidung|aussehen|zustand|tätigkeit|outfit|appearance|clothing|condition|activity|raum|zimmer|room)\s*[.!?]?\s*$/iu.test(source);
}
// Lexical cues classify an attempted manipulation, not its outcome. An
// approach is only movement toward a target; proximity never proves contact.
const physicalActionCue = /\b(?:pack\w*|greif\w*|fass\w*|fass\w*|drück\w*|drueck\w*|schieb\w*|stoß\w*|stoss\w*|zieh\w*|reiß\w*|reiss\w*|riss\w*|schlag\w*|stoß\w*|grab\w*|grasp\w*|push\w*|pull\w*|shov\w*|tear\w*|rip\w*|hit\w*|strik\w*|press\w*)\b/iu;
const approachCue = /\b(?:geh\w*|lauf\w*|näher\w*|naeher\w*|tritt\w*|tret\w*|komm\w*|approach\w*|walk\w*|step\w*|move\w*)\b|^\s*(?:zu[mr]?|an\s+den|toward|towards|closer\s+to)\b/iu;
function mentionedReferences(source, references) {
    const text = referenceKey(source);
    const found = [];
    for (const entry of references.filter(item => object(item) && id(item.id)))
        for (const label of [entry.name, ...(Array.isArray(entry.aliases) ? entry.aliases : [])]) {
            const key = referenceKey(label);
            if (!key || key.length < 3) continue;
            const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const match = new RegExp(`(?:^|[^\\p{L}\\p{N}])(${escaped})(?=$|[^\\p{L}\\p{N}])`, 'iu').exec(text);
            if (match && !found.some(item => item.id === entry.id))
                found.push({ id: entry.id, type: entry.type, at: match.index });
        }
    return found.sort((a, b) => a.at - b.at);
}
function normalizeProposal(proposal, context = {}) {
    if (!object(proposal) || !Array.isArray(proposal.steps)) return proposal;
    const originalIndexes = new Map();
    const mergedOriginalIndexes = new Map();
    let quoteCursor = 0;
    proposal = { ...proposal, steps: proposal.steps.map(step => {
        if (!object(step)) return step;
        const span = sourceSpan(String(context.input || ''), step.source_quote, quoteCursor);
        if (!span) return { ...step };
        quoteCursor = span.end;
        const source_quote = String(context.input || '').slice(span.start, span.end);
        const utteranceSpan = sourceSpan(source_quote, step.utterance);
        return { ...step, source_quote, ...(utteranceSpan ? {
            utterance: source_quote.slice(utteranceSpan.start, utteranceSpan.end) } : {}) };
    }) };
    const travelQuotes = new Set(proposal.steps.filter(step => object(step)
        && step.kind === 'travel').map(step => String(step.source_quote || '')));
    const knownItems = new Set((context.references || []).filter(object)
        .filter(item => item.type === 'item' || item.kind === 'item' || item.item === true)
        .flatMap(item => [item.id, item.name, ...(Array.isArray(item.aliases) ? item.aliases : [])]
            .filter(value => typeof value === 'string')
            .map(value => value.normalize('NFKC').toLocaleLowerCase())));
    const knownContainers = (context.references || []).filter(item => object(item)
        && id(item.id) && item.interactable);
    const contextQuotesContainedByAction = new Set(proposal.steps.filter(step => object(step)
        && step.kind !== 'context').map(step => String(step.source_quote || '')));
    const steps = proposal.steps.filter(step => !(object(step) && step.kind === 'transfer'
        && travelQuotes.has(String(step.source_quote || ''))
        && !knownItems.has(String(step.item_id || '').normalize('NFKC').toLocaleLowerCase()))
        && !(object(step) && step.kind === 'interaction'
            && travelQuotes.has(String(step.source_quote || '')))
        && !(object(step) && step.kind === 'context'
            && [...contextQuotesContainedByAction].some(quote => quote !== step.source_quote
                && quote.includes(step.source_quote))))
        .map(step => {
        if (!object(step)) return step;
        const originalIndex = proposal.steps.indexOf(step);
        const activeAddressee = Array.isArray(context.activeAddresseeIds)
            && context.activeAddresseeIds.length === 1
            && id(context.activeAddresseeIds[0]) ? context.activeAddresseeIds[0] : '';
        const source = String(step.source_quote || '').trim();
        // A short, actorless follow-up in an ongoing one-to-one dialogue is
        // addressed speech. The saved receipt supplies only the addressee ID;
        // no previous message text is sent to a model for this decision.
        const selfDirected = /^(?:ich\b|i\b|je\b|yo\b)|\b(?:mich|mir|myself|me\s+myself|moi-même)\b/iu
            .test(source);
        const addressedImperative = /^(?:sit|stand|kneel|wait|come|go|turn|put\s+on|setz\w*|steh\w*|knie\w*|warte\w*|komm\w*|geh\w*|dreh\w*)\b|^(?:sofort|auf\s+den|nein\s*[,!]|now\b|on\s+the\b|no\s*[,!])/iu
            .test(source);
        const namedAddress = (context.references || []).some(person => person?.type === 'npc'
            && person.id !== activeAddressee && [person.name,
                ...(Array.isArray(person.aliases) ? person.aliases : [])].some(label => {
                if (typeof label !== 'string' || !label.trim()) return false;
                const escaped = label.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                return new RegExp(`^${escaped}\\s*[,：:]`, 'iu').test(source);
            }));
        if (activeAddressee && source.length <= 100 && !selfDirected && !namedAddress
            && ((!step.actor_id && ['appearance', 'activity', 'gesture', 'other'].includes(step.kind))
                || step.actor_id === 'player' && addressedImperative
                    && ['appearance', 'activity'].includes(step.kind)))
            step = { source_quote: step.source_quote, kind: 'speech',
                target_ids: [activeAddressee], utterance: step.source_quote,
                social_purpose: 'action_request',
                ...(step.depends_on ? { depends_on: step.depends_on } : {}) };
        else if (activeAddressee && ['speech', 'question'].includes(step.kind)
            && !step.target_ids?.length && !step.recipient_id && !namedAddress)
            step = { ...step, target_ids: [activeAddressee] };
        // A vocative is an address to a person, not a physical action by the
        // player. This uses only authored names/aliases and punctuation, so it
        // does not depend on the language of the requested action.
        if (['appearance', 'activity', 'gesture', 'other'].includes(step.kind)) {
            const source = String(step.source_quote || '').trim();
            const people = (context.references || []).filter(person =>
                person?.type === 'npc' && id(person.id));
            const addressed = new Set();
            for (const person of people) for (const label of [person.name,
                typeof person.name === 'string' ? person.name.trim().split(/\s+/u)[0] : '',
                ...(Array.isArray(person.aliases) ? person.aliases : [])]) {
                if (typeof label !== 'string' || !label.trim()) continue;
                const escaped = label.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                if (new RegExp(`^${escaped}\\s*[,：:]`, 'iu').test(source))
                    addressed.add(person.id);
            }
            if (addressed.size === 1) step = { source_quote: step.source_quote,
                kind: 'speech', target_ids: [...addressed], utterance: step.source_quote,
                social_purpose: 'action_request',
                ...(step.depends_on ? { depends_on: step.depends_on } : {}) };
        }
        if (step.kind === 'other' && typeof step.source_quote === 'string') {
            const attireCue = /\b(?:put\s+on|wear|dress\s+in|change\s+into|don|equip|trage|ponte|ponerse|vístete|vistete|vestir|indossa)\s+(.+)|\b(?:zieh(?:e|st|t)?|kleide(?:st)?|metti)\s+(.+?)\s+(?:an|addosso)\b/iu.exec(step.source_quote);
            if (attireCue) {
                const outfit = (attireCue.slice(1).find(Boolean)
                    || step.source_quote.slice(attireCue.index + attireCue[0].length))
                    .replace(/^[\s,;:]+/u, '').replace(/[.!?]+$/u, '')
                    .replace(/^(?:the|a|an|den|die|das|einen|eine|un|une|el|la)\s+/iu, '').trim();
                if (outfit) step = { ...step, kind: 'appearance', outfit };
            }
        }
        const next = Object.fromEntries(['source_quote', 'kind',
            ...(fieldsByKind[step.kind] || []), 'depends_on']
            .filter(key => step[key] !== undefined && (step[key] !== null || key === 'depends_on'))
            .map(key => [key, step[key]]));
        originalIndexes.set(next, originalIndex);
        if (next.kind === 'travel' && !next.destination_id && id(step.target_id))
            next.destination_id = step.target_id;
        if (next.kind === 'transfer' && !next.item_id && id(step.target_id))
            next.item_id = step.target_id;
        if (next.kind === 'transfer' && !next.operation) {
            const text = ` ${String(next.source_quote || '').toLocaleLowerCase()} `;
            const operationCues = [
                ['take', /\b(?:take|pick\s+up|grab|collect|gather|lift|nehm\w*|nimm\w*|nimmt|aufheb\w*|einsammel\w*|prendre|ramasser|recueillir|tomar|recoger|levantar)\b/iu],
                ['drop', /\b(?:drop|put\s+down|leave|discard|ablegen|hinlegen|fallen\s+lassen|déposer|laisser|dejar|soltar)\b/iu],
                ['give', /\b(?:give|hand\s+(?:over)?|pass\s+(?:over)?|geben|überreichen|donner|remettre|dar|entregar)\b/iu],
                ['consume', /\b(?:consume|eat|drink|use\s+up|verbrauchen|essen|trinken|consommer|manger|boire|consumir|comer|beber)\b/iu]
            ].filter(([, pattern]) => pattern.test(text));
            if (operationCues.length === 1) next.operation = operationCues[0][0];
        }
        if (next.kind === 'transfer' && next.operation === 'give'
            && typeof next.recipient_id === 'string'
            && /\b(?:in|into|inside)\b/iu.test(next.source_quote || '')
            && /\b(?:leg\w*|stell\w*|put|place|drop)\b/iu.test(next.source_quote || '')) {
            const key = next.recipient_id.normalize('NFKC').toLocaleLowerCase().trim();
            const matching = knownContainers.filter(container => [container.id,
                container.name, ...(Array.isArray(container.aliases) ? container.aliases : [])]
                .some(name => typeof name === 'string'
                    && name.normalize('NFKC').toLocaleLowerCase().trim() === key));
            const ids = [...new Set(matching.map(container => container.id))];
            if (ids.length === 1 && matching.some(container =>
                [container.name, ...(Array.isArray(container.aliases) ? container.aliases : []),
                    container.id].filter(name => typeof name === 'string' && name.trim())
                    .some(name => String(next.source_quote).normalize('NFKC').toLocaleLowerCase()
                        .includes(name.normalize('NFKC').toLocaleLowerCase())))) {
                next.operation = 'drop';
                next.container_id = ids[0];
                delete next.recipient_id;
            }
        }
        // Only give has a recipient. Take/drop/consume destinations are owned
        // by the engine; unused provider fields must not reject valid actions.
        if (next.kind === 'transfer' && ['take', 'drop', 'consume'].includes(next.operation))
            delete next.recipient_id;
        if (next.kind === 'activity' && (typeof next.activity !== 'string'
            || !String(next.source_quote || '').includes(next.activity)))
            next.activity = String(next.source_quote || '')
                .replace(/^\s*(?:and\s+then|then|and|dann|danach|und\s+dann|et\s+puis|puis|y\s+luego|luego)\s+/iu, '')
                .trim();
        // Dependencies are remapped after removing redundant context; invalid
        // dependencies must fail validation, never become unconditional actions.
        const quote = String(step.source_quote || '');
        if (['speech', 'question'].includes(step.kind) && typeof step.utterance === 'string') {
            const quoted = [...quote.matchAll(/"([^"\r\n]{1,1200})"|“([^”\r\n]{1,1200})”|„([^“\r\n]{1,1200})“|«([^»\r\n]{1,1200})»|'([^'\r\n]{1,1200})'/gu)]
                .map(match => match.slice(1).find(Boolean)).filter(Boolean);
            if (quoted.length === 1 && (step.utterance === quoted[0]
                || step.utterance === quote.match(/(["“„«'])([^"”»'\r\n]{1,1200})["”»']/u)?.[0]))
                next.utterance = quoted[0];
        }
        if (['speech', 'question'].includes(step.kind)
            && (!Array.isArray(step.target_ids) || !step.target_ids.length)) {
            const namedNpcs = [...(context.references || []).filter(person =>
                person?.type === 'npc' && id(person.id) && person.name),
            ...(context.people || []).filter(person => id(person?.id) && person?.name)];
            const names = new Map();
            for (const person of namedNpcs) {
                const first = person.name.trim().split(/\s+/u)[0];
                for (const label of [person.name, first,
                    ...(Array.isArray(person.aliases) ? person.aliases : [])]) {
                    const key = String(label || '').normalize('NFKC').toLocaleLowerCase().trim();
                    if (key) names.set(key, new Set([...(names.get(key) || []), person.id]));
                }
            }
            const source = quote.normalize('NFKC').toLocaleLowerCase();
            const matched = [...names].filter(([, ids]) => ids.size === 1);
            // Verify both boundaries; a name embedded in another word is not
            // an address. Ambiguous first names do not bind an NPC.
            const targeted = matched.filter(([label]) => {
                let at = source.indexOf(label);
                while (at >= 0) {
                    if (!/[\p{L}\p{N}]/u.test(source[at - 1] || '')
                        && !/[\p{L}\p{N}]/u.test(source[at + label.length] || '')) {
                        const before = source.slice(0, at);
                        const after = source.slice(at + label.length);
                        const leadingAddress = /(?:^|[„“"«]\s*)(?:hallo|hello|hey)?\s*$/u
                            .test(before) && /^\s*(?:[,!?]|und\b|and\b)/u.test(after);
                        const addressedAfterVerb = /\b(?:frag\w*|sag\w*|ruf\w*|ask|tell|say\s+to|call\s+to|zu|an|hallo|hello|hey|wende\s+mich)\s+$/u
                            .test(before);
                        const listedAddressee = /\b(?:und|and)\s+$/u.test(before)
                            && /^\s*[,!?]/u.test(after);
                        if (leadingAddress || addressedAfterVerb || listedAddressee)
                            return true;
                    }
                    at = source.indexOf(label, at + 1);
                }
                return false;
            });
            if (targeted.length) next.target_ids = [...new Set(targeted
                .flatMap(([, ids]) => [...ids]))];
        }
        return next;
        });
    const input = String(context.input || '');
    // A provider can label several concrete manipulations as one `other`, or
    // call each one `approach`. Recover the action type and source boundaries
    // without asserting that any physical contact actually succeeded.
    for (let index = 0; index < steps.length; index++) {
        const step = steps[index];
        if (!object(step) || !['other', 'interaction'].includes(step.kind)
            || step.kind === 'other' && !physicalActionCue.test(String(step.source_quote || ''))
            || step.kind === 'interaction' && step.operation !== 'approach'
                && !(step.operation === 'interact'
                    && physicalActionCue.test(String(step.source_quote || '')))) continue;
        const source = String(step.source_quote || '');
        const split = /\b(?:und|and|dann|then)\s+(?=(?:(?:du|ich|you|i)\s+)?(?:pack\w*|greif\w*|fass\w*|drück\w*|drueck\w*|schieb\w*|stoß\w*|stoss\w*|zieh\w*|reiß\w*|reiss\w*|grab\w*|grasp\w*|push\w*|pull\w*|tear\w*|rip\w*|press\w*)\b)/iu.exec(source);
        if ((step.kind === 'other' || step.operation === 'approach')
            && split && split.index > 0) {
            const originalIndex = originalIndexes.get(step);
            const first = { source_quote: source.slice(0, split.index), kind: 'interaction',
                operation: step.operation === 'approach' && approachCue.test(source.slice(0, split.index))
                    ? 'approach' : 'interact',
                ...(step.target_id ? { target_id: step.target_id } : {}) };
            const second = { source_quote: source.slice(split.index), kind: 'interaction',
                operation: 'interact' };
            originalIndexes.set(first, originalIndex);
            originalIndexes.set(second, null);
            steps.splice(index, 1, first, second);
            index--;
            continue;
        }
        if (step.kind === 'other' || step.operation === 'approach'
            && !approachCue.test(source)) {
            step.kind = 'interaction';
            step.operation = 'interact';
        }
        if (step.kind !== 'interaction' || step.operation !== 'interact') continue;
        const named = mentionedReferences(source, context.references || []);
        const previous = steps[index - 1];
        const previousNpc = [previous?.target_id, ...(previous?.target_ids || [])]
            .find(value => (context.references || []).some(ref => ref.id === value
                && ref.type === 'npc'));
        const pronoun = /\b(?:sie|ihr|ihre|ihren|ihrem|ihres|ihn|ihm|he|she|her|him|his|them|their)\b/iu.test(source);
        const npcPatient = /\b(?:sie|ihn|her|him|them)\b|\b(?:ihr|sein)\s+(?:gesicht|kopf|arm|hand|körper)\b|\b(?:her|his|their)\s+(?:face|head|arm|hand|body)\b/iu.test(source);
        if (!step.target_id && named.length) step.target_id = named[0].id;
        if (previousNpc && npcPatient && step.target_id && step.target_id !== previousNpc
            && !(context.references || []).some(ref => ref.id === step.target_id
                && ref.type === 'npc')) {
            step.target_ids = [...new Set([previousNpc, step.target_id,
                ...(step.target_ids || [])])];
            step.target_id = previousNpc;
        }
        if (!step.target_id && pronoun && previousNpc) step.target_id = previousNpc;
        const all = [...new Set([step.target_id, ...(step.target_ids || []),
            ...named.map(item => item.id),
            ...(pronoun && previousNpc ? [previousNpc] : [])].filter(Boolean))];
        // Keep a separately named surface as a reference even when its label
        // is not in the world's current language. Object resolution will map
        // it to a registered ID or leave it unconfirmed; this is never an ID.
        const surface = /\b(?:auf|onto|against|into)\s+(?:(?:den|die|das|dem|der|the|a|an)\s+)?([\p{L}][\p{L}\p{M}-]{2,})\b/iu.exec(source)?.[1];
        if (surface && step.target_id && (context.references || []).some(ref =>
            ref.id === step.target_id && ref.type === 'npc')
            && !all.some(value => value !== step.target_id
                && (context.references || []).some(ref => ref.id === value))) all.push(surface);
        if (all.length > 1) step.target_ids = all;
    }
    for (let index = 0; index < steps.length; index++) {
        const step = steps[index];
        if (!object(step)) continue;
        const previous = steps[index - 1];
        const source = String(step.source_quote || '');
        const explicit = observationReference(source, context.references || []);
        if (step.kind === 'observation') {
            // Third-person player prose still describes the player's requested
            // perception. It cannot authorize the target NPC as actor.
            step.actor_id = 'player';
            if (!step.target_id && !step.target_ids?.length && explicit)
                step.target_id = explicit;
            else if (!step.target_id && !step.target_ids?.length
                && previous?.kind === 'observation' && !explicit
                && /\b(?:sie|ihr|ihn|ihm|sein\w*|ihr\w*|he|she|him|her|his|their|it|its)\b/iu.test(source))
                step.target_id = previous.target_id || previous.target_ids?.[0];
        }
        if (step.kind !== 'context' || previous?.kind !== 'observation'
            || !previous.source_quote || !source) continue;
        const previousStart = input.indexOf(previous.source_quote);
        const contextStart = input.indexOf(source, previousStart + previous.source_quote.length);
        if (previousStart < 0 || contextStart < 0
            || input.slice(previousStart + previous.source_quote.length, contextStart).trim()
                && !/^[,;:.!?\s]+$/u.test(input.slice(
                    previousStart + previous.source_quote.length, contextStart))) continue;
        const differentTarget = explicit && (previous.target_id || previous.target_ids?.length)
            && explicit !== previous.target_id
            && !(previous.target_ids || []).includes(explicit);
        const nounContinuation = /^\s*(?:und|and|et|y)\s+(?:d(?:ie|as|en|er|em)|ein\w*|the|a|an)?\s*[\p{L}]/iu.test(source)
            && !/\b(?:ist|sind|war|waren|is|are|was|were|hat|haben|has|have)\b/iu.test(source);
        const descriptive = observationLanguage(source) || nounContinuation && !!explicit;
        if (!descriptive) continue;
        if (differentTarget) {
            steps[index] = { source_quote: source, kind: 'observation',
                actor_id: 'player', target_id: explicit,
                ...(step.depends_on ? { depends_on: step.depends_on } : {}) };
            originalIndexes.set(steps[index], originalIndexes.get(step));
        } else {
            previous.source_quote = input.slice(previousStart, contextStart + source.length);
            if (explicit && !previous.target_id && !previous.target_ids?.length)
                previous.target_id = explicit;
            mergedOriginalIndexes.set(originalIndexes.get(step), originalIndexes.get(previous));
            steps.splice(index--, 1);
        }
    }
    // Some interpreters emit one copy of a shared question per addressee.
    // One source occurrence is one action with several targets, not two
    // overlapping actions. Repeated occurrences and dependent steps stay
    // separate so source coverage can still reject missing player actions.
    for (let index = 0; index < steps.length - 1; index++) {
        const first = steps[index], second = steps[index + 1];
        if (!['speech', 'question'].includes(first?.kind)
            || second?.kind !== first.kind
            || !first.source_quote || first.source_quote !== second.source_quote
            || first.utterance !== second.utterance
            || first.actor_id !== second.actor_id
            || first.social_purpose !== second.social_purpose
            || first.depends_on?.length || second.depends_on?.length
            || input.indexOf(first.source_quote, input.indexOf(first.source_quote) + first.source_quote.length) >= 0
            || proposal.steps.some(step => Array.isArray(step?.depends_on)
                && step.depends_on.some(dependency => object(dependency)
                    && dependency.step_index === originalIndexes.get(second)))) continue;
        const firstTargets = [...(first.target_ids || []), first.recipient_id].filter(Boolean);
        const secondTargets = [...(second.target_ids || []), second.recipient_id].filter(Boolean);
        if (!firstTargets.length || !secondTargets.length
            || secondTargets.every(target => firstTargets.includes(target))) continue;
        first.target_ids = [...new Set([...firstTargets, ...secondTargets])];
        delete first.recipient_id;
        steps.splice(index + 1, 1);
        index--;
    }
    let speechAnchorCursor = 0;
    for (const step of steps) {
        if (!['speech', 'question'].includes(step?.kind)
            || typeof step.utterance !== 'string' || !step.utterance) continue;
        const quoteAt = input.indexOf(step.source_quote, speechAnchorCursor);
        if (quoteAt >= 0) {
            speechAnchorCursor = quoteAt + step.source_quote.length;
            continue;
        }
        const utteranceAt = input.indexOf(step.utterance, speechAnchorCursor);
        if (utteranceAt < 0) continue;
        const rawPrefix = String(step.source_quote || '').split(step.utterance, 1)[0];
        const prefixWords = rawPrefix.match(/[\p{L}\p{N}]+/gu) || [];
        const preceding = input.slice(speechAnchorCursor, utteranceAt);
        const precedingWords = [...preceding.matchAll(/[\p{L}\p{N}]+/gu)];
        let matchedWords = 0;
        while (matchedWords < prefixWords.length && matchedWords < precedingWords.length
            && prefixWords[prefixWords.length - matchedWords - 1].toLocaleLowerCase()
                === precedingWords[precedingWords.length - matchedWords - 1][0].toLocaleLowerCase())
            matchedWords++;
        const start = matchedWords ? speechAnchorCursor
            + precedingWords[precedingWords.length - matchedWords].index : utteranceAt;
        const end = utteranceAt + step.utterance.length;
        step.source_quote = input.slice(start, end);
        speechAnchorCursor = end;
    }
    let actionCursor = 0;
    for (const step of steps) {
        if (!['speech', 'question'].includes(step?.kind)
            || typeof step.source_quote !== 'string') continue;
        const start = input.indexOf(step.source_quote, actionCursor);
        if (start < 0) continue;
        const gap = input.slice(actionCursor, start);
        const cue = [...gap.matchAll(/\b(?:tell|tells|told|say|says|said|speak|speaks|ask|asks|asked|question|questions|frage|fragen|fragte|frag|pregunta|preguntar)\b/giu)].at(-1);
        if (cue) step.source_quote = input.slice(actionCursor + cue.index,
            start + step.source_quote.length);
        actionCursor = start + step.source_quote.length;
    }
    for (const step of steps) {
        if (!['speech', 'question'].includes(step?.kind)) continue;
        const quote = String(step.source_quote || '');
        const quoted = [...quote.matchAll(/"([^"\r\n]{1,1200})"|“([^”\r\n]{1,1200})”|„([^“\r\n]{1,1200})“|«([^»\r\n]{1,1200})»|'([^'\r\n]{1,1200})'/gu)]
            .map(match => match.slice(1).find(Boolean)).filter(Boolean);
        if (quoted.length === 1) step.utterance = quoted[0];
        else if (typeof step.utterance === 'string' && !quote.includes(step.utterance)
            && !String(context.input || '').includes(step.utterance))
            step.utterance = quote;
        if (step.kind === 'speech' && /\b(?:ask|asks|asked|question|questions|frage|fragen|fragte|frag|pregunta|preguntar)\b/iu.test(quote))
            step.kind = 'question';
    }
    let speechCursor = 0;
    for (let index = 0; index < steps.length; index++) {
        const step = steps[index];
        if (!['speech', 'question'].includes(step?.kind)
            || typeof step.source_quote !== 'string' || typeof step.utterance !== 'string'
            || step.source_quote.includes(step.utterance)) continue;
        const quoteStart = input.indexOf(step.source_quote, speechCursor);
        if (quoteStart < 0) continue;
        const utteranceStart = input.indexOf(step.utterance, quoteStart + step.source_quote.length);
        if (utteranceStart < 0) continue;
        const utteranceEnd = utteranceStart + step.utterance.length;
        const nextStart = steps.slice(index + 1).map(next => input.indexOf(next?.source_quote || '', utteranceEnd))
            .filter(position => position >= utteranceEnd).sort((left, right) => left - right)[0] ?? input.length;
        if (utteranceEnd <= nextStart)
            step.source_quote = input.slice(quoteStart, utteranceEnd);
    }
    // Context is informational and carries no action. A model can split an
    // action cue (for example, its addressee) into a context step while putting
    // the quoted utterance in a later action step. Once speech normalization
    // expands that action to the full user span, discard overlapping context
    // spans so validation sees one ordered owner for those source words.
    const actionSpans = steps.filter(step => object(step) && step.kind !== 'context')
        .map(step => {
            const start = input.indexOf(step.source_quote);
            return start < 0 ? null : [start, start + step.source_quote.length];
        }).filter(Boolean);
    for (let index = steps.length - 1; index >= 0; index--) {
        if (steps[index]?.kind !== 'context') continue;
        const start = input.indexOf(steps[index].source_quote);
        if (start < 0) continue;
        const end = start + steps[index].source_quote.length;
        if (actionSpans.some(([actionStart, actionEnd]) =>
            start < actionEnd && actionStart < end)) steps.splice(index, 1);
    }
    // When an interpreter correctly resolves several route legs but cites the
    // entire sentence for each, partition that shared span at the ordered
    // canonical destination mentions. No route is inferred here; only the
    // supplied, validated destinations are used to anchor the source slices.
    for (let index = 0; index < steps.length - 1; index++) {
        const first = steps[index];
        const second = steps[index + 1];
        if (first?.kind !== 'travel' || second?.kind !== 'travel'
            || first.source_quote !== second.source_quote) continue;
        const shared = first.source_quote;
        const start = input.indexOf(shared);
        if (start < 0) continue;
        const findDestination = step => {
            const destination = (context.references || []).filter(object)
                .find(reference => reference.id === step.destination_id);
            const aliases = [destination?.name, step.destination_id].filter(value =>
                typeof value === 'string' && value.trim()).sort((a, b) => b.length - a.length);
            for (const alias of aliases) {
                const at = shared.toLocaleLowerCase().indexOf(alias.normalize('NFKC').toLocaleLowerCase());
                if (at >= 0) return { start: at, end: at + alias.length };
            }
            return null;
        };
        const firstDestination = findDestination(first);
        const secondDestination = findDestination(second);
        if (!firstDestination || !secondDestination
            || firstDestination.end > secondDestination.start) continue;
        first.source_quote = shared.slice(0, firstDestination.end);
        second.source_quote = shared.slice(firstDestination.end);
    }
    let sourceCursor = 0;
    for (let index = 0; index < steps.length; index++) {
        const step = steps[index];
        if (step?.kind !== 'travel' || !step.destination_id) continue;
        const start = input.indexOf(step.source_quote, sourceCursor);
        if (start < 0) continue;
        const end = start + step.source_quote.length;
        let nextStart = input.length;
        for (let nextIndex = index + 1; nextIndex < steps.length; nextIndex++) {
            const nextStartCandidate = input.indexOf(steps[nextIndex]?.source_quote || '', end);
            if (nextStartCandidate >= end) { nextStart = nextStartCandidate; break; }
        }
        const gap = input.slice(end, nextStart);
        const destination = (context.references || []).filter(object)
            .find(reference => reference.id === step.destination_id);
        const aliases = [step.destination_id, destination?.name].filter(value =>
            typeof value === 'string' && value.trim())
            .map(value => value.normalize('NFKC').toLocaleLowerCase());
        const normalizedGap = gap.normalize('NFKC').toLocaleLowerCase();
        if (gap && aliases.some(alias => normalizedGap.includes(alias)))
            step.source_quote += gap;
        sourceCursor = end + gap.length;
    }
    const newIndexes = new Map(steps.map((step, index) => [originalIndexes.get(step), index]));
    for (const [merged, owner] of mergedOriginalIndexes)
        if (newIndexes.has(owner)) newIndexes.set(merged, newIndexes.get(owner));
    for (const step of steps) if (object(step) && Array.isArray(step.depends_on))
        step.depends_on = step.depends_on.map(dependency => object(dependency)
            ? { ...dependency, step_index: newIndexes.get(dependency.step_index) ?? -1 } : dependency);
    return { ...proposal, steps };
}
// A local object is an interaction target, not a mapped travel destination.
// Only a unique, registered object at the actor's current location can be approached.
function bindLocalApproaches(proposal, references = [], locationId = '') {
    if (!object(proposal) || !Array.isArray(proposal.steps)) return proposal;
    const key = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim();
    const locations = references.filter(entry => entry?.type === 'location');
    const objects = references.filter(entry => entry?.id && entry.type !== 'location'
        && entry.type !== 'npc');
    const matches = (entry, value) => [entry.id, entry.name,
        ...(Array.isArray(entry.aliases) ? entry.aliases : [])].some(label => {
        const needle = key(label);
        const phrase = key(value);
        return needle && phrase && (phrase === needle || phrase.endsWith(` ${needle}`)
            || phrase.length >= 3 && needle.split(/[^\p{L}\p{N}]+/u).includes(phrase));
    });
    return { ...proposal, steps: proposal.steps.map(step => {
        if (step?.kind !== 'travel') return step;
        const destination = step.destination_id || '';
        if (locations.some(entry => matches(entry, destination))) return step;
        const candidates = objects.filter(entry => matches(entry, destination)
            || !destination && [entry.name, ...(entry.aliases || [])].some(label => {
                const needle = key(label);
                return needle.length >= 3 && new RegExp(`(?:^|[^\\p{L}\\p{N}])${needle
                    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`, 'iu')
                    .test(step.source_quote || '');
            }));
        if (candidates.length !== 1 || candidates[0].locationId !== locationId) return step;
        const { destination_id, exit_index, ...rest } = step;
        return { ...rest, kind: 'interaction', operation: 'approach',
            target_id: candidates[0].id };
    }) };
}
// Split a single coordinated pickup only when two distinct registered item
// names occur in separate source spans. The operation remains model supplied.
function splitCoordinatedTransfers(proposal, references = [], input = '') {
    if (!object(proposal) || proposal.steps?.length !== 1
        || proposal.steps[0]?.kind !== 'transfer' || !proposal.steps[0].operation)
        return proposal;
    const step = proposal.steps[0];
    let source = String(step.source_quote || '');
    const remaining = String(input || '').startsWith(source)
        ? String(input).slice(source.length) : '';
    if (/^\s*(?:,\s*)?(?:und|and|et|y|e)\b/iu.test(remaining))
        source = String(input);
    const folded = source.normalize('NFKC').toLocaleLowerCase();
    const found = [];
    for (const entry of references.filter(item => item?.type === 'item' && id(item.id))) {
        const labels = [entry.name, ...(Array.isArray(entry.aliases) ? entry.aliases : [])]
            .filter(label => typeof label === 'string' && label.trim());
        const hits = labels.flatMap(label => {
            const needle = label.normalize('NFKC').toLocaleLowerCase();
            const at = folded.indexOf(needle);
            return at >= 0 && !/[\p{L}\p{N}]/u.test(folded[at - 1] || '')
                && !/[\p{L}\p{N}]/u.test(folded[at + needle.length] || '')
                ? [{ id: entry.id, start: at, end: at + needle.length }] : [];
        });
        if (hits.length) found.push(hits.sort((a, b) => a.start - b.start)[0]);
    }
    found.sort((a, b) => a.start - b.start);
    if (found.length !== 2 || found[0].id === found[1].id
        || found[0].end > found[1].start) return proposal;
    const between = source.slice(found[0].end, found[1].start);
    const connector = /\b(?:und|and|et|y|e)\b/iu.exec(between);
    if (!connector) return proposal;
    const connectiveTail = between.slice(connector.index + connector[0].length).trim();
    if (connectiveTail && !/^(?:(?:also|auch|aussi|también|anche)\s+)?(?:the|a|an|den|die|das|dem|der|ein(?:e|en|em|es)?|le|la|les|el|los|las|un|una|il|lo|i|gli)?\s*$/iu
        .test(connectiveTail)) return proposal;
    if (/\b(?:und|and|et|y|e|then|dann)\b/iu
        .test(source.slice(found[1].end))) return proposal;
    const boundary = found[0].end + connector.index;
    const first = source.slice(0, boundary), second = source.slice(boundary);
    if (!first.trim() || !second.trim()) return proposal;
    const { item_id, source_quote, depends_on, ...shared } = step;
    return { ...proposal, steps: [
        { ...shared, source_quote: first, item_id: found[0].id,
            ...(depends_on ? { depends_on } : {}) },
        { ...shared, source_quote: second, item_id: found[1].id }
    ] };
}
function schema() {
    const contract = { type: 'object', additionalProperties: false,
    required: ['protocol', 'steps'], properties: {
        protocol: { type: 'string', const: 'resolved_intent_v1' },
        steps: { type: 'array', minItems: 0, maxItems: 32, items: {
            type: 'object', additionalProperties: false,
            required: ['source_quote', 'kind'], properties: {
                source_quote: { type: 'string', minLength: 1, maxLength: 5000 },
                kind: { type: 'string', enum: kinds },
                actor_id: { type: 'string', maxLength: 120 },
                target_ids: { type: 'array', maxItems: 8,
                    items: { type: 'string', maxLength: 120 } },
                destination_id: { type: 'string', maxLength: 120 },
                exit_index: { type: 'integer', minimum: 0, maximum: 499 },
                operation: { type: 'string', enum: operations },
                target_id: { type: 'string', maxLength: 120 },
                item_id: { type: 'string', maxLength: 160 },
                recipient_id: { type: 'string', maxLength: 120 },
                container_id: { type: 'string', maxLength: 120 },
                anchor_id: { type: 'string', maxLength: 120 },
                from_anchor_id: { type: 'string', maxLength: 120 },
                relation: { type: 'string', enum: ['on', 'under', 'near'] },
                quantity: { type: 'integer', minimum: 1, maximum: 100 },
                minutes: { anyOf: [{ type: 'integer', minimum: 1, maximum: 10080 }, { type: 'null' }],
                    description: 'Only an explicitly requested duration. Omit for waiting for a person or event without a duration.' },
                to_state: { type: 'string', maxLength: 80 },
                outfit: { type: 'string', maxLength: 160 },
                activity: { type: 'string', maxLength: 180 },
                depends_on: { type: 'array', minItems: 0, maxItems: 8,
                    description: 'Omit unless the player explicitly makes this action conditional on an EARLIER step succeeding. Never refer to this step itself; the first step cannot have dependencies.', items: {
                    type: 'object', additionalProperties: false,
                    required: ['step_index', 'outcome'], properties: {
                        step_index: { type: 'integer', minimum: 0, maximum: 31 },
                        outcome: { type: 'string', const: 'succeeded' }
                    }
                } },
                utterance: { type: 'string', maxLength: 5000 },
                social_purpose: { type: 'string', enum: ['conversation', 'action_request'],
                    description: 'For speech/question addressed to an NPC: action_request asks that NPC to do something in the world; conversation exchanges information or feelings.' }
            }
        } }
    } };
    const properties = contract.properties.steps.items.properties;
    const requiredByKind = { travel: ['destination_id'], interaction: ['operation', 'target_id'],
        transfer: ['operation', 'item_id'], speech: ['utterance'], question: ['utterance'],
        appearance: ['outfit'], activity: ['activity'] };
    // The provider schema must enforce the same kind-specific requirements as
    // the engine. A flat optional-field bag invited structurally incomplete
    // transfers even when constrained generation reported HTTP 200 / stop.
    contract.properties.steps.items = { anyOf: kinds.map(kind => ({
        type: 'object', additionalProperties: false,
        required: ['source_quote', 'kind', ...(requiredByKind[kind] || [])],
        properties: Object.fromEntries(['source_quote', 'kind', ...fieldsByKind[kind],
            ...(kind === 'context' ? [] : ['depends_on'])].map(key => [key,
            key === 'kind' ? { type: 'string', const: kind }
                : key === 'operation' ? { type: 'string', enum: kind === 'transfer'
                    ? ['take', 'drop', 'give', 'consume', 'move'] : ['open', 'close', 'lock', 'unlock', 'use', 'interact', 'approach'] }
                    : properties[key]]))
    })) };
    contract.properties.steps.items.anyOf = contract.properties.steps.items.anyOf.flatMap(branch => {
        if (branch.properties.kind.const !== 'transfer') return [branch];
        return ['take', 'drop', 'give', 'consume', 'move'].map(operation => {
            const properties = { ...branch.properties, operation: { type: 'string', const: operation } };
            if (operation !== 'give') delete properties.recipient_id;
            if (operation !== 'drop') delete properties.container_id;
            if (!['take', 'drop', 'move'].includes(operation)) {
                delete properties.anchor_id; delete properties.from_anchor_id;
                delete properties.relation;
            }
            if (operation === 'take') { delete properties.anchor_id;
                delete properties.relation; }
            if (operation === 'drop') delete properties.from_anchor_id;
            return { ...branch, properties, required: [...branch.required,
                ...(operation === 'give' ? ['recipient_id'] : []),
                ...(operation === 'move' ? ['anchor_id'] : [])] };
        });
    });
    return contract;
}
function validate(intent, context = {}) {
    const errors = [];
    const fail = (reason, index = null) => errors.push({ reason,
        ...(index === null ? {} : { step_index: index }) });
    if (!object(intent) || intent.protocol !== 'resolved_intent_v1' || !Array.isArray(intent.steps)
        || intent.steps.length > 32) return { ok: false, errors: [{ reason: 'invalid_resolved_intent' }] };
    const input = String(context.input || '');
    let cursor = 0;
    const referenceEntries = (context.references || []).filter(object);
    const references = new Set(referenceEntries.map(entry => entry?.id).filter(id));
    const typedNonNpcs = new Set(referenceEntries.filter(entry => entry.type
        && entry.type !== 'npc').map(entry => entry.id));
    const npcNames = new Map();
    for (const npc of referenceEntries.filter(entry => entry.type === 'npc')) {
        if (!id(npc.id)) continue;
        const firstName = typeof npc.name === 'string' && npc.name.trim().includes(' ')
            ? npc.name.trim().split(/\s+/u)[0] : '';
        for (const name of [npc.name, firstName,
            ...(Array.isArray(npc.aliases) ? npc.aliases : [])]) {
            if (typeof name !== 'string' || !name.trim()) continue;
            const key = name.normalize('NFKC').toLocaleLowerCase().trim();
            const matches = npcNames.get(key) || new Set();
            matches.add(npc.id);
            npcNames.set(key, matches);
        }
    }
    const resolveNpc = (value, recipient = false) => {
        if (!id(value) && typeof value !== 'string') return { id: null };
        if (references.has(value)) return { id: typedNonNpcs.has(value)
            ? null : value };
        const matches = npcNames.get(value.normalize('NFKC').toLocaleLowerCase().trim());
        return { id: matches?.size === 1 ? [...matches][0] : null,
            ambiguous: matches?.size > 1 };
    };
    const seenItems = new Set();
    const items = referenceEntries.filter(entry => entry.type === 'item'
        || entry.kind === 'item' || entry.item === true).filter(entry => {
        const key = id(entry.id) ? `id:${entry.id}`
            : `name:${String(entry.name || '').normalize('NFKC').toLocaleLowerCase()}`;
        if (seenItems.has(key)) return false;
        seenItems.add(key);
        return true;
    });
    const itemIds = new Set(items.map(entry => entry.id).filter(id));
    const itemNames = new Map();
    const itemCanonical = new Map();
    for (const item of items) for (const key of new Set([item.name, item.id,
        ...(Array.isArray(item.aliases) ? item.aliases : [])]
        .filter(name => typeof name === 'string' && name.trim())
        .map(name => name.normalize('NFKC').toLocaleLowerCase()))) {
        itemNames.set(key, (itemNames.get(key) || 0) + 1);
        itemCanonical.set(key, item.id || item.name);
    }
    const resolvedItemIds = new Map();
    const resolvedContainerIds = new Map();
    const resolvedAnchorIds = new Map();
    const resolvedSourceAnchorIds = new Map();
    const resolvedRecipients = new Map();
    const resolvedTargets = new Map();
    const resolvedTargetLists = new Map();
    references.add('player');
    for (const [index, step] of intent.steps.entries()) {
        const allowed = new Set(['source_quote', 'kind', 'actor_id', 'target_ids', 'destination_id',
            'operation', 'target_id', 'item_id', 'recipient_id', 'container_id',
            'anchor_id', 'from_anchor_id', 'relation', 'quantity', 'minutes',
            'to_state', 'outfit', 'activity', 'utterance', 'social_purpose', 'exit_index', 'depends_on']);
        if (!object(step) || Object.keys(step).some(key => !allowed.has(key))
            || !kinds.includes(step.kind) || typeof step.source_quote !== 'string'
            || !step.source_quote.trim() || step.source_quote.length > 5000) {
            fail('invalid_intent_step', index); continue;
        }
        const at = input.indexOf(step.source_quote, cursor);
        if (at < 0) fail('source_quote_out_of_order_or_missing', index);
        else cursor = at + step.source_quote.length;
        if (step.actor_id !== undefined && (!id(step.actor_id) || !references.has(step.actor_id)))
            fail('unknown_intent_actor', index);
        // A player's description or request never commits an autonomous NPC
        // action. NPC decisions use the goal/scene path and its own witnesses.
        if (step.actor_id && step.actor_id !== 'player')
            fail('unconfirmed_npc_actor', index);
        if (step.target_ids !== undefined) {
            if (!Array.isArray(step.target_ids) || step.target_ids.length > 8)
                fail('unknown_intent_target', index);
            else {
                const resolved = step.target_ids.map(value => {
                    const npc = resolveNpc(value);
                    return npc.id || npc.ambiguous || !['observation', 'interaction'].includes(step.kind)
                        ? npc : uniqueReference(value, referenceEntries);
                });
                if (resolved.some(target => !target.id)) fail(resolved.some(target => target.ambiguous)
                    ? 'ambiguous_intent_target' : 'unknown_intent_target', index);
                else resolvedTargetLists.set(index, resolved.map(target => target.id));
            }
        }
        if (step.destination_id !== undefined && (!id(step.destination_id)
            || !referenceEntries.some(entry => entry.id === step.destination_id
                && (!entry.type || entry.type === 'location')))) {
            const location = uniqueReference(step.destination_id, referenceEntries.filter(entry =>
                entry.type === 'location' || entry.kind === 'location'), true);
            if (location.id) step.destination_id = location.id;
            else fail(location.ambiguous ? 'ambiguous_intent_destination'
                : 'unknown_intent_destination', index);
        }
        if (step.exit_index !== undefined && (!Number.isInteger(step.exit_index)
            || step.exit_index < 0 || step.exit_index > 499)) fail('invalid_intent_exit', index);
        if (step.target_id !== undefined) {
            const target = resolveNpc(step.target_id);
            // Observation can describe a part of the scene without claiming a
            // registered, stateful entity. Keep its source span, but do not
            // promote an unregistered description to a persistent target.
            const freeObservation = step.kind === 'observation'
                && typeof step.target_id === 'string' && !!step.target_id.trim()
                && !target.ambiguous;
            const named = !target.id && !target.ambiguous
                ? uniqueReference(step.target_id, referenceEntries) : target;
            if (!named.id && !freeObservation) fail(named.ambiguous
                ? 'ambiguous_intent_target' : 'unknown_intent_target', index);
            else resolvedTargets.set(index, named.id);
        }
        if (step.item_id !== undefined) {
            const value = typeof step.item_id === 'string' ? step.item_id.trim() : '';
            const key = value.normalize('NFKC').toLocaleLowerCase();
            if (!value || value.length > 160 || !itemIds.has(value)
                && itemNames.get(key) !== 1)
                fail(itemNames.get(key) > 1 ? 'ambiguous_intent_item' : 'unknown_intent_item', index);
            else resolvedItemIds.set(index, itemIds.has(value) ? value : itemCanonical.get(key));
        }
        if (step.recipient_id !== undefined) {
            const recipient = resolveNpc(step.recipient_id, true);
            if (!recipient.id) fail(recipient.ambiguous
                ? 'ambiguous_intent_recipient' : 'unknown_intent_recipient', index);
            else resolvedRecipients.set(index, recipient.id);
        }
        if (step.container_id !== undefined) {
            const key = typeof step.container_id === 'string'
                ? step.container_id.normalize('NFKC').toLocaleLowerCase().trim() : '';
            const matching = referenceEntries.filter(entry => entry.interactable && id(entry.id)
                && [entry.id, entry.name,
                    ...(Array.isArray(entry.aliases) ? entry.aliases : [])]
                    .some(name => typeof name === 'string'
                        && name.normalize('NFKC').toLocaleLowerCase().trim() === key));
            const ids = [...new Set(matching.map(entry => entry.id))];
            if (step.kind !== 'transfer' || step.operation !== 'drop' || ids.length !== 1)
                fail(ids.length > 1 ? 'ambiguous_intent_container'
                    : 'unknown_intent_container', index);
            else resolvedContainerIds.set(index, ids[0]);
        }
        for (const [field, destination] of [['anchor_id', resolvedAnchorIds],
            ['from_anchor_id', resolvedSourceAnchorIds]]) if (step[field] !== undefined) {
            const anchor = uniqueReference(step[field], referenceEntries.filter(entry =>
                entry.type !== 'location' && entry.kind !== 'location'
                && entry.type !== 'npc' && entry.type !== 'item'));
            if (!anchor.id) fail(anchor.ambiguous ? 'ambiguous_intent_anchor'
                : 'unknown_intent_anchor', index);
            else destination.set(index, anchor.id);
        }
        if (step.operation !== undefined && !operations.includes(step.operation))
            fail('unknown_intent_operation', index);
        if (step.social_purpose !== undefined && (!['speech', 'question'].includes(step.kind)
            || !['conversation', 'action_request'].includes(step.social_purpose)))
            fail('invalid_social_purpose', index);
        if (step.kind === 'travel' && !step.destination_id)
            fail('travel_destination_required', index);
        // A model may preserve the player's condition in source_quote while
        // omitting its dependency. Do not execute the dependent step as a
        // separate action after the first one fails.
        if (index > 0 && step.kind !== 'context'
            && /\bif\s+(?:that|this|it)\s+(?:succeeds|works|is successful)\b|\bwenn\s+das\s+(?:gelingt|klappt|funktioniert)\b/iu
                .test(step.source_quote)
            && !step.depends_on?.length) fail('conditional_dependency_required', index);
        if (step.kind === 'transfer' && (!['take', 'drop', 'give', 'consume', 'move'].includes(step.operation)
            || !step.item_id || step.operation === 'give' && !step.recipient_id
            || step.operation === 'move' && !step.anchor_id))
            fail('invalid_transfer_intent', index);
        if (step.anchor_id && !['drop', 'move'].includes(step.operation)
            || step.from_anchor_id && !['take', 'move'].includes(step.operation)
            || step.relation && !step.anchor_id)
            fail('invalid_transfer_placement', index);
        if (step.relation && !['on', 'under', 'near'].includes(step.relation))
            fail('invalid_intent_relation', index);
        if (step.kind === 'interaction' && (!['open', 'close', 'lock', 'unlock', 'use', 'interact', 'approach']
            .includes(step.operation) || !step.target_id))
            fail('invalid_interaction_intent', index);
        if (step.kind === 'interaction' && step.operation === 'approach'
            && physicalActionCue.test(step.source_quote))
            fail('approach_cannot_resolve_contact', index);
        if ((step.kind === 'speech' || step.kind === 'question')
            && typeof step.utterance !== 'string') fail('missing_intent_utterance', index);
        // An unspecified wait uses the existing turn clock. It does not grant
        // arbitrary extra time or assert that the awaited event occurred.
        if (step.kind === 'appearance' && (typeof step.outfit !== 'string'
            || !step.outfit.trim() || step.outfit.length > 160
            || !step.source_quote.includes(step.outfit))) fail('invalid_appearance_intent', index);
        if (step.kind === 'activity' && (typeof step.activity !== 'string'
            || !step.activity.trim() || step.activity.length > 180
            || !step.source_quote.includes(step.activity))) fail('invalid_activity_intent', index);
        // A generic action cannot stand in for a typed physical mutation.
        // This also covers a model that hides an unknown object behind `other`.
        if (['other', 'activity', 'gesture'].includes(step.kind)
            && /(?<![\p{L}\p{N}])(?:öffn\w*|schließ\w*|schliess\w*|verriegel\w*|entriegel\w*|zerstör\w*|reparier\w*|nehm\w*|open\w*|clos\w*|lock\w*|unlock\w*|destroy\w*|repair\w*|take|grab|drop|pick\s+up|heb\w*\s+auf)(?![\p{L}\p{N}])/iu
            .test(step.source_quote)) fail('untyped_physical_interaction', index);
        if (step.depends_on !== undefined && (!Array.isArray(step.depends_on)
            || step.depends_on.length > 8 || step.depends_on.some(dependency =>
                !object(dependency) || Object.keys(dependency).some(key =>
                    !['step_index', 'outcome'].includes(key))
                || !Number.isInteger(dependency.step_index) || dependency.step_index < 0
                || dependency.step_index >= index || intent.steps[dependency.step_index]?.kind === 'context'
                || dependency.outcome !== 'succeeded')))
            fail('invalid_intent_dependency', index);
        if (step.quantity !== undefined && (!Number.isInteger(step.quantity)
            || step.quantity < 1 || step.quantity > 100)) fail('invalid_intent_quantity', index);
        if (step.minutes !== undefined && (!Number.isInteger(step.minutes)
            || step.minutes < 1 || step.minutes > 10080)) fail('invalid_intent_duration', index);
        if (step.utterance !== undefined && (typeof step.utterance !== 'string'
            || !step.utterance.trim() || step.utterance.length > 5000
            || !step.source_quote.includes(step.utterance)))
            fail('utterance_not_in_source_quote', index);
    }
    const activeSteps = intent.steps.filter(step => step?.kind !== 'context');
    const simultaneous = /\b(?:gleichzeitig|zeitgleich|simultan|at\s+the\s+same\s+time|simultaneously)\b/iu.test(input);
    const alternatives = /\b(?:entweder|either)\b/iu.test(input)
        && /\b(?:oder|or)\b/iu.test(input);
    if (alternatives && activeSteps.length > 1)
        fail('unresolved_alternative_actions');
    const locations = referenceEntries.filter(entry => entry.id
        && (entry.type === 'location' || entry.kind === 'location'));
    const locationNamedIn = (quote, locationId) => {
        const location = locations.find(entry => entry.id === locationId);
        if (!location) return false;
        const folded = String(quote || '').normalize('NFKC').toLocaleLowerCase();
        return [location.id, location.name, ...(location.aliases || [])]
            .filter(value => typeof value === 'string' && value.trim())
            .some(value => folded.includes(value.normalize('NFKC').toLocaleLowerCase()));
    };
    const travel = activeSteps.filter(step => step.kind === 'travel');
    if (simultaneous && new Set(travel.map(step => step.destination_id)).size > 1)
        fail('simultaneous_location_conflict');
    const explicitSequence = /\b(?:zuerst|danach|dann|anschließend|spaeter|später|first|then|afterwards)\b/iu
        .test(input);
    for (const movement of travel) {
        if (movement.destination_id === context.currentLocationId) continue;
        if ((simultaneous || !explicitSequence) && activeSteps.some(step => step.kind === 'activity'
            && /\b(?:bleib\w*|verweil\w*|stay\w*|remain\w*)\b/iu.test(step.source_quote)
            && (locationNamedIn(step.source_quote, context.currentLocationId)
                || /\b(?:hier|here)\b/iu.test(step.source_quote)))) {
            fail('simultaneous_location_conflict');
            break;
        }
    }
    if (simultaneous) for (let left = 0; left < activeSteps.length; left++)
        for (let right = left + 1; right < activeSteps.length; right++) {
            const a = activeSteps[left], b = activeSteps[right];
            if (a.kind === 'interaction' && b.kind === 'interaction'
                && a.target_id === b.target_id
                && (a.operation === 'open' && b.operation === 'close'
                    || a.operation === 'close' && b.operation === 'open'
                    || a.operation === 'lock' && b.operation === 'unlock'
                    || a.operation === 'unlock' && b.operation === 'lock'))
                fail('simultaneous_object_state_conflict');
            if (a.kind === 'transfer' && b.kind === 'transfer'
                && a.item_id === b.item_id)
                fail('simultaneous_item_transfer_conflict');
            if (a.kind === 'wait' && b.kind === 'wait'
                && a.minutes && b.minutes && a.minutes !== b.minutes)
                fail('simultaneous_time_conflict');
        }
    return { ok: errors.length === 0, errors,
        intent: errors.length ? null : { protocol: intent.protocol, steps: intent.steps.map((step, index) => ({
            source_quote: step.source_quote, kind: step.kind,
            ...(step.actor_id ? { actor_id: step.actor_id } : {}),
            ...(step.target_ids ? { target_ids: resolvedTargetLists.get(index) || [...step.target_ids] } : {}),
            ...(step.social_purpose ? { social_purpose: step.social_purpose } : {}),
            ...(step.destination_id ? { destination_id: step.destination_id } : {}),
            ...(Number.isInteger(step.exit_index) ? { exit_index: step.exit_index } : {}),
            ...(step.operation ? { operation: step.operation } : {}),
            ...(step.target_id && resolvedTargets.get(index)
                ? { target_id: resolvedTargets.get(index) } : {}),
            ...(step.item_id ? { item_id: resolvedItemIds.get(index) || step.item_id } : {}),
            ...(step.recipient_id ? { recipient_id: resolvedRecipients.get(index) || step.recipient_id } : {}),
            ...(step.container_id ? { container_id: resolvedContainerIds.get(index) || step.container_id } : {}),
            ...(step.anchor_id ? { anchor_id: resolvedAnchorIds.get(index) || step.anchor_id } : {}),
            ...(step.from_anchor_id ? { from_anchor_id: resolvedSourceAnchorIds.get(index)
                || step.from_anchor_id } : {}),
            ...(step.relation ? { relation: step.relation } : {}),
            ...(step.quantity ? { quantity: step.quantity } : {}),
            ...(step.minutes ? { minutes: step.minutes } : {}),
            ...(step.to_state ? { to_state: step.to_state } : {}),
            ...(step.outfit ? { outfit: step.outfit } : {}),
            ...(step.activity ? { activity: step.activity } : {}),
            ...(step.depends_on?.length ? { depends_on: step.depends_on.map(dependency => ({
                step_index: dependency.step_index, outcome: dependency.outcome })) } : {}),
            ...(step.utterance ? { utterance: step.utterance } : {})
        })) } };
}
function fromLinkedActions(actions, input) {
    if (!Array.isArray(actions)) return { ok: false, errors: [{ reason: 'invalid_linked_actions' }] };
    const converted = actions.map(action => ({ source_quote: action.request, kind:
        ({ physical: 'interaction', travel: 'travel', speech: 'speech', question: 'question',
            observation: 'observation', wait: 'wait', gesture: 'gesture', other: 'other' })[action.kind] || 'other',
        ...(action.kind === 'speech' ? { utterance: String(action.request || '') } : {}),
        ...(action.action_effects?.actor_move?.[0]?.actor_id
            ? { actor_id: action.action_effects.actor_move[0].actor_id } : {}),
        ...((action.action_effects?.actor_move || []).at(-1)?.to_location_id
            ? { destination_id: action.action_effects.actor_move.at(-1).to_location_id } : {}) }));
    return validate({ protocol: 'resolved_intent_v1', steps: converted }, { input,
        references: actions.flatMap(action => [action.action_effects?.actor_move?.[0]?.actor_id,
            ...((action.action_effects?.actor_move || []).map(move => move.to_location_id))]
            .filter(Boolean).map(id => ({ id }))) });
}
const api = { schema, validate, normalizeProposal, bindLocalApproaches,
    splitCoordinatedTransfers, sourceSpan, recoverDialogue,
    itemUseReachFailure, fromLinkedActions, kinds, operations };
root.HordeResolvedIntent = api;
if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
