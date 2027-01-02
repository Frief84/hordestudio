/* Existing implementation relocated; live application ports. */
(function (__hordeExtractRoot__) {
function create(__hordeExtractPorts__) {
function worldConfirmedMovementNarrativeConflicts(world, before, after, preflight, prose) {
    const view = (0, __hordeExtractPorts__.worldForSession)(world, after);
    const target = (0, __hordeExtractPorts__.getLocationRef)(view, preflight.intent?.targetId);
    const origin = (0, __hordeExtractPorts__.getLocationRef)(view, before.playerLocation);
    const visible = (0, __hordeExtractPorts__.stripSpokenDialogue)(prose);
    const confirmedPlaces = new Set(preflight.status === 'succeeded'
        && Array.isArray(preflight.intent?.path)
        && preflight.intent.path[0] === before.playerLocation
        && preflight.intent.path.at(-1) === after.playerLocation
        ? preflight.intent.path : []);
    const targetMention = target?.name
        ? visible.toLocaleLowerCase().lastIndexOf(target.name.toLocaleLowerCase()) : -1;
    const laterRouteClaim = location => targetMention >= 0 && location?.name
        && visible.toLocaleLowerCase().lastIndexOf(location.name.toLocaleLowerCase())
            > targetMention;
    const conflicts = (0, __hordeExtractPorts__.worldFinalNarrativeConflicts)(view, before, after, prose, '', null)
        .filter(item => !(item.reason === 'uncommitted_player_location_claim'
            && confirmedPlaces.has(item.detail)
            && !laterRouteClaim((0, __hordeExtractPorts__.getLocationRef)(view, item.detail))));
    if (preflight.intent?.speech?.quote
        && !String(prose).includes(preflight.intent.speech.quote))
        conflicts.push({ reason: 'missing_confirmed_player_speech',
            detail: preflight.intent.speech.quote });
    const supportedObjects = [origin?.description, target?.description,
        ...(origin?.exits || []).map(exit => `${exit?.requiredItem || ''} ${exit?.lockKeyItem || ''}`),
        ...(after.inventory || []).map(item => globalThis.HordeRpgMechanics?.itemName(item)
            || item?.name || String(item || '')),
        ...(view.entities || []).filter(entity => [before.playerLocation,
            after.playerLocation].includes(after.entityStates?.[entity.id]?.location
                || entity.locationId || entity.startLocation))
            .map(entity => entity.name)].join(' ').toLocaleLowerCase();
    for (const aliases of [
        ['lampe', 'lamp', 'lámpara', 'lampara'],
        ['kerze', 'candle', 'bougie', 'vela'],
        ['fenster', 'window', 'fenêtre', 'ventana'],
        ['truhe', 'chest', 'coffre', 'cofre'],
        ['tisch', 'table', 'mesa'],
        ['stuhl', 'chair', 'chaise', 'silla'],
        ['schlüssel', 'key', 'clé', 'llave']
    ]) {
        const supported = aliases.some(alias => supportedObjects.includes(alias));
        for (const object of aliases) {
            const hit = new RegExp(`(?:^|[^\\p{L}])${object}(?:$|[^\\p{L}])`, 'iu')
                .exec(visible);
            if (hit && !supported
                && !/\b(?:wie|like|comme|como)\s+(?:ein|eine|a|an|un|une|una)\s*$/iu.test(visible.slice(
                    Math.max(0, hit.index - 20), hit.index)))
                conflicts.push({ reason: 'unsupported_scene_object', detail: object });
        }
    }
    const escape = value => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const names = (view.locations || []).filter(location => location?.name);
    const claimAt = location => new RegExp(`\\b(?:du|ich|frieder|die\\s+spielfigur)\\b[^.!?]{0,65}\\b(?:geh(?:e|st|t)?|komm(?:e|st|t)?|lauf(?:e|st|t)?|kehr(?:e|st|t|en)?|betritt|betreten|erreich(?:e|st|t)|gelang(?:e|st|t)|tritt|ankomm(?:e|st|t)?)\\b[^.!?]{0,65}\\b${escape(location.name)}\\b|\\b${escape(location.name)}\\b[^.!?]{0,45}\\b(?:erreich(?:e|st|t)|betritt|betreten|angekommen)\\b`, 'iu');
    for (const location of names) if (location.id !== after.playerLocation
        && (!confirmedPlaces.has(location.id) || laterRouteClaim(location))
        && claimAt(location).test(visible)
        && !/(?:nicht|nie|noch nicht|vergeblich|versuch(?:e|st|t)?|möcht(?:e|est|et)?|würde|könnt(?:e|est|et)?|vor|bevor)\b/iu.test(visible))
        conflicts.push({ reason: 'uncommitted_player_location_claim', detail: location.id });
    if (preflight.status !== 'succeeded' && target && target.id !== before.playerLocation
        && claimAt(target).test(visible)
        && !/(?:nicht|nie|noch nicht|vergeblich|versuch(?:e|st|t)?|möcht(?:e|est|et)?|würde|könnt(?:e|est|et)?|vor|bevor)\b/iu.test(visible))
        conflicts.push({ reason: 'contradicted_blocked_move', detail: target.id });
    if (preflight.status === 'already_satisfied' && origin
        && /\b(?:verlässt|verlass(?:e|en|t)|geht hinaus|tritt hinaus|moves away|leaves)\b/iu.test(visible))
        conflicts.push({ reason: 'invented_departure', detail: origin.id });
    if (preflight.status === 'blocked'
        && /(?:tür|tor|door|gate)[^.!?]{0,45}(?:öffnet sich|öffnet|ist offen|springt auf|opens|unlocks|swings open)|(?:öffnest|öffnet|entsperrst|entriegelst|open|unlock)[^.!?]{0,45}(?:tür|tor|door|gate)/iu.test(visible)
        && !/\b(?:nicht|nie|no|not|cannot|can't|versuch|try|tried|refus|bleibt|stays)\b/iu.test(visible))
        conflicts.push({ reason: 'uncommitted_door_opening', detail: target?.id || '' });
    if (/\b(?:findet|findest|nimmt|nimmst|erhält|erhältst|bekommt|bekommst|hebt|steckt|finds?|takes?|receives?|picks? up)\b[^.!?]{0,55}\b(?:schlüssel|key|gegenstand|item|münze|coin)\b/iu.test(visible)
        && !/\b(?:nicht|nie|no|not|versuch|try|tried|could|would)\b/iu.test(visible))
        conflicts.push({ reason: 'uncommitted_item_change', detail: 'narrated item acquisition' });
    for (const npc of (0, __hordeExtractPorts__.sessionNpcs)(view, after)) if (npc?.name
        && new RegExp(`\\b${escape(npc.name)}\\b[^.!?]{0,65}\\b(?:folgt|begleitet|öffnet|entsperrt|reicht|gibt|nimmt|verlässt|betritt|geht|follows?|joins?|opens?|unlocks?|hands?|gives?|takes?|leaves?|enters?)\\b`, 'iu').test(visible)
        && !/\b(?:nicht|nie|no|not|versuch|try|tried|could|would)\b/iu.test(visible))
        conflicts.push({ reason: 'uncommitted_npc_action', detail: npc.id });
    return conflicts;
}

function buildWorldDeterministicMoveDraft(world, sess, preflight, request, bound = false) {
    if (preflight?.status !== 'executable' || preflight.intent?.kind !== 'move') return null;
    const view = (0, __hordeExtractPorts__.worldForSession)(world, sess);
    const fromId = sess.playerLocation, toId = preflight.intent.targetId;
    const exitIndex = preflight.intent?.exitIndex;
    const path = Number.isInteger(exitIndex) ? [fromId, toId]
        : (0, __hordeExtractPorts__.findWorldTravelPath)(view, fromId, toId, { session: sess });
    if (!Array.isArray(path) || path.length < 2 || path.length > 32) return null;
    const legs = path.slice(1).map((nextId, index) => (0, __hordeExtractPorts__.worldActorTravelLeg)(view, sess,
        'player', path[index], nextId, index === 0 && Number.isInteger(exitIndex)
            ? { exitIndex } : {}));
    if (legs.some(leg => !leg || leg.cost)) return null;
    const travelMinutes = legs.reduce((total, leg) => total + leg.travelTime, 0);
    const startMinute = (0, __hordeExtractPorts__.getWorldTimeData)(world, sess).currentTotalMinutes;
    const nextMinute = (0, __hordeExtractPorts__.getWorldTimeData)(world, { ...(0, __hordeExtractPorts__.safeJsonClone)(sess),
        turnCount: (Number(sess.turnCount) || 1) + 1 }).currentTotalMinutes;
    const availableMinutes = Math.max(0, nextMinute - startMinute);
    const additionalMinutes = Math.max(0, Math.ceil(travelMinutes - availableMinutes));
    // Server-bound turns have already advanced the ordinary step. Their executor
    // consumes that included time from an explicit time_advance effect, so the
    // effect must carry the full journey duration rather than only the surplus.
    const effectMinutes = additionalMinutes ? (bound
        ? Math.ceil(travelMinutes) : additionalMinutes) : 0;
    if (additionalMinutes > 10080) return null;
    const movementOptions = Number.isInteger(exitIndex) ? { exitIndex } : {};
    for (let index = 0; index < legs.length; index++) {
        const verdict = (0, __hordeExtractPorts__.worldLinkedMovementVerdict)(world, sess, 'player', path[index],
            path[index + 1], index === 0 ? movementOptions : {},
            startMinute - availableMinutes - additionalMinutes);
        if (!verdict.ok) return null;
    }
    const companions = (0, __hordeExtractPorts__.sessionNpcs)(view, sess).filter(npc =>
        sess.entityStates?.[npc.id]?.followingPlayer === true
        && sess.entityStates[npc.id].location === fromId);
    for (const npc of companions) {
        for (let index = 0; index < legs.length; index++) {
            const verdict = (0, __hordeExtractPorts__.worldLinkedMovementVerdict)(world, sess, npc.id,
                path[index], path[index + 1], { accompanyingPlayer: true,
                    ...(index === 0 ? movementOptions : {}) },
                startMinute - availableMinutes - additionalMinutes);
            if (!verdict.ok) return null;
        }
    }
    preflight.intent.path = path.slice();
    const target = (0, __hordeExtractPorts__.getLocationRef)(view, toId);
    if (!target) return null;
    const actionId = 'p0_move', passageId = 'p0_arrival';
    const companionIds = companions.map(npc => npc.id);
    const text = (0, __hordeExtractPorts__.worldMovementFallback)('succeeded', target.name, world);
    const speech = preflight.intent.speech;
    const movementRequest = speech
        ? String(request).slice(preflight.intent.sourceSpan[0],
            preflight.intent.sourceSpan[1]).trim() : request;
    const speechText = speech ? (0, __hordeExtractPorts__.worldSpeechFallback)(speech.quote, world) : '';
    const speechActionId = 'p0_speech', speechPassageId = 'p0_utterance';
    const effects = { ...(effectMinutes
                ? { time_advance: [{ minutes: effectMinutes }] } : {}),
                actor_move: path.slice(1).map((nextId, index) => ({
                    actor_id: 'player', to_location_id: nextId,
                    ...(index === 0 && Number.isInteger(exitIndex)
                        ? { exit_index: exitIndex } : {}),
                    ...(companionIds.length ? { companion_ids: companionIds } : {}) })) };
    const events = [...(effectMinutes ? [{ type: 'time', actor_id: 'player',
            status: 'completed', minutes_elapsed: effectMinutes,
            action_id: actionId, passage_id: passageId }] : []),
            ...path.slice(1).flatMap((nextId, index) =>
                ['player', ...companionIds].map(actorId => ({
                    type: 'movement', actor_id: actorId, status: 'completed',
                    from_location_id: path[index], to_location_id: nextId,
                    action_id: actionId, passage_id: passageId })))];
    if (bound) return { protocol: 'scene_draft_v3', actions: [{
        request: movementRequest, kind: 'travel', status: 'resolved',
        response: [{ text, events: events.map(({ action_id, passage_id, ...event }) => event) }],
        effects
    }, ...(speech ? [{ request: speech.request, kind: 'speech', status: 'resolved',
        response: [{ text: speechText, speech: [{ speaker: 'player',
            listeners: ['player'], quote: speech.quote }] }], effects: {} }] : [])] };
    return { protocol: 'scene_draft_v3',
        narrative: [{ id: passageId, action_id: actionId, text },
            ...(speech ? [{ id: speechPassageId, action_id: speechActionId,
                text: speechText }] : [])],
        actions: [{ action_id: actionId, request: movementRequest, kind: 'travel', status: 'resolved',
            response_id: passageId, action_effects: effects },
            ...(speech ? [{ action_id: speechActionId, request: speech.request,
                kind: 'speech', status: 'resolved', response_id: speechPassageId,
                action_effects: {} }] : [])],
        events,
        effects: {}, speech: speech ? [{ speaker: 'player', listeners: ['player'],
            quote: speech.quote, action_id: speechActionId,
            passage_id: speechPassageId }] : [], commitments: [] };
}

function worldObservationResult(world, session, locationId, step) {
    const view = (0, __hordeExtractPorts__.worldForSession)(world, session);
    const language = (0, __hordeExtractPorts__.worldOutputLanguage)(world);
    const labels = {
        de: { room: name => `Du siehst dich in ${name || 'diesem Raum'} um.`,
            unknown: 'Das beschriebene Ziel ist von hier aus nicht eindeutig zu erkennen.',
            distant: name => `${name} ist von hier aus nicht zu sehen.`,
            hidden: name => `${name} ist von hier aus nicht sichtbar.`,
            door: name => `Durch ${name} kannst du nicht sehen; die Tür ist geschlossen.`,
            clothing: 'Kleidung', activity: 'Gerade', state: 'Zustand',
            visible: name => `${name} ist hier zu sehen.`,
            states: { open: 'offen', closed: 'geschlossen', locked: 'verschlossen',
                on: 'eingeschaltet', off: 'ausgeschaltet' } },
        en: { room: name => `You look around ${name || 'this place'}.`,
            unknown: 'The described target cannot be identified from here.',
            distant: name => `${name} is not visible from here.`,
            hidden: name => `${name} is not visible from here.`,
            door: name => `You cannot see through ${name}; the door is closed.`,
            clothing: 'Clothing', activity: 'Currently', state: 'State',
            visible: name => `${name} is visible here.`, states: {} },
        fr: { room: name => `Vous regardez autour de vous dans ${name || 'cet endroit'}.`,
            unknown: 'La cible décrite ne peut pas être identifiée d’ici.',
            distant: name => `${name} n’est pas visible d’ici.`,
            hidden: name => `${name} n’est pas visible d’ici.`,
            door: name => `Vous ne pouvez pas voir à travers ${name} ; la porte est fermée.`,
            clothing: 'Vêtements', activity: 'En ce moment', state: 'État',
            visible: name => `${name} est visible ici.`,
            states: { open: 'ouvert', closed: 'fermé', locked: 'verrouillé',
                on: 'allumé', off: 'éteint' } },
        es: { room: name => `Miras a tu alrededor en ${name || 'este lugar'}.`,
            unknown: 'No puedes identificar el objetivo descrito desde aquí.',
            distant: name => `${name} no se ve desde aquí.`,
            hidden: name => `${name} no es visible desde aquí.`,
            door: name => `No puedes ver a través de ${name}; la puerta está cerrada.`,
            clothing: 'Ropa', activity: 'Ahora', state: 'Estado',
            visible: name => `${name} es visible aquí.`,
            states: { open: 'abierto', closed: 'cerrado', locked: 'cerrado con llave',
                on: 'encendido', off: 'apagado' } }
    };
    const label = labels[language] || labels.en;
    const location = (view.locations || []).find(item => item.id === locationId);
    const source = String(step?.source_quote || '');
    const ids = [...new Set([...(step?.target_ids || []), step?.target_id].filter(Boolean))];
    const clean = value => String(value || '').trim().replace(/\s+/gu, ' ').slice(0, 500);
    const placeOf = entity => session.entityStates?.[entity.id]?.location
        ?? entity.locationId ?? entity.location ?? entity.startLocation;
    const heldByPlayer = entity => (session.inventory || []).some(item =>
        [entity.id, entity.name].includes(typeof item === 'string' ? item : item?.id || item?.name));
    const descriptions = [], failures = [];
    if (!ids.length) descriptions.push(clean(location?.description) || label.room(location?.name));
    for (const id of ids) {
        const entity = (view.entities || []).find(item => item.id === id);
        const observedPlace = (view.locations || []).find(item => item.id === id);
        const door = (view.locations || []).flatMap(place => (place.exits || [])
            .filter(exit => typeof exit === 'object' && exit.doorId === id)
            .map(exit => ({ place, exit })))[0];
        if (!entity && !door && !observedPlace) {
            failures.push(label.unknown);
            continue;
        }
        const state = session.entityStates?.[id] || {};
        const name = clean(entity?.name || observedPlace?.name || door?.exit?.label || id);
        const where = entity ? placeOf(entity) : observedPlace?.id || door.place.id;
        if (where !== locationId && !heldByPlayer(entity || { id, name })) {
            failures.push(label.distant(name));
            continue;
        }
        if (entity?.visible === false || state.visible === false || state.hidden === true
            || state.status === 'gone') {
            failures.push(label.hidden(name));
            continue;
        }
        const currentState = clean(state.interactableState || entity?.interactable?.initialState
            || (door ? session.unlockedExits?.[id] === true ? 'open'
                : session.unlockedExits?.[id] || door.exit.lockState || 'closed' : ''));
        if (/\b(?:durch|through|à\s+travers|a\s+través)\b/iu.test(source)
            && door && currentState !== 'open') {
            failures.push(label.door(name));
            continue;
        }
        const details = [];
        const description = clean(entity?.description || observedPlace?.description);
        if (description) details.push(description);
        if (entity?.type === 'npc') {
            if (state.outfit && !description.toLocaleLowerCase()
                .includes(clean(state.outfit).toLocaleLowerCase()))
                details.push(`${label.clothing}: ${clean(state.outfit)}.`);
            const activity = state.activityPrivate === true || state.activityVisible === false
                ? '' : clean(state.currentActivity ?? state.activity);
            if (activity && !description.toLocaleLowerCase().includes(activity.toLocaleLowerCase()))
                details.push(`${label.activity}: ${activity}.`);
        }
        if (currentState && currentState !== 'unknown') {
            details.push(`${label.state}: ${label.states[currentState] || currentState}.`);
        }
        descriptions.push(details.length ? `${name}: ${details.join(' ')}` : label.visible(name));
    }
    return { status: descriptions.length ? 'resolved' : 'attempted',
        reason: failures.length ? 'observation_visibility' : '',
        text: [...descriptions, ...failures].join(' ').trim() };
}

function buildWorldResolvedIntentDraft(world, session, input, rawIntent, bound = false,
    contextualIntroductions = new Map()) {
    const view = (0, __hordeExtractPorts__.worldForSession)(world, session);
    const current = (0, __hordeExtractPorts__.getLocationRef)(view, session.playerLocation);
    const itemReferences = [
        ...(view.entities || []).filter(item => item.type === 'item'),
        ...(current?.items || []).map(item => typeof item === 'string'
            ? { id: '', name: item, type: 'item' }
            : { id: item?.id || '', name: item?.name || '', type: 'item' }),
        ...(session.inventory || []).map(item => typeof item === 'string'
            ? { id: '', name: item, type: 'item' }
            : { id: item?.id || '', name: item?.name || item?.id || '', type: 'item' })
    ];
    const references = [
        ...(view.locations || []).map(item => ({ id: item.id, name: item.name,
            type: 'location' })),
        ...(view.entities || []).map(item => ({ id: item.id, name: item.name,
            aliases: item.aliases, type: item.type,
            interactable: !!item.interactable })),
        ...itemReferences,
        ...(view.locations || []).flatMap(location => (location.exits || [])
            .filter(exit => typeof exit === 'object' && exit.doorId)
            .map(exit => ({ id: exit.doorId }))),
        ...Object.keys(session.entityStates || {}).map(id => ({ id })),
        ...[...contextualIntroductions.values()].flatMap(value =>
            Array.isArray(value) ? value : [value]).map(({ decision }) => ({
            id: decision.objectId, name: decision.name, type: decision.kind,
            interactable: decision.kind === 'interactable' }))
    ];
    const checked = HordeResolvedIntent.validate(rawIntent, { input, references,
        currentLocationId: session.playerLocation });
    if (!checked.ok || !HordeWorldSceneDraft.playerRequestCoverage(input,
        checked.intent.steps.map(step => ({ request: step.source_quote }))).ok) return null;
    if (!checked.intent.steps.some(step => step.kind !== 'context')) return null;
    const projected = (0, __hordeExtractPorts__.safeJsonClone)(session);
    const narrative = [], actions = [], events = [], speech = [];
    const travelTargets = {};
    const movePath = (from, to, state) => (0, __hordeExtractPorts__.findWorldTravelPath)(view, from, to, { session: state });
    const presentFollowers = locationId => (0, __hordeExtractPorts__.sessionNpcs)(view, projected).filter(npc =>
        projected.entityStates?.[npc.id]?.followingPlayer === true
        && projected.entityStates[npc.id].location === locationId);
    const passageText = (step, targetName = '') => {
        const language = (0, __hordeExtractPorts__.worldOutputLanguage)(world);
        if (step.kind === 'travel') return language === 'de'
            ? `Du setzt deinen Weg nach ${targetName} fort.` : `You make your way toward ${targetName}.`;
        if (step.kind === 'transfer') return language === 'de'
            ? `Du versuchst, ${targetName || step.item_id || 'den Gegenstand'} zu ${step.operation === 'take' ? 'nehmen' : 'bewegen'}.`
            : `You try to ${step.operation || 'handle'} ${targetName || step.item_id || 'the item'}.`;
        if (step.kind === 'interaction' && step.operation === 'approach') return language === 'de'
            ? `Du erreichst „${targetName}“.` : `You approach ${targetName}.`;
        if (step.kind === 'speech' || step.kind === 'question') return language === 'de'
            ? `Du sagst: „${step.utterance || ''}“` : `You say, “${step.utterance || step.source_quote}”`;
        if (step.kind === 'wait') return step.minutes
            ? (language === 'de' ? 'Die Zeit vergeht.' : 'A little time passes.')
            : (language === 'de' ? 'Du wartest auf eine Reaktion.' : 'You wait for a response.');
        if (step.kind === 'gesture') return language === 'de' ? 'Du machst eine kurze Geste.' : 'You make a small gesture.';
        if (step.kind === 'appearance') return language === 'de'
            ? `Du wechselst zu ${step.outfit}.` : `You change into ${step.outfit}.`;
        if (step.kind === 'activity') return language === 'de'
            ? `Du beginnst: ${step.activity}.` : `You settle into: ${step.activity}.`;
        if (step.kind === 'observation') return language === 'de'
            ? 'Du nimmst deine Umgebung aufmerksam wahr.' : 'You take in your surroundings.';
        if (step.kind === 'interaction' && ['use', 'interact'].includes(step.operation)) {
            const objectName = view.entities?.find(entity => entity.id === step.target_id)?.name
                || step.target_id || (language === 'de' ? 'die Vorrichtung' : 'the device');
            if (view.entities?.some(entity => entity.id === step.target_id && entity.type === 'npc'))
                return language === 'de' ? `Du interagierst mit ${objectName}.`
                    : `You interact with ${objectName}.`;
            if (step.to_state === 'on') return language === 'de'
                ? `Du schaltest ${objectName} ein.` : `You switch ${objectName} on.`;
            if (step.to_state === 'off') return language === 'de'
                ? `Du schaltest ${objectName} aus.` : `You switch ${objectName} off.`;
            if (step.to_state === 'open') return language === 'de'
                ? `Du öffnest ${objectName}.` : `You open ${objectName}.`;
            if (step.to_state === 'closed') return language === 'de'
                ? `Du schließt ${objectName}.` : `You close ${objectName}.`;
            return language === 'de'
                ? `Du bedienst ${objectName}; danach steht es auf „${step.to_state}“.`
                : `You operate ${objectName}; it is now “${step.to_state}”.`;
        }
        return language === 'de' ? 'Du gehst der Handlung nach.' : 'You follow through on the action.';
    };
    let currentLocation = projected.playerLocation;
    let cumulativeTravelMinutes = 0;
    let cumulativeExtraTravelMinutes = 0;
    const actionIndexByIntentStep = new Map();
    checked.intent.steps.forEach((step, stepIndex) => {
        if (step.kind !== 'context') actionIndexByIntentStep.set(stepIndex,
            actionIndexByIntentStep.size);
    });
    for (const [index, step] of checked.intent.steps.entries()) {
        if (step.kind === 'context') continue;
        const actionId = `ri_${index}`;
        const passageId = `ri_p${index}`;
        const kind = step.kind === 'travel' ? 'travel'
            : step.kind === 'speech' ? 'speech' : step.kind === 'question' ? 'question'
                // Waiting for an event without a duration is passive attention.
                // The ordinary turn clock advances; no extra time is asserted.
                : step.kind === 'wait' ? (step.minutes ? 'wait' : 'observation') : step.kind === 'observation' ? 'observation'
                        : 'physical';
        const effect = {};
        const localEvents = [];
        let actionStatus = 'resolved';
        const contextualValue = contextualIntroductions.get(index);
        const contextualEntries = Array.isArray(contextualValue) ? contextualValue
            : contextualValue ? [contextualValue] : [];
        for (const { decision, locationId, field } of contextualEntries) {
            const family = ['open', 'closed'].includes(decision.desiredState) ? 'closure'
                : ['on', 'off'].includes(decision.desiredState) ? 'power'
                    : decision.desiredState ? 'custom' : 'none';
            (effect.contextual_object_introduce ||= []).push({ id: decision.objectId,
                name: decision.name, location_id: locationId,
                actor_id: step.actor_id || 'player', kind: decision.kind,
                state_family: step.kind === 'interaction' && field === 'target_id'
                    ? family : 'none' });
            localEvents.push({ type: 'discovery', actor_id: step.actor_id || 'player',
                status: 'completed', target_id: decision.objectId, item: decision.name });
        }
        // Resolve direct contact against the Working State at execution time.
        // The model's earlier NPC position is only a hint; prior actions in
        // this turn (including travel) may already have changed the scene.
        const distantSpeech = step.kind === 'speech'
            && /\b(?:ruf\w*|schrei\w*|call\w*|shout\w*|yell\w*)\b/iu
                .test(String(step.source_quote || ''));
        const contactIds = (['speech', 'question', 'observation', 'gesture', 'interaction']
            .includes(step.kind) && !distantSpeech
            ? [...(step.target_ids || []), step.recipient_id, step.target_id]
            : []).filter(id => view.entities?.some(entity =>
                entity.id === id && entity.type === 'npc'));
        const stateConditions = step.kind === 'observation' ? [] : [...new Set(contactIds)].map(id => ({
            fact: 'actor_at', subject_id: id, operator: 'equals', value: currentLocation
        }));
        let targetName = '';
        if (step.kind === 'travel') {
            const destination = (0, __hordeExtractPorts__.getLocationRef)(view, step.destination_id);
            if (!destination) return null;
            targetName = destination.name || destination.id;
            travelTargets[actionId] = destination.id;
            const route = destination.id === currentLocation ? [currentLocation]
                : movePath(currentLocation, destination.id, projected);
            if (route?.length > 1) {
                const legs = route.slice(1).map((toId, legIndex) => (0, __hordeExtractPorts__.worldActorTravelLeg)(view,
                    projected, 'player', route[legIndex], toId));
                if (legs.some(leg => !leg || leg.cost)) return null;
                const travelMinutes = legs.reduce((total, leg) => total + leg.travelTime, 0);
                const startMinute = (0, __hordeExtractPorts__.getWorldTimeData)(world, projected).currentTotalMinutes;
                const nextMinute = (0, __hordeExtractPorts__.getWorldTimeData)(world, { ...(0, __hordeExtractPorts__.safeJsonClone)(projected),
                    turnCount: (Number(projected.turnCount) || 1) + 1 }).currentTotalMinutes;
                const availableMinutes = Math.max(0, nextMinute - startMinute);
                cumulativeTravelMinutes += travelMinutes;
                const requiredCumulativeExtraMinutes = Math.max(0,
                    Math.ceil(cumulativeTravelMinutes - availableMinutes));
                const extraMinutes = Math.max(0,
                    requiredCumulativeExtraMinutes - cumulativeExtraTravelMinutes);
                cumulativeExtraTravelMinutes = requiredCumulativeExtraMinutes;
                if (extraMinutes > 10080) return null;
                const clockEffectMinutes = bound ? travelMinutes : extraMinutes;
                if (clockEffectMinutes) effect.time_advance = [{ minutes: clockEffectMinutes }];
                const followers = presentFollowers(currentLocation);
                effect.actor_move = route.slice(1).map((toId, legIndex) => ({
                    actor_id: 'player', to_location_id: toId,
                    ...(legIndex === 0 && Number.isInteger(step.exit_index)
                        ? { exit_index: step.exit_index } : {}),
                    ...(followers.length ? { companion_ids: followers.map(npc => npc.id) } : {})
                }));
                route.slice(1).forEach((toId, legIndex) => {
                    for (const actorId of ['player', ...followers.map(npc => npc.id)])
                        localEvents.push({ type: 'movement', actor_id: actorId,
                            from_location_id: route[legIndex], to_location_id: toId,
                            status: 'completed' });
                });
                if (clockEffectMinutes) localEvents.unshift({ type: 'time', actor_id: 'player',
                    status: 'completed', minutes_elapsed: clockEffectMinutes });
                currentLocation = destination.id;
                projected.playerLocation = currentLocation;
                if (extraMinutes) projected.bonusTimeMinutes =
                    (Number(projected.bonusTimeMinutes) || 0) + extraMinutes;
                for (const npc of followers) projected.entityStates[npc.id].location = currentLocation;
            }
        } else if (step.kind === 'transfer') {
            const itemId = String(step.item_id || step.target_id || '').trim();
            if (!itemId) return null;
            const quantity = step.quantity || 1;
            if (step.operation === 'take') effect.item_transfer = [{ item_id: itemId,
                from_id: currentLocation, to_id: 'player', quantity,
                ...(step.from_anchor_id ? { from_anchor_id: step.from_anchor_id } : {}) }];
            else if (step.operation === 'drop') effect.item_transfer = [{ item_id: itemId,
                from_id: 'player', to_id: currentLocation, quantity,
                ...(step.container_id ? { container_id: step.container_id } : {}),
                ...(step.anchor_id ? { anchor_id: step.anchor_id,
                    relation: step.relation || 'on' } : {}) }];
            else if (step.operation === 'move' && step.anchor_id)
                effect.item_transfer = [{ item_id: itemId, from_id: currentLocation,
                    to_id: currentLocation, quantity, anchor_id: step.anchor_id,
                    relation: step.relation || 'on',
                    ...(step.from_anchor_id ? { from_anchor_id: step.from_anchor_id } : {}) }];
            else if (step.operation === 'give' && step.recipient_id)
                effect.item_transfer = [{ item_id: itemId, from_id: 'player',
                    to_id: step.recipient_id, quantity }];
            else if (step.operation === 'consume') effect.item_consume = [{ item_id: itemId,
                actor_id: 'player', quantity }];
            else return null;
            const item = view.entities?.find(entry => entry.id === itemId || entry.name === itemId);
            const itemName = item?.name || contextualEntries.find(entry =>
                entry.field === 'item_id')?.decision.name || itemId;
            localEvents.push({ type: 'inventory', actor_id: 'player', status: 'completed',
                action: step.operation, item: itemName });
            targetName = itemName;
            if (step.operation === 'take') {
                projected.inventory ||= [];
                projected.inventory.push({ id: itemId, name: itemName, quantity });
            } else if (step.operation === 'drop') {
                projected.inventory = (projected.inventory || []).filter(entry =>
                    (typeof entry === 'string' ? entry : entry?.id || entry?.name) !== itemId);
            }
        } else if (step.kind === 'interaction') {
            if (step.operation === 'approach') {
                const target = view.entities?.find(entity => entity.id === step.target_id);
                const state = session.entityStates?.[target?.id] || {};
                const place = Object.hasOwn(state, 'location') ? state.location
                    : target?.locationId || target?.location || target?.startLocation;
                if (!target || place !== currentLocation || state.reachable === false
                    || target.properties?.reachable === false) return null;
                targetName = target.name || target.id;
                localEvents.push({ type: 'interaction', actor_id: 'player',
                    status: 'completed', target_id: target.id,
                    action: step.source_quote.slice(0, 160) });
            } else
            if (['open', 'close', 'lock', 'unlock'].includes(step.operation)) {
                // A model may bind the generic word "door" to a different exit.
                // The destination named by the player identifies the local edge.
                const localExits = ((0, __hordeExtractPorts__.getLocationRef)(view,
                    currentLocation)?.exits || []).filter(exit => typeof exit === 'object'
                    && exit.doorId).map(exit => ({ exit,
                        target: (0, __hordeExtractPorts__.resolveWorldExitTarget)(view, exit) }));
                const requestName = String(step.source_quote || '').normalize('NFKC').toLocaleLowerCase();
                const namedExits = localExits.filter(({ target }) => target?.name
                    && requestName.includes(String(target.name).normalize('NFKC').toLocaleLowerCase()));
                const namedDoorIds = [...new Set(namedExits.map(({ exit }) => exit.doorId))];
                if (namedDoorIds.length > 1) return null;
                const authoredObject = view.entities?.find(entity => entity.id === step.target_id
                    && entity.interactable);
                const objectId = authoredObject ? step.target_id
                    : namedDoorIds[0] || step.target_id;
                if (!objectId) return null;
                if (namedDoorIds.length && objectId !== step.target_id) step.target_id = objectId;
                const toState = step.to_state || (step.operation === 'open' || step.operation === 'unlock'
                    ? 'open' : step.operation === 'close' ? 'closed' : 'locked');
                effect.interactable_transition = [{ target_id: objectId,
                    to_state: toState, actor_id: 'player' }];
                localEvents.push({ type: 'environment', actor_id: 'player',
                    target_id: objectId, status: 'completed', action: step.operation });
                if (toState === 'open') {
                    projected.unlockedExits ||= {};
                    projected.unlockedExits[objectId] = true;
                } else if (toState === 'closed') {
                    projected.unlockedExits ||= {};
                    projected.unlockedExits[objectId] = 'closed';
                } else if (toState === 'locked') {
                    projected.unlockedExits ||= {};
                    projected.unlockedExits[objectId] = 'locked';
                }
            } else if (step.operation === 'interact' || step.operation === 'use') {
                const target = view.entities?.find(entity => entity.id === step.target_id);
                if (target?.interactable) {
                    const currentState = projected.entityStates?.[target.id]?.interactableState
                        || target.interactable.initialState;
                    const available = (target.interactable.transitions || []).filter(transition =>
                        transition.from === currentState);
                    const toState = step.to_state || (available.length === 1
                        ? available[0].to : '');
                    if (!toState || !available.some(transition => transition.to === toState))
                        return null;
                    step.to_state = toState;
                    effect.interactable_transition = [{ target_id: target.id,
                        to_state: toState, actor_id: 'player' }];
                    localEvents.push({ type: 'environment', actor_id: 'player',
                        target_id: target.id, status: 'completed', action: step.source_quote.slice(0, 160) });
                    projected.entityStates ||= {};
                    projected.entityStates[target.id] ||= {};
                    projected.entityStates[target.id].interactableState = toState;
                } else {
                    // A reachable person or prop is only a prerequisite for
                    // contact. Without an authored transition or a Scene Draft
                    // outcome, the requested manipulation remains an attempt.
                    actionStatus = 'attempted';
                }
            } else return null;
        } else if (step.kind === 'wait') {
            if (step.minutes) {
                effect.time_advance = [{ minutes: step.minutes }];
                localEvents.push({ type: 'time', actor_id: 'player', status: 'completed',
                    minutes_elapsed: step.minutes });
            }
        } else if (step.kind === 'appearance') {
            const actorId = step.actor_id || 'player';
            effect.outfit_set = [{ actor_id: actorId, outfit: step.outfit }];
            localEvents.push({ type: 'outfit', actor_id: actorId,
                status: 'completed', outfit: step.outfit });
            if (actorId === 'player') projected.outfit = step.outfit;
        } else if (step.kind === 'activity') {
            const actorId = step.actor_id || 'player';
            localEvents.push({ type: 'activity', actor_id: actorId,
                status: 'completed', activity: step.activity });
        } else if (step.kind === 'gesture') {
            localEvents.push({ type: 'interaction', actor_id: 'player',
                status: 'completed', action: step.source_quote.slice(0, 160) });
        } else if (step.kind === 'other') {
            localEvents.push({ type: 'interaction', actor_id: 'player',
                status: 'completed', action: step.source_quote.slice(0, 160),
                cause: 'resolved_intent_attempt_witness' });
        } else if (!['speech', 'question', 'observation', 'other'].includes(step.kind)) return null;
        const observation = step.kind === 'observation'
            ? worldObservationResult(world, projected, currentLocation, step) : null;
        const text = observation?.text || (actionStatus === 'attempted'
            ? (0, __hordeExtractPorts__.worldOutputLanguage)(world) === 'de'
                ? 'Du setzt zu der Handlung an; ihr Ausgang ist noch nicht bestätigt.'
                : 'You begin the action; its outcome is not yet confirmed.'
            : passageText(step, targetName));
        if (kind === 'speech' || kind === 'question') speech.push({ speaker: 'player',
            listeners: step.target_ids?.length ? [...step.target_ids] : ['player'],
            quote: step.utterance || step.source_quote,
            action_id: actionId, passage_id: passageId });
        const response = { id: passageId, action_id: actionId, text };
        narrative.push(response);
        for (const event of localEvents) events.push({ ...event,
            id: `ri_e${index}_${events.length}`, action_id: actionId, passage_id: passageId });
        actions.push({ action_id: actionId, request: step.source_quote,
            _intent_step_index: index, kind,
            status: observation?.status || actionStatus, response_id: passageId, action_effects: effect,
            ...(stateConditions.length ? { state_conditions: stateConditions } : {}),
            ...(step.depends_on?.length ? { depends_on: step.depends_on.map(dependency => ({
                action_index: actionIndexByIntentStep.get(dependency.step_index),
                outcome: dependency.outcome })) } : {}) });
    }
    if (bound) {
        const actionByIntentStep = new Map(actions.map(action =>
            [action._intent_step_index, action]));
        const boundRequests = new Map(actions.map(action =>
            [action.action_id, action.request]));
        let previousAction = null;
        const leadingContext = [];
        for (const [stepIndex, step] of checked.intent.steps.entries()) {
            if (step.kind === 'context') {
                if (previousAction) boundRequests.set(previousAction.action_id,
                    `${boundRequests.get(previousAction.action_id)} ${step.source_quote}`.trim());
                else leadingContext.push(step.source_quote);
                continue;
            }
            previousAction = actionByIntentStep.get(stepIndex) || previousAction;
            if (leadingContext.length && previousAction) {
                boundRequests.set(previousAction.action_id,
                    `${leadingContext.join(' ')} ${boundRequests.get(previousAction.action_id)}`.trim());
                leadingContext.length = 0;
            }
        }
        if (leadingContext.length && previousAction) boundRequests.set(previousAction.action_id,
            `${boundRequests.get(previousAction.action_id)} ${leadingContext.join(' ')}`.trim());
        return { draft: { protocol: 'scene_draft_v3', actions: actions.map(action => ({
        request: boundRequests.get(action.action_id), kind: action.kind, status: action.status,
        response: [{ text: narrative.find(passage => passage.action_id === action.action_id)?.text || '',
            events: events.filter(event => event.action_id === action.action_id)
                .map(({ id, action_id, passage_id, ...event }) => event),
            speech: speech.filter(item => item.action_id === action.action_id)
                .map(({ action_id, passage_id, ...item }) => item) }],
        effects: action.action_effects,
        ...(action.state_conditions ? { state_conditions: action.state_conditions } : {}),
        ...(action.depends_on ? { depends_on: action.depends_on } : {})
    })) }, travelTargets };
    }
    return { draft: { protocol: 'scene_draft_v3', narrative,
        actions: actions.map(({ _intent_step_index, ...action }) => ({ ...action,
            ...(action.depends_on ? { depends_on: action.depends_on.map(dependency => ({
                action_id: actions[dependency.action_index]?.action_id,
                outcome: dependency.outcome })) } : {}) })), events, speech,
        effects: {}, commitments: [] }, travelTargets };
}

function worldResolvedIntentPeople(world, beforeSession, afterSession, input, excludedMessageId = null) {
    return (0, __hordeExtractPorts__.sessionNpcs)(world, afterSession).filter(npc =>
        afterSession.entityStates?.[npc.id]?.location === afterSession.playerLocation
        && (0, __hordeExtractPorts__.isNpcActive)(afterSession.entityStates[npc.id])
        && afterSession.entityStates[npc.id].visible !== false
        && afterSession.entityStates[npc.id].hidden !== true
        && npc.visible !== false).map(npc => {
            const npcState = afterSession.entityStates?.[npc.id] || {};
            const observations = (npcState.observations || []).map(item =>
                typeof item === 'string' ? { text: item } : item)
                .filter(item => item && (!excludedMessageId || item.msgId !== excludedMessageId));
            // Only witnessed, committed scenes belong in an NPC's context.
            // Legacy saves without witness stamps retain authored/own memories.
            // State snapshots intentionally omit history. The prepared session
            // still carries committed messages; exclude the take being rerolled.
            const conversation = (beforeSession.history || afterSession.history || []).filter(message =>
                ['user', 'dm'].includes(message.role) && message.stateSource !== 'frozen_no_receipt'
                && (!excludedMessageId || message.id !== excludedMessageId)
                && Array.isArray(message.witnesses) && message.witnesses.includes(npc.id))
                .slice(-6).map(message => ({ role: message.role,
                    text: String(message.text || '').slice(0, 600) }));
            const knowledgeQuery = [input, npcState.goal,
                npcState.goalSteps?.[npcState.goalStepIndex || 0]].filter(Boolean).join(' ');
            return { id: npc.id, name: npc.name,
                visible: npcState.visible !== false && npc.visible !== false
                    && npcState.hidden !== true,
                reachable: npcState.reachable !== false,
                persona: String(npc.persona || '').slice(0, 800),
                activity: npcState.activityVisible === false || npcState.activityPrivate === true
                    ? null : npcState.currentActivity ?? npcState.activity ?? null,
                goal: npcState.goal || npc.goal || '',
                relationship: npcState.relationshipToPlayer || '',
                knowledge: (0, __hordeExtractPorts__.selectWorldNpcKnowledge)(observations, knowledgeQuery, 8), conversation };
        });
}

function worldArrivalSceneFrame(world, beforeSession, afterSession, input,
    excludedMessageId = null, conversationNeeded = false) {
    const view = (0, __hordeExtractPorts__.worldForSession)(world, afterSession);
    const location = (0, __hordeExtractPorts__.getLocationRef)(view, afterSession.playerLocation);
    const people = (0, __hordeExtractPorts__.worldResolvedIntentPeople)(world, beforeSession, afterSession,
        input, excludedMessageId);
    return { locationId: afterSession.playerLocation,
        locationName: location?.name || '',
        scene: String(location?.description || '').slice(0, 400),
        presentPeople: conversationNeeded ? people : people.map(person => ({
            id: person.id, name: person.name, visible: person.visible,
            reachable: person.reachable, activity: person.activity,
            persona: '', goal: '', relationship: '', knowledge: [], conversation: [] })) };
}

function worldNarrationWithArrivalPeople(world, beforeSession, afterSession, input, narrative) {
    if (beforeSession.playerLocation === afterSession.playerLocation) return narrative;
    const people = (0, __hordeExtractPorts__.worldArrivalSceneFrame)(world, beforeSession, afterSession, input)
        .presentPeople.filter(person => person.visible);
    const prose = String(narrative).normalize('NFKC').toLocaleLowerCase();
    const named = name => new RegExp(`(?<![\\p{L}\\p{N}])${name.normalize('NFKC')
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(prose);
    const missing = people.filter(person => !named(person.name)
        || person.activity && !prose.includes(String(person.activity).normalize('NFKC').toLocaleLowerCase()));
    if (!missing.length) return narrative;
    const lines = missing.map(person => `${person.name}${person.activity
        ? ` — ${String(person.activity).slice(0, 180)}` : ''}`);
    const heading = ({ en: 'Present here', de: 'Hier anwesend',
        fr: 'Personnes présentes', es: 'Presentes aquí' })[(0, __hordeExtractPorts__.worldOutputLanguage)(world)];
    return `${narrative}\n\n${heading}: ${lines.join('; ')}.`;
}

function worldComposeNpcTravelDraft(modelDraft, intent, compiledDraft, world, session) {
    if (!Array.isArray(modelDraft?.actions) || !Array.isArray(compiledDraft?.actions)) return null;
    const request = (intent?.steps || []).filter(step =>
        ['speech', 'question'].includes(step.kind)
        && step.social_purpose === 'action_request');
    if (request.length !== 1 || !compiledDraft.actions.some(action =>
        (action.effects?.actor_move || action.action_effects?.actor_move || []).length)) return null;
    const npcIds = [...new Set([...(request[0].target_ids || []), request[0].recipient_id]
        .filter(id => world.entities?.some(entity => entity.id === id
            && entity.type === 'npc') && session.entityStates?.[id]?.location
                === session.playerLocation))];
    if (!npcIds.length) return null;
    const speechAction = modelDraft.actions.find(action =>
        ['speech', 'question'].includes(action.kind));
    const localDraft = Array.isArray(compiledDraft.narrative);
    const modelAnswers = localDraft
        ? modelDraft.narrative?.filter(passage => passage.action_id === speechAction?.action_id
            || passage.id === speechAction?.response_id) || []
        : speechAction?.response || [];
    const answer = modelAnswers.find(response =>
        typeof response?.text === 'string'
        && /[„«“"][^„“«»”"]{2,240}[“»”"]|\b(?:schweigt|antwortet nicht|silent|refuses)\b/iu
            .test(response.text));
    if (!answer) return null;
    const quotes = [...answer.text.matchAll(/[„«“"]([^„“«»”"]{2,240})[“»”"]/gu)]
        .map(match => match[1]);
    const affirmative = /\b(?:begleit\w*|folg\w*|komm\w*\s+mit|geh\w*\s+mit|ich\s+bin\s+dabei|an\s+deiner\s+seite|i['’]ll\s+(?:come|follow|go)|i\s+(?:will|can)\s+(?:come|follow|go)|i['’]m\s+coming|(?:right|directly)\s+behind\s+you)\b/iu;
    const refusal = /\b(?:nein|nicht|bleib\w*|no|not|cannot|can't|won't|stay|refus\w*)\b/iu;
    const decisions = npcIds.map(npcId => {
        const npcName = String(world.entities.find(entity => entity.id === npcId)?.name || npcId);
        const explicit = (localDraft ? modelDraft.speech || [] : answer.speech || [])
            .find(item => item.speaker === npcId && typeof item.quote === 'string'
                && answer.text.includes(item.quote));
        const candidateQuotes = quotes.filter(item => item.trim() !== request[0].utterance?.trim()
            && !item.trim().toLocaleLowerCase().startsWith(`${npcName.toLocaleLowerCase()},`)
            && (npcIds.length === 1 || (() => {
                const index = answer.text.indexOf(item);
                const lead = answer.text.slice(Math.max(0, index - 55), index).toLocaleLowerCase();
                const lastNamed = npcIds.map(id => ({ id,
                    index: lead.lastIndexOf(String(world.entities.find(entity => entity.id === id)?.name || id)
                        .toLocaleLowerCase()) })).sort((a, b) => b.index - a.index)[0];
                return lastNamed?.id === npcId && lastNamed.index >= 0;
            })()));
        const words = (explicit?.quote || candidateQuotes.join(' ')).normalize('NFKC').toLocaleLowerCase();
        const refused = refusal.test(words)
            || npcIds.length === 1 && !candidateQuotes.length
                && /\b(?:schüttelt\s+.*kopf|shakes?\s+.*head|refuses?)\b/iu.test(answer.text);
        const agreed = !refused && !/[?？]/u.test(words) && affirmative.test(words);
        const quote = explicit?.quote || (refused
            ? candidateQuotes.find(item => refusal.test(item))
            : candidateQuotes.find(item => affirmative.test(item))) || candidateQuotes[0] || '';
        return { npcId, npcName, agreed, refused, quote };
    });
    if (decisions.some(item => !item.agreed && !item.refused)) return null;
    const draft = (0, __hordeExtractPorts__.safeJsonClone)(compiledDraft);
    const speechIndex = draft.actions.findIndex(action =>
        ['speech', 'question'].includes(action.kind));
    if (speechIndex < 0) return null;
    if (localDraft) {
        const speechDraft = draft.actions[speechIndex];
        const passage = draft.narrative.find(item => item.id === speechDraft.response_id);
        if (!passage) return null;
        const playerSpeech = draft.speech.filter(item => item.action_id === speechDraft.action_id
            && item.speaker === 'player').map(item => item.quote).filter(Boolean);
        const npcAnswer = decisions.map(item => item.quote
            ? `${item.npcName} ${(0, __hordeExtractPorts__.worldOutputLanguage)(world) === 'de' ? 'sagt' : 'says'} “${item.quote}”.`
            : '').filter(Boolean).join(' ') || answer.text;
        passage.text = `${playerSpeech.map(words => `“${words}”`).join(' ')} ${npcAnswer}`.trim();
        for (const item of decisions) if (item.quote)
            draft.speech.push({ speaker: item.npcId, listeners: ['player'],
                quote: item.quote, action_id: speechDraft.action_id,
                passage_id: passage.id });
    } else {
        draft.reactions = [{ after_action_index: speechIndex,
            text: answer.text,
            speech: decisions.filter(item => item.quote).map(item => ({
                speaker: item.npcId, listeners: ['player'], quote: item.quote })) }];
    }
    const german = (0, __hordeExtractPorts__.worldOutputLanguage)(world) === 'de';
    const gate = (intent.steps || []).some(step => step.kind === 'interaction'
        && /\b(?:gate|tor)\b/iu.test(step.source_quote || ''));
    for (const action of draft.actions) {
        const effects = localDraft ? action.action_effects : action.effects;
        const response = localDraft
            ? draft.narrative.find(item => item.id === action.response_id)
            : action.response?.[0];
        if ((effects?.interactable_transition || []).some(effect =>
            effect.to_state === 'open') && response)
            response.text = german
                ? `Du öffnest ${gate ? 'das Tor' : 'die Tür'}.`
                : `You open the ${gate ? 'gate' : 'door'}.`;
        const destinationId = (effects?.actor_move || []).at(-1)?.to_location_id;
        if (destinationId && response) {
            const name = (0, __hordeExtractPorts__.getLocationRef)(world, destinationId)?.name || destinationId;
            const companions = decisions.filter(item => item.agreed).map(item => item.npcName);
            const staying = decisions.filter(item => item.refused).map(item => item.npcName);
            response.text = german
                ? `${companions.length ? 'Ihr erreicht' : 'Du erreichst'} den Ort „${name}“.${staying.length ? ` ${staying.join(', ')} ${staying.length === 1 ? 'bleibt' : 'bleiben'} zurück.` : ''}`
                : `${companions.length ? `You and ${companions.join(', ')} enter` : 'You enter'} ${name}.${staying.length ? ` ${staying.join(', ')} ${staying.length === 1 ? 'stays' : 'stay'} behind.` : ''}`;
        }
    }
    const agreedIds = decisions.filter(item => item.agreed).map(item => item.npcId);
    const speechEffects = localDraft ? draft.actions[speechIndex].action_effects
        : (draft.reactions[0].effects ||= {});
    const speechResponse = localDraft
        ? draft.narrative.find(item => item.id === draft.actions[speechIndex].response_id)
        : draft.reactions[0];
    for (const item of decisions.filter(item => item.quote
        && (item.agreed || session.entityStates?.[item.npcId]?.followingPlayer === true))) {
        (speechEffects.npc_follow ||= []).push({ actor_id: item.npcId,
            following: item.agreed });
        const event = { type: 'escort', actor_id: item.npcId,
            target_id: 'player', action: item.agreed ? 'join' : 'leave',
            status: 'completed' };
        if (localDraft) draft.events.push({ ...event,
            action_id: draft.actions[speechIndex].action_id,
            passage_id: speechResponse?.id });
        else if (speechResponse) (speechResponse.events ||= []).push(event);
    }
    if (agreedIds.length) {
        let from = session.playerLocation;
        for (const action of draft.actions) {
            const moves = (localDraft ? action.action_effects : action.effects)?.actor_move || [];
            for (const move of moves) {
                if (move.actor_id !== 'player') continue;
                move.companion_ids = [...new Set([...(move.companion_ids || []), ...agreedIds])];
                const response = localDraft
                    ? draft.narrative.find(item => item.id === action.response_id)
                    : action.response?.[0];
                if (localDraft) {
                    for (const npcId of agreedIds) draft.events.push({ type: 'movement', actor_id: npcId,
                        from_location_id: from, to_location_id: move.to_location_id,
                        status: 'completed', action_id: action.action_id,
                        passage_id: response?.id });
                } else if (response) {
                    response.events ||= [];
                    for (const npcId of agreedIds) response.events.push({ type: 'movement', actor_id: npcId,
                        from_location_id: from, to_location_id: move.to_location_id,
                        status: 'completed' });
                }
                from = move.to_location_id;
            }
        }
    }
    return { draft, decisions: decisions.map(({ npcId, agreed }) => ({ npcId,
        decision: agreed ? 'agreed' : 'refused' })) };
}

function worldComposeForcedTravelDraft(modelDraft, input, compiledDraft, world, session) {
    const attempt = (0, __hordeExtractPorts__.worldDraggedCompanionIntent)(input);
    if (!attempt || !Array.isArray(modelDraft?.actions)) return null;
    const targets = (0, __hordeExtractPorts__.worldPhysicalTransportCandidates)(world, session, input);
    if (targets.length !== 1
        || session.entityStates?.[targets[0].id]?.location !== session.playerLocation) return null;
    const npc = targets[0];
    const localDraft = Array.isArray(modelDraft.narrative);
    if (!Array.isArray(compiledDraft?.actions)) return null;
    const npcName = String(npc.name || npc.id);
    const named = new RegExp(`(^|[^\\p{L}\\p{N}])${npcName
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}]|$)`, 'iu');
    const physicalSuccess = (wording, events = []) => (named.test(wording)
            || events.some(event => event.type === 'movement'
                && event.actor_id === npc.id && event.status === 'completed'))
        && /\b(?:carry|carried|carrying|drag|dragged|pull|pulled|push|pushed|haul|hauled|heav\w*|hoist\w*|lift\w*|over (?:your|my|his|her|their) shoulder|in (?:your|my|his|her|their) arms|tr[aä]g\w*|zieh\w*|zerr\w*|schieb\w*|trag\w*)\b/iu.test(wording)
        && !/\b(?:fail\w*|cannot|can't|unable|refus\w*|resist\w*|remains?|stays?|left behind|missling\w*|scheiter\w*|bleib\w*|weigert\w*|widersteh\w*|verweig\w*|nicht gelungen)\b/iu.test(wording);
    const modelMoves = modelDraft.actions.some(action =>
        !['failed', 'blocked', 'attempted', 'cancelled'].includes(action.status)
        && ((localDraft ? action.action_effects : action.effects)?.actor_move || [])
            .some(move => move.actor_id === 'player'));
    if (!modelMoves) return null;
    const evidence = modelDraft.actions.filter(action =>
        !['failed', 'blocked', 'attempted', 'cancelled'].includes(action.status)).flatMap(action => {
        const responses = localDraft
            ? (modelDraft.narrative || []).filter(item => item.action_id === action.action_id
                || item.id === action.response_id)
            : action.response || [];
        return responses.map(response => ({ text: String(response.text || ''),
            moves: (localDraft ? action.action_effects : action.effects)?.actor_move || [],
            events: localDraft ? (modelDraft.events || []).filter(event =>
                event.action_id === action.action_id || event.passage_id === response.id)
                : response.events || [] }));
    }).find(item => physicalSuccess(item.text, item.events));
    if (!evidence) return null;
    const compiled = (0, __hordeExtractPorts__.safeJsonClone)(compiledDraft);
    for (const action of compiled.actions) {
        const effects = (Array.isArray(compiled.narrative)
            ? action.action_effects : action.effects) || {};
        if (effects.actor_move?.length) continue;
        const response = Array.isArray(compiled.narrative)
            ? compiled.narrative.find(item => item.id === action.response_id)
            : action.response?.[0];
        if (response && named.test(response.text || '')) response.text = evidence.text;
    }
    let from = session.playerLocation, amended = false;
    for (const action of compiled.actions) {
        const moves = (Array.isArray(compiled.narrative)
            ? action.action_effects : action.effects)?.actor_move || [];
        const response = Array.isArray(compiled.narrative)
            ? compiled.narrative.find(item => item.id === action.response_id)
            : action.response?.[0];
        for (const move of moves) {
            if (move.actor_id !== 'player') continue;
            if (!move.companion_ids?.includes(npc.id)) {
                move.companion_ids = [...new Set([...(move.companion_ids || []), npc.id])];
                const event = { type: 'movement', actor_id: npc.id,
                    from_location_id: from, to_location_id: move.to_location_id,
                    status: 'completed' };
                if (Array.isArray(compiled.narrative)) compiled.events.push({ ...event,
                    action_id: action.action_id, passage_id: response?.id });
                else if (response) (response.events ||= []).push(event);
            }
            if (response) {
                response.text = String(response.text || '')
                    .replace(/^Du erreichst\b/u, 'Ihr erreicht')
                    .replace(/^You reach\b/u, `You and ${npcName} reach`);
                if (!named.test(response.text)) {
                    const destination = (0, __hordeExtractPorts__.getLocationRef)(world,
                        move.to_location_id)?.name || move.to_location_id;
                    const language = (0, __hordeExtractPorts__.worldOutputLanguage)(world);
                    response.text = language === 'de' ? `Du und ${npcName} erreicht ${destination}.`
                        : language === 'fr' ? `Vous et ${npcName} arrivez à ${destination}.`
                            : language === 'es' ? `Tú y ${npcName} llegáis a ${destination}.`
                                : `You and ${npcName} reach ${destination}.`;
                }
            }
            amended = true;
            from = move.to_location_id;
        }
    }
    return amended ? { draft: compiled, npcId: npc.id } : null;
}

function worldNpcDialogueEvidence(draft, intent, presentNpcs) {
    if (!Array.isArray(draft?.actions) || !Array.isArray(intent?.steps)) return [];
    const active = new Map((presentNpcs || []).map(npc => [npc.id, npc]));
    const requested = intent.steps.filter(step => step.kind !== 'context');
    const dialogueSteps = requested.filter(step => ['speech', 'question'].includes(step.kind));
    const errors = [];
    for (const step of requested) {
        if (!['speech', 'question'].includes(step.kind)) continue;
        const index = draft.actions.findIndex(action => ['speech', 'question'].includes(action.kind)
            && String(action.request || '').includes(String(step.source_quote || '').trim()));
        if (index < 0) continue;
        const action = draft.actions[index];
        const targets = [...new Set([...(step.target_ids || []), step.recipient_id]
            .filter(id => active.has(id)))];
        if (!targets.length) continue;
        const paragraphs = Array.isArray(draft.narrative)
            ? draft.narrative.filter(passage => passage.action_id === action.action_id)
                .map(passage => ({ text: passage.text,
                    speech: (draft.speech || []).filter(item => item.action_id === action.action_id
                        && item.passage_id === passage.id) }))
            : [...(action.response || []), ...(draft.reactions || []).filter(reaction =>
                reaction.after_action_index === index || reaction.after_action_index === undefined
                    && dialogueSteps.length === 1)];
        const attributed = id => paragraphs.some(paragraph =>
            (paragraph.speech || []).some(item => item.speaker === id
                && typeof item.quote === 'string' && item.quote.trim()
                && String(paragraph.text || '').includes(item.quote)));
        const answerClaim = paragraphs.some(paragraph =>
            /\b(?:antwortet|antwortete|erwidert|erwiderte|sagt|sagte|answers?|answered|replies?|replied|says|said|répond|responde)\b/iu
                .test(String(paragraph.text || ''))
            && !/\b(?:antwortet\s+nicht|antwortete\s+nicht|does\s+not\s+answer|doesn't\s+answer|no\s+responde|ne\s+répond\s+pas)\b/iu
                .test(String(paragraph.text || '')));
        // A greeting or unanswered question does not compel an NPC decision.
        // An asserted answer still needs an exact, actor-scoped speech witness.
        if (action.status !== 'answered' && !answerClaim) continue;
        for (const id of targets) if (!attributed(id)) errors.push({
            reason: 'missing_npc_reaction', detail: id,
            action_index: index,
            request: 'An asserted NPC answer needs the NPC\'s exact quote and speaker in the same action response or its linked reaction.' });
    }
    return errors;
}

function worldNarrativeClaimsEmptyAnswer(narrative, intent) {
    if (!intent?.steps?.some(step => step.kind === 'question')) return false;
    return /\b(?:antwortet(?:\s+(?:dir|ihm|ihr))?|erwidert|sagt|answers?(?:\s+you)?|replies?(?:\s+to\s+you)?)\s*[.!?]?\s*$/iu
        .test(String(narrative || '').trim());
}

function worldFallbackSourceSteps(input, steps) {
    const source = String(input || '');
    if (!Array.isArray(steps) || !steps.length) return [{ source_quote: source }];
    const result = [];
    let cursor = 0;
    for (const step of steps) {
        const quote = String(step?.source_quote || step?.request || '');
        const at = quote ? source.indexOf(quote, cursor) : -1;
        if (at < 0) return [{ source_quote: source }];
        result.push({ ...step, source_quote: source.slice(cursor, at + quote.length) });
        cursor = at + quote.length;
    }
    if (cursor < source.length) result[result.length - 1].source_quote += source.slice(cursor);
    return result;
}

function buildWorldResolvedIntentFailureDraft(input, world, bound = false, failure = null, proposal = null) {
    const reason = String(failure?.message || failure || '');
    const ambiguous = /ambiguous_intent_(?:item|target|container|anchor|destination)/u.test(reason);
    const ambiguousStep = (proposal?.steps || []).find(step => step?.item_id
        || step?.target_id || step?.container_id || step?.anchor_id || step?.destination_id);
    const ambiguousName = String(ambiguousStep?.item_id || ambiguousStep?.target_id
        || ambiguousStep?.container_id || ambiguousStep?.anchor_id
        || ambiguousStep?.destination_id || '').slice(0, 100);
    const unknownTarget = /unknown_intent_(?:target|item|container)/u.test(reason);
    const unknownPlace = /unknown_intent_destination/u.test(reason);
    const unsupportedOperation = /unsupported_intent_operation|unsupported_or_unbound_intent_operation/u.test(reason);
    const text = (0, __hordeExtractPorts__.worldOutputLanguage)(world) === 'de'
        ? ambiguous
            ? `Bei „${ambiguousName || 'diesem Objekt'}“ sind mehrere Ziele möglich. Welches meinst du? Nenne den Standort oder ein unterscheidendes Merkmal.`
            : unknownTarget
            ? 'Du versuchst, das beschriebene Objekt zu erreichen und zu bedienen. Hier lässt es sich nicht eindeutig als benutzbarer Gegenstand finden; sein Zustand bleibt unverändert.'
            : unknownPlace
                ? 'Du suchst den beschriebenen Weg, findest von hier aus aber keinen eindeutig zugeordneten Zugang. Du bleibst an deinem Ort.'
                    : unsupportedOperation
                    ? 'Für diese Handlung gibt es hier keine unterstützte Weltoperation. Die angefragte Handlung hat keine bestätigte Auswirkung.'
                : 'Aus deiner Absicht ergibt sich hier noch keine eindeutige Handlung. Die angefragte Handlung hat keine bestätigte Auswirkung.'
        : ambiguous
            ? `Which ${ambiguousName || 'object'} do you mean? Name its location or a distinguishing feature.`
            : unknownTarget
            ? 'You reach for the described object, but cannot identify an accessible part to operate here. Its state remains unchanged.'
            : unknownPlace
                ? 'You look for the described route, but cannot identify an accessible way from here. You remain where you are.'
                : unsupportedOperation
                    ? 'This action has no supported world operation here. The requested action has no confirmed effect.'
                : 'Your intention does not establish a clear action here. The requested action has no confirmed effect.';
    const sourceSteps = proposal?.steps?.length
        ? (0, __hordeExtractPorts__.worldFallbackSourceSteps)(input, proposal.steps)
        : [{ source_quote: String(input || ''), kind: 'other' }];
    const actions = sourceSteps.map((step, index) => {
        const actionId = `ri_interpretation_unresolved_${index}`;
        const passageId = `${actionId}_passage`;
        return { actionId, passageId, request: step.source_quote };
    });
    const draft = bound ? { protocol: 'scene_draft_v3', actions: actions.map(action => ({
        request: action.request, kind: 'other', status: 'needs_clarification',
        response: [{ text }], effects: {} })) }
        : { protocol: 'scene_draft_v3',
        narrative: actions.map(action => ({ id: action.passageId,
            action_id: action.actionId, text })),
        actions: actions.map(action => ({ action_id: action.actionId,
            request: action.request, kind: 'other', status: 'needs_clarification',
            response_id: action.passageId, action_effects: {} })),
        events: [], speech: [], effects: {}, commitments: [] };
    return { draft, travelTargets: {}, failure: {
        reason: String(failure?.code || 'unresolved_intent'),
        detail: reason.slice(0, 300),
        proposal: proposal ? JSON.stringify(proposal).slice(0, 4000) : '' },
        intent: { protocol: 'resolved_intent_v1', steps: sourceSteps.map(step => ({
            source_quote: step.source_quote, kind: step.kind || 'other' })) }, safeFallback: true };
}
return { worldConfirmedMovementNarrativeConflicts, buildWorldDeterministicMoveDraft, buildWorldResolvedIntentDraft, worldObservationResult, worldResolvedIntentPeople, worldArrivalSceneFrame, worldNarrationWithArrivalPeople, worldComposeNpcTravelDraft, worldComposeForcedTravelDraft, worldNpcDialogueEvidence, worldNarrativeClaimsEmptyAnswer, worldFallbackSourceSteps, buildWorldResolvedIntentFailureDraft };
}
__hordeExtractRoot__.HordeWorldResolvedIntentDrafts = { create };
})(globalThis);
