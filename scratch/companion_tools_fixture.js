// Recreate the browser's base tool catalogue with the production factory.
// These audits inspect tool selection, so only tool identities are needed.
require('../virtual_humans/engine/companion-tool-data.js');

const tool = name => ({ type: 'function', function: { name } });
const base = [
    tool('commit_human_turn'), tool('companion_state'), tool('send_photo'),
    tool('send_voice_note'), tool('share_link')
];

module.exports = () => globalThis.HordeCompanionToolData.createCOMPANION_TOOLS(
    ...base, tool('social_post'), tool('web_search'));
