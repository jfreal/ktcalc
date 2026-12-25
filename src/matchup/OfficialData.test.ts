import factionData from 'src/matchup/data/factions.json';
import { RawFaction } from 'src/matchup/Matchup';

// The imported data had statlines and weapons that differed from the team rules on
// warhammer-community.com (2 December 2026 update). A fresh import would bring them back, so this
// pins a sample of the corrections. If the rules change, update the data and these values together.
const factions = factionData.factions as RawFaction[];

function operative(factionId: string, name: string) {
  const op = factions.find(f => f.id === factionId)!.operatives.find(o => o.name === name);
  if (!op) throw new Error(`no operative ${name} in ${factionId}`);
  return op;
}

it.each([
  ['raveners', 'Prime', 5, 19],
  ['raveners', 'Wrecker', 4, 18],
  ['canoptek-circle', 'Tomb Crawler', 3, 18],
  ['warpcoven', 'Sorcerer of Destiny', 3, 15],
  ['blades-of-khaine', 'Striking Scorpion Warrior', 3, 8],
  ['wolf-scouts', 'Pack Leader', 3, 13],
  ['fellgor-ravager', 'Gnarlscar', 5, 10],
])('%s %s has save %i+ and %i wounds', (faction, name, save, wounds) => {
  const op = operative(faction, name);
  expect([op.save, op.wounds]).toEqual([save, wounds]);
});

it.each([
  ['void-dancer-troupe', 'Player', 'Blade', 5, 3, 4, 6, []],
  ['kommandos', 'Boss Nob', 'Big choppa', 5, 3, 5, 6, []],
  ['kommandos', 'Boss Nob', 'Power klaw', 4, 3, 5, 7, ['Brutal', 'Shock']],
  ['warpcoven', 'Sorcerer of Destiny', 'Prosperine khopesh', 5, 3, 4, 6, ['Lethal 5+']],
  ['farstalker-kinband', 'Warrior', 'Blade', 3, 3, 3, 5, []],
  ['wyrmblade', 'Neophyte Heavy Gunner', 'Seismic cannon (long-wave)', 6, 4, 2, 2, ['Blast 1"', 'Heavy (Dash only)', 'Stun']],
])('%s %s %s has its printed profile', (faction, name, weapon, atk, hit, normDmg, critDmg, rules) => {
  const w = operative(faction, name).weapons.find(x => x.name === weapon)!;
  expect([w.atk, w.hit, w.normal_dmg, w.crit_dmg, w.rules]).toEqual([atk, hit, normDmg, critDmg, rules]);
});

it('every Krak grenade is Saturate and not Heavy (Universal Equipment)', () => {
  const kraks = factions.flatMap(f => f.operatives).flatMap(o => o.weapons)
    .filter(w => w.name.startsWith('Krak grenade'));
  expect(kraks.length).toBeGreaterThan(0);
  for (const krak of kraks) {
    expect(krak.rules).toEqual(['Range 6"', 'Limited 1', 'Piercing 1', 'Saturate']);
  }
});

it('Sickening Aura does not protect against shooting, because it needs control range', () => {
  for (const f of factions) {
    expect(f.defender_effects).not.toContain('sickening_aura');
    for (const op of f.operatives) expect(op.defender_abilities).not.toContain('sickening_aura');
  }
});
