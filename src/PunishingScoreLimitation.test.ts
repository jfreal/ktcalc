import fs from 'fs';
import path from 'path';
import { defenderParamSpecs } from 'src/components/DefenderControls';
import { Punishing } from 'src/Notes';

// The shoot retain score weighs saves, cover, and Piercing, and skips Feel No Pain and
// Saintly Relics. The attacker Punishing hover and the retained-dice limitations have to say so;
// the Mystic Scry note already does. Defence dice have no damage to rank, so that hover
// must describe the save-weight fallback instead.
const SENTENCE = /The shoot score includes saves, cover, and Piercing, and does not include Feel No Pain or Saintly Relics/;

describe('save-aware retain score limitations', () => {
  it('Punishing hover says the shoot score skips Feel No Pain and Saintly Relics', () => {
    expect(Punishing.description).toMatch(SENTENCE);
  });

  it('defender Punishing hover ranks a crit save as two normal saves, not expected damage', () => {
    const spec = defenderParamSpecs.find(s => s.id === 'punishing');
    const description = spec && typeof spec.label !== 'string' ? spec.label.description ?? '' : '';
    expect(description).toMatch(/two normal saves/);
    expect(description).toMatch(/cannot be promoted/);
    expect(description).toMatch(/not an expected-damage comparison/);
    expect(description).not.toMatch(/expected damage after the defender's saves/);
  });

  it('retained-dice limitations say the shoot score skips Feel No Pain and Saintly Relics', () => {
    const doc = fs.readFileSync(
      path.join(process.cwd(), 'rules/RETAINED_VS_MODIFIED_DICE.md'),
      'utf8',
    );
    const start = doc.indexOf('## Known modelling limitations');
    expect(start).toBeGreaterThanOrEqual(0);
    expect(doc.slice(start).replace(/\s+/g, ' ')).toMatch(SENTENCE);
  });
});
