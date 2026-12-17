// Node-only helper: load schemas and build validators (ajv needs `new Function`,
// so this must never be imported inside the React Native bundle).
const Ajv = require('ajv/dist/2020');
const addFormats = require('ajv-formats');

const schemas = {
  result: require('./result.schema.json'),
  runplan: require('./runplan.schema.json'),
  manifest: require('./model-manifest.schema.json'),
};

function createValidators() {
  const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
  addFormats(ajv);
  return {
    result: ajv.compile(schemas.result),
    runplan: ajv.compile(schemas.runplan),
    manifest: ajv.compile(schemas.manifest),
  };
}

module.exports = { schemas, createValidators };
