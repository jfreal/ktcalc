import Model from 'src/Model';
import Ability from 'src/Ability';
import { calcDmgProbs } from 'src/CalcEngineShoot';
import factionData from 'src/matchup/data/factions.json';
import abilityData from 'src/matchup/data/abilities.json';
import { fieldedTeams } from 'src/matchup/FieldedTeams';
import {
  EffectRegistry,
  MatchupScorer,
  RawFaction,
  RawWeapon,
  applyAttackerEffect,
  attackerModel,
  buildFieldedTeam,
  buildShootModels,
  parseWeapon,
  scoreShot,
} from 'src/matchup/Matchup';

const factions = factionData.factions as RawFaction[];
const registry = abilityData as unknown as EffectRegistry;

const weapon = (over: Partial<RawWeapon> = {}): RawWeapon =>
  ({ name: 'Test gun', atk: 4, hit: 3, normal_dmg: 3, crit_dmg: 4, rules: [], ...over });

describe('parseWeapon', () => {
  it('reads the rules the engines can score', () => {
    const p = parseWeapon(weapon({
      rules: ['Range 8"', 'Piercing 1', 'Piercing Crits 2', 'Lethal 5+', '2" Devastating 3', 'Accurate 1',
        'Saturate', 'Ceaseless', 'Rending', 'Blast 2"', 'Heavy (Dash only)'],
    }));
    expect(p.piercing).toBe(1);
    expect(p.piercingCrits).toBe(2);
    expect(p.lethal).toBe(5);
    expect(p.devastating).toBe(3);
    expect(p.accurate).toBe(1);
    expect(p.saturate).toBe(true);
    expect(p.ceaseless).toBe(true);
    expect(p.abilities).toEqual([Ability.Rending]);
    expect(p.area).toBe(true);
    expect(p.unknownRules).toEqual([]);
  });

  it('records rules it cannot score instead of dropping them silently', () => {
    expect(parseWeapon(weapon({ rules: ['Poison*', 'Silent'] })).unknownRules).toEqual(['Poison*']);
  });

  it('keeps once-per-game and shared support weapons out of the every-activation pool', () => {
    expect(parseWeapon(weapon({ rules: ['Limited 1'] })).limited).toBe(true);
    expect(parseWeapon(weapon({ name: 'Frag grenade' })).limited).toBe(true);
    expect(parseWeapon(weapon({ name: 'Archeotech beam (PSA)' })).support).toBe(true);
  });

  it('marks guns that only reach charge distance as point-blank', () => {
    expect(parseWeapon(weapon({ rules: ['Range 3"'] })).pointBlank).toBe(true);
    expect(parseWeapon(weapon({ rules: ['Range 6"'] })).pointBlank).toBe(false);
    expect(parseWeapon(weapon()).pointBlank).toBe(false);
  });
});

describe('attackerModel', () => {
  it('puts Piercing in apx and Piercing Crits in px, as the Shoot engine reads them', () => {
    const m = attackerModel(parseWeapon(weapon({ rules: ['Piercing 2', 'Piercing Crits 1'] })));
    expect(m.apx).toBe(2);
    expect(m.px).toBe(1);
  });

  it('combines Ceaseless and Balanced into the engine reroll that does both', () => {
    const m = attackerModel(parseWeapon(weapon({ rules: ['Ceaseless', 'Balanced'] })));
    expect(m.reroll).toBe(Ability.RerollMostCommonFailPlusBalanced);
  });
});

describe('scoreShot', () => {
  const target = { save: 3, wounds: 12 };
  const bolter = parseWeapon(weapon());

  it('matches the Shoot engine called directly', () => {
    let expected = 0;
    for (const cover of [0, 1]) {
      const def = Model.basicDefender(3, 12);
      def.autoNorms = cover;
      for (const [dmg, prob] of calcDmgProbs(new Model(4, 3, 3, 4), def)) {
        expected += Math.min(dmg, 12) / 12 * prob / 2;
      }
    }
    expect(scoreShot(bolter, target).dmgShare).toBeCloseTo(expected, 10);
  });

  it('Saturate takes the cover save away, and Camo Cloak gives it back', () => {
    const saturate = parseWeapon(weapon({ rules: ['Saturate'] }));
    const plain = scoreShot(bolter, target).dmgShare;
    expect(scoreShot(saturate, target).dmgShare).toBeGreaterThan(plain);
    expect(scoreShot(saturate, target, [registry.defender.camo_cloak]).dmgShare).toBeCloseTo(plain, 10);
  });

  it('scores a per-die damage reduction as a weaker weapon', () => {
    // Aggressive Force: each die with damage 3+ deals 1 less, so 3/4 shoots like 2/3
    const [atk] = buildShootModels(bolter, target, [registry.defender.aggressive_force], false);
    expect([atk.normDmg, atk.critDmg]).toEqual([2, 3]);
  });

  it('Sturdy turns every crit into a normal hit', () => {
    const lethal = parseWeapon(weapon({ rules: ['Lethal 5+', 'Rending'] }));
    const [atk] = buildShootModels(lethal, target, [registry.defender.sturdy], false);
    expect(atk.lethal).toBe(7);
    expect(atk.abilities.has(Ability.Rending)).toBe(false);
  });

  it('every defender effect in the data leaves the score between 0 and 1', () => {
    for (const effect of Object.values(registry.defender)) {
      const score = scoreShot(parseWeapon(weapon({ rules: ['Piercing 1', 'Lethal 5+'] })), target, [effect]);
      expect(score.dmgShare).toBeGreaterThanOrEqual(0);
      expect(score.dmgShare).toBeLessThanOrEqual(1);
    }
  });
});

describe('applyAttackerEffect', () => {
  it('respects the weapon restrictions on an effect', () => {
    const pistol = parseWeapon(weapon({ is_pistol: true }));
    expect(applyAttackerEffect(pistol, registry.attacker.foregrip).accurate).toBe(0);
    expect(applyAttackerEffect(parseWeapon(weapon()), registry.attacker.foregrip).accurate).toBe(1);
  });

  it('applies both halves of a composite effect', () => {
    const p = applyAttackerEffect(parseWeapon(weapon()), registry.attacker.distend_dorsal_sac);
    expect([p.atk, p.lethal]).toEqual([5, 5]);
  });

  it('does not change the profile it was given', () => {
    const p = parseWeapon(weapon());
    applyAttackerEffect(p, registry.attacker.inspiration_severe);
    expect(p.abilities).toEqual([]);
  });
});

describe('fielded teams', () => {
  it('has a team for every faction, and every pick resolves to a real operative', () => {
    expect(Object.keys(fieldedTeams).sort()).toEqual(factions.map(f => f.id).sort());
    for (const faction of factions) {
      const team = buildFieldedTeam(faction, fieldedTeams[faction.id].models, registry);
      expect(team.operatives.length).toBeGreaterThan(0);
    }
  });

  it('uses only the base strength of an effect that grows with the state of the game', () => {
    const xv26 = factions.find(f => f.id === 'xv26-stealth-battlesuits')!;
    const team = buildFieldedTeam(xv26, fieldedTeams[xv26.id].models, registry);
    const kauyon = team.attackerPloys.filter(e => e.group === 'kauyon').map(e => e.id);
    expect(kauyon).toEqual(['kauyon_accurate_1']);
  });

  it('leaves point-blank pistols out of the shooting pool', () => {
    const troupe = factions.find(f => f.id === 'void-dancer-troupe')!;
    const team = buildFieldedTeam(troupe, fieldedTeams[troupe.id].models, registry);
    const player = team.operatives.find(o => o.id.endsWith('-player') && !o.id.endsWith('lead-player'))!;
    expect(player.ranged.map(w => w.name)).not.toContain('Fusion pistol');
    expect(player.ranged.length).toBeGreaterThan(0);
  });

  it('ploys only ever help the side that uses them', () => {
    const scorer = new MatchupScorer();
    const build = (id: string) => {
      const faction = factions.find(f => f.id === id)!;
      return buildFieldedTeam(faction, fieldedTeams[id].models, registry);
    };
    const kasrkin = build('kasrkin');
    const marines = build('angels-of-death');
    const noDefencePloys = { ...marines, defenderPloys: [] };
    const cards = scorer.shoot(kasrkin, marines, 'cards').dmgShare;
    expect(scorer.shoot(kasrkin, noDefencePloys, 'ploys').dmgShare).toBeGreaterThanOrEqual(cards);
    expect(scorer.shoot(kasrkin, marines, 'ploys').dmgShare)
      .toBeLessThanOrEqual(scorer.shoot(kasrkin, noDefencePloys, 'ploys').dmgShare);
  });
});
