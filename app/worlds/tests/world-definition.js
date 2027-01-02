'use strict';
/*
 * Shared production world-definition factory for Node test tooling.
 *
 * Builds HordeWorldEditorDefinition (worlds/app/editor/definition.js) with
 * the same ports the browser composition injects
 * (worlds/composition/editor.js:138): shape-validation helpers wrapped to
 * inject isPlainObject, constants from worlds/app/defaults.js.
 *
 * worlds/composition/editor.js itself is a classic browser script without
 * module.exports, so require()-ing it yields no getWorldEditorDefinition;
 * this module is the Node entry point for the same production factory.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP_ROOT = path.resolve(__dirname, '../..');

globalThis.isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
globalThis.HordeWorldLore = require('../../assets/worlds/world-lore');

const shape = require('../../infrastructure/transfer/shape-validation.js');
const definitionApi = require('../app/editor/definition.js');

const defaultsSandbox = {};
vm.createContext(defaultsSandbox);
vm.runInContext(fs.readFileSync(path.join(APP_ROOT, 'worlds/app/defaults.js'), 'utf8')
    + '\n;this.__consts = { WORLD_MEDIA_ASSET_LIMIT, WORLD_MEDIA_ASSET_BYTES_LIMIT, WORLD_RULE_MODULE_KEYS, WORLD_RULE_PROFILES, WORLD_SCHEMA_VERSION, WORLD_SCHEMA_LABEL, WORLD_TRAVEL_MODES, WORLD_DIRECTORY_DEPTHS };',
    defaultsSandbox);
const defaults = defaultsSandbox.__consts;

let instance = null;
function createWorldDefinition() {
    if (!instance) {
        instance = definitionApi.create({
            WORLD_MEDIA_ASSET_LIMIT: defaults.WORLD_MEDIA_ASSET_LIMIT,
            WORLD_MEDIA_ASSET_BYTES_LIMIT: defaults.WORLD_MEDIA_ASSET_BYTES_LIMIT,
            WORLD_RULE_MODULE_KEYS: defaults.WORLD_RULE_MODULE_KEYS,
            WORLD_RULE_PROFILES: defaults.WORLD_RULE_PROFILES,
            WORLD_SCHEMA_VERSION: defaults.WORLD_SCHEMA_VERSION,
            WORLD_SCHEMA_LABEL: defaults.WORLD_SCHEMA_LABEL,
            WORLD_TRAVEL_MODES: defaults.WORLD_TRAVEL_MODES,
            WORLD_DIRECTORY_DEPTHS: defaults.WORLD_DIRECTORY_DEPTHS,
            requireArray: shape.requireArray,
            requirePlainObject: (value, label) => shape.requirePlainObject(value, label, globalThis.isPlainObject),
            requireSafeId: shape.requireSafeId,
            requireString: shape.requireString,
            safeJsonClone: value => JSON.parse(JSON.stringify(value)),
            validateLorebook: (value, label) => shape.validateLorebook(value, label, globalThis.isPlainObject)
        });
    }
    return instance;
}

module.exports = { createWorldDefinition };
