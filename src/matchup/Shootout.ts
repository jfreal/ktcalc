import Model from 'src/Model';
import Ability from 'src/Ability';
import { calcDmgProbs, calcRelicSplitDmgProbs } from 'src/CalcEngineShoot';
import { mulberry32 } from 'src/MonteCarloFightDice';
import { relicIgnoreProb } from 'src/SaintlyRelics';

// A shootout between two fielded kill teams: both stand in range and in sight of each other and
// trade Shoot actions, one operative at a time, until the turning points run out. Dead operatives
// stop shooting, so the order of the shots matters and the team with more guns gets more shots.
//
// It answers "whose shooting is better, team against team". It is not a game of Kill Team: no
// movement, no range, no melee, no objectives, and Blast and Torrent hit one target only.
//
// Each shot's damage comes from the exact Shoot engine; only the order of events is rolled.
//
// Rules that are not always on are modelled as what they are, not as a flat bonus:
//   - a buff from a support operative lasts while that operative is alive (`support`)
//   - a pool of points refilled each turning point pays for a better profile, one shot at a time
//     (`points`: Communion points, command points for a firefight ploy)
//   - a team that may only shoot its closest enemy pays a point to pick its target (`closestOnly`),
//     and the shot is told so (`ShotState.paidTarget`)
//   - an operative that kills, or is picked by its leader, shoots better for the rest of the
//     battle (`inspiration`)
//   - a few enemy operatives carry a mark each turning point (`marks`)
//   - a protection with a cap per turning point and per battle (`relics`)
//   - a weapon that leaves a token dealing D3 damage whenever its victim activates (`fragment`)
//
// Things that are true for only some shots (the target is in cover, or obscured, the support
// operative is close enough, a ploy was paid for) are given as a chance. Each shot's damage table
// is then the weighted mix of the cases, which is the same as rolling for it on every shot.

// One weapon profile with every buff that applies in the given state already on it.
export type ShootoutGun = {
  name: string;
  attacker: Model;
  saturate: boolean; // ignores the target's cover save
  // A survivor with an attack dice resolved against it gains a token, and takes D3 damage per
  // token each time it activates. A dice whose damage a relic ignored was still resolved.
  fragment?: boolean;
  kindles?: boolean; // once per turning point, damaging without killing inspires one friendly operative
};

// What is true for one shot. An operative's `guns` turns this into the profiles it may fire.
export type ShotState = {
  supported: boolean; // the friendly operative named in `support` is alive
  boosted: boolean; // one of the team's points is spent on this shot
  paidTarget: boolean; // one of the team's points was spent to pick this shot's target
  inspired: boolean; // the shooter is inspired
  marked: boolean; // the target carries one of this team's marks
  wounded: boolean; // the shooter has lost at least one wound
  sometimes: boolean; // this is one of the shots the team's `sometimes` buff is on
};

export const plainShot: ShotState = {
  supported: false, boosted: false, paidTarget: false, inspired: false, marked: false, wounded: false, sometimes: false,
};

export type ShootoutOperative = {
  name: string;
  count: number;
  wounds: number;
  save: number;
  // The profiles of the one weapon loadout it carries, for a shot in this state. The best profile
  // is chosen for each shot. No profiles for the plain state: this operative never shoots.
  guns: (state: ShotState) => ShootoutGun[];
  support?: string; // the friendly operative whose being alive sets `supported`
  // Sets this operative's own protections on the defender Model built for a shot at it. Called
  // after the cover save has been set, so it may change that too. `dodge` is true for the shots
  // its team's `dodgeChance` picks.
  defence?: (defender: Model, inCover: boolean, dodge: boolean) => void;
  ignoresPiercing?: boolean; // shots at it lose Piercing and Piercing Crits
  freePoints?: number; // points it may spend in each of its activations without taking from the pool
};

export type ShootoutTeam = {
  name: string;
  operatives: ShootoutOperative[];
  // Points gained at the start of each turning point; unspent points are kept.
  points?: (rng: () => number, alive: (operativeName: string) => boolean) => number;
  // Without a point, an operative may only shoot the enemy closest to it. Nobody has a position
  // here, so that enemy is a random living one, drawn for each operative each turning point.
  closestOnly?: boolean;
  marks?: number; // enemy operatives marked at the start of each turning point
  inspiration?: {
    onKillOfWounds?: number; // killing an operative with at least this Wounds stat inspires the killer
    mentor?: string; // when it activates, this operative inspires one friendly operative (once a turning point)
    startChance?: number; // chance each operative starts the battle inspired (1: the whole team)
  };
  supportChance?: number; // share of its shots a living support operative's buff reaches (default: all)
  sometimes?: number; // share of its shots that have `ShotState.sometimes` (default: none)
  dodgeChance?: number; // share of the shots at it for which `defence` is told to dodge (default: none)
  relics?: {
    mode: number; // SaintlyRelics mode for a target that is not inspired
    inspiredMode: number; // and for one that is
    perTurningPoint: number; // attack dice that may be ignored each turning point
    perBattle: number;
  };
};

export type ShootoutPolicy =
  | 'focus' // take the shot most likely to kill, enemy shooters that have not fired yet first
  | 'random'; // any ready shooter at any living enemy

export type ShootoutOptions = {
  sims: number;
  seed: number;
  turningPoints: number;
  coverChance: number; // chance the target of any one shot is in cover (0..1)
  obscuredChance: number; // chance it is obscured: crits count as normal hits and one hit is discarded
  injured: boolean; // an operative under half its wounds hits on one worse
  policy: ShootoutPolicy;
};

export const defaultShootoutOptions: ShootoutOptions = {
  sims: 20000,
  seed: 24601,
  turningPoints: 4,
  coverChance: 0.5,
  obscuredChance: 0,
  injured: true,
  policy: 'focus',
};

export type ShootoutSide = {
  // by the end of each turning point, averaged over every battle
  kills: number[]; // enemy operatives killed
  killShare: number[]; // share of the enemy team's operatives killed
  woundShare: number[]; // share of the enemy team's wounds removed
  ahead: number; // chance it ends having killed a larger share of the enemy team
  silenced: number; // chance it ends with every enemy shooter dead
};

export type ShootoutResult = {
  a: ShootoutSide;
  b: ShootoutSide;
  level: number; // chance both ended on the same kill share
};

// What one profile does to one kind of target, in the forms the simulation needs.
export type ShotTable = {
  gun: ShootoutGun;
  boosted: boolean; // firing it spends a point
  // The shot's possible outcomes, lowest damage first. A damage value is listed twice where it
  // can come about both with and without one of the target team's relic ignores being spent, so
  // one roll settles the damage and the ignore together.
  damage: number[]; // damage of each outcome
  spendsRelic: boolean[]; // whether that outcome spends a relic ignore
  cumulative: number[]; // chance of that outcome or any earlier one
  kill: number[]; // kill[w]: chance to deal w or more
  expected: number[]; // expected[w]: average damage to a target with w wounds left
  relicUse: number; // chance the shot spends one of the target team's relic ignores
};

// One shot's damage, split by whether it spent a relic ignore. The two together sum to 1.
type SplitProbs = { kept: Map<number, number>; ignored: Map<number, number> };

// Adds `weight` of one distribution into a running mix.
function addInto(mix: Map<number, number>, probs: Map<number, number>, weight: number): void {
  for (const [dmg, prob] of probs) mix.set(dmg, (mix.get(dmg) ?? 0) + prob * weight);
}

// [value, weight] for a yes/no condition that holds with this chance; cases that cannot happen are left out.
function cases(chance: number): [boolean, number][] {
  const p = Math.max(0, Math.min(1, chance));
  const result: [boolean, number][] = [];
  if (p < 1) result.push([false, 1 - p]);
  if (p > 0) result.push([true, p]);
  return result;
}

export function averageDamage(probs: Map<number, number>): number {
  let total = 0;
  for (const [dmg, prob] of probs) total += dmg * prob;
  return total;
}

// The exact engine is the slow part, and a live calculator asks for the same shots again and
// again as its controls move, so its answers are kept. Callers must not change a returned map.
const engineCache = new Map<string, Map<number, number>>();
const ENGINE_CACHE_LIMIT = 20000;
const modelKey = (model: Model) =>
  JSON.stringify(model, (_key, value) => value instanceof Set ? Array.from(value).sort() : value);

function engineDmgProbs(attacker: Model, defender: Model): Map<number, number> {
  const key = modelKey(attacker) + modelKey(defender);
  let probs = engineCache.get(key);
  if (!probs) {
    if (engineCache.size >= ENGINE_CACHE_LIMIT) engineCache.clear();
    probs = calcDmgProbs(attacker, defender);
    engineCache.set(key, probs);
  }
  return probs;
}

const splitCache = new Map<string, SplitProbs>();

function engineSplitProbs(attacker: Model, defender: Model): SplitProbs {
  const key = modelKey(attacker) + modelKey(defender);
  let split = splitCache.get(key);
  if (!split) {
    if (splitCache.size >= ENGINE_CACHE_LIMIT) splitCache.clear();
    split = calcRelicSplitDmgProbs(attacker, defender);
    splitCache.set(key, split);
  }
  return split;
}

// What can be true of the target for one shot, each as a chance.
export type TargetOdds = {
  obscured?: number; // the target is obscured
  dodge?: number; // the target's `defence` is told to dodge
};

// Adds `weight` of one shot's damage into `mix`: every case of cover, obscured and dodge, split by
// whether the shot spent one of the target's relic ignores.
function addShotInto(
  mix: SplitProbs,
  weight: number,
  gun: ShootoutGun,
  target: ShootoutOperative,
  coverChance: number,
  shooterInjured: boolean,
  relicMode: number,
  odds: TargetOdds,
): void
{
  let attacker = gun.attacker;
  if (shooterInjured) {
    attacker = attacker.withProp('diceStat', Math.min(6, attacker.diceStat + 1));
  }
  if (target.ignoresPiercing && (attacker.apx > 0 || attacker.px > 0)) {
    attacker = attacker.withProp('apx', 0).setProp('px', 0);
  }
  const withRelic = relicIgnoreProb(relicMode) > 0;
  for (const [inCover, coverWeight] of cases(coverChance)) {
    for (const [obscured, obscuredWeight] of cases(odds.obscured ?? 0)) {
      for (const [dodge, dodgeWeight] of cases(odds.dodge ?? 0)) {
        const defender = Model.basicDefender(target.save, target.wounds);
        defender.saintlyRelics = relicMode;
        defender.autoNorms = inCover && !gun.saturate ? 1 : 0;
        if (obscured) defender.abilities.add(Ability.ObscuredTarget);
        target.defence?.(defender, defender.autoNorms > 0, dodge);
        const caseWeight = weight * coverWeight * obscuredWeight * dodgeWeight;
        if (withRelic) {
          const split = engineSplitProbs(attacker, defender);
          addInto(mix.kept, split.kept, caseWeight);
          addInto(mix.ignored, split.ignored, caseWeight);
        }
        else {
          addInto(mix.kept, engineDmgProbs(attacker, defender), caseWeight);
        }
      }
    }
  }
}

const newSplit = (): SplitProbs => ({ kept: new Map<number, number>(), ignored: new Map<number, number>() });

export function damageProbs(
  gun: ShootoutGun,
  target: ShootoutOperative,
  coverChance: number,
  shooterInjured: boolean = false,
  relicMode: number = 0,
  odds: TargetOdds = {},
): Map<number, number>
{
  const split = newSplit();
  addShotInto(split, 1, gun, target, coverChance, shooterInjured, relicMode, odds);
  addInto(split.kept, split.ignored, 1);
  return split.kept;
}

// Turns a shot's damage distribution into the forms the simulation needs.
function tableFromProbs(
  gun: ShootoutGun,
  target: ShootoutOperative,
  split: SplitProbs,
  boosted: boolean,
): ShotTable
{
  // The engine tries the relic on each damaging dice until one is ignored, so whether a shot
  // spent an ignore cannot be read off its damage. Each outcome carries both, and the two are
  // rolled as one: a shot whose only damaging hit was ignored deals nothing and still spends it.
  const outcomes: { dmg: number; prob: number; spends: boolean }[] = [];
  for (const [dmg, prob] of split.kept) outcomes.push({ dmg, prob, spends: false });
  for (const [dmg, prob] of split.ignored) outcomes.push({ dmg, prob, spends: true });
  outcomes.sort((x, y) => x.dmg - y.dmg || Number(x.spends) - Number(y.spends));

  const cumulative: number[] = [];
  let running = 0, relicUse = 0;
  for (const outcome of outcomes) {
    running += outcome.prob;
    cumulative.push(running);
    if (outcome.spends) relicUse += outcome.prob;
  }
  const kill: number[] = [];
  const expected: number[] = [];
  for (let w = 0; w <= target.wounds; w++) {
    let killProb = 0, exp = 0;
    for (const { dmg, prob } of outcomes) {
      if (dmg >= w) killProb += prob;
      exp += Math.min(dmg, w) * prob;
    }
    kill.push(killProb);
    expected.push(exp);
  }
  return {
    gun, boosted,
    damage: outcomes.map(outcome => outcome.dmg),
    spendsRelic: outcomes.map(outcome => outcome.spends),
    cumulative, kill, expected, relicUse,
  };
}

export function shotTable(
  gun: ShootoutGun,
  target: ShootoutOperative,
  coverChance: number,
  shooterInjured: boolean = false,
  relicMode: number = 0,
  boosted: boolean = false,
  odds: TargetOdds = {},
): ShotTable
{
  const split = newSplit();
  addShotInto(split, 1, gun, target, coverChance, shooterInjured, relicMode, odds);
  return tableFromProbs(gun, target, split, boosted);
}

// The tables for every profile one operative may fire in `state`, where `state.supported` says
// only that its support operative is alive. Whether the support's buff reaches this shot, and
// whether it is one of the team's `sometimes` shots, are mixed in by their chances. Every case
// must offer the same profiles in the same order.
function mixedShotTables(
  team: ShootoutTeam,
  operative: ShootoutOperative,
  state: ShotState,
  target: ShootoutOperative,
  coverChance: number,
  odds: TargetOdds,
  shooterInjured: boolean,
  relicMode: number,
): ShotTable[]
{
  let guns: ShootoutGun[] | undefined;
  const probs: SplitProbs[] = [];
  for (const [supported, supportWeight] of state.supported ? cases(team.supportChance ?? 1) : cases(0)) {
    for (const [sometimes, sometimesWeight] of cases(team.sometimes ?? 0)) {
      const caseGuns = operative.guns({ ...state, supported, sometimes });
      guns = guns ?? caseGuns;
      if (caseGuns.length !== guns.length) {
        throw new Error(`${team.name} ${operative.name}: its profiles change with the shot`);
      }
      const weight = supportWeight * sometimesWeight;
      caseGuns.forEach((gun, g) => {
        probs[g] = probs[g] ?? newSplit();
        addShotInto(probs[g], weight, gun, target, coverChance, shooterInjured, relicMode, odds);
      });
    }
  }
  return (guns ?? []).map((gun, g) => tableFromProbs(gun, target, probs[g], state.boosted));
}

type SideState = {
  team: ShootoutTeam;
  op: number[]; // operative index of each fielded model
  armed: boolean[]; // per operative: it has a gun
  supportOp: number[]; // per operative: index of the operative its support needs, or -1
  mentorOp: number; // index of the mentor operative, or -1
  totalWounds: number;
  tables: (ShotTable[] | undefined)[]; // see tableIndex
  // per battle
  wounds: number[];
  ready: boolean[];
  inspired: boolean[];
  kindled: boolean[]; // this model has used its once-per-turning-point inspiring hit
  tokens: number[]; // fragment tokens on each model
  marked: boolean[]; // per ENEMY model: it carries one of this team's marks
  closest: number[]; // per model: the enemy model closest to it this turning point, or -1
  threat: number[][]; // threat[op][supported ? 1 : 0]: share of an enemy operative one shot removes
  meanThreat: number; // the average over the fielded shooters
  aliveByOp: number[];
  points: number;
  relicsThisTurningPoint: number;
  relicsThisBattle: number;
};

const STATES = 64; // every combination of the six ShotState flags
const RELIC_MODES = 3;

function stateBits(state: ShotState): number {
  return (state.supported ? 1 : 0) | (state.boosted ? 2 : 0) | (state.inspired ? 4 : 0)
    | (state.marked ? 8 : 0) | (state.wounded ? 16 : 0) | (state.paidTarget ? 32 : 0);
}

function newSide(team: ShootoutTeam, enemy: ShootoutTeam): SideState {
  const op: number[] = [];
  team.operatives.forEach((o, i) => {
    for (let n = 0; n < o.count; n++) op.push(i);
  });
  const indexOf = (name?: string) => name === undefined ? -1 : team.operatives.findIndex(o => o.name === name);
  return {
    team, op,
    armed: team.operatives.map(o => o.guns(plainShot).length > 0),
    supportOp: team.operatives.map(o => indexOf(o.support)),
    mentorOp: indexOf(team.inspiration?.mentor),
    totalWounds: team.operatives.reduce((sum, o) => sum + o.wounds * o.count, 0),
    tables: new Array(team.operatives.length * STATES * 2 * enemy.operatives.length * RELIC_MODES),
    wounds: [], ready: [], inspired: [], kindled: [], tokens: [], marked: [], closest: [], aliveByOp: [],
    threat: [], meanThreat: 1,
    points: 0, relicsThisTurningPoint: 0, relicsThisBattle: 0,
  };
}

function reset(side: SideState, enemyModels: number, rng: () => number): void {
  const startChance = side.team.inspiration?.startChance ?? 0;
  side.wounds = side.op.map(i => side.team.operatives[i].wounds);
  side.ready = side.op.map(() => false);
  // no roll where the answer is certain, so a team that never or always starts inspired
  // leaves the dice of the battle as they were
  side.inspired = side.op.map(() => startChance >= 1 || (startChance > 0 && rng() < startChance));
  side.kindled = side.op.map(() => false);
  side.tokens = side.op.map(() => 0);
  side.marked = Array.from({ length: enemyModels }, () => false);
  side.closest = side.op.map(() => -1);
  side.aliveByOp = side.team.operatives.map(o => o.count);
  side.points = 0;
  side.relicsThisTurningPoint = 0;
  side.relicsThisBattle = 0;
}

const NON_SHOOTER_WEIGHT = 0.3; // a target with no gun is worth this much of an average shooter
const UNFIRED_BONUS = 1.5; // killing a shooter before it fires this turning point also saves a shot
const DAMAGE_WEIGHT = 0.5; // wounds that do not kill still count for something
// What a point must add to a shot's value to be spent: next to nothing while there is one for
// every shooter still to fire, more when they are scarce.
const POINT_PRICE_PLENTY = 0.02;
const POINT_PRICE_SCARCE = 0.1;

// One way to take a shot: which profile, what it is worth, and how many points it costs.
type ShotOption = { table: ShotTable; value: number; cost: number };

// A shootout that can be run a few battles at a time, so a page can show the result as it firms up.
export type ShootoutRunner = {
  run: (battles: number) => void; // fight this many more battles
  battles: () => number; // how many have been fought
  result: () => ShootoutResult; // the averages over the battles so far
};

// Simulates the shootout. Team a and team b follow the same rules and the same targeting policy;
// who activates first each turning point is a coin flip.
export function runShootout(
  a: ShootoutTeam,
  b: ShootoutTeam,
  options: Partial<ShootoutOptions> = {},
): ShootoutResult
{
  const runner = prepareShootout(a, b, options);
  runner.run({ ...defaultShootoutOptions, ...options }.sims);
  return runner.result();
}

// `sims` is ignored here: the runner fights as many battles as it is asked for.
export function prepareShootout(
  a: ShootoutTeam,
  b: ShootoutTeam,
  options: Partial<ShootoutOptions> = {},
): ShootoutRunner
{
  const opts = { ...defaultShootoutOptions, ...options };
  const rng = mulberry32(opts.seed);
  const sides = [newSide(a, b), newSide(b, a)];
  const d3 = () => 1 + Math.floor(rng() * 3);

  const kill = (side: SideState, model: number): void => {
    side.wounds[model] = 0;
    side.ready[model] = false;
    side.aliveByOp[side.op[model]]--;
  };

  const targetOdds = (targetSide: SideState): TargetOdds =>
    ({ obscured: opts.obscuredChance, dodge: targetSide.team.dodgeChance ?? 0 });

  const relicModeFor = (side: SideState, model: number): number => {
    const relics = side.team.relics;
    if (!relics || side.relicsThisTurningPoint >= relics.perTurningPoint || side.relicsThisBattle >= relics.perBattle) {
      return 0;
    }
    return side.inspired[model] ? relics.inspiredMode : relics.mode;
  };

  // The profiles `model` may fire at `target` right now: its normal ones, then (if asked for) the
  // ones a point buys. `paidTarget`: a point is spent to pick this target.
  const profilesFor = (
    side: SideState, model: number, other: SideState, target: number, withBoosted: boolean, paidTarget: boolean,
  ): ShotTable[][] => {
    const op = side.op[model], targetOp = other.op[target];
    const operative = side.team.operatives[op];
    const state: ShotState = {
      supported: side.supportOp[op] >= 0 && side.aliveByOp[side.supportOp[op]] > 0,
      boosted: false,
      paidTarget,
      inspired: side.inspired[model],
      marked: side.marked[target],
      wounded: side.wounds[model] < operative.wounds,
      sometimes: false, // mixed in by its chance when the tables are built
    };
    const injured = opts.injured && side.wounds[model] * 2 < operative.wounds;
    const relicMode = relicModeFor(other, target);
    const lookup = (boosted: boolean): ShotTable[] => {
      state.boosted = boosted;
      const index = (((op * STATES + stateBits(state)) * 2 + (injured ? 1 : 0)) * other.team.operatives.length
        + targetOp) * RELIC_MODES + relicMode;
      let tables = side.tables[index];
      if (!tables) {
        tables = mixedShotTables(
          side.team, operative, { ...state }, other.team.operatives[targetOp], opts.coverChance,
          targetOdds(other), injured, relicMode);
        side.tables[index] = tables;
      }
      return tables;
    };
    return withBoosted ? [lookup(false), lookup(true)] : [lookup(false)];
  };

  // How much each operative shoots, as the share of an average enemy operative one shot removes,
  // with and without its support. Decides which targets are worth more.
  sides.forEach((side, s) => {
    const other = sides[1 - s];
    const enemyModels = other.team.operatives.reduce((sum, o) => sum + o.count, 0);
    side.threat = side.team.operatives.map(operative => [false, true].map(supported => {
      const shares: number[] = [];
      for (const victim of other.team.operatives) {
        const tables = mixedShotTables(
          side.team, operative, { ...plainShot, supported }, victim, opts.coverChance, targetOdds(other), false, 0);
        tables.forEach((table, g) => {
          shares[g] = (shares[g] ?? 0) + table.expected[victim.wounds] / victim.wounds * victim.count / enemyModels;
        });
      }
      return Math.max(0, ...shares);
    }));
    let total = 0, shooters = 0;
    side.team.operatives.forEach((operative, op) => {
      if (!side.armed[op]) return;
      total += side.threat[op][side.supportOp[op] >= 0 ? 1 : 0] * operative.count;
      shooters += operative.count;
    });
    side.meanThreat = shooters > 0 && total > 0 ? total / shooters : 1;
  });

  // What killing this model is worth, in average enemy shooters: its own shooting, plus the
  // shooting its team loses if it is the last of a support operative.
  const targetWeight = (other: SideState, target: number): number => {
    const op = other.op[target];
    let worth = 0;
    if (other.armed[op]) {
      const supported = other.supportOp[op] >= 0 && other.aliveByOp[other.supportOp[op]] > 0;
      worth = other.threat[op][supported ? 1 : 0] / other.meanThreat * (other.ready[target] ? UNFIRED_BONUS : 1);
    }
    if (other.aliveByOp[op] === 1) {
      for (let o = 0; o < other.supportOp.length; o++) {
        if (other.supportOp[o] === op) {
          worth += other.aliveByOp[o] * (other.threat[o][1] - other.threat[o][0]) / other.meanThreat;
        }
      }
    }
    return Math.max(worth, NON_SHOOTER_WEIGHT);
  };

  const readyShooters = (side: SideState) => {
    let n = 0;
    for (let m = 0; m < side.op.length; m++) {
      if (side.ready[m] && side.armed[side.op[m]]) n++;
    }
    return n;
  };
  const pointPrice = (side: SideState) => side.points >= readyShooters(side) ? POINT_PRICE_PLENTY : POINT_PRICE_SCARCE;

  const livingEnemies = (other: SideState) => {
    const living: number[] = [];
    for (let t = 0; t < other.op.length; t++) {
      if (other.wounds[t] > 0) living.push(t);
    }
    return living;
  };
  const pick = (candidates: number[]) => candidates[Math.floor(rng() * candidates.length)];

  // The enemy a closest-only shooter may shoot for free; redrawn once that enemy is dead.
  const closestTo = (side: SideState, model: number, other: SideState): number => {
    if (side.closest[model] < 0 || other.wounds[side.closest[model]] <= 0) {
      const living = livingEnemies(other);
      side.closest[model] = living.length > 0 ? pick(living) : -1;
    }
    return side.closest[model];
  };

  // how good one profile is against a target with this many wounds left
  const shotValue = (table: ShotTable, woundsLeft: number, startingWounds: number) =>
    table.kill[woundsLeft] + DAMAGE_WEIGHT * table.expected[woundsLeft] / startingWounds;

  // The best way for `model` to shoot `target`, or nothing if it cannot pay for that target.
  // `weight` is what the target is worth; a point is only spent where it earns its price.
  const bestShot = (
    side: SideState, model: number, other: SideState, target: number, weight: number, price: number,
  ): ShotOption | undefined => {
    const free = side.team.operatives[side.op[model]].freePoints ?? 0;
    const targetCost = side.team.closestOnly && closestTo(side, model, other) !== target ? 1 : 0;
    const affordable = side.points + free;
    if (targetCost > affordable) return undefined;

    const woundsLeft = other.wounds[target];
    const startingWounds = other.team.operatives[other.op[target]].wounds;
    const [plain, boosted] = profilesFor(side, model, other, target, affordable > targetCost, targetCost > 0);
    let best: ShotOption | undefined, bestNet = -Infinity;
    const consider = (tables: ShotTable[], cost: number) => {
      for (const table of tables) {
        const value = shotValue(table, woundsLeft, startingWounds) * weight;
        const net = value - price * Math.max(0, cost - free);
        if (net > bestNet) {
          best = { table, value: net, cost };
          bestNet = net;
        }
      }
    };
    consider(plain, targetCost);
    // a boosted profile always costs a point, so it must beat the plain one by the point's price
    // even when this operative spends it for free
    const plainNet = bestNet;
    bestNet = plainNet + POINT_PRICE_PLENTY;
    const plainBest = best;
    best = undefined;
    consider(boosted ?? [], targetCost + 1);
    return best ?? plainBest;
  };

  const livingShooters = (side: SideState) => {
    let n = 0;
    for (let m = 0; m < side.op.length; m++) {
      if (side.wounds[m] > 0 && side.armed[side.op[m]]) n++;
    }
    return n;
  };
  const anyReady = (side: SideState) => side.ready.some(r => r);

  // Inspire one friendly shooter that is not inspired yet: one still to fire this turning point
  // if there is one, and not `except` unless nobody else is left.
  const inspireOne = (side: SideState, except: number): void => {
    let choice = -1, choiceRank = -1;
    for (let m = 0; m < side.op.length; m++) {
      if (side.wounds[m] <= 0 || side.inspired[m] || !side.armed[side.op[m]]) continue;
      const rank = (m === except ? 0 : 2) + (side.ready[m] ? 1 : 0);
      if (rank > choiceRank) {
        choice = m;
        choiceRank = rank;
      }
    }
    if (choice >= 0) side.inspired[choice] = true;
  };

  const shoot = (side: SideState, model: number, other: SideState, target: number, option: ShotOption): void => {
    const targetOperative = other.team.operatives[other.op[target]];
    const table = option.table;
    side.points -= Math.max(0, option.cost - (side.team.operatives[side.op[model]].freePoints ?? 0));
    const roll = rng();
    let i = 0;
    while (i < table.cumulative.length - 1 && roll >= table.cumulative[i]) i++;
    const dmg = table.damage[i];
    if (table.spendsRelic[i]) {
      other.relicsThisTurningPoint++;
      other.relicsThisBattle++;
    }
    if (dmg >= other.wounds[target]) {
      kill(other, target);
      const needed = side.team.inspiration?.onKillOfWounds;
      if (needed !== undefined && targetOperative.wounds >= needed) side.inspired[model] = true;
    }
    else {
      // A fragment token needs an attack dice to be resolved, not damage to be dealt: a shot whose
      // only damaging dice was ignored by a relic deals nothing and still leaves one. A shot that
      // missed or was saved resolved no dice.
      if (table.gun.fragment && (dmg > 0 || table.spendsRelic[i])) other.tokens[target]++;
      if (dmg > 0) {
        other.wounds[target] -= dmg;
        if (table.gun.kindles && !side.kindled[model]) {
          side.kindled[model] = true;
          inspireOne(side, model);
        }
      }
    }
  };

  const activate = (side: SideState, other: SideState): void => {
    const shooters: number[] = [], idle: number[] = [];
    for (let m = 0; m < side.op.length; m++) {
      if (!side.ready[m]) continue;
      (side.armed[side.op[m]] ? shooters : idle).push(m);
    }
    const targets = livingEnemies(other);
    // priced while the shooter about to fire still counts as one of the shooters to fire, and
    // used for both choosing the shot and firing it
    const price = pointPrice(side);

    let shooter = shooters.length > 0 ? shooters[0] : idle[0];
    let target = -1;
    if (shooters.length > 0 && targets.length > 0) {
      if (opts.policy === 'random') {
        shooter = pick(shooters);
        // A closest-only team that is not choosing shoots its closest enemy, which costs nothing.
        // That enemy is itself a random living one, so the targets are spread the same as for any
        // other team, and no point is paid for a choice nobody made.
        target = side.team.closestOnly ? closestTo(side, shooter, other) : pick(targets);
      }
      else {
        const weights = targets.map(t => targetWeight(other, t));
        let bestScore = -Infinity;
        for (const m of shooters) {
          for (let i = 0; i < targets.length; i++) {
            const option = bestShot(side, m, other, targets[i], weights[i], price);
            if (option && option.value > bestScore) {
              bestScore = option.value;
              shooter = m;
              target = targets[i];
            }
          }
        }
      }
    }

    side.ready[shooter] = false;
    for (let n = side.tokens[shooter]; n > 0 && side.wounds[shooter] > 0; n--) {
      const dmg = d3();
      if (dmg >= side.wounds[shooter]) kill(side, shooter);
      else side.wounds[shooter] -= dmg;
    }
    // Spiritual Mentor is an action: the mentor inspires one friendly operative when it activates,
    // before its own shot, so a mentor killed before its activation inspires nobody that turning point
    if (side.op[shooter] === side.mentorOp && side.wounds[shooter] > 0) inspireOne(side, shooter);
    if (target >= 0 && side.wounds[shooter] > 0) {
      const option = bestShot(side, shooter, other, target, targetWeight(other, target), price);
      if (option) shoot(side, shooter, other, target, option);
    }
  };

  const startTurningPoint = (side: SideState, other: SideState): void => {
    side.ready = side.wounds.map(w => w > 0);
    side.kindled.fill(false);
    side.closest.fill(-1);
    side.relicsThisTurningPoint = 0;
    if (side.team.points) {
      side.points += side.team.points(rng, name => {
        const index = side.team.operatives.findIndex(o => o.name === name);
        return index >= 0 && side.aliveByOp[index] > 0;
      });
    }
    // marks go on the enemy shooters closest to dying: the ones this team is about to shoot
    side.marked.fill(false);
    for (let n = side.team.marks ?? 0; n > 0; n--) {
      let choice = -1;
      for (let t = 0; t < other.op.length; t++) {
        if (other.wounds[t] <= 0 || side.marked[t] || !other.armed[other.op[t]]) continue;
        if (choice < 0 || other.wounds[t] < other.wounds[choice]) choice = t;
      }
      if (choice >= 0) side.marked[choice] = true;
    }
  };

  const zeros = () => Array.from({ length: opts.turningPoints }, () => 0);
  const totals = sides.map(() => ({ kills: zeros(), killShare: zeros(), woundShare: zeros(), ahead: 0, silenced: 0 }));
  let level = 0;

  let fought = 0;
  const battle = (): void => {
    reset(sides[0], sides[1].op.length, rng);
    reset(sides[1], sides[0].op.length, rng);
    for (let tp = 0; tp < opts.turningPoints; tp++) {
      if (livingShooters(sides[0]) > 0 || livingShooters(sides[1]) > 0) {
        startTurningPoint(sides[0], sides[1]);
        startTurningPoint(sides[1], sides[0]);
        let turn = rng() < 0.5 ? 0 : 1;
        while (anyReady(sides[0]) || anyReady(sides[1])) {
          if (!anyReady(sides[turn])) turn = 1 - turn;
          activate(sides[turn], sides[1 - turn]);
          turn = 1 - turn;
        }
      }
      // what each side has done to the other so far
      sides.forEach((side, s) => {
        const other = sides[1 - s];
        const dead = other.wounds.filter(w => w === 0).length;
        const woundsLeft = other.wounds.reduce((sum, w) => sum + w, 0);
        totals[s].kills[tp] += dead;
        totals[s].killShare[tp] += dead / other.op.length;
        totals[s].woundShare[tp] += 1 - woundsLeft / other.totalWounds;
      });
    }
    const share = sides.map((_, s) => {
      const other = sides[1 - s];
      return other.wounds.filter(w => w === 0).length / other.op.length;
    });
    if (share[0] > share[1]) totals[0].ahead++;
    else if (share[1] > share[0]) totals[1].ahead++;
    else level++;
    if (livingShooters(sides[1]) === 0) totals[0].silenced++;
    if (livingShooters(sides[0]) === 0) totals[1].silenced++;
    fought++;
  };

  const finish = (t: typeof totals[number]): ShootoutSide => {
    const n = Math.max(1, fought);
    return {
      kills: t.kills.map(v => v / n),
      killShare: t.killShare.map(v => v / n),
      woundShare: t.woundShare.map(v => v / n),
      ahead: t.ahead / n,
      silenced: t.silenced / n,
    };
  };
  return {
    run: (battles: number) => {
      for (let n = 0; n < battles; n++) battle();
    },
    battles: () => fought,
    result: () => ({ a: finish(totals[0]), b: finish(totals[1]), level: level / Math.max(1, fought) }),
  };
}
