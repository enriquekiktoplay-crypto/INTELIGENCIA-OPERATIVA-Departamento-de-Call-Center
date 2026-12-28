'use strict';
// node patch-count.cjs sync.cjs sync.next.cjs
// Solo genera una copia para revisión. Nunca sobrescribe el original.
const fs = require('node:fs');
const [input, output] = process.argv.slice(2);
if (!input || !output) throw Error('Uso: node patch-count.cjs sync.cjs sync.next.cjs');
const source = fs.readFileSync(input, 'utf8');
const expected = 'names.length>=1&&names.length<=50&&';
const count = /(?<![\w$.])names\.length\s*(?:===?\s*20|>=\s*1\s*&&\s*names\.length\s*<=\s*50)\s*&&/g;
const matches = [...source.matchAll(count)];
if (matches.length !== 1) throw Error('Se requiere una única condición de conteo reconocida');
const [match] = matches;
const result = match[0].includes('>=') ? source :
  source.slice(0, match.index) + expected + source.slice(match.index + match[0].length);
fs.writeFileSync(output, result, {flag: 'wx', mode: 0o600});
