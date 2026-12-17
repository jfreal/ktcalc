import Model from 'src/Model';
import Ability from 'src/Ability';
import { SaintlyRelicsInspiring, SaintlyRelicsNormal } from 'src/SaintlyRelics';
import { ShootoutTeam, ShotState, plainShot } from 'src/matchup/Shootout';
import {
  buildInsidiants,
  buildVespids,
  insidiantLists,
  insidiantOptions,
  insidiantTeam,
  presetSetup,
  shootoutLevels,
  vespidLists,
  vespidOptions,
  vespidTeam,
} from 'src/matchup/VespidVsInsidiants';

const op = (team: ShootoutTeam, name: string) => team.operatives.find(o => o.name === name)!;
const guns = (team: ShootoutTeam, name: string, state: Partial<ShotState> = {}) =>
  op(team, name).guns({ ...plainShot, ...state });
const gun = (team: ShootoutTeam, name: string, state: Partial<ShotState> = {}, weapon?: string) => {
  const all = guns(team, name, state);
  return (weapon ? all.find(g => g.name === weapon)! : all[0]);
};
const models = (team: ShootoutTeam) => team.operatives.reduce((sum, o) => sum + o.count, 0);
const shooters = (team: ShootoutTeam) =>
  team.operatives.reduce((sum, o) => sum + (o.guns(plainShot).length > 0 ? o.count : 0), 0);
// the defender Model for a shot at this operative; dodge: one of the shots its team dodges
const defenderOf = (team: ShootoutTeam, name: string, inCover = false, dodge = false) => {
  const o = op(team, name);
  const defender = Model.basicDefender(o.save, o.wounds);
  defender.autoNorms = inCover ? 1 : 0;
  o.defence?.(defender, inCover, dodge);
  return defender;
};

describe('team selection', () => {
  it('fields a Strain Leader, a drone and nine more Vespids, ten of them shooters', () => {
    for (const list of Object.keys(vespidLists) as (keyof typeof vespidLists)[]) {
      const team = vespidTeam('guns', list);
      expect(models(team)).toBe(11);
      expect(shooters(team)).toBe(10);
      expect(op(team, 'strain-leader').count).toBe(1);
      expect(op(team, 'oversight-drone').count).toBe(1);
    }
    // no specialist more than once
    for (const o of vespidTeam('guns', 'mixed').operatives) {
      if (o.name !== 'warrior') expect(o.count).toBe(1);
    }
  });

  it('fields a Superior and eight more Insidiants, with at most two Cremators', () => {
    for (const list of Object.keys(insidiantLists) as (keyof typeof insidiantLists)[]) {
      const team = insidiantTeam('guns', list);
      expect(models(team)).toBe(9);
      expect(shooters(team)).toBe(9);
      expect(op(team, 'superior').count).toBe(1);
      expect(op(team, 'cremator')?.count ?? 0).toBeLessThanOrEqual(2);
    }
  });

  it('gives the Skyblast its grenade launcher', () => {
    expect(gun(vespidTeam('guns'), 'skyblast').name).toBe('Neutron grenade launcher');
  });
});

describe('Vespid Stingwings', () => {
  it('shoot the printed weapon at the guns level', () => {
    const blaster = gun(vespidTeam('guns'), 'warrior', { supported: true, boosted: true }).attacker;
    expect([blaster.numDice, blaster.diceStat, blaster.normDmg, blaster.critDmg, blaster.mwx]).toEqual([4, 4, 3, 3, 2]);
    expect([blaster.apx, blaster.lethal, blaster.autoNorms, blaster.reroll]).toEqual([0, 0, 0, Ability.None]);
    expect(gun(vespidTeam('guns'), 'longsting').fragment).toBe(true);
  });

  it('get Neutron Charge on neutron weapons only', () => {
    const team = vespidTeam('rules');
    expect(gun(team, 'warrior').attacker.apx).toBe(1);
    expect(gun(team, 'skyblast').attacker.apx).toBe(1);
    expect(gun(team, 'swarmguard').attacker.apx).toBe(0); // a flamer
  });

  it('give a Warrior Accurate 1 or the Communion reroll, never both', () => {
    const team = vespidTeam('rules');
    const instincts = gun(team, 'warrior').attacker, communion = gun(team, 'warrior', { boosted: true }).attacker;
    expect([instincts.autoNorms, instincts.reroll]).toEqual([1, Ability.None]);
    expect([communion.autoNorms, communion.reroll]).toEqual([0, Ability.Balanced]);
    // a point spent to pick a target other than the closest enemy costs the Accurate 1 as well,
    // and buys no reroll
    const picked = gun(team, 'warrior', { paidTarget: true }).attacker;
    expect([picked.autoNorms, picked.reroll]).toEqual([0, Ability.None]);
    const pickedAndRerolled = gun(team, 'warrior', { paidTarget: true, boosted: true }).attacker;
    expect([pickedAndRerolled.autoNorms, pickedAndRerolled.reroll]).toEqual([0, Ability.Balanced]);
    // with Communion switched off nobody pays for a target, so the Accurate 1 is always there
    const noCommunion = buildVespids({ ...vespidOptions('rules'), communion: 'off' });
    expect(noCommunion.closestOnly).toBeUndefined();
    expect(gun(noCommunion, 'warrior').attacker.autoNorms).toBe(1);
    // nobody else has Warrior Instincts
    expect(gun(team, 'strain-leader').attacker.autoNorms).toBe(0);
  });

  it('pay Communion points to choose targets, with one free for the Strain Leader', () => {
    const team = vespidTeam('rules');
    expect(team.closestOnly).toBe(true);
    expect(op(team, 'strain-leader').freePoints).toBe(1);
    expect(op(team, 'warrior').freePoints).toBe(0);
    // D3, and one more while the drone is alive
    expect(team.points!(() => 0, () => true)).toBe(2);
    expect(team.points!(() => 0.99, () => true)).toBe(4);
    expect(team.points!(() => 0.99, () => false)).toBe(3);
    expect(vespidTeam('guns').closestOnly).toBeUndefined();
    expect(vespidTeam('guns').points).toBeUndefined();
  });

  it('get Lethal 5+ and Saturate from a living drone, from the drone level up', () => {
    const before = gun(vespidTeam('rules'), 'warrior', { supported: true });
    expect([before.attacker.lethal, before.saturate]).toEqual([0, false]);
    const withDrone = gun(vespidTeam('drone'), 'warrior', { supported: true });
    expect([withDrone.attacker.lethal, withDrone.saturate]).toEqual([5, true]);
    const droneDead = gun(vespidTeam('drone'), 'warrior');
    expect([droneDead.attacker.lethal, droneDead.saturate]).toEqual([0, false]);
    expect(op(vespidTeam('drone'), 'warrior').support).toBe('oversight-drone');
  });

  it('add Airborne Predators at the ploys level', () => {
    const team = vespidTeam('ploys');
    expect(gun(team, 'warrior', { supported: true }).attacker.reroll).toBe(Ability.Balanced);
    expect(gun(team, 'warrior', { supported: true, boosted: true }).attacker.reroll).toBe(Ability.DoubleBalanced);
  });

  // ktcalc.com/?view=shoot&a1=4:4:3:3:2:1:0:DoubleBalanced:5:... : the profile this page started from
  it('match the neutron blaster of the share link that started this', () => {
    const blaster = gun(vespidTeam('ploys'), 'warrior', { supported: true, boosted: true }).attacker;
    expect([blaster.numDice, blaster.diceStat, blaster.normDmg, blaster.critDmg]).toEqual([4, 4, 3, 3]);
    expect([blaster.mwx, blaster.apx, blaster.px, blaster.reroll, blaster.lethal]).toEqual([2, 1, 0, Ability.DoubleBalanced, 5]);
    expect(blaster.autoNorms).toBe(0);
  });

  it('protect the Shadestrain and the drone from Piercing, and turn the Shadestrain\'s cover saves into crits', () => {
    const team = vespidTeam('rules');
    expect(op(team, 'shadestrain').ignoresPiercing).toBe(true);
    expect(op(team, 'oversight-drone').ignoresPiercing).toBe(true);
    expect(op(team, 'warrior').ignoresPiercing).toBe(false);
    const inCover = defenderOf(team, 'shadestrain', true);
    expect([inCover.autoNorms, inCover.autoCrits]).toEqual([0, 1]);
    const open = defenderOf(team, 'shadestrain', false);
    expect([open.autoNorms, open.autoCrits]).toEqual([0, 0]);
    expect(op(vespidTeam('guns'), 'shadestrain').ignoresPiercing).toBe(false);
  });

  it('use Aerial Agility from the ploys level, unless it is switched off', () => {
    // which shots it works against is the team's dodge chance; the operative only applies it
    expect(vespidTeam('drone').dodgeChance).toBe(0);
    expect(vespidTeam('ploys').dodgeChance).toBe(1);
    expect(vespidTeam('ploys', 'mixed', false).dodgeChance).toBe(0);
    expect(defenderOf(vespidTeam('ploys'), 'warrior', false, true).has(Ability.AerialAgility)).toBe(true);
    expect(defenderOf(vespidTeam('ploys'), 'warrior', false, false).has(Ability.AerialAgility)).toBe(false);
  });

  it('have no limit on Communion at the top level', () => {
    const team = vespidTeam('max');
    expect(team.points).toBeUndefined();
    // every Vespid pays for its choice of target without taking from a pool
    expect(team.closestOnly).toBe(true);
    for (const o of team.operatives) expect(o.freePoints).toBe(1);
    // a Warrior shooting its closest enemy still picks between the reroll and Warrior Instincts
    const closest = guns(team, 'warrior', { supported: true }).map(g => g.attacker);
    expect(closest.map(a => a.reroll).sort()).toEqual([Ability.Balanced, Ability.DoubleBalanced].sort());
    expect(closest.map(a => a.autoNorms).sort()).toEqual([0, 1]);
    // one that picked another target has spent a point: the reroll only
    const picked = guns(team, 'warrior', { supported: true, paidTarget: true }).map(g => g.attacker);
    expect(picked.map(a => [a.autoNorms, a.reroll])).toEqual([[0, Ability.DoubleBalanced]]);
    expect(gun(team, 'strain-leader', { supported: true }).attacker.reroll).toBe(Ability.DoubleBalanced);
  });
});

describe('Celestian Insidiants', () => {
  it('carry both of a Warrior\'s guns and both of the Superior\'s relic guns', () => {
    const team = insidiantTeam('guns');
    expect(guns(team, 'warrior').map(g => g.name)).toEqual(['Bolt pistol', 'Condemnor stakethrower']);
    expect(guns(team, 'superior').map(g => g.name)).toEqual(['Relic bolt pistol', 'Relic condemnor stakethrower']);
  });

  it('shoot the printed weapon at the guns level, inspired or not', () => {
    const pistol = gun(insidiantTeam('guns'), 'warrior', { inspired: true, marked: true, wounded: true }).attacker;
    expect([pistol.numDice, pistol.diceStat, pistol.normDmg, pistol.critDmg]).toEqual([4, 3, 3, 4]);
    expect(pistol.has(Ability.Severe)).toBe(false);
    expect(pistol.reroll).toBe(Ability.None);
  });

  it('get Severe when INSPIRING, and a Warrior +1 Critical Dmg', () => {
    const team = insidiantTeam('rules', 'cremators');
    const plain = gun(team, 'warrior').attacker, inspired = gun(team, 'warrior', { inspired: true }).attacker;
    expect([plain.critDmg, plain.has(Ability.Severe)]).toEqual([4, false]);
    expect([inspired.critDmg, inspired.has(Ability.Severe)]).toEqual([5, true]);
    const cremator = gun(team, 'cremator', { inspired: true }).attacker;
    expect([cremator.critDmg, cremator.has(Ability.Severe)]).toEqual([3, true]);
  });

  it('let an INSPIRING Superior use Fervent Hate on itself for free', () => {
    const team = insidiantTeam('rules');
    expect(gun(team, 'superior').attacker.reroll).toBe(Ability.None);
    expect(gun(team, 'superior', { inspired: true }).attacker.reroll).toBe(Ability.RerollMostCommonFail);
    expect(gun(team, 'warrior', { inspired: true }).attacker.reroll).toBe(Ability.None);
  });

  it('become INSPIRING by killing, through the Superior and through a Cremator', () => {
    const team = insidiantTeam('rules', 'cremators');
    expect(team.inspiration).toEqual({ onKillOfWounds: 6, mentor: 'superior', startChance: 0 });
    expect(gun(team, 'cremator').kindles).toBe(true);
    expect(insidiantTeam('guns', 'cremators').inspiration).toBeUndefined();
    expect(gun(insidiantTeam('guns', 'cremators'), 'cremator').kindles).toBeUndefined();
  });

  it('cap Saintly Relics at one dice a turning point and two a battle', () => {
    expect(insidiantTeam('rules').relics).toEqual({
      mode: SaintlyRelicsNormal, inspiredMode: SaintlyRelicsInspiring, perTurningPoint: 1, perBattle: 2,
    });
    expect(insidiantTeam('guns').relics).toBeUndefined();
  });

  it('use only the strategy ploys they are given at the ploys level', () => {
    const suspect = insidiantTeam('ploys', 'warriors', ['suspect', 'wrathful']);
    expect(suspect.marks).toBe(2);
    expect(gun(suspect, 'warrior', { marked: true }).attacker.has(Ability.Punishing)).toBe(true);
    expect(gun(suspect, 'warrior').attacker.has(Ability.Punishing)).toBe(false);
    expect(gun(suspect, 'warrior', { wounded: true }).attacker.reroll).toBe(Ability.None);
    expect(defenderOf(suspect, 'warrior').reroll).toBe(Ability.Balanced);

    const suffering = insidiantTeam('ploys', 'warriors', ['suffering', 'wrathful']);
    expect(suffering.marks).toBeUndefined();
    expect(gun(suffering, 'warrior', { wounded: true }).attacker.reroll).toBe(Ability.Balanced);
    expect(gun(suffering, 'warrior').attacker.reroll).toBe(Ability.None);

    const below = insidiantTeam('drone', 'warriors', ['suspect', 'suffering', 'wrathful']);
    expect(below.marks).toBeUndefined();
    expect(defenderOf(below, 'warrior').reroll).toBe(Ability.None);
  });

  // ...&a2=4:3:3:5:0:0:0:Balanced:0:0:0:0:0:sev : an INSPIRING Warrior under Suffering & Sacrifice
  it('match the bolt pistol of the share link that started this', () => {
    const team = insidiantTeam('ploys', 'warriors', ['suffering', 'wrathful']);
    const pistol = gun(team, 'warrior', { inspired: true, wounded: true }, 'Bolt pistol').attacker;
    expect([pistol.numDice, pistol.diceStat, pistol.normDmg, pistol.critDmg]).toEqual([4, 3, 3, 5]);
    expect([pistol.mwx, pistol.apx, pistol.px, pistol.reroll, pistol.lethal]).toEqual([0, 0, 0, Ability.Balanced, 0]);
    expect(Array.from(pistol.abilities)).toEqual([Ability.Severe]);
  });

  it('switch everything on at the top level', () => {
    const team = insidiantTeam('max');
    expect(team.inspiration!.startChance).toBe(1);
    expect(team.sometimes).toBe(1); // Fervent Hate on every shot
    expect(team.marks).toBe(2);
    expect(defenderOf(team, 'warrior').reroll).toBe(Ability.Balanced);
    const pistol = gun(team, 'warrior', { inspired: true, marked: true, wounded: true, sometimes: true }).attacker;
    expect(pistol.reroll).toBe(Ability.RerollMostCommonFailPlusBalanced); // Fervent Hate and Suffering & Sacrifice
    expect(pistol.has(Ability.Punishing)).toBe(true);
    expect(pistol.has(Ability.Severe)).toBe(true);
  });
});

it('has five levels, each a superset of the one before', () => {
  expect(shootoutLevels).toEqual(['guns', 'rules', 'drone', 'ploys', 'max']);
});

describe('one switch at a time', () => {
  const bareVespids = vespidOptions('guns'), bareInsidiants = insidiantOptions('guns');

  it('builds the same team from a level and from that level\'s switches', () => {
    for (const level of shootoutLevels) {
      const fromLevel = gun(vespidTeam(level), 'warrior', { supported: true, boosted: true }).attacker;
      const fromSwitches = gun(buildVespids(vespidOptions(level)), 'warrior', { supported: true, boosted: true }).attacker;
      expect(fromSwitches).toEqual(fromLevel);
    }
  });

  it('turns on one Vespid rule without the others', () => {
    const charged = buildVespids({ ...bareVespids, neutronCharge: true });
    expect(gun(charged, 'warrior').attacker.apx).toBe(1);
    expect(gun(charged, 'warrior').attacker.autoNorms).toBe(0); // no Warrior Instincts
    expect(charged.closestOnly).toBeUndefined(); // no Communion

    const instincts = buildVespids({ ...bareVespids, warriorInstincts: true });
    expect(gun(instincts, 'warrior').attacker.autoNorms).toBe(1);
    expect(gun(instincts, 'warrior').attacker.apx).toBe(0);

    const predators = buildVespids({ ...bareVespids, airbornePredators: true });
    expect(gun(predators, 'warrior').attacker.reroll).toBe(Ability.Balanced);

    const hidden = buildVespids({ ...bareVespids, camouflage: true });
    expect(op(hidden, 'shadestrain').ignoresPiercing).toBe(true);
  });

  it('passes the drone and Aerial Agility shares to the engine', () => {
    const team = buildVespids({ ...bareVespids, droneShare: 0.6, agilityShare: 0.25 });
    expect(team.supportChance).toBe(0.6);
    expect(team.dodgeChance).toBe(0.25);
    // the buff itself is whole; the engine decides which shots get it
    expect(gun(team, 'warrior', { supported: true }).attacker.lethal).toBe(5);
    expect(gun(team, 'warrior').attacker.lethal).toBe(0);
    expect(buildVespids(bareVespids).supportChance).toBe(0);
  });

  it('starts a share of the Insidiants INSPIRING without the rules that spread it', () => {
    const team = buildInsidiants({ ...bareInsidiants, inspiredAtStart: 0.5 });
    expect(team.inspiration).toEqual({ startChance: 0.5 });
    const pistol = gun(team, 'warrior', { inspired: true }).attacker;
    expect([pistol.critDmg, pistol.has(Ability.Severe)]).toEqual([5, true]);
    expect(gun(buildInsidiants({ ...bareInsidiants, list: 'cremators', inspiredAtStart: 0.5 }), 'cremator').kindles)
      .toBeUndefined();
    // Holy Example is its own switch
    expect(gun(team, 'superior', { inspired: true }).attacker.reroll).toBe(Ability.None);
  });

  it('puts Fervent Hate on a share of shots', () => {
    const team = buildInsidiants({ ...bareInsidiants, ferventHateShare: 0.3 });
    expect(team.sometimes).toBe(0.3);
    expect(gun(team, 'warrior', { sometimes: true }).attacker.reroll).toBe(Ability.RerollMostCommonFail);
    expect(gun(team, 'warrior').attacker.reroll).toBe(Ability.None);
    expect(buildInsidiants(bareInsidiants).sometimes).toBe(0);
  });

  it('turns on one Insidiant ploy without the others', () => {
    const relics = buildInsidiants({ ...bareInsidiants, relics: true });
    expect(relics.relics!.perBattle).toBe(2);
    expect(relics.inspiration).toBeUndefined();
    const wrathful = buildInsidiants({ ...bareInsidiants, wrathful: true });
    expect(defenderOf(wrathful, 'warrior').reroll).toBe(Ability.Balanced);
    expect(wrathful.marks).toBeUndefined();
  });

  it('starts the calculator from each side\'s best list', () => {
    const setup = presetSetup('ploys');
    expect([setup.vespids.list, setup.insidiants.list]).toEqual(['mixed', 'cremators']);
    expect([setup.insidiants.suspect, setup.insidiants.suffering, setup.insidiants.wrathful]).toEqual([false, true, true]);
    expect([setup.cover, setup.obscured]).toEqual([0.5, 0]);
    expect(presetSetup('guns').vespids.droneShare).toBe(0);
    expect(presetSetup('max').insidiants.ferventHateShare).toBe(1);
  });
});
