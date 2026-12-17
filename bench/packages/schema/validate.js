#!/usr/bin/env node
// Usage: node validate.js <result|runplan|manifest> <file.json> [more files...]
const fs = require('fs');
const { createValidators } = require('./index.js');

const [kind, ...files] = process.argv.slice(2);
const validators = createValidators();
if (!validators[kind] || files.length === 0) {
  console.error('usage: validate.js <result|runplan|manifest> <file.json> [...]');
  process.exit(2);
}
let failed = 0;
for (const f of files) {
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  const ok = validators[kind](data);
  if (ok) {
    console.log(`ok   ${f}`);
  } else {
    failed++;
    console.log(`FAIL ${f}`);
    for (const e of validators[kind].errors) {
      console.log(`     ${e.instancePath || '/'} ${e.message}`);
    }
  }
}
process.exit(failed ? 1 : 0);
