/* Optional semantic interpretation, mandatory engine-side proof and identity.
 * This module has no model, DOM, storage or mutation dependencies. */
(function (root) {
'use strict';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const key = value => String(value || '').normalize('NFKC').toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const id = value => typeof value === 'string' && /^[a-z][a-z0-9_:-]{0,119}$/i.test(value);
const hash = value => {
    let result = 2166136261;
    for (const char of String(value)) result = Math.imul(result ^ char.charCodeAt(0), 16777619) >>> 0;
    return result.toString(36);
};
function rules(world) {
    const raw = object(world?.gameRules?.objectSemantics) ? world.gameRules.objectSemantics : {};
    return { allowOrdinary: raw.allowOrdinary !== false,
        maxTechnologyLevel: Number.isInteger(raw.maxTechnologyLevel)
            ? Math.max(0, Math.min(5, raw.maxTechnologyLevel)) : 5,
        allowSupernatural: raw.allowSupernatural !== false,
        exclusions: Array.isArray(raw.exclusions) ? raw.exclusions.filter(entry => object(entry)
            && id(entry.id)).slice(0, 100) : [],
        exceptions: Array.isArray(raw.exceptions) ? raw.exceptions.filter(entry => object(entry)
            && id(entry.id)).slice(0, 100) : [] };
}
function validateRules(raw) {
    if (!object(raw)) throw new Error('Object rules must be an object');
    if (raw.allowOrdinary !== undefined && typeof raw.allowOrdinary !== 'boolean'
        || raw.allowSupernatural !== undefined && typeof raw.allowSupernatural !== 'boolean'
        || raw.maxTechnologyLevel !== undefined && (!Number.isInteger(raw.maxTechnologyLevel)
            || raw.maxTechnologyLevel < 0 || raw.maxTechnologyLevel > 5))
        throw new Error('Object rule settings are invalid');
    for (const type of ['exceptions', 'exclusions']) {
        if (raw[type] === undefined) continue;
        if (!Array.isArray(raw[type]) || raw[type].length > 100)
            throw new Error(`${type} must be a list of at most 100 rules`);
        for (const entry of raw[type])
            if (!object(entry) || !id(entry.id)
                || typeof entry.name !== 'string' || !entry.name.trim()
                || entry.name.length > 160
                || entry.locationId !== undefined && !id(entry.locationId)
                || entry.aliases !== undefined && (!Array.isArray(entry.aliases)
                    || entry.aliases.length > 20 || entry.aliases.some(alias =>
                        typeof alias !== 'string' || !alias.trim() || alias.length > 160)))
                throw new Error(`${type} contains an invalid object rule`);
    }
    return raw;
}
function objectiveText(message) {
    // A mixed passage may report a character's unquoted belief. Without
    // passage-level provenance it cannot prove the object's existence.
    if (message?.speechAttributions?.some(speech => speech?.speaker !== 'player'))
        return '';
    return String(message?.text || '').replace(/„[^“]*“|“[^”]*”|"[^"]*"|«[^»]*»/gu, ' ');
}
function evidence(world, session, locationId) {
    const place = (world?.locations || []).find(entry => entry.id === locationId);
    const result = [];
    if (place?.description) result.push({ id: `author_location_${locationId}`,
        source: 'author', text: String(place.description).slice(0, 4000) });
    if (place?.appearance) result.push({ id: `author_appearance_${locationId}`,
        source: 'author', text: String(place.appearance).slice(0, 4000) });
    for (const [index, event] of (session?.turnEvents || []).slice(-100).entries())
        if (event?.committed === true && event.location_id === locationId
            && ['discovery', 'environment', 'interaction', 'inventory'].includes(event.type))
            result.push({ id: `committed_event_${event.id || index}`,
                source: 'event', text: JSON.stringify(event).slice(0, 2000) });
    for (const [index, message] of (session?.history || []).slice(-30).entries())
        if (message?.role === 'dm' && message.location === locationId
            && message.stateSource !== 'frozen_no_receipt') {
            const text = objectiveText(message);
            if (text.trim()) result.push({ id: `committed_scene_${message.id || index}`,
                source: 'scene', text: text.slice(0, 4000) });
        }
    return result;
}
function schema() {
    return { type: 'object', additionalProperties: false,
        required: ['source_quote', 'name', 'concept_key', 'classification', 'kind',
            'place_fit', 'technology_level', 'supernatural', 'special', 'operation',
            'desired_state', 'evidence_id', 'evidence_quote', 'evidence_relation',
            'evidence_term', 'rule_id', 'response'],
        properties: {
            source_quote: { type: 'string', maxLength: 5000 },
            name: { type: 'string', maxLength: 160 },
            concept_key: { type: 'string', maxLength: 160 },
            classification: { type: 'string', enum: ['existing', 'established',
                'ordinary', 'special', 'incompatible', 'ambiguous', 'unknown'] },
            kind: { type: 'string', enum: ['item', 'interactable'] },
            place_fit: { type: 'string', enum: ['strong', 'possible', 'poor'] },
            technology_level: { type: 'integer', minimum: 0, maximum: 5 },
            supernatural: { type: 'boolean' }, special: { type: 'boolean' },
            operation: { type: 'string', enum: ['search', 'take', 'manipulate', 'observe'] },
            desired_state: { type: 'string', maxLength: 80 },
            evidence_id: { type: 'string', maxLength: 160 },
            evidence_quote: { type: 'string', maxLength: 500 },
            evidence_relation: { type: 'string', enum: ['direct', 'context', 'none'] },
            evidence_term: { type: 'string', maxLength: 160 },
            rule_id: { type: 'string', maxLength: 120 },
            existing_id: { type: 'string', maxLength: 120 },
            response: { type: 'string', maxLength: 1200 }
        } };
}
function resolve(proposal, { input, world, session, locationId, target }) {
    const denied = (reason, status = 'unknown') => ({ status, reason });
    if (!object(proposal) || typeof proposal.source_quote !== 'string'
        || !proposal.source_quote.trim() || !String(input).includes(proposal.source_quote)
        || !String(proposal.name || '').trim() || !key(proposal.concept_key)
        || !['item', 'interactable'].includes(proposal.kind)
        || !['search', 'take', 'manipulate', 'observe'].includes(proposal.operation)
        || !['direct', 'context', 'none'].includes(proposal.evidence_relation)
        || typeof proposal.evidence_term !== 'string'
        || !['existing', 'established', 'ordinary', 'special', 'incompatible',
            'ambiguous', 'unknown'].includes(proposal.classification))
        return denied('invalid_semantic_assessment');
    const place = (world?.locations || []).find(entry => entry.id === locationId);
    if (!place) return denied('unknown_location');
    const entities = (world?.entities || []).filter(entry => entry.id && entry.name
        && ['item', 'interactable'].includes(entry.type)
        && (session?.entityStates?.[entry.id]?.location || entry.locationId
            || entry.startLocation) === locationId);
    const named = entities.filter(entry => [entry.name, ...(entry.aliases || [])]
        .some(label => key(label) === key(proposal.name) || key(label) === key(target)));
    const exact = proposal.existing_id
        ? entities.filter(entry => entry.id === proposal.existing_id) : named;
    if (exact.length > 1 || named.length > 1 && !proposal.existing_id)
        return denied('ambiguous_existing_object', 'ambiguous');
    if (exact.length === 1) return { status: 'existing', objectId: exact[0].id,
        name: exact[0].name, kind: exact[0].type };
    if (proposal.existing_id) return denied('unverified_existing_id');
    const sameConcept = entities.filter(entry => entry.contextualOrigin?.concept
        === key(proposal.concept_key));
    if (sameConcept.length > 1) return denied('ambiguous_existing_object', 'ambiguous');
    if (sameConcept.length === 1) return [proposal.name, target].some(label =>
        key(label) === key(sameConcept[0].name))
        ? { status: 'existing', objectId: sameConcept[0].id,
            name: sameConcept[0].name, kind: sameConcept[0].type }
        : denied('possible_existing_alias', 'ambiguous');
    const policy = rules(world);
    const matchesRule = entry => (!entry.locationId || entry.locationId === locationId)
        && [entry.name, ...(entry.aliases || [])].some(label => key(label)
            && (key(label) === key(proposal.name) || key(label) === key(target)));
    const excluded = policy.exclusions.find(entry => matchesRule(entry)
        || (!entry.locationId || entry.locationId === locationId)
            && entry.id === proposal.rule_id);
    if (excluded) return denied('authored_exclusion', 'excluded');
    const exception = policy.exceptions.find(matchesRule);
    if (proposal.classification === 'ambiguous') return denied('ambiguous_object', 'ambiguous');
    if (proposal.classification === 'incompatible') return denied('world_incompatible', 'excluded');
    const sources = evidence(world, session, locationId);
    const cited = sources.find(entry => entry.id === proposal.evidence_id
        && typeof proposal.evidence_quote === 'string'
        && proposal.evidence_quote.trim()
        && entry.text.includes(proposal.evidence_quote));
    // The model identifies the exact noun phrase across languages; the engine
    // checks that it occurs in the cited objective quotation. General room
    // context supports plausibility but never proves an individual object.
    const term = String(proposal.evidence_term || '').trim();
    const established = !!cited && proposal.evidence_relation === 'direct'
        && !!term && proposal.evidence_quote.includes(term)
        && ['established', 'special', 'ordinary'].includes(proposal.classification);
    if (proposal.classification === 'established' && !established)
        return denied('unverified_established_object');
    if (proposal.classification === 'special' && !established && !exception)
        return denied('special_object_requires_authored_basis', 'excluded');
    if (!exception && (proposal.supernatural && !policy.allowSupernatural
        || !Number.isInteger(proposal.technology_level)
        || proposal.technology_level > policy.maxTechnologyLevel))
        return denied('world_profile_conflict', 'excluded');
    if (!exception && proposal.special && !established)
        return denied('special_object_requires_authored_basis', 'excluded');
    if (proposal.classification === 'unknown') return denied('insufficient_object_evidence');
    if (proposal.classification === 'ordinary' && !policy.allowOrdinary && !established)
        return denied('ordinary_generation_disabled', 'excluded');
    if (proposal.classification === 'ordinary' && proposal.place_fit === 'poor'
        && !established)
        return denied('poor_place_fit');
    if (!established && !exception && proposal.classification !== 'ordinary')
        return denied('insufficient_object_evidence');
    // A new ordinary object is a possibility, not a player entitlement. The
    // stable decision prevents rerolling the same request across turns.
    const concept = key(proposal.concept_key);
    const identity = `${world.id}|${session.id}|${locationId}|${concept}`;
    const prior = session?.contextualObjectDecisions?.[identity];
    const chance = proposal.place_fit === 'strong' ? 0.85 : 0.5;
    const present = established || !!exception || prior?.present === true
        || (!prior && parseInt(hash(identity), 36) / 0x100000000 < chance);
    if (!present) return denied('ordinary_object_not_found', 'absent');
    return { status: established ? 'established' : 'plausible',
        objectId: `ctx_${hash(identity)}`, name: proposal.name.trim(),
        concept, kind: proposal.kind, operation: proposal.operation,
        desiredState: String(proposal.desired_state || '').trim(),
        response: String(proposal.response || '').trim().slice(0, 1200),
        source: cited?.source || (exception ? 'author_exception' : 'world_plausibility'),
        evidenceId: cited?.id || exception?.id || '', identity,
        technologyLevel: proposal.technology_level,
        special: proposal.special === true };
}
const api = { schema, rules, validateRules, evidence, resolve };
root.HordeContextualObjectResolution = api;
if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
