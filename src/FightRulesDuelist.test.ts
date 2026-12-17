import fs from 'fs';
import path from 'path';

// Duelist's opening parry is resolved through resolveDieChoice, which spends one
// retained success (crits or norms). The rules page must not call that parry free.
describe('FIGHT_RULES Duelist opening parry', () => {
  const doc = fs.readFileSync(path.join(process.cwd(), 'rules/FIGHT_RULES.md'), 'utf8').replace(/\r\n/g, '\n');
  const match = doc.match(/## Turn structure\n([\s\S]*?)(?=\n## )/);
  const section = match ? match[1] : '';

  it('finds the Turn structure section', () => {
    expect(section).not.toBe('');
    expect(section).toMatch(/\*\*Duelist\*\*/);
  });

  it('says the opening parry spends one success and does not call it free', () => {
    expect(section).toMatch(/spends one success to parry before the alternating sequence/);
    expect(section).not.toMatch(/free parry/i);
  });

  it('says the parry is skipped when a normal parry would cancel nothing', () => {
    expect(section).toMatch(/skipped when a normal parry would cancel nothing/);
    expect(section).toMatch(/no crit of your own, and the opponent has no normal or has Brutal/);
  });
});
