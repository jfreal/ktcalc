import fs from 'fs';
import path from 'path';

// rules/COMBAT_RULES.md is the in-app /rules/combat page. After #121 the exact
// engine resolves Curse of Rot plus BothOnesAndBalanced from cursed first-roll
// faces, then Ones and Balanced on a fresh D6. The page must not still call
// that combo an approximation that keeps the usual Balanced formula.
describe('COMBAT_RULES Curse of Rot', () => {
  const doc = fs.readFileSync(path.join(process.cwd(), 'rules/COMBAT_RULES.md'), 'utf8').replace(/\r\n/g, '\n');
  const start = doc.indexOf('### Curse of Rot');
  const rest = start >= 0 ? doc.slice(start) : '';
  const nextHash = rest.search(/\n#{2,3} /);
  const section = nextHash >= 0 ? rest.slice(0, nextHash) : rest;

  it('finds the Curse of Rot section', () => {
    expect(start).toBeGreaterThanOrEqual(0);
    expect(section).not.toBe('');
  });

  it('does not say BothOnesAndBalanced keeps the usual Balanced formula', () => {
    expect(section).not.toMatch(/Approximate/i);
    expect(section).not.toMatch(/usual formula/i);
  });

  it('says cursed first-roll faces, then Ones and Balanced on a fresh D6', () => {
    expect(section).toMatch(/BothOnesAndBalanced/);
    expect(section).toMatch(/cursed first-roll faces/i);
    expect(section).toMatch(/fresh D6/i);
  });
});
