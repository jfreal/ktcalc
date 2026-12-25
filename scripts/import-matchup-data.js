// Converts the Ballistica Imperialis data files into the JSON that src/matchup reads.
//
// Source: https://github.com/brandongreen00/ballistica-imperialis (used with the maintainer's
// permission). The two inputs are that repo's src/data/factions.js and src/sim/abilities.js.
//
//   node scripts/import-matchup-data.js <factions.js> <abilities.js> <source-commit-sha>
//
// The committed factions.json has corrections on top of the import: statlines, weapon profiles and
// Krak grenades that differed from Warhammer Community's team rules (see CHANGELOG.md, December
// 2026, and "source.correctedOn" in the file). A fresh import drops them, so diff against the
// committed file and re-apply any the source still lacks. OfficialData.test.ts fails if they go.
//
// The source files are JavaScript, not JSON, so they are evaluated in an empty vm context and only
// the plain data is kept. Node's vm is NOT a security boundary: read the two files before importing
// them, exactly as you would before running any other third-party script.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const [factionsPath, abilitiesPath, sourceCommit = 'unknown'] = process.argv.slice(2);
if (!factionsPath || !abilitiesPath) {
  console.error('usage: node scripts/import-matchup-data.js <factions.js> <abilities.js> [commit]');
  process.exit(1);
}

function evaluate(file) {
  const src = fs.readFileSync(file, 'utf8')
    .replace(/^export const /gm, 'var ')
    .replace(/^export function /gm, 'function ')
    .replace(/^const /gm, 'var ');
  const context = vm.createContext({});
  vm.runInContext(src, context, { timeout: 5000 });
  return context;
}

const plain = (value) => JSON.parse(JSON.stringify(value));
const source = { repo: 'https://github.com/brandongreen00/ballistica-imperialis', commit: sourceCommit };
const outDir = path.join(__dirname, '..', 'src', 'matchup', 'data');

// One operative per line keeps the file diffable when the source data changes.
const factions = plain(evaluate(factionsPath).FACTIONS);
const factionLines = factions.map((f) => {
  const { operatives, ...head } = f;
  const ops = operatives.map((o) => '      ' + JSON.stringify(o)).join(',\n');
  return '    ' + JSON.stringify(head).slice(0, -1) + ',"operatives":[\n' + ops + '\n    ]}';
});
fs.writeFileSync(
  path.join(outDir, 'factions.json'),
  '{\n  "source": ' + JSON.stringify(source) + ',\n  "factions": [\n' + factionLines.join(',\n') + '\n  ]\n}\n');

const abilityContext = evaluate(abilitiesPath);
const effectLines = (effects) => Object.values(plain(effects))
  .map((e) => '    ' + JSON.stringify(e.id) + ': ' + JSON.stringify(e)).join(',\n');
fs.writeFileSync(
  path.join(outDir, 'abilities.json'),
  '{\n  "source": ' + JSON.stringify(source) + ',\n  "attacker": {\n' + effectLines(abilityContext.ATTACKER_EFFECTS)
  + '\n  },\n  "defender": {\n' + effectLines(abilityContext.DEFENDER_EFFECTS) + '\n  }\n}\n');

console.log(`wrote ${factions.length} factions, `
  + `${Object.keys(abilityContext.ATTACKER_EFFECTS).length} attacker effects, `
  + `${Object.keys(abilityContext.DEFENDER_EFFECTS).length} defender effects`);
