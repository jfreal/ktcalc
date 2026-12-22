import fs from 'fs';
import path from 'path';

// rules/COMBAT_RULES.md is the in-app /rules/combat page. Indomitus is a basic
// Shoot defender checkbox: two or more fails discard one fail and retain another
// as a normal success. The page must name that rule, not only mention Indomitus
// in the Curse of Rot follow-on list.
describe('COMBAT_RULES Indomitus', () => {
  const doc = fs.readFileSync(path.join(process.cwd(), 'rules/COMBAT_RULES.md'), 'utf8').replace(/\r\n/g, '\n');
  const start = doc.indexOf('### Indomitus');
  const rest = start >= 0 ? doc.slice(start) : '';
  const next = rest.indexOf('\n### ', 1);
  const section = next >= 0 ? rest.slice(0, next) : rest;

  it('has an Indomitus subsection under Defender Abilities', () => {
    expect(start).toBeGreaterThanOrEqual(0);
    expect(section).not.toBe('');
    const abilities = doc.indexOf('## Defender Abilities');
    expect(abilities).toBeGreaterThanOrEqual(0);
    expect(start).toBeGreaterThan(abilities);
  });

  it('names Indomitus and the two-fail retain as a normal success', () => {
    expect(section).toMatch(/Indomitus/);
    expect(section).toMatch(/two or more fails/i);
    expect(section).toMatch(/retain another as a normal success/i);
  });
});
