import fs from 'fs';
import {
  ShootoutOperative,
  ShootoutResult,
  ShootoutTeam,
  ShotState,
  averageDamage,
  damageProbs,
  defaultShootoutOptions,
  plainShot,
  runShootout,
} from 'src/matchup/Shootout';
import {
  InsidiantList,
  InsidiantPloy,
  ShootoutLevel,
  VespidList,
  insidiantLists,
  insidiantPloyNames,
  insidiantPloys,
  insidiantTeam,
  shootoutLevels,
  vespidLists,
  vespidTeam,
} from 'src/matchup/VespidVsInsidiants';

// Harness for the Vespid Stingwings against Celestian Insidiants shootout: runs every team list at
// every buff level and writes the result as JSON for the shootout page.
//
// Skipped unless SHOOTOUT_OUT is set, so it costs nothing in the normal suite. To regenerate the
// published file, which is made with 10,000 battles per run:
//   CI=true SHOOTOUT_SIMS=10000 SHOOTOUT_OUT=public/data/shootout-vespid-insidiants.json \
//     npx react-scripts test --watchAll=false --testPathPattern ShootoutVespidInsidiants
//
// SHOOTOUT_SIMS is the number of battles per run (default 20000, for exploring). The seed is
// fixed, so a re-run with the same count reproduces the same numbers; a different count does not.
const OUT = process.env.SHOOTOUT_OUT;

// The battles per run: the default when SHOOTOUT_SIMS is unset, and otherwise a whole number of
// at least 1. Anything else throws, so a typo cannot overwrite the file with empty results.
function simsFrom(raw: string | undefined): number {
  if (raw === undefined) return defaultShootoutOptions.sims;
  const sims = Number(raw);
  if (raw.trim() === '' || !Number.isSafeInteger(sims) || sims < 1) {
    throw new Error(`SHOOTOUT_SIMS must be a whole number of at least 1, not "${raw}"`);
  }
  return sims;
}

describe('SHOOTOUT_SIMS', () => {
  it('falls back to the default only when it is unset', () => {
    expect(simsFrom(undefined)).toBe(defaultShootoutOptions.sims);
    expect(simsFrom('10000')).toBe(10000);
  });

  it('refuses a count that would write empty results', () => {
    for (const raw of ['-1', '0', '', ' ', '1.5', '10k', 'NaN', '1e400']) {
      expect(() => simsFrom(raw)).toThrow('SHOOTOUT_SIMS');
    }
  });
});

const maybeDescribe = OUT ? describe : describe.skip;

const round = (value: number) => Math.round(value * 1000) / 1000;
const rounded = (_key: string, value: unknown) => typeof value === 'number' ? round(value) : value;

// the pairs of strategy ploys two command points buy
const PLOY_PAIRS: InsidiantPloy[][] = insidiantPloys.flatMap((p, i) => insidiantPloys.slice(i + 1).map(q => [p, q]));

type Shot = {
  team: 'vespids' | 'insidiants'; shooter: string; gun: string; state: string; target: string;
  damage: number; kill: number;
};

// What one shot does, for the page's "one shot" table: the shooter's best profile in that state
// against a full-health target, cover as likely as not.
function shot(
  team: ShootoutTeam, shooter: string, state: Partial<ShotState>, stateLabel: string,
  enemy: ShootoutTeam, target: string,
): Shot
{
  const find = (t: ShootoutTeam, name: string): ShootoutOperative => t.operatives.find(o => o.name === name)!;
  const victim = find(enemy, target);
  let best: Shot | undefined;
  for (const gun of find(team, shooter).guns({ ...plainShot, ...state })) {
    // the target dodges as often as its team does in the battles (Aerial Agility)
    const probs = damageProbs(gun, victim, defaultShootoutOptions.coverChance, false, 0,
      { dodge: enemy.dodgeChance ?? 0 });
    let kill = 0;
    for (const [dmg, prob] of probs) {
      if (dmg >= victim.wounds) kill += prob;
    }
    const damage = averageDamage(probs);
    if (!best || damage > best.damage) {
      best = {
        team: team.name === 'Vespid Stingwings' ? 'vespids' : 'insidiants',
        shooter, gun: gun.name, state: stateLabel, target, damage, kill,
      };
    }
  }
  return best!;
}

maybeDescribe('Vespid Stingwings against Celestian Insidiants shootout', () => {
  it('runs every list at every level', () => {
    const SIMS = simsFrom(process.env.SHOOTOUT_SIMS); // checked before anything is run or written
    const levels = shootoutLevels.map((level: ShootoutLevel) => {
      const runs: (ShootoutResult & { vespids: VespidList; insidiants: InsidiantList; ploys: InsidiantPloy[] })[] = [];
      for (const vespids of Object.keys(vespidLists) as VespidList[]) {
        for (const insidiants of Object.keys(insidiantLists) as InsidiantList[]) {
          // at the ploys level the Insidiants get the pair of strategy ploys that serves them best
          const pairs = level === 'ploys' ? PLOY_PAIRS : [[] as InsidiantPloy[]];
          let best: typeof runs[number] | undefined;
          for (const ploys of pairs) {
            const result = runShootout(
              vespidTeam(level, vespids), insidiantTeam(level, insidiants, ploys), { sims: SIMS });
            if (!best || result.b.ahead - result.a.ahead > best.b.ahead - best.a.ahead) {
              best = { vespids, insidiants, ploys, ...result };
            }
          }
          runs.push(best!);
        }
      }

      // the same fight with nobody choosing targets, to show how much the targeting rule matters
      const first = runs[0];
      const random = runShootout(
        vespidTeam(level, first.vespids), insidiantTeam(level, first.insidiants, first.ploys),
        { sims: SIMS, policy: 'random' });

      // and with the Insidiants standing still to shoot, which switches Aerial Agility off
      const agilityOn = level === 'ploys' || level === 'max';
      const standStill = agilityOn
        ? runs.map(run => ({
          vespids: run.vespids, insidiants: run.insidiants, ploys: run.ploys,
          ...runShootout(
            vespidTeam(level, run.vespids, false), insidiantTeam(level, run.insidiants, run.ploys), { sims: SIMS }),
        }))
        : [];

      const v = vespidTeam(level), i = insidiantTeam(level, 'cremators', first.ploys);
      const rules = level !== 'guns', limited = rules && level !== 'max';
      const drone = level === 'drone' || level === 'ploys' || level === 'max';
      const withDrone = { supported: drone }, droneLabel = drone ? 'drone alive' : '';
      // at the top level every Insidiant is INSPIRING and all three ploys are on; at the ploys level
      // only the chosen pair is, so a row may only name a ploy that is in use
      const everyone = level === 'max';
      const inUse: InsidiantPloy[] = everyone ? insidiantPloys : level === 'ploys' ? first.ploys : [];
      const suffering = inUse.includes('suffering'), suspect = inUse.includes('suspect');
      // Fervent Hate is a rule for some shots only; at the top level it is on every Insidiant shot
      const hate = { sometimes: everyone };
      const shots: Shot[] = [
        shot(v, 'warrior', withDrone, droneLabel, i, 'warrior'),
        ...(limited
          ? [shot(v, 'warrior', { ...withDrone, boosted: true }, [droneLabel, 'Communion point'].filter(Boolean).join(', '), i, 'warrior')]
          : []),
        shot(v, 'strain-leader', { ...withDrone, boosted: limited }, [droneLabel, limited ? 'free Communion point' : ''].filter(Boolean).join(', '), i, 'warrior'),
        shot(v, 'longsting', withDrone, droneLabel, i, 'warrior'),
        shot(v, 'shadestrain', withDrone, droneLabel, i, 'warrior'),
        shot(v, 'skyblast', withDrone, droneLabel, i, 'warrior'),
        shot(v, 'swarmguard', withDrone, droneLabel, i, 'warrior'),
        shot(i, 'warrior', { ...hate, inspired: everyone }, everyone ? 'inspiring' : '', v, 'warrior'),
        ...(limited ? [shot(i, 'warrior', { inspired: true }, 'inspiring', v, 'warrior')] : []),
        ...(suffering || suspect
          ? [shot(i, 'warrior', { ...hate, inspired: true, marked: suspect, wounded: suffering },
            ['inspiring', suffering ? 'wounded' : '', suspect ? 'target has a Suspicion token' : '']
              .filter(Boolean).join(', '), v, 'warrior')]
          : []),
        shot(i, 'superior', { ...hate, inspired: rules }, rules ? 'inspiring' : '', v, 'warrior'),
        shot(i, 'cremator', { ...hate, inspired: everyone }, everyone ? 'inspiring' : '', v, 'warrior'),
      ];
      return { id: level, runs, standStill, random, shots };
    });

    const out = {
      sims: SIMS,
      seed: defaultShootoutOptions.seed,
      turningPoints: defaultShootoutOptions.turningPoints,
      coverChance: defaultShootoutOptions.coverChance,
      vespidLists: Object.entries(vespidLists).map(([id, list]) => ({ id, ...list })),
      insidiantLists: Object.entries(insidiantLists).map(([id, list]) => ({ id, ...list })),
      ployNames: insidiantPloyNames,
      levels,
    };
    fs.writeFileSync(OUT!, JSON.stringify(out, rounded));

    const pct = (value: number) => `${(value * 100).toFixed(1)}%`.padStart(6);
    const lines: string[] = [];
    for (const level of levels) {
      lines.push(`== ${level.id}`);
      const extra = [
        ...level.standStill.map(run => ({ ...run, vespids: `still:${run.vespids}` })),
        { ...level.random, vespids: 'RANDOM', insidiants: 'targets', ploys: [] },
      ];
      for (const run of [...level.runs, ...extra]) {
        const last = run.a.kills.length - 1;
        lines.push(`  ${String(run.vespids).padEnd(14)} v ${String(run.insidiants).padEnd(10)}`
          + ` V ahead ${pct(run.a.ahead)}  I ahead ${pct(run.b.ahead)}  tied ${pct(run.level)}`
          + ` | V kills ${run.a.kills[last].toFixed(2)} (${pct(run.a.killShare[last])})`
          + `  I kills ${run.b.kills[last].toFixed(2)} (${pct(run.b.killShare[last])})`
          + ` | wounds V ${pct(run.a.woundShare[last])} I ${pct(run.b.woundShare[last])}`
          + (run.ploys.length ? `  [${run.ploys.join('+')}]` : ''));
      }
      for (const s of level.shots) {
        lines.push(`    ${s.shooter.padEnd(13)} ${s.gun.padEnd(30)} ${s.damage.toFixed(2)} dmg  kill ${pct(s.kill)}  ${s.state}`);
      }
    }
    console.log(lines.join('\n'));
    expect(levels.length).toBe(shootoutLevels.length);
  });
});
