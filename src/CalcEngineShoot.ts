import Model from "src/Model";
import Ability from "src/Ability";
import * as Util from 'src/Util';
import * as Common from 'src/CalcEngineCommon';
import ShootOptions from "src/ShootOptions";
import { maxRelicIgnoresPerBattle } from 'src/SaintlyRelics';
import {
  DamageResult,
  calcAerialAgilityOutcomes,
  calcDefenderFinalDiceStuff,
  calcPostFnpDamages,
  calcRelicsOutcomes,
  calcScenarioDamage,
  defenceDiceFor,
  hitScorerForDefender,
} from 'src/CalcEngineShootInternal'

type ScenarioVisitor = (result: DamageResult, currProb: number) => void;

// Visits every attacker-outcome x defender-save-outcome scenario of one Shoot action exactly once.
function scenarioWalker(attacker: Model, defender: Model): (visit: ScenarioVisitor) => void {
  const defenderStuff = calcDefenderFinalDiceStuff(defender, attacker);
  const attackerFinalDiceProbs = Common.calcFinalDiceProbsForAttacker(
    attacker, defender, hitScorerForDefender(attacker, defender, defenderStuff));
  const usesAerialAgility = defender.has(Ability.AerialAgility);

  return (visit: ScenarioVisitor): void => {
    // Zero-hit outcomes are visited too: the defender still rolls defence dice, and Curse of Rot
    // can deal damage from those dice alone.
    for (const atk of attackerFinalDiceProbs) {
      for (const def of defenceDiceFor(defenderStuff, atk.crits)) {
        const result = calcScenarioDamage(attacker, defender, atk.crits, atk.norms, def);
        const prob = atk.prob * def.prob;
        if (usesAerialAgility) {
          // Aerial Agility resolves per Shoot action, so it splits the scenario before Saintly
          // Relics, Feel No Pain and the multi-round convolution see it.
          for (const outcome of calcAerialAgilityOutcomes(result, attacker)) {
            visit(outcome.result, prob * outcome.prob);
          }
        } else {
          visit(result, prob);
        }
      }
    }
  };
}

export function calcDmgProbs(
  attacker: Model,
  defender: Model,
  shootOptions: ShootOptions = new ShootOptions(),
): Map<number, number> // damage to prob
{
  const forEachScenario = scenarioWalker(attacker, defender);
  const usesFnp = defender.usesFnp();
  const usesRelics = defender.usesSaintlyRelics();
  const numRounds = shootOptions.numRounds;

  // SaintlyRelics across multiple rounds needs the two-dice-per-battle cap, which couples rounds;
  // handle it separately so the cap is enforced exactly rather than ignoring once per round.
  if (usesRelics && numRounds > 1) {
    return calcRelicsMultiRoundDmgProbs(attacker, defender, numRounds, usesFnp, forEachScenario);
  }

  let damageToProb = new Map<number, number>();
  // for FNP: track (damage,numHits) pairs to know how many FNP rolls to make
  const damageHitsToProb = new Map<string, number>();

  function recordDamage(damage: number, numHits: number, prob: number): void {
    if (damage <= 0) {
      return; // damage=0 is filled in later by fillInProbForZero
    }
    if (usesFnp) {
      Util.addToMapValue(damageHitsToProb, `${damage},${numHits}`, prob);
    } else {
      Util.addToMapValue(damageToProb, damage, prob);
    }
  }

  // With fnpMinDmg set, only surviving attack dice that deal at least that much each get a roll
  // (Disgustingly Resilient). Mortal and Curse of Rot damage never qualify.
  function fnpRolls(result: DamageResult): number {
    if (defender.fnpMinDmg <= 0) {
      return result.numHits;
    }
    return (attacker.normDmg >= defender.fnpMinDmg ? result.survivingNormHits : 0)
      + (attacker.critDmg >= defender.fnpMinDmg ? result.survivingCritHits : 0);
  }

  forEachScenario((result, currProb) => {
    if (usesRelics) {
      // SaintlyRelics may ignore one damaging attack dice, splitting this scenario's single
      // damage value into a few weighted possibilities.
      for (const outcome of calcRelicsOutcomes(result, attacker, defender.saintlyRelics)) {
        recordDamage(outcome.damage, outcome.numHits, currProb * outcome.prob);
      }
    } else {
      recordDamage(result.damage, fnpRolls(result), currProb);
    }
  });

  if(usesFnp) {
    damageToProb = calcPostFnpDamages(defender.fnp, damageHitsToProb);
  }

  Util.fillInProbForZero(damageToProb);

  if(numRounds > 1) {
    damageToProb = Common.calcMultiRoundDamage(damageToProb, numRounds);
  }

  return damageToProb;
}

// FNP-resolve (or just collapse) a "damage,numHits"-keyed accumulator into a damage distribution,
// keeping 0-damage entries so the branch's probability mass stays exact for the convolution.
function finalizeHits(
  hits: Map<string, number>,
  fnp: number,
  usesFnp: boolean,
): Map<number, number>
{
  if (usesFnp) {
    return calcPostFnpDamages(fnp, hits, /*skipZeroDamage*/ false);
  }
  const damageToProb = new Map<number, number>();
  for (const [key, prob] of hits) {
    Util.addToMapValue(damageToProb, Number(key.split(',')[0]), prob);
  }
  return damageToProb;
}

// SaintlyRelics over >1 round. Build three single-round distributions — relic unspent (off),
// relic available but no ignore taken (on0), relic available and one ignore taken (on1) — then
// convolve them while enforcing the two-ignores-per-battle cap.
function calcRelicsMultiRoundDmgProbs(
  attacker: Model,
  defender: Model,
  numRounds: number,
  usesFnp: boolean,
  forEachScenario: (visit: ScenarioVisitor) => void,
): Map<number, number>
{
  const { off, on0, on1 } = relicRoundDmgProbs(attacker, defender, usesFnp, forEachScenario);

  return Common.calcCappedMultiRoundDamage(on0, on1, off, numRounds, maxRelicIgnoresPerBattle);
}

// One round against a defender with SaintlyRelics, three ways: relic unspent (off), relic
// available but no ignore taken (on0), relic available and one ignore taken (on1). on0 and on1
// keep their 0-damage entries and together sum to 1.
function relicRoundDmgProbs(
  attacker: Model,
  defender: Model,
  usesFnp: boolean,
  forEachScenario: (visit: ScenarioVisitor) => void,
): { off: Map<number, number>; on0: Map<number, number>; on1: Map<number, number> }
{
  const offHits = new Map<string, number>();
  const on0Hits = new Map<string, number>();
  const on1Hits = new Map<string, number>();

  const add = (hits: Map<string, number>, damage: number, numHits: number, prob: number) =>
    Util.addToMapValue(hits, `${damage},${numHits}`, prob);

  forEachScenario((result, currProb) => {
    // relic unavailable: full damage, no ignore
    add(offHits, result.damage, result.numHits, currProb);
    // relic available: split outcomes by whether the ignore was spent
    for (const outcome of calcRelicsOutcomes(result, attacker, defender.saintlyRelics)) {
      const prob = currProb * outcome.prob;
      add(outcome.ignored ? on1Hits : on0Hits, outcome.damage, outcome.numHits, prob);
    }
  });

  return {
    off: finalizeHits(offHits, defender.fnp, usesFnp),
    on0: finalizeHits(on0Hits, defender.fnp, usesFnp),
    on1: finalizeHits(on1Hits, defender.fnp, usesFnp),
  };
}

// One Shoot action against a defender with SaintlyRelics, split by whether the action spent the
// relic's ignore: `kept` is the damage where no attack dice was ignored, `ignored` the damage
// where one was. The two together sum to 1 and add up to calcDmgProbs' answer. A caller that
// tracks the relic's caps needs both from one roll: the damage alone does not say whether an
// ignore was spent.
export function calcRelicSplitDmgProbs(
  attacker: Model,
  defender: Model,
): { kept: Map<number, number>; ignored: Map<number, number> }
{
  const { on0, on1 } = relicRoundDmgProbs(
    attacker, defender, defender.usesFnp(), scenarioWalker(attacker, defender));
  return { kept: on0, ignored: on1 };
}
