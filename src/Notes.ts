export default class Note {
  public name: string;
  public description?: string;

  public constructor(name: string, description?: string) {
    this.name = name;
    this.description = description;
  }
}

export const Reroll = new Note(
  `Reroll`,
  `Balanced rerolls 1 die.  Relentless rerolls fails.`
    + `  Ceasless rerolls most common fail result (ex: reroll 2s); it's called "ceaseless" in KT2024.`
    + `  CritFishRelentless rerolls non-crits.`
    + `  DoubleBalanced rerolls 2 dice.`
    + `  Ones rerolls 1s ("ceaseless" in KT2021).`
    + `  BothOnesAndBalanced rerolls 1s and then rerolls 1 die that hasn't already been rerolled.`
    ,
);
export const NoCover = new Note(
  `NoCover`,
  `Defender can not use cover saves. Intercession Squad's Accurate chapter tactic triggers this only if a crit hit is retained.`,
);
export const ObscuredTarget = new Note(
  `ObscuredTarget`,
  `Attacker crits are retained as norms.  No crit-triggered abilities can trigger.  Discard an attacker success.`,
);
export const AutoNorms = new Note(
  `Accurate`,
  `How many attack dice can be automatically retained as a normal success. Much like cover saves but for attack dice. `
    + `A dice can only be retained once, so these are not promotable by NormsToCrits or Rending ("retain a normal success `
    + `as a critical success instead"); Severe, which changes a success, can still take one. The rule is "retain UP TO x", `
    + `so the calculator retains fewer when rolling those dice is worth more (a high crit chance, or a spare promotion that `
    + `a locked norm would waste), decided before the roll as at the table. On a shoot that comparison is expected damage `
    + `after the defender's saves, cover, and Piercing Crits, not the raw dice total. The shoot score includes saves, `
    + `cover, and Piercing, and does not include Feel No Pain or Saintly Relics.`,
);
export const AutoCrits = new Note(
  `AutoCrits`,
  `How many attack dice can be automatically retained as a crit success. Much like cover saves but for attack dice.`,
);
export const FailsToNorms = new Note(
  `FailsToNorms`,
  `How many fails can be modified to normal successes. These are treated as *changed* dice, so NormsToCrits and Rending `
    + `can still promote them. If your rule instead says to *retain* a fail as a normal success, that die has been retained `
    + `and cannot be promoted afterwards. Punishing is modeled that way, but only fits if your rule shares its conditions `
    + `(needs at least one crit, and is switched off against an Obscured target); for an unconditional retain-worded rule `
    + `there is no exact input yet, and FailsToNorms will slightly overstate it whenever the new norm gets promoted.`,
);
export const NormsToCrits = new Note(
  `NormsToCrits`,
  `How many normal successes can be retained as critical successes instead. Because a dice can only be retained once, `
    + `this cannot promote a success that was already retained rather than rolled: cover saves, Accurate, or a Punishing `
    + `fail retention. Rules worded as *changing* a success (Severe) are modeled separately and can take those.`,
);
export const CloseAssault = new Note(
  `CloseAssault`,
  `Imperial Navy Breachers strategy ploy. If you roll two or more fails, discard one of them to retain another as a `
    + `normal success. Assumes the target is within 3". The ploy also adds 1 to both Dmg stats of Navis shotguns: `
    + `raise the damage inputs yourself for those.`,
);
export const Rending = new Note(
  `Rending`,
  `If you have >=1 crit, you can retain a norm as a crit instead. Since a dice can only be retained once, it cannot `
    + `promote an Accurate or Punishing retention (only a rolled norm). Rending is optional, so the calculator `
    + `declines the promotion when it deals less damage. On a shoot that comparison is expected damage after the `
    + `defender's saves, cover, Devastating, and Piercing Crits, not the raw dice total.`,
);
export const Severe = new Note(
  `Severe`,
  `If you have no crits, you can change a norm to a crit. Because it changes (rather than retains) a success, it can `
    + `take an already-retained norm such as Accurate. The calculator declines the change when it deals less damage; `
    + `on a shoot that comparison includes saves, cover, Devastating, and Piercing Crits. When Severe does fire, `
    + `Devastating and Piercing Crits still work, but Punishing and Rending don't.`,
);
export const Punishing = new Note(
  `Punishing`,
  `Retain a failed hit as a normal hit if you had at least one critical hit; Necron equipment Starfire Core, Kommando strategic ploy "Dakka! Dakka! Dakka!", Hive Fleet equipment Toxin Sacs, Corsair Voidscarred strategic ploy Outcasts. `
    + `That die has now been retained, so Rending and NormsToCrits cannot promote it. Punishing is optional ("you can `
    + `retain"), so the calculator declines it when taking it deals less damage. On a shoot that comparison is `
    + `expected damage after the defender's saves, cover, and Piercing, not the raw dice total. The shoot score `
    + `includes saves, cover, and Piercing, and does not include Feel No Pain or Saintly Relics.`,
);
// Defence dice are scored with no damage and no hit scorer, so outcomeValue falls back to
// save weight (a crit save is worth two normal saves) rather than the attacker's damage score.
export const PunishingDefence = new Note(
  `Punishing`,
  `Retain a failed save as a normal save if you had at least one critical save. `
    + `That retained norm still cannot be promoted by Rending or NormsToCrits. `
    + `On defence this is not an expected-damage comparison: a critical save counts as two normal saves.`,
);
export const CoverNormSaves = new Note(
  `Cover Saves`,
  `How many saves can be automatically retained as a normal success. A dice can only be retained once, so a cover save `
    + `cannot then be retained as a critical success: NormsToCrits only promotes saves that came off the dice.`,
);
export const CoverCritSaves = new Note(
  `CoverCritSaves`,
  `How many saves can be automatically retained as a critical success. High enough APx/Px can limit these auto-saves.`,
);
export const JustAScratch2021 = new Note(
  `JaS 2021 (Any)`,
  `Just a Scratch (JaS), KT2021 wording: ignore damage from one attack die, crit or normal, choosing whichever die `
    + `saves the most damage. The current Kommandos and Wrecka Krew rule ignores Normal Dmg only: use JaS (Normals).`,
);
export const JustAScratchNorms = new Note(
  `JaS (Normals)`,
  `Just a Scratch (JaS), current Kommandos and Wrecka Krew rule: ignore damage from one normal hit only (cannot ignore crits).`,
);
export const PuritySeal = new Note(
  `PuritySeal`,
  `If you roll two or more fails, discard one of them to retain another as a normal success. Attack only.`,
);
export const MysticScryBuff = new Note(
  `Mystic Scry Buff`,
  `In the Roll Attack Dice step, retain one of your fails as a normal success, OR one of your normal successes ` +
  `as a critical success. For each roll the calculator picks whichever option yields more damage, after also ` +
  `resolving Rending — so it correctly seeds a crit for Rending, or adds a norm for Rending to promote, rather ` +
  `than always favoring one. On a shoot, the score is expected damage after the defender's saves, cover, and ` +
  `Piercing. Attack only. In-game: the "Mystic Scry" ability.`,
);
export const Indomitus = new Note(
  `Indomitus`,
  `If you roll two or more fails, discard one of them to retain another as a normal success. Defense only. ` +
  `Angels of Death Strategy ploy.`,
);
export const AerialAgility = new Note(
  `Aerial Agility`,
  `Vespid Stingwing defence, shooting only. Whenever an attack dice would inflict Normal Dmg, roll one D6: on a 5+, ` +
  `ignore that damage. At most one attack dice is ignored per Shoot action, and a failed roll doesn't use that up. ` +
  `Crits (Critical Dmg) can't be ignored. In-game it only works when the shooter is counteracting or interrupting, ` +
  `or moved or was set up during that activation: tick it when that is true. Over multiple Rounds, each Round is ` +
  `its own Shoot action and gets its own ignore.`,
);
export const CurseOfRot = new Note(
  `Curse of Rot`,
  `Plague Marines firefight ploy, used when a PLAGUE MARINE is shooting or fighting. Tick it on the Plague Marine. ` +
  `Each 3 the enemy rolls on its attack or defence dice is a fail it can't re-roll, and deals 1 damage to that ` +
  `enemy. Shoot (Plague Marine attacking): the defender's 3s fail and add 1 damage each (too little for a Feel No ` +
  `Pain roll, and Saintly Relics doesn't apply). The defender always rolls its defence dice, even when no attack dice hit, so this ` +
  `damage doesn't depend on the weapon's damage or how many dice hit, except that a retained crit with Piercing ` +
  `Crits means fewer defence dice, and so fewer chances to roll a 3. Fight: the other fighter's 3s fail and deal 1 damage each ` +
  `before any strike. Only the first roll counts: a 3 on a re-roll is an ordinary result. Assumes the range ` +
  `condition (within 3", or 7" of a poisoned enemy) is met.`,
);
export const HardyX = new Note(
  `HardyX`,
  `HardyX is like Lethal (changes what values give you a critical success), but for defense. Name comes from Intercession Squad chapter tactic Hardy.`,
);
export const FeelNoPain = new Note(
  `FeelNoPain`,
  `FNP is the category of abilities where just before damage is actually resolved, you roll a die for each successful hit (strike) that inflicts 3 or more damage. Smaller hits get no roll: that is how Disgustingly Resilient and every other current rule of this kind is worded. On a roll at or above the threshold, that hit's damage is reduced by 1. Devastating (MWx) is not attack-dice damage, so a die a save already blocked gets no roll.`,
);
export const SaintlyRelics = new Note(
  `Saintly Relics`,
  `Whenever an attack dice would inflict damage, roll one D6 ("1D6"), or two D6 if the operative is INSPIRING ("2D6"); ` +
  `if any result is a 6, ignore all of that attack dice's damage. At most one attack dice is ignored per turning point ` +
  `and two per battle, and each Round counts as its own turning point; a failed roll doesn't use up either cap. Both calculators target the highest-damage hit (crits before ` +
  `norms): Shoot does this exactly, and over multiple Rounds the two-per-battle cap is enforced across the battle; Fight ` +
  `spends the ignore on a strike only when no larger strike is still pending. ` +
  `Note: mortal (MWx) damage is never ignored, matching Just a Scratch.`,
);
export const AvgDamageUnbounded = new Note(
  `AvgDamageUnbounded`,
  `The average of damage without regard to defender's wounds.`,
);
export const Brutal = new Note(
  `Brutal`,
  `Opponent can not do norm parries.`,
);
export const Shock = new Note(
  `Shock`,
  `First crit strike discards one unresolved enemy normal, or a crit if there are none.`,
);
export const NicheAbility = new Note(
  `NicheAbility`,
  `CloseAssault is Imperial Navy Breachers strategy ploy; if you roll two or more fails, discard one to retain another as a normal success.`
    + `  Dueller is Angels of Death chapter tactic; each normal success can also parry a crit (not against Brutal).`
    + `  MurderousEntrance is a Void-Dancer Troupe firefight ploy; after your first strike, immediately strike again with a normal success, or a crit if you have no normals. In-game it needs a Charge this activation and only works when fighting, not retaliating.`
    + `  Hammerhand2021 is Grey Knights psychic power; first strike deals +1 dmg.`
    + `  StormShield2021 is a Custodes ability; each parry discards two successes of opponent instead of 1. The current Shield weapon rule works the same way.`
);
export const Duelist = new Note(
  `Duelist/PreParry`,
  `Spends one success to parry before the alternating sequence. Skipped when a normal parry would cancel nothing (no crit of your own, and the opponent has no normal or has Brutal).`,
);
export const HalfDamageFirstStrike = new Note(
  `Half Dmg 1st Strike`,
  `First strike damage is halved and rounded up. Strikes of 0, 1, and 2 stay as they are, and a larger strike is not raised.`,
);
export const Dummy = new Note(
  ``,
  ``,
);