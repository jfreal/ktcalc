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
  plainShot,
  prepareShootout,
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

  it('says how often a shot spends a relic ignore', () => {
    const table = shotTable(gun(3), trooper(1), 0, false, SaintlyRelicsInspiring);
    expect(table.relicUse).toBeGreaterThan(0);
    expect(table.relicUse).toBeLessThan(1);
    let spent = 0;
    table.spendsRelic.forEach((spends, i) => {
      if (spends) spent += table.cumulative[i] - (i > 0 ? table.cumulative[i - 1] : 0);
    });
    expect(spent).toBeCloseTo(table.relicUse, 10);
  });

  it('settles a shot\'s damage and its relic ignore with one roll', () => {
    // one attack dice, so an ignore always leaves no damage: it must still count as spent
    const oneDice: ShootoutGun = { name: 'one dice', attacker: new Model(1, 3, 3, 4), saturate: false };
    const table = shotTable(oneDice, trooper(1), 0, false, SaintlyRelicsNormal);
    const spending = table.damage.filter((_dmg, i) => table.spendsRelic[i]);
    expect(spending).toEqual([0]);
    expect(table.damage.filter((dmg, i) => dmg === 0 && !table.spendsRelic[i])).toEqual([0]);
    expect(last(table.cumulative)).toBeCloseTo(1, 10);

    // the outcomes, added up by damage, are the shot's plain damage spread
    const probs = damageProbs(oneDice, trooper(1), 0, false, SaintlyRelicsNormal);
    const byDamage = new Map<number, number>();
    table.damage.forEach((dmg, i) => {
      byDamage.set(dmg, (byDamage.get(dmg) ?? 0) + table.cumulative[i] - (i > 0 ? table.cumulative[i - 1] : 0));
    });
    expect(byDamage.size).toBe(probs.size);
    for (const [dmg, prob] of probs) expect(byDamage.get(dmg)).toBeCloseTo(prob, 10);
  });

  it('lists no relic outcome for a target without one', () => {
    const table = shotTable(gun(3), trooper(1), 0.5);
    expect(table.spendsRelic.some(spends => spends)).toBe(false);
    expect(new Set(table.damage).size).toBe(table.damage.length);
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
      const everyone: ShootoutTeam = { ...team('a', shooters, leader), inspiration: { startChance: 1 } };
      const mentoredResult = runShootout(mentored, enemy, quick);
      expect(last(mentoredResult.a.kills)).toBeGreaterThan(last(plain.a.kills));
      expect(last(runShootout(everyone, enemy, quick).a.kills)).toBeGreaterThan(last(mentoredResult.a.kills));
    });

    it('comes from the mentor when it activates, not at the start of the turning point', () => {
      // An unarmed mentor activates after every shooter, so in a one-turning-point battle its
      // inspiration comes too late for any shot. Granted at the start of the turning point, it
      // would have helped.
      const leader: ShootoutOperative = { ...unarmed(1), name: 'leader' };
      const once = { ...quick, turningPoints: 1 };
      const plain = runShootout(team('a', shooters, leader), enemy, once);
      const mentored: ShootoutTeam = { ...team('a', shooters, leader), inspiration: { mentor: 'leader' } };
      expect(runShootout(mentored, enemy, once)).toEqual(plain);
    });

    it('never comes from a mentor that is killed before it activates', () => {
      // One follower that only shoots well once inspired, and a mentor with no gun, one wound and
      // no save. Two snipers: the first shot kills the mentor before its turn comes.
      const snipers = team('enemy', trooper(2, [strong], 30));
      const tank: ShootoutOperative = { ...stateful(1, 'inspired'), wounds: 60 };
      const mentor = (wounds: number, save: number): ShootoutOperative =>
        ({ ...trooper(1, [], wounds, save), name: 'leader' });
      const squad = (leader: ShootoutOperative, inspiring: boolean): ShootoutTeam =>
        ({ ...team('a', tank, leader), ...(inspiring ? { inspiration: { mentor: 'leader' } } : {}) });
      const removed = (a: ShootoutTeam) => last(runShootout(a, snipers, quick).a.woundShare);

      const doomed = mentor(1, 7);
      expect(removed(squad(doomed, true))).toBeCloseTo(removed(squad(doomed, false)), 2);
      // the same mentor, hard to kill, does inspire
      const safe = mentor(60, 4);
      expect(removed(squad(safe, true))).toBeGreaterThan(removed(squad(safe, false)) + 0.05);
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

    it('tells a shot that a point was spent to pick its target', () => {
      // these shooters have nothing to fire on a shot that paid for its target, so all the points
      // in the world leave them shooting their closest enemy
      const picky: ShootoutOperative = { ...shooters, guns: state => state.paidTarget ? [] : [gun(3)] };
      const tied = kills({ ...team('a', shooters), closestOnly: true });
      expect(kills({ ...team('a', picky), closestOnly: true, points: () => 99 })).toBeCloseTo(tied, 10);
      expect(kills({ ...team('a', { ...picky, freePoints: 1 }), closestOnly: true })).toBeCloseTo(tied, 10);
      // a team free to shoot anyone never pays for a target
      expect(kills(team('a', picky))).toBeCloseTo(kills(team('a', shooters)), 10);
    });
  });

  it('fires a shot at the price it was chosen at', () => {
    // One shared point a turning point, two shooters. The first to fire gains a little from the
    // point, the second a lot; while both are ready the point is scarce, so the first must leave
    // it. Pricing the shot again once the first shooter no longer counts as ready would let it
    // take the point after all.
    const targets = unarmed(30, 1);
    const small: ShootoutOperative = { ...trooper(1), name: 'small', guns: state => [state.boosted ? gun(2) : gun(3)] };
    const large: ShootoutOperative = { ...trooper(1), name: 'large', guns: state => [state.boosted ? gun(3) : gun(6)] };
    const kill = (g: ShootoutGun) => shotTable(g, targets, 0).kill[1];
    // what the test rests on: the same sums the engine does, for an unarmed one-wound target
    const value = (g: ShootoutGun) => 0.3 * 1.5 * kill(g);
    expect(value(gun(2)) - value(gun(3))).toBeGreaterThan(0.02);
    expect(value(gun(2)) - value(gun(3))).toBeLessThan(0.1);
    expect(value(gun(3)) - value(gun(6))).toBeGreaterThan(0.1);

    const result = runShootout({ ...team('a', small, large), points: () => 1 }, team('enemy', targets),
      { ...quick, coverChance: 0, turningPoints: 1 });
    // the first shooter plain, the second boosted: two shots with the same profile
    expect(result.a.kills[0]).toBeCloseTo(2 * kill(gun(3)), 1);
    expect(result.a.kills[0]).toBeGreaterThan(kill(gun(2)) + kill(gun(6)) + 0.1);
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
      const inspired: ShootoutTeam = { ...relics(99, 99), inspiration: { startChance: 1 } };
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

  it('makes a fragment token hurt on the victim\'s next activation, in the same turning point', () => {
    // One shooter, one victim, one turning point. When the shooter goes first (half the battles)
    // the victim activates after it with the new token on it, so the token's D3 has to land
    // before the turning point ends. A token that waited for the next turning point adds nothing.
    const oneTurningPoint = { ...quick, turningPoints: 1 };
    const victim = team('enemy', unarmed(1, 40));
    const fragment: ShootoutGun = { ...gun(3), fragment: true };
    const withTokens = runShootout(team('a', trooper(1, [fragment])), victim, oneTurningPoint);
    const without = runShootout(team('a', trooper(1, [gun(3)])), victim, oneTurningPoint);
    // about half the battles times a hit's chance times 2 damage, of 40 wounds: near 0.02
    const extra = withTokens.a.woundShare[0] - without.a.woundShare[0];
    expect(extra).toBeGreaterThan(0.01);
    expect(extra).toBeLessThan(0.03);
  });

  it('leaves a fragment token when a relic ignores the only hit', () => {
    // One attack dice and a target that cannot save: every hit is resolved, and a relic can only
    // ignore that one dice. The relic takes away the hit's damage, never its token, so the tokens
    // add the same damage with relics as without.
    const oneDice = (fragment: boolean): ShootoutGun =>
      ({ name: 'one dice', attacker: new Model(1, 2, 3, 4), saturate: false, fragment });
    const victim = trooper(1, [], 60, 7);
    const plain = team('plain', victim);
    const relics: ShootoutTeam = {
      ...team('relics', victim),
      relics: { mode: SaintlyRelicsInspiring, inspiredMode: SaintlyRelicsInspiring, perTurningPoint: 99, perBattle: 99 },
    };
    const removed = (fragment: boolean, enemy: ShootoutTeam) =>
      last(runShootout(team('a', trooper(1, [oneDice(fragment)])), enemy, { ...quick, coverChance: 0 }).a.woundShare);
    // the relic does work: it saves wounds from the hits themselves
    expect(removed(false, relics)).toBeLessThan(removed(false, plain) - 0.02);
    const fromTokens = removed(true, plain) - removed(false, plain);
    expect(fromTokens).toBeGreaterThan(0.1);
    expect(removed(true, relics) - removed(false, relics)).toBeCloseTo(fromTokens, 2);
  });
});

describe('odds for one shot', () => {
  const target = trooper(1);
  const mixOf = (a: Map<number, number>, b: Map<number, number>, shareOfB: number) =>
    averageDamage(a) * (1 - shareOfB) + averageDamage(b) * shareOfB;

  it('turns crits into normal hits and drops a hit against an obscured target', () => {
    const critsOnly: ShootoutGun = { name: 'crits only', attacker: new Model(4, 3, 0, 5), saturate: false };
    expect(averageDamage(damageProbs(critsOnly, target, 0))).toBeGreaterThan(0);
    expect(averageDamage(damageProbs(critsOnly, target, 0, false, 0, { obscured: 1 }))).toBe(0);

    const open = damageProbs(gun(3), target, 0), hidden = damageProbs(gun(3), target, 0, false, 0, { obscured: 1 });
    expect(averageDamage(hidden)).toBeLessThan(averageDamage(open));
    // a share of obscured shots is that share of the way between the two
    expect(averageDamage(damageProbs(gun(3), target, 0, false, 0, { obscured: 0.25 }))).toBeCloseTo(mixOf(open, hidden, 0.25), 10);
  });

  it('tells the defence hook to dodge on the chosen share of shots', () => {
    const dodger: ShootoutOperative = {
      ...target,
      defence: (defender, _inCover, dodge) => {
        if (dodge) defender.abilities.add(Ability.AerialAgility);
      },
    };
    const never = damageProbs(gun(3), dodger, 0), always = damageProbs(gun(3), dodger, 0, false, 0, { dodge: 1 });
    expect(averageDamage(always)).toBeLessThan(averageDamage(never));
    expect(averageDamage(never)).toBeCloseTo(averageDamage(damageProbs(gun(3), target, 0)), 10);
    expect(averageDamage(damageProbs(gun(3), dodger, 0, false, 0, { dodge: 0.4 }))).toBeCloseTo(mixOf(never, always, 0.4), 10);
  });

  it('keeps every chance in a mix of cover, obscured and dodge', () => {
    const probs = damageProbs(gun(3), target, 0.3, false, 0, { obscured: 0.6, dodge: 0.2 });
    let total = 0;
    for (const prob of probs.values()) total += prob;
    expect(total).toBeCloseTo(1, 10);
  });

  it('gives the same answer when asked again', () => {
    const first = damageProbs(gun(3), target, 0.5), second = damageProbs(gun(3), target, 0.5);
    expect(Array.from(second)).toEqual(Array.from(first));
  });
});

describe('rules that hold for some shots only', () => {
  // everything the shooters do to a wall of wounds that never shoots back
  const targets = unarmed(6, 40);
  const removed = (shooters: ShootoutTeam, options = {}) =>
    last(runShootout(shooters, team('wall', targets), { ...quick, coverChance: 0, ...options }).a.woundShare);
  const squad = (flag: keyof ShotState): ShootoutTeam =>
    team('squad', { ...stateful(4, flag), support: 'spotter' }, { ...unarmed(1), name: 'spotter' });

  it('lets a support buff reach only its share of shots', () => {
    const none = removed({ ...squad('supported'), supportChance: 0 });
    const half = removed({ ...squad('supported'), supportChance: 0.5 });
    const all = removed(squad('supported'));
    expect(removed({ ...squad('supported'), supportChance: 1 })).toBeCloseTo(all, 10);
    expect(none).toBeLessThan(half);
    expect(half).toBeLessThan(all);
    // against a wall that never dies, half the shots buffed is half way between
    expect(half).toBeCloseTo((none + all) / 2, 1);
  });

  it('puts the sometimes buff on its share of shots', () => {
    const none = removed(squad('sometimes'));
    const half = removed({ ...squad('sometimes'), sometimes: 0.5 });
    const all = removed({ ...squad('sometimes'), sometimes: 1 });
    expect(none).toBeLessThan(half);
    expect(half).toBeLessThan(all);
    expect(half).toBeCloseTo((none + all) / 2, 1);
  });

  it('starts the chosen share of a team inspired', () => {
    const inspired = (startChance: number) => removed({ ...squad('inspired'), inspiration: { startChance } });
    expect(inspired(0)).toBeCloseTo(removed(squad('inspired')), 10);
    expect(inspired(0)).toBeLessThan(inspired(0.5));
    expect(inspired(0.5)).toBeLessThan(inspired(1));
  });

  it('makes the shootout harder for both sides when targets are obscured', () => {
    const duel = (obscuredChance: number) => runShootout(team('a', trooper(6)), team('b', trooper(6)), { ...quick, obscuredChance });
    expect(last(duel(1).a.kills)).toBeLessThan(last(duel(0).a.kills));
    expect(last(duel(0.5).a.kills)).toBeLessThan(last(duel(0).a.kills));
  });

  it('refuses an operative whose list of profiles changes from shot to shot', () => {
    const shifty: ShootoutOperative = { ...trooper(2), guns: state => state.sometimes ? [gun(3), gun(4)] : [gun(3)] };
    expect(() => runShootout({ ...team('a', shifty), sometimes: 0.5 }, team('b', trooper(2)), { sims: 1 }))
      .toThrow(/profiles change/);
    expect(shifty.guns(plainShot)).toHaveLength(1);
  });
});

describe(prepareShootout.name, () => {
  const a = team('a', trooper(5)), b = team('b', trooper(4, [gun(3)]));

  it('fights a few battles at a time and ends where one long run does', () => {
    const whole = runShootout(a, b, { sims: 300, seed: 11 });
    const runner = prepareShootout(a, b, { seed: 11 });
    expect(runner.battles()).toBe(0);
    runner.run(100);
    expect(runner.battles()).toBe(100);
    const early = runner.result();
    runner.run(200);
    expect(runner.battles()).toBe(300);
    expect(runner.result()).toEqual(whole);
    // an early answer is a real answer, for the battles fought so far
    expect(early).toEqual(runShootout(a, b, { sims: 100, seed: 11 }));
  });

  it('answers with zeros before any battle', () => {
    const result = prepareShootout(a, b).result();
    expect(result.a.ahead).toBe(0);
    expect(result.level).toBe(0);
    expect(result.a.kills).toEqual([0, 0, 0, 0]);
  });
});
