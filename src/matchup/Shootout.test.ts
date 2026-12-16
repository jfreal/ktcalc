import Model from 'src/Model';
import Ability from 'src/Ability';
import { SaintlyRelicsInspiring, SaintlyRelicsNormal } from 'src/SaintlyRelics';
import {
  ShootoutGun,
  ShootoutOperative,
  ShootoutTeam,
  ShotState,
  averageDamage,
  damageProbs,
  runShootout,
  shotTable,
} from 'src/matchup/Shootout';

const gun = (hit: number, normDmg = 3, critDmg = 4, saturate = false): ShootoutGun =>
  ({ name: `gun ${hit}+`, attacker: new Model(4, hit, normDmg, critDmg), saturate });

const weak = gun(6, 1, 1), strong = gun(2, 5, 6);

const trooper = (count: number, guns: ShootoutGun[] = [gun(4)], wounds = 8, save = 4): ShootoutOperative =>
  ({ name: 'trooper', count, wounds, save, guns: () => guns });

// shoots `better` when the chosen state flag is set, `normal` otherwise
const stateful = (count: number, flag: keyof ShotState, normal = weak, better = strong): ShootoutOperative =>
  ({ ...trooper(count), guns: state => [state[flag] ? better : normal] });

const team = (name: string, ...operatives: ShootoutOperative[]): ShootoutTeam => ({ name, operatives });
const unarmed = (count: number, wounds = 8) => trooper(count, [], wounds);

const quick = { sims: 3000, seed: 7 };
const last = (values: number[]) => values[values.length - 1];

describe(shotTable.name, () => {
  it('turns the damage spread into kill chances and capped averages', () => {
    const target = trooper(1);
    const table = shotTable(gun(3), target, 0);
    expect(last(table.cumulative)).toBeCloseTo(1, 10);
    expect(table.kill[0]).toBeCloseTo(1, 10); // zero or more damage always happens
    for (let w = 1; w <= target.wounds; w++) {
      expect(table.kill[w]).toBeLessThanOrEqual(table.kill[w - 1] + 1e-12);
      expect(table.expected[w]).toBeGreaterThanOrEqual(table.expected[w - 1] - 1e-12);
      expect(table.expected[w]).toBeLessThanOrEqual(w);
    }
    expect(table.relicUse).toBe(0);
  });

  it('gives a target in cover a save unless the gun has Saturate', () => {
    const target = trooper(1);
    const open = averageDamage(damageProbs(gun(3), target, 0));
    expect(averageDamage(damageProbs(gun(3), target, 1))).toBeLessThan(open);
    expect(averageDamage(damageProbs(gun(3, 3, 4, true), target, 1))).toBeCloseTo(open, 10);
  });

  it('makes an injured shooter hit on one worse', () => {
    const target = trooper(1);
    const injured = damageProbs(gun(3), target, 0, true);
    for (const [dmg, prob] of damageProbs(gun(4), target, 0)) {
      expect(injured.get(dmg)).toBeCloseTo(prob, 10);
    }
  });

  it('drops Piercing against a target that ignores it', () => {
    const piercing: ShootoutGun = { ...gun(3), attacker: new Model(4, 3, 3, 4).setProp('apx', 1) };
    const target = trooper(1);
    const plain = averageDamage(damageProbs(gun(3), target, 0));
    expect(averageDamage(damageProbs(piercing, target, 0))).toBeGreaterThan(plain);
    expect(averageDamage(damageProbs(piercing, { ...target, ignoresPiercing: true }, 0))).toBeCloseTo(plain, 10);
  });

  it('tells the defence hook whether the cover save applies', () => {
    const seen: boolean[] = [];
    const target: ShootoutOperative = { ...trooper(1), defence: (_defender, inCover) => { seen.push(inCover); } };
    damageProbs(gun(3), target, 0.5);
    expect(seen).toEqual([false, true]);
    seen.length = 0;
    damageProbs(gun(3, 3, 4, true), target, 0.5);
    expect(seen).toEqual([false, false]);
  });

  it('estimates how often a shot spends a relic ignore', () => {
    const table = shotTable(gun(3), trooper(1), 0, false, SaintlyRelicsInspiring);
    expect(table.relicUse).toBeGreaterThan(0);
    expect(table.relicUse).toBeLessThan(1);
  });
});

describe(runShootout.name, () => {
  it('gives the same answer for the same seed', () => {
    const a = team('a', trooper(5)), b = team('b', trooper(5, [gun(3)]));
    expect(runShootout(a, b, quick)).toEqual(runShootout(a, b, quick));
  });

  it('is even between two copies of one team', () => {
    const result = runShootout(team('a', trooper(6)), team('b', trooper(6)), { ...quick, sims: 8000 });
    expect(result.a.ahead).toBeCloseTo(result.b.ahead, 1);
    expect(result.a.ahead + result.b.ahead + result.level).toBeCloseTo(1, 10);
    expect(last(result.a.kills)).toBeCloseTo(last(result.b.kills), 0);
  });

  it('lets a team that cannot shoot be wiped without loss', () => {
    const result = runShootout(
      team('guns', trooper(6, [gun(2, 4, 5)])), team('none', unarmed(4)), { ...quick, turningPoints: 12 });
    expect(last(result.b.kills)).toBe(0);
    expect(last(result.a.kills)).toBeGreaterThan(3.9);
    expect(result.a.ahead).toBeGreaterThan(0.99);
    expect(result.a.silenced).toBe(1);
    expect(result.b.silenced).toBe(0);
  });

  it('favours the team with more of the same shooter', () => {
    const result = runShootout(team('eight', trooper(8)), team('five', trooper(5)), quick);
    expect(result.a.ahead).toBeGreaterThan(result.b.ahead);
    expect(result.a.silenced).toBeGreaterThan(result.b.silenced);
  });

  it('counts kills as running totals that never go down', () => {
    const result = runShootout(team('a', trooper(6)), team('b', trooper(6)), quick);
    for (const side of [result.a, result.b]) {
      for (let tp = 1; tp < side.kills.length; tp++) {
        expect(side.kills[tp]).toBeGreaterThanOrEqual(side.kills[tp - 1]);
        expect(side.woundShare[tp]).toBeGreaterThanOrEqual(side.woundShare[tp - 1]);
      }
    }
  });

  it('picks the better of an operative\'s profiles', () => {
    const enemy = team('enemy', unarmed(6));
    const both = runShootout(team('a', trooper(4, [weak, strong])), enemy, quick);
    const strongOnly = runShootout(team('a', trooper(4, [strong])), enemy, quick);
    expect(last(both.a.kills)).toBeCloseTo(last(strongOnly.a.kills), 10);
  });

  it('applies an operative\'s own protection when it is shot', () => {
    const agile: ShootoutOperative = {
      ...unarmed(5), defence: (defender: Model) => { defender.abilities.add(Ability.AerialAgility); },
    };
    const shooters = team('a', trooper(5));
    const plain = runShootout(shooters, team('plain', unarmed(5)), quick);
    const protectedTeam = runShootout(shooters, team('agile', agile), quick);
    expect(last(protectedTeam.a.woundShare)).toBeLessThan(last(plain.a.woundShare));
  });

  it('shoots worse when injured operatives are penalised', () => {
    const a = team('a', trooper(6)), b = team('b', trooper(6));
    const on = runShootout(a, b, { ...quick, injured: true });
    const off = runShootout(a, b, { ...quick, injured: false });
    expect(last(on.a.woundShare) + last(on.b.woundShare)).toBeLessThan(last(off.a.woundShare) + last(off.b.woundShare));
  });

  describe('support', () => {
    const enemy = team('enemy', unarmed(4));
    const buffed: ShootoutOperative = { ...stateful(4, 'supported'), support: 'drone' };
    const drone = (wounds: number): ShootoutOperative => ({ name: 'drone', count: 1, wounds, save: 6, guns: () => [] });

    it('applies only while the supporting operative is fielded', () => {
      const withDrone = runShootout(team('a', buffed, drone(5)), enemy, quick);
      const without = runShootout(team('a', buffed), enemy, quick);
      expect(last(withDrone.a.kills)).toBeGreaterThan(last(without.a.kills) + 1);
    });

    it('ends when the supporting operative dies', () => {
      // the enemy shoots well enough to kill a fragile drone early, and never a sturdy one
      const killers = team('enemy', trooper(4, [strong], 30));
      const fragile = runShootout(team('a', buffed, drone(1)), killers, quick);
      const sturdy = runShootout(team('a', buffed, drone(500)), killers, quick);
      expect(last(fragile.a.woundShare)).toBeLessThan(last(sturdy.a.woundShare));
    });
  });

  describe('points', () => {
    const enemy = team('enemy', unarmed(8, 12));
    const shooters = stateful(4, 'boosted');

    it('buy the boosted profile for as many shots as there are points', () => {
      const none = runShootout(team('a', shooters), enemy, quick);
      const one: ShootoutTeam = { ...team('a', shooters), points: () => 1 };
      const plenty: ShootoutTeam = { ...team('a', shooters), points: () => 99 };
      const oneResult = runShootout(one, enemy, quick), plentyResult = runShootout(plenty, enemy, quick);
      expect(last(oneResult.a.woundShare)).toBeGreaterThan(last(none.a.woundShare));
      expect(last(plentyResult.a.woundShare)).toBeGreaterThan(last(oneResult.a.woundShare));
    });

    it('are not spent on a profile that is no better', () => {
      const same: ShootoutTeam = { ...team('a', trooper(4)), points: () => 99 };
      expect(runShootout(same, enemy, quick)).toEqual(runShootout(team('a', trooper(4)), enemy, quick));
    });

    it('can depend on who is alive', () => {
      const asked: string[] = [];
      const curious: ShootoutTeam = {
        ...team('a', shooters),
        points: (_rng, alive) => {
          asked.push(`${alive('trooper')},${alive('nobody')}`);
          return 0;
        },
      };
      runShootout(curious, enemy, { sims: 1, seed: 1, turningPoints: 1 });
      expect(asked).toEqual(['true,false']);
    });
  });

  describe('inspiration', () => {
    const enemy = team('enemy', unarmed(8, 4));
    // strong enough uninspired to kill 4-wound targets now and then
    const shooters = stateful(4, 'inspired', gun(4, 2, 2), strong);

    it('comes from killing a big enough operative', () => {
      const never = runShootout(team('a', shooters), enemy, quick);
      const onKill: ShootoutTeam = { ...team('a', shooters), inspiration: { onKillOfWounds: 4 } };
      const tooBig: ShootoutTeam = { ...team('a', shooters), inspiration: { onKillOfWounds: 5 } };
      expect(last(runShootout(onKill, enemy, quick).a.kills)).toBeGreaterThan(last(never.a.kills));
      expect(runShootout(tooBig, enemy, quick)).toEqual(never);
    });

    it('comes from a living mentor, one operative each turning point', () => {
      const leader: ShootoutOperative = { ...unarmed(1), name: 'leader' };
      const plain = runShootout(team('a', shooters, leader), enemy, quick);
      const mentored: ShootoutTeam = { ...team('a', shooters, leader), inspiration: { mentor: 'leader' } };
      const everyone: ShootoutTeam = { ...team('a', shooters, leader), inspiration: { everyone: true } };
      const mentoredResult = runShootout(mentored, enemy, quick);
      expect(last(mentoredResult.a.kills)).toBeGreaterThan(last(plain.a.kills));
      expect(last(runShootout(everyone, enemy, quick).a.kills)).toBeGreaterThan(last(mentoredResult.a.kills));
    });

    it('comes from a kindling weapon that wounds without killing', () => {
      const tough = team('enemy', unarmed(8, 30));
      const kindler: ShootoutOperative = {
        ...trooper(1, [{ ...gun(2), kindles: true }]), name: 'kindler',
      };
      const quiet: ShootoutOperative = { ...trooper(1, [gun(2)]), name: 'kindler' };
      const followers = stateful(4, 'inspired');
      const kindled = runShootout(team('a', kindler, followers), tough, quick);
      const plain = runShootout(team('a', quiet, followers), tough, quick);
      expect(last(kindled.a.woundShare)).toBeGreaterThan(last(plain.a.woundShare));
    });
  });

  describe('closest-only targeting', () => {
    // one enemy is nearly dead: a team free to choose finishes it, a team that cannot spreads out
    const enemy = team('enemy', unarmed(6, 12));
    const shooters = trooper(6, [gun(3)]);
    const kills = (a: ShootoutTeam) => runShootout(a, enemy, quick).a.kills[0];

    it('stops a team without points from focusing its fire', () => {
      const free = kills(team('a', shooters));
      const tied = kills({ ...team('a', shooters), closestOnly: true });
      expect(tied).toBeLessThan(free);
    });

    it('is lifted by spending points', () => {
      const tied = kills({ ...team('a', shooters), closestOnly: true });
      const paid = kills({ ...team('a', shooters), closestOnly: true, points: () => 99 });
      expect(paid).toBeGreaterThan(tied);
      expect(paid).toBeCloseTo(kills(team('a', shooters)), 1);
    });

    it('is lifted for an operative that spends a point for free', () => {
      const tied = kills({ ...team('a', shooters), closestOnly: true });
      const helm = kills({ ...team('a', { ...shooters, freePoints: 1 }), closestOnly: true });
      expect(helm).toBeGreaterThan(tied);
    });
  });

  it('lets an operative with a free point use the boosted profile every activation', () => {
    const enemy = team('enemy', unarmed(8, 12));
    const helm = runShootout(team('a', { ...stateful(4, 'boosted'), freePoints: 1 }), enemy, quick);
    const plenty = runShootout({ ...team('a', stateful(4, 'boosted')), points: () => 99 }, enemy, quick);
    expect(last(helm.a.woundShare)).toBeCloseTo(last(plenty.a.woundShare), 10);
  });

  it('goes for a support operative when its buff is worth more than a shooter', () => {
    // the drone is as easy to kill as a trooper, and without it the troopers barely shoot
    const buffed: ShootoutOperative = { ...stateful(4, 'supported'), support: 'drone', wounds: 30 };
    const drone: ShootoutOperative = { name: 'drone', count: 1, wounds: 8, save: 4, guns: () => [] };
    const killers = team('enemy', trooper(5, [strong], 30));
    const focus = runShootout(team('a', buffed, drone), killers, quick);
    const random = runShootout(team('a', buffed, drone), killers, { ...quick, policy: 'random' });
    expect(last(focus.a.woundShare)).toBeLessThan(last(random.a.woundShare));
  });

  it('gives marked targets to the shooters that profit from them', () => {
    const enemy = team('enemy', trooper(6, [weak], 12));
    const shooters = stateful(4, 'marked');
    const none = runShootout(team('a', shooters), enemy, quick);
    const two: ShootoutTeam = { ...team('a', shooters), marks: 2 };
    expect(last(runShootout(two, enemy, quick).a.woundShare)).toBeGreaterThan(last(none.a.woundShare));
  });

  it('uses the wounded profile once the shooter has lost a wound', () => {
    const enemy = team('enemy', trooper(4, [gun(3, 1, 1)], 30));
    const hurt = runShootout(team('a', { ...stateful(4, 'wounded'), wounds: 30 }), enemy, quick);
    const never = runShootout(team('a', { ...trooper(4, [weak]), wounds: 30 }), enemy, quick);
    expect(last(hurt.a.woundShare)).toBeGreaterThan(last(never.a.woundShare));
  });

  describe('relics', () => {
    const shooters = team('a', trooper(6));
    const targets = unarmed(6);
    const relics = (perTurningPoint: number, perBattle: number): ShootoutTeam => ({
      ...team('relics', targets),
      relics: { mode: SaintlyRelicsNormal, inspiredMode: SaintlyRelicsInspiring, perTurningPoint, perBattle },
    });
    const removed = (enemy: ShootoutTeam) => last(runShootout(shooters, enemy, quick).a.woundShare);

    it('do nothing once the battle\'s ignores are spent', () => {
      expect(removed(relics(9, 0))).toBeCloseTo(removed(team('none', targets)), 10);
      expect(removed(relics(0, 9))).toBeCloseTo(removed(team('none', targets)), 10);
    });

    it('save more wounds the more ignores are allowed', () => {
      const none = removed(team('none', targets));
      const twoPerBattle = removed(relics(1, 2));
      const onePerTurningPoint = removed(relics(1, 99));
      const endless = removed(relics(99, 99));
      expect(twoPerBattle).toBeLessThan(none);
      expect(onePerTurningPoint).toBeLessThan(twoPerBattle);
      expect(endless).toBeLessThan(onePerTurningPoint);
    });

    it('roll the better mode for an inspired target', () => {
      const inspired: ShootoutTeam = { ...relics(99, 99), inspiration: { everyone: true } };
      expect(removed(inspired)).toBeLessThan(removed(relics(99, 99)));
    });
  });

  it('makes fragment tokens hurt the victim whenever it activates', () => {
    const victims = team('enemy', unarmed(4, 40));
    const fragment: ShootoutGun = { ...gun(3), fragment: true };
    const withTokens = runShootout(team('a', trooper(4, [fragment])), victims, quick);
    const without = runShootout(team('a', trooper(4, [gun(3)])), victims, quick);
    expect(last(withTokens.a.woundShare)).toBeGreaterThan(last(without.a.woundShare));
    // nothing has activated with a token before the first turning point's shots land
    expect(withTokens.a.woundShare[0]).toBeGreaterThanOrEqual(without.a.woundShare[0]);
  });
});
