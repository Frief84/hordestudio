const { createWorldDefinition } = require('./world-definition.js');

// Production validateWorldData via the shared definition factory.
// Throws on invalid worlds (validateWorldData throws); logs on success.
// The return value (a deep clone of the world) is passed through.
function validateWorld(world, label = 'World') {
  const result = createWorldDefinition().validateWorldData(world, label);
  console.log(`Valid: ${label}`);
  return result;
}

module.exports = { validateWorld };
