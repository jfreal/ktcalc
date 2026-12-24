import Model from 'src/Model';
import Ability from 'src/Ability';
import { calcFinalDiceProbsForAttacker } from 'src/CalcEngineCommon';
import { calcDmgProbs } from 'src/CalcEngineShoot';
import {
  calcDamage,
  calcDefenderFinalDiceStuff,
  defenceDiceFor,
  hitScorerForDefender,
} from 'src/CalcEngineShootInternal';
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
  capShootWoundLoss,
  effectAppliesToOperative,
  operativeWeapons,
  parseWeapon,
  resolveEffect,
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
    expect(parseWeapon(weapon({ name: 'Melta bomb', is_grenade_or_bomb: true })).limited).toBe(true);
    expect(parseWeapon(weapon({ name: 'Archeotech beam (PSA)' })).support).toBe(true);
  });

  it('treats a thrown grenade as a one-use weapon and a grenade launcher as a gun', () => {
    const frag = parseWeapon(weapon({ name: 'Frag grenade', rules: ['Range 6"', 'Blast 2"', 'Limited 1', 'Saturate'] }));
    expect(frag.limited).toBe(true);
    expect(frag.grenade).toBe(true);
    for (const name of ['Grenade launcher (frag)', 'Auxiliary grenade launcher (krak)', 'Neutron grenade launcher']) {
      const launcher = parseWeapon(weapon({ name, rules: ['Blast 2"'] }));
      expect(launcher.limited).toBe(false);
      expect(launcher.grenade).toBe(false);
    }
    // a grenade with no Limited rule on its card is thrown every activation; it is still a grenade
    const hallucinogen = parseWeapon(weapon({ name: 'Hallucinogen grenade', rules: ['Range 6"', 'Blast 2"', 'Lethal 5+'] }));
    expect(hallucinogen.limited).toBe(false);
    expect(hallucinogen.grenade).toBe(true);
  });

  it('marks sweeping profiles from the weapon name', () => {
    expect(parseWeapon(weapon({ name: 'Hot-shot volley gun (sweeping)', rules: ['Torrent 1"'] })).sweeping).toBe(true);
    expect(parseWeapon(weapon({ name: 'Infernus heavy bolter (sweeping bolt)', rules: ['Torrent 1"'] })).sweeping).toBe(true);
    expect(parseWeapon(weapon({ name: 'Flamer', rules: ['Torrent 2"'] })).sweeping).toBe(false);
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

  it('caps Accurate from several sources at 2', () => {
    const stacked = { ...parseWeapon(weapon({ atk: 5, rules: ['Accurate 1'] })), accurate: 3 };
    expect(attackerModel(stacked).autoNorms).toBe(2);
    expect(attackerModel({ ...stacked, atk: 1 }).autoNorms).toBe(1);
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

  it('Sturdy keeps Piercing Crits and Devastating, then saves the crit as a normal', () => {
    // One retained crit, Piercing Crits 1, Devastating 2, into three 4+ dice.
    // The crit already discarded a defence die and dealt its 2; the die itself saves as a normal.
    const gun = parseWeapon(weapon({
      atk: 2,
      hit: 4,
      normal_dmg: 4,
      crit_dmg: 7,
      rules: ['Lethal 5+', 'Piercing Crits 1', 'Devastating 2', 'Punishing', 'Rending'],
    }));
    const [atk, def] = buildShootModels(gun, { save: 4, wounds: 12 }, [registry.defender.sturdy], false);
    expect(atk.lethal).toBe(5);
    expect(atk.px).toBe(1);
    expect(atk.mwx).toBe(2);
    expect(atk.abilities.has(Ability.Punishing)).toBe(true);
    expect(atk.abilities.has(Ability.Rending)).toBe(true);
    expect(def.has(Ability.Sturdy)).toBe(true);

    const defence = calcDefenderFinalDiceStuff(def, atk);
    expect(Math.max(...defenceDiceFor(defence, 1).map(d => d.successes()))).toBe(2);
    expect(Math.max(...defenceDiceFor(defence, 0).map(d => d.successes()))).toBe(3);

    // The other die fails. Punishing still retains it, because the crit was real when dice were kept.
    atk.autoCrits = 1;
    atk.diceStat = 7;
    const retained = calcFinalDiceProbsForAttacker(atk, def, hitScorerForDefender(atk, def));
    expect(retained.map(r => [r.crits, r.norms, r.prob])).toEqual([[1, 1, 1]]);

    const saved = calcDamage(atk, def, 1, 0, 0, 1);
    expect(saved.damage).toBe(2);
    // Devastating is not attack-dice damage, so the saved die gets no Feel No Pain roll.
    expect(saved.numFnpRolls).toBe(0);
    const through = calcDamage(atk, def, 1, 0, 0, 0);
    expect(through.damage).toBe(2 + atk.normDmg);
    expect(through.numFnpRolls).toBe(1);
  });

  it('Severe still deals Devastating, then Sturdy counts that crit as a normal', () => {
    const gun = parseWeapon(weapon({
      atk: 1,
      hit: 2,
      normal_dmg: 4,
      crit_dmg: 8,
      rules: ['Severe', 'Devastating 2'],
    }));
    const [atk, def] = buildShootModels(gun, target, [registry.defender.sturdy], false);
    atk.diceStat = 1;
    def.numDice = 0;
    expect(calcDmgProbs(atk, def).get(6)).toBeCloseTo(1, 10);
  });

  it('Sturdy saves a Grudge crit as a normal hit', () => {
    const grudged = applyAttackerEffect(parseWeapon(weapon()), registry.attacker.grudge_token);
    expect(grudged.normsToCrits).toBe(1);
    const [atk, def] = buildShootModels(grudged, target, [registry.defender.sturdy], false);
    expect(atk.normsToCrits).toBe(1);
    // the promoted crit still deals normal damage (3); this gun has no Devastating
    for (const [dmg, prob] of calcDmgProbs(atk, def)) {
      if (prob > 0) expect(dmg % 3).toBe(0);
    }
  });

  it('Disgustingly Resilient rolls only for hits that deal 3 or more themselves', () => {
    const resilient = [registry.defender.disgustingly_resilient];
    // Frag grenade numbers, 2 normal / 4 critical: only the crits qualify
    const frag = parseWeapon(weapon({ name: 'Frag', normal_dmg: 2, crit_dmg: 4 }));
    const [, fragDef] = buildShootModels(frag, target, resilient, false);
    expect([fragDef.fnp, fragDef.fnpMinDmg]).toEqual([4, 3]);
    expect(scoreShot(frag, target, resilient).dmgShare).toBeLessThan(scoreShot(frag, target).dmgShare);

    // 4 normal / 2 critical: the crits must not roll. Lethal 2+ makes every hit a crit, so the
    // reduction changes nothing.
    const allCrits = parseWeapon(weapon({ normal_dmg: 4, crit_dmg: 2, rules: ['Lethal 2+'] }));
    expect(scoreShot(allCrits, target, resilient).dmgShare).toBeCloseTo(scoreShot(allCrits, target).dmgShare, 10);
  });

  it('a once-per-battle protection is not there again for the second shot', () => {
    const hardy = [registry.defender.hardy];
    let expected = 0;
    for (const inCover of [false, true]) {
      const [atk, def] = buildShootModels(bolter, target, hardy, inCover);
      const [atk2, def2] = buildShootModels(bolter, target, [], inCover);
      const first = calcDmgProbs(atk, def), second = calcDmgProbs(atk2, def2);
      // a first shot that does nothing even unprotected leaves Hardy for the second shot
      const unused = second.get(0) ?? 0;
      let killInOne = 0;
      for (const [d1, p1] of first) {
        if (d1 >= 12) killInOne += p1;
        const spent = d1 === 0 ? p1 - unused : p1;
        for (const [d2, p2] of second) {
          if (d1 + d2 >= 12) expected += spent * p2 / 2;
        }
      }
      expected += unused * killInOne / 2;
      expect(unused).toBeGreaterThan(0);
      expect(first.get(0)!).toBeGreaterThanOrEqual(unused);
    }
    const score = scoreShot(bolter, target, hardy);
    expect(score.kill2).toBeCloseTo(expected, 10);
    // between "Hardy on both shots" and "Hardy always gone for the second"
    expect(score.kill2).toBeLessThan(scoreShot(bolter, target, []).kill2);
    expect(score.kill2).toBeGreaterThan(0);
    // an every-turn protection (Just a Scratch on normals, no once-per-battle note) applies to both shots
    expect(scoreShot(bolter, target, [registry.defender.just_a_scratch]).kill2)
      .toBeLessThanOrEqual(score.kill2);
  });

  it('All is Dust sets one normal hit to 1, not every normal to -1', () => {
    const rubric = { save: 2, wounds: 14 };
    const dust = [registry.defender.all_is_dust];
    expect(resolveEffect(registry.defender.all_is_dust).type).toBe('all_is_dust');

    const three = parseWeapon(weapon({ atk: 3, hit: 2, normal_dmg: 3, crit_dmg: 4, rules: ['Piercing 3'] }));
    const [atk3, def3] = buildShootModels(three, rubric, dust, false);
    expect([atk3.normDmg, atk3.critDmg]).toEqual([3, 4]);
    expect(def3.has(Ability.AllIsDust)).toBe(true);
    // Piercing 3 strips the saves. Printed: two hits of 3 and one hit of 1.
    expect(calcDmgProbs(atk3.withAlwaysNorm(), def3).get(7)).toBeCloseTo(1, 10);

    const one = parseWeapon(weapon({ atk: 1, hit: 2, normal_dmg: 3, crit_dmg: 4, rules: ['Piercing 3'] }));
    const [atk1, def1] = buildShootModels(one, rubric, dust, false);
    expect(calcDmgProbs(atk1.withAlwaysNorm(), def1).get(1)).toBeCloseTo(1, 10);

    const crits = parseWeapon(weapon({
      atk: 2, hit: 2, normal_dmg: 3, crit_dmg: 4, rules: ['Piercing 3', 'Lethal 2+'],
    }));
    const [atkC, defC] = buildShootModels(crits, rubric, dust, false);
    expect(calcDmgProbs(atkC.withAlwaysCrit(), defC).get(8)).toBeCloseTo(1, 10);

    const boltgun = parseWeapon(weapon({ name: 'Boltgun' }));
    expect(scoreShot(boltgun, rubric, dust).dmgShare).toBeLessThan(scoreShot(boltgun, rubric).dmgShare);
  });

  it('All is Dust applies only to Rubric Marines', () => {
    const dust = registry.defender.all_is_dust;
    expect(effectAppliesToOperative(dust, 'wc-rubric-warrior')).toBe(true);
    expect(effectAppliesToOperative(dust, 'wc-sorcerer-destiny')).toBe(false);
    expect(effectAppliesToOperative(dust, 'wc-tzaangor-warrior')).toBe(false);
  });

  it('scores Vespid Aerial Agility as a 5+ ignore of one normal, not a guaranteed cancel', () => {
    const vespid = { save: 5, wounds: 9 };
    // Piercing 3 strips the three defence dice, so one normal of 3 always reaches damage.
    const gun = parseWeapon(weapon({ atk: 1, normal_dmg: 3, crit_dmg: 4, rules: ['Piercing 3'] }));
    const [atk, def] = buildShootModels(gun, vespid, [registry.defender.aerial_agility], false);
    expect(def.has(Ability.AerialAgility)).toBe(true);
    expect(def.has(Ability.JustAScratchNorms)).toBe(false);

    const [, scratch] = buildShootModels(gun, vespid, [registry.defender.just_a_scratch], false);
    expect(scratch.has(Ability.JustAScratchNorms)).toBe(true);
    expect(scratch.has(Ability.AerialAgility)).toBe(false);

    const probs = calcDmgProbs(atk.withAlwaysNorm(), def);
    expect(probs.get(0)).toBeCloseTo(2 / 6, 10);
    expect(probs.get(3)).toBeCloseTo(4 / 6, 10);
  });

  it('Demo-Trooper Blast Padding rerolls only against Blast or Torrent, excluding sweeping', () => {
    const demo = { save: 4, wounds: 8 };
    const padding = [registry.defender.dt_blast_reroll];
    const boltgun = parseWeapon(weapon({ name: 'Boltgun' }));
    const flamer = parseWeapon(weapon({
      name: 'Flamer', hit: 2, normal_dmg: 3, crit_dmg: 3, rules: ['Range 8"', 'Saturate', 'Torrent 2"'],
    }));
    const frag = parseWeapon(weapon({
      name: 'Grenade launcher (frag)', normal_dmg: 2, crit_dmg: 4, rules: ['Blast 2"'],
    }));
    const sweeping = parseWeapon(weapon({
      name: 'Hot-shot volley gun (sweeping)', rules: ['Piercing Crits 1', 'Torrent 1"'],
    }));

    expect(scoreShot(boltgun, demo, padding).dmgShare).toBeCloseTo(scoreShot(boltgun, demo).dmgShare, 10);
    expect(scoreShot(flamer, demo, padding).dmgShare).toBeLessThan(scoreShot(flamer, demo).dmgShare);
    expect(scoreShot(frag, demo, padding).dmgShare).toBeLessThan(scoreShot(frag, demo).dmgShare);
    expect(scoreShot(sweeping, demo, padding).dmgShare).toBeCloseTo(scoreShot(sweeping, demo).dmgShare, 10);

    const [, boltDef] = buildShootModels(boltgun, demo, padding, false);
    const [, flamerDef] = buildShootModels(flamer, demo, padding, false);
    const [, fragDef] = buildShootModels(frag, demo, padding, false);
    const [, sweepDef] = buildShootModels(sweeping, demo, padding, false);
    expect(boltDef.reroll).toBe(Ability.None);
    expect(flamerDef.reroll).toBe(Ability.Balanced);
    expect(fragDef.reroll).toBe(Ability.Balanced);
    expect(sweepDef.reroll).toBe(Ability.None);
  });

  it('a Goremonger cannot lose more than 8 wounds from one Shoot', () => {
    const plasma = parseWeapon(weapon({
      name: 'Plasma', atk: 4, hit: 3, normal_dmg: 5, crit_dmg: 6, rules: ['Lethal 5+', 'Piercing 1'],
    }));
    const goremonger = { save: 5, wounds: 10, woundLossCap: 8 };
    const [atk, def] = buildShootModels(plasma, goremonger, [], false);
    expect(def.woundLossCap).toBe(8);

    const capped = capShootWoundLoss(calcDmgProbs(atk, def), def.woundLossCap);
    expect([...capped.keys()].every(dmg => dmg <= 8)).toBe(true);
    expect(capped.get(8)).toBeGreaterThan(0);

    const score = scoreShot(plasma, goremonger);
    expect(score.kill1).toBe(0);
    // two capped shots can still reach 10 wounds
    expect(score.kill2).toBeGreaterThan(0);
    expect(score.dmgShare).toBeLessThan(scoreShot(plasma, { save: 5, wounds: 10 }).dmgShare);
  });

  it('Blood Herald still uses Hardy after the Shoot wound cap', () => {
    const heavy = parseWeapon(weapon({
      name: 'Heavy bolter (focused)', atk: 5, hit: 3, normal_dmg: 4, crit_dmg: 5,
      rules: ['Heavy (Reposition only)', 'Piercing Crits 1'],
    }));
    const herald = { save: 5, wounds: 11, woundLossCap: 8 };
    const hardy = [registry.defender.hardy];
    const [, def] = buildShootModels(heavy, herald, hardy, false);
    expect(def.has(Ability.JustAScratchNorms)).toBe(true);
    expect(def.woundLossCap).toBe(8);

    const withHardy = scoreShot(heavy, herald, hardy);
    const without = scoreShot(heavy, herald);
    expect(withHardy.kill1).toBe(0);
    expect(withHardy.dmgShare).toBeLessThan(without.dmgShare);
    expect(withHardy.kill2).toBeLessThan(without.kill2);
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

  it('keeps Hand of the Archon melee and splinter effects off the guns they do not modify', () => {
    const darkLance = parseWeapon(weapon({ name: 'Dark lance', atk: 4 }));
    for (const id of ['wicked_blades', 'blade_artists', 'toxin_coating', 'refined_poison']) {
      expect(applyAttackerEffect(darkLance, registry.attacker[id])).toBe(darkLance);
    }
    const splinter = parseWeapon(weapon({ name: 'Splinter rifle', normal_dmg: 2 }));
    expect(applyAttackerEffect(splinter, registry.attacker.refined_poison).normDmg).toBe(3);
    const blades = parseWeapon(weapon({ name: 'Array of blades', kind: 'melee' }));
    expect(applyAttackerEffect(blades, registry.attacker.wicked_blades).atk).toBe(5);
    expect(applyAttackerEffect(blades, registry.attacker.blade_artists).abilities).toContain(Ability.Rending);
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

  it('fixes ranged and melee tags the source data has backwards', () => {
    const operative = (id: string) => factions.flatMap(f => f.operatives).find(o => o.id === id)!;
    const melee = (id: string) => operativeWeapons(operative(id)).filter(w => w.melee).map(w => w.name);
    const ranged = (id: string) => operativeWeapons(operative(id)).filter(w => !w.melee).map(w => w.name);
    // a ranged profile listed again as "melee" is dropped, not fought with
    expect(melee('hi-technomancer')).toEqual(['Staff of light (melee)']);
    expect(ranged('hi-technomancer')).toContain('Staff of light');
    expect(melee('hc-ranger-gunner')).toEqual(['Gun butt']);
    expect(melee('aq-trooper')).toEqual(['Fists']);
    // a stave with Shock is a melee weapon, not a gun
    expect(melee('ws-rune-priest-skjald')).toContain('Runic stave');
    expect(ranged('ws-rune-priest-skjald')).not.toContain('Runic stave');
    // a weapon named "(melee)" stays melee even when its numbers match the ranged profile
    expect(melee('nov-exactor')).toContain('Neural whips (melee)');
  });

  it('leaves point-blank pistols out of the shooting pool', () => {
    const troupe = factions.find(f => f.id === 'void-dancer-troupe')!;
    const team = buildFieldedTeam(troupe, fieldedTeams[troupe.id].models, registry);
    const player = team.operatives.find(o => o.id.endsWith('-player') && !o.id.endsWith('lead-player'))!;
    expect(player.ranged.map(w => w.name)).not.toContain('Fusion pistol');
    expect(player.ranged.length).toBeGreaterThan(0);
  });

  it('keeps grenade launchers in the shooting pool and one-use grenades out of it', () => {
    const fielded = (factionId: string, operativeId: string) => {
      const faction = factions.find(f => f.id === factionId)!;
      const team = buildFieldedTeam(faction, fieldedTeams[factionId].models, registry);
      return team.operatives.find(o => o.id === operativeId)!;
    };
    const ranged = (factionId: string, operativeId: string) => fielded(factionId, operativeId).ranged.map(w => w.name);
    // the Skyblast's only gun: dropping it left the team one shooter short
    expect(ranged('vespid-stingwings', 'vp-skyblast')).toEqual(['Neutron grenade launcher']);
    expect(ranged('kasrkin', 'kasrkin-gunner')).toEqual(
      expect.arrayContaining(['Grenade launcher (frag)', 'Grenade launcher (krak)']));
    expect(ranged('kasrkin', 'kasrkin-gunner')).not.toContain('Frag grenade');
    expect(ranged('kasrkin', 'kasrkin-gunner')).not.toContain('Krak grenade');
    // printed with no Limited rule: the Shadowseer throws it every activation
    expect(ranged('void-dancer-troupe', 'vd-shadowseer')).toContain('Hallucinogen grenade');
    // the launcher listed a second time as "melee" is a duplicate of the gun, never a fist
    expect(fielded('deathwatch', 'dw-breacher-veteran').melee.name).not.toMatch(/launcher/i);

    // no fielded operative anywhere fires a Limited weapon or a bomb as its regular gun
    const limitedNames = new Set(factions.flatMap(f => f.operatives).flatMap(o => o.weapons)
      .filter(w => w.is_grenade_or_bomb || w.rules.some(r => /^Limited/.test(r))).map(w => w.name));
    for (const faction of factions) {
      const team = buildFieldedTeam(faction, fieldedTeams[faction.id].models, registry);
      for (const o of team.operatives) {
        expect(o.ranged.map(w => w.name).filter(n => limitedNames.has(n))).toEqual([]);
        expect(limitedNames.has(o.melee.name)).toBe(false);
      }
    }
  });

  it('gives every fielded Goremonger the 8-wound Shoot cap', () => {
    const faction = factions.find(f => f.id === 'goremonger')!;
    const team = buildFieldedTeam(faction, fieldedTeams.goremonger.models, registry);
    expect(team.operatives.length).toBeGreaterThan(0);
    for (const operative of team.operatives) {
      expect(operative.target.wounds).toBeGreaterThan(8);
      expect(operative.target.woundLossCap).toBe(8);
    }
    const herald = team.operatives.find(o => o.id === 'gm-blood-herald')!;
    expect(herald.defenderEffects.map(e => e.id)).toContain('hardy');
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
