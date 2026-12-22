import Model from 'src/Model';
import Ability from 'src/Ability';
import FightStrategy from 'src/FightStrategy';
import { calcDmgProbs } from 'src/CalcEngineShoot';
import { calcRemainingWoundPairProbs, consolidateWoundPairProbs } from 'src/CalcEngineFightInternal';
import { SaintlyRelicsInspiring, SaintlyRelicsNormal } from 'src/SaintlyRelics';

// Team-vs-team matchup scoring: turns kill team data (operatives, weapons, abilities) into Models
// and runs them through the Shoot and Fight engines. The data comes from Ballistica Imperialis
// (see scripts/import-matchup-data.js); this file is the only place that knows its shape.

export type RawWeapon = {
  name: string;
  atk: number;
  hit: number;
  normal_dmg: number;
  crit_dmg: number;
  rules: string[];
  kind?: string; // "melee", or absent for ranged
  is_pistol?: boolean;
  is_grenade_or_bomb?: boolean;
};

export type RawOperative = {
  id: string;
  name: string;
  save: number;
  wounds: number;
  defender_abilities: string[];
  attacker_effects: string[];
  weapons: RawWeapon[];
};

export type RawFaction = {
  id: string;
  name: string;
  attacker_effects: string[];
  defender_effects: string[];
  operatives: RawOperative[];
};

export type Effect = {
  id: string;
  label: string;
  type: string;
  params: any;
  note?: string;
  group?: string;
  excludes_pistol?: boolean;
  excludes_torrent?: boolean;
  excludes_grenade_or_bomb?: boolean;
  requires_bolt_weapon?: boolean;
};

export type EffectRegistry = {
  attacker: Record<string, Effect>;
  defender: Record<string, Effect>;
};

// A weapon reduced to what the engines can score.
export type WeaponProfile = {
  name: string;
  melee: boolean;
  atk: number;
  hit: number;
  normDmg: number;
  critDmg: number;
  lethal: number; // 0 = crit on 6 only; 7 = never crits
  piercing: number;
  piercingCrits: number;
  devastating: number;
  accurate: number;
  normsToCrits: number;
  saturate: boolean;
  ceaseless: boolean;
  balanced: boolean;
  relentless: boolean;
  abilities: Ability[];
  // not scored, but they decide which weapons and effects are eligible
  limited: boolean; // Limited X or a bomb: not a weapon an operative fires every activation
  support: boolean; // off-board support fire listed on several operatives' cards, shared between them
  area: boolean; // Blast / Torrent: scored here against a single target only
  pointBlank: boolean; // Range under 6": only usable from where the operative could fight instead
  pistol: boolean;
  torrent: boolean;
  sweeping: boolean; // a sweeping profile; Blast Padding does not apply
  grenade: boolean; // a thrown grenade or a bomb; a grenade launcher is not one
  unknownRules: string[]; // rules with no engine equivalent; ignored
};

// A gun that only reaches 2" or 3" is fired from where the operative could charge instead. Counting
// it as that operative's shooting makes pistol-and-blade teams look like gunlines.
export const MIN_SHOOTING_RANGE = 6;

// Accurate from several sources adds up, but never past 2.
export const MAX_ACCURATE = 2;

// Rules that change nothing about a single attack's dice or damage.
const NO_EFFECT_RULE = /^(Range|Heavy|Silent|Seek|Hot|Stun|Concealed Position|PSYCHIC|Limited)/;

function addAbility(p: WeaponProfile, ability: Ability): void {
  if (!p.abilities.includes(ability)) {
    p.abilities.push(ability);
  }
}

// Apply one weapon rule by name. Returns false for a rule this model does not understand.
export function applyWeaponRule(p: WeaponProfile, name: string, value: number | null): boolean {
  switch (name) {
    case 'Lethal':
      // a second Lethal can only help: keep the lower crit threshold
      p.lethal = p.lethal > 0 ? Math.min(p.lethal, value ?? 6) : (value ?? 0);
      return true;
    case 'Piercing': p.piercing = Math.max(p.piercing, value ?? 0); return true;
    case 'Piercing Crits': p.piercingCrits = Math.max(p.piercingCrits, value ?? 0); return true;
    case 'Devastating': p.devastating = Math.max(p.devastating, value ?? 0); return true;
    case 'Accurate': p.accurate += value ?? 0; return true;
    case 'Saturate': p.saturate = true; return true;
    case 'Ceaseless': p.ceaseless = true; return true;
    case 'Balanced': p.balanced = true; return true;
    case 'Relentless': p.relentless = true; return true;
    case 'Rending': addAbility(p, Ability.Rending); return true;
    case 'Severe': addAbility(p, Ability.Severe); return true;
    case 'Punishing': addAbility(p, Ability.Punishing); return true;
    case 'Brutal': addAbility(p, Ability.Brutal); return true;
    case 'Shock': addAbility(p, Ability.Shock); return true;
    case 'Blast':
    case 'Torrent':
      p.area = true;
      p.torrent = p.torrent || name === 'Torrent';
      return true;
    default:
      return false;
  }
}

const RULE_WITH_VALUE = /^(?:\d+"\s+)?(Lethal|Piercing Crits|Piercing|Devastating|Accurate|Blast|Torrent)\s+(\d+)[+"]?$/;

// A thrown grenade or a bomb, as opposed to a grenade LAUNCHER, which is an ordinary gun. The source
// data only flags melta bombs, so frag and krak grenades are recognised by name. This decides which
// effects may modify the weapon; whether it is fired every activation comes from its Limited rule.
function isGrenadeOrBomb(w: RawWeapon): boolean {
  return !!w.is_grenade_or_bomb || (/grenade/i.test(w.name) && !/launcher/i.test(w.name));
}

export function parseWeapon(w: RawWeapon): WeaponProfile {
  const p: WeaponProfile = {
    name: w.name,
    melee: w.kind === 'melee',
    atk: w.atk,
    hit: w.hit,
    normDmg: w.normal_dmg,
    critDmg: w.crit_dmg,
    lethal: 0,
    piercing: 0,
    piercingCrits: 0,
    devastating: 0,
    accurate: 0,
    normsToCrits: 0,
    saturate: false,
    ceaseless: false,
    balanced: false,
    relentless: false,
    abilities: [],
    limited: !!w.is_grenade_or_bomb, // or a Limited rule, read below
    support: /\(PSA\)/.test(w.name),
    area: false,
    pointBlank: false,
    pistol: !!w.is_pistol,
    torrent: false,
    sweeping: /sweeping/i.test(w.name),
    grenade: isGrenadeOrBomb(w),
    unknownRules: [],
  };

  for (const rule of w.rules ?? []) {
    if (/^Limited/.test(rule)) {
      p.limited = true;
    }
    const range = rule.match(/^Range (\d+)"$/);
    if (range && parseInt(range[1], 10) < MIN_SHOOTING_RANGE) {
      p.pointBlank = true;
    }
    const withValue = rule.match(RULE_WITH_VALUE);
    if (withValue) {
      applyWeaponRule(p, withValue[1], parseInt(withValue[2], 10));
    }
    else if (!applyWeaponRule(p, rule, null) && !NO_EFFECT_RULE.test(rule)) {
      p.unknownRules.push(rule);
    }
  }
  return p;
}

// Effect types with no engine equivalent. They are skipped, and recorded so a caller can report
// exactly what was left out instead of implying full coverage.
export const skippedEffects = new Set<string>();

// The source registry describes All is Dust as "cap normal damage at 1" on every die. The printed
// ploy sets one attack die that inflicts Normal Dmg to 1. It also only protects Rubric Marines,
// not the whole Warpcoven roster.
// Imported Aerial Agility is a guaranteed ignore of one normal die. The printed ploy rolls one D6
// whenever an attack die would inflict Normal Dmg and ignores that damage on a 5+, at most one die
// per Shoot action. calcAerialAgilityOutcomes already rolls that way, so a re-import of the old
// type stays on that roll.
const EFFECT_OVERRIDES: Record<string, Partial<Effect>> = {
  all_is_dust: {
    type: 'all_is_dust',
  },
  aerial_agility: {
    type: 'aerial_agility',
  },
};
const EFFECT_OPERATIVE_FILTER: Record<string, RegExp> = {
  all_is_dust: /rubric/,
};

export function resolveEffect(effect: Effect): Effect {
  const override = EFFECT_OVERRIDES[effect.id];
  return override ? { ...effect, ...override } : effect;
}

export function effectAppliesToOperative(effect: Effect, operativeId: string): boolean {
  const filter = EFFECT_OPERATIVE_FILTER[effect.id];
  return !filter || filter.test(operativeId);
}

// Effects the source data limits to certain weapons only in its prose note, with no flag for it.
// Melee-only effects never apply to a shooting profile; the others name the weapons they modify.
const MELEE_ONLY_EFFECTS = new Set(['blade_artists', 'toxin_coating']);
const EFFECT_WEAPONS: Record<string, RegExp> = {
  wicked_blades: /^array of blades/i,
  refined_poison: /^(splinter rifle|splinter pistol|splinter cannon|stim-needler|stinger pistol)/i,
};

export function attackerEffectAllowed(effect: Effect, p: WeaponProfile): boolean {
  if (effect.excludes_pistol && p.pistol) return false;
  if (effect.excludes_torrent && p.torrent) return false;
  if (effect.excludes_grenade_or_bomb && p.grenade) return false;
  if (effect.requires_bolt_weapon && !/bolt/i.test(p.name)) return false;
  if (MELEE_ONLY_EFFECTS.has(effect.id) && !p.melee) return false;
  const weapons = EFFECT_WEAPONS[effect.id];
  if (weapons && !weapons.test(p.name.replace(/\u2011/g, '-'))) return false;
  return true;
}

// Returns a new profile with the attacker-side effect applied (the input is not changed).
export function applyAttackerEffect(profile: WeaponProfile, rawEffect: Effect): WeaponProfile {
  const effect = resolveEffect(rawEffect);
  if (!attackerEffectAllowed(effect, profile)) {
    return profile;
  }
  const p: WeaponProfile = { ...profile, abilities: [...profile.abilities] };
  applyAttackerEffectInPlace(p, effect.type, effect.params, effect.id);
  return p;
}

function applyAttackerEffectInPlace(p: WeaponProfile, type: string, params: any, id: string): void {
  switch (type) {
    case 'accurate':
      p.accurate += params.count;
      break;
    case 'add_rules':
      for (const rule of params.rules) {
        applyWeaponRule(p, rule.name, rule.value ?? null); // Seek and the like change nothing here
      }
      break;
    case 'modify_atk_dice':
      p.atk = Math.max(1, p.atk + params.amount);
      break;
    case 'modify_dmg':
      p.normDmg += params.normal ?? 0;
      p.critDmg += params.crit ?? 0;
      break;
    case 'normal_to_crit_attack':
      p.normsToCrits += params.count;
      break;
    case 'composite':
      for (const sub of params.effects) {
        applyAttackerEffectInPlace(p, sub.type, sub.params, id);
      }
      break;
    default:
      skippedEffects.add(`${id} (${type})`);
  }
}

export type Target = {
  save: number;
  wounds: number;
  woundLossCap?: number; // max wounds lost from one Shoot; Goremonger Runes of Khorne is 8
};

function strongerReroll(current: Ability, wanted: Ability): Ability {
  const rank = (a: Ability) => a === Ability.Relentless ? 2 : a === Ability.Balanced ? 1 : 0;
  return rank(wanted) > rank(current) ? wanted : current;
}

function rerollFor(p: WeaponProfile): Ability {
  if (p.relentless) return Ability.Relentless;
  if (p.ceaseless && p.balanced) return Ability.RerollMostCommonFailPlusBalanced;
  if (p.ceaseless) return Ability.RerollMostCommonFail;
  if (p.balanced) return Ability.Balanced;
  return Ability.None;
}

export function attackerModel(p: WeaponProfile, wounds?: number): Model {
  const m = new Model(p.atk, p.hit, p.normDmg, p.critDmg, p.devastating, new Set(p.abilities));
  m.apx = p.piercing; // the engine's apx is Piercing, px is Piercing Crits
  m.px = p.piercingCrits;
  m.lethal = p.lethal;
  m.autoNorms = Math.min(p.accurate, MAX_ACCURATE, p.atk);
  m.normsToCrits = p.normsToCrits;
  m.reroll = rerollFor(p);
  if (wounds !== undefined) {
    m.wounds = wounds;
  }
  return m;
}

// Build the attacker and defender Models for one shot. Defender effects can change either side:
// a damage reduction is scored as a weaker weapon, a shield as less Piercing, and so on.
export function buildShootModels(
  profile: WeaponProfile,
  target: Target,
  defenderEffects: Effect[],
  inCover: boolean,
): [Model, Model]
{
  const p: WeaponProfile = { ...profile, abilities: [...profile.abilities] };
  const def = Model.basicDefender(target.save, target.wounds);
  def.woundLossCap = target.woundLossCap ?? 0;
  let ignoreSaturate = false;
  let coverSaveBonus = 0;

  for (const rawEffect of defenderEffects) {
    const effect = resolveEffect(rawEffect);
    const params = effect.params;
    switch (effect.type) {
      case 'aerial_agility':
        def.abilities.add(Ability.AerialAgility);
        break;
      case 'all_is_dust':
        def.abilities.add(Ability.AllIsDust);
        break;
      case 'ignore_damage_dice':
        def.abilities.add(params.dice_type === 'normal' ? Ability.JustAScratchNorms : Ability.JustAScratch);
        break;
      case 'ignore_weapon_rule':
        ignoreSaturate = ignoreSaturate || params.rule === 'Saturate';
        break;
      case 'upgrade_save_to_crit':
        def.normsToCrits += params.count;
        break;
      case 'discard_fail_for_save':
        def.abilities.add(Ability.Indomitus);
        break;
      case 'crit_save_on':
        def.hardyx = params.threshold;
        break;
      case 'improve_save_in_cover':
        coverSaveBonus += params.amount;
        break;
      case 'damage_reduction_per_die':
        if (params.dice_type !== 'crit' && p.normDmg >= params.threshold) {
          p.normDmg -= params.reduce_by;
        }
        if (params.dice_type !== 'normal' && p.critDmg >= params.threshold) {
          p.critDmg -= params.reduce_by;
        }
        break;
      case 'damage_reduction_per_die_d6':
        // The engine's Feel No Pain is the same roll: once per hit, on X+ that hit deals 1 less.
        // fnpMinDmg limits the roll to hits whose own damage (normal or critical) reaches the threshold.
        if (p.normDmg >= params.dmg_threshold || p.critDmg >= params.dmg_threshold) {
          def.fnp = params.d6_threshold;
          def.fnpMinDmg = params.dmg_threshold;
        }
        break;
      case 'ignore_damage_dice_d6':
        def.saintlyRelics = params.num_d6 >= 2 ? SaintlyRelicsInspiring : SaintlyRelicsNormal;
        break;
      case 'defence_reroll':
        // Blast Padding is Blast/Torrent only, and not on a sweeping profile.
        if (effect.id === 'dt_blast_reroll' && (!p.area || p.sweeping)) {
          break;
        }
        def.reroll = strongerReroll(def.reroll, params.count ? Ability.Balanced : Ability.Relentless);
        break;
      case 'reduce_piercing':
        p.piercing = Math.max(0, p.piercing - params.amount);
        p.piercingCrits = Math.max(0, p.piercingCrits - params.amount);
        break;
      case 'worsen_attacker_hit':
        p.hit = Math.min(6, p.hit + params.amount);
        break;
      case 'modify_atk_dice':
        p.atk = Math.max(1, p.atk + params.amount);
        break;
      case 'force_crit_six':
        p.lethal = 0;
        break;
      case 'cap_die_damage':
        if (params.dice_type !== 'crit') p.normDmg = Math.min(p.normDmg, params.max);
        if (params.dice_type !== 'normal') p.critDmg = Math.min(p.critDmg, params.max);
        break;
      case 'crit_to_normal_attack':
        if (effect.id === 'sturdy') {
          // Defence dice are collected after Piercing Crits and Devastating have resolved.
          def.abilities.add(Ability.Sturdy);
        }
        else if (params.count >= p.atk) {
          // every crit becomes a normal hit: nothing that needs a crit can happen
          p.lethal = 7;
          p.devastating = 0;
          p.piercingCrits = 0;
          p.normsToCrits = 0; // a normal promoted to a crit (Grudge) would be turned back too
          p.abilities = p.abilities.filter(a =>
            a !== Ability.Rending && a !== Ability.Severe && a !== Ability.Punishing);
        }
        else {
          skippedEffects.add(`${effect.id} (${effect.type})`);
        }
        break;
      default:
        skippedEffects.add(`${effect.id} (${effect.type})`);
    }
  }

  const hasCover = inCover && !(p.saturate && !ignoreSaturate);
  def.autoNorms = hasCover ? 1 : 0;
  if (hasCover && coverSaveBonus > 0) {
    def.diceStat = Math.max(2, def.diceStat - coverSaveBonus);
  }
  return [attackerModel(p), def];
}

export type ShootScore = {
  dmgShare: number; // expected share of the target's wounds removed by one shot (0..1)
  kill1: number; // chance one shot kills
  kill2: number; // chance two shots kill
};

// A protection the defender can use once per battle (Iron Halo, Hardy, Vile Blessing) is not
// there again for the second of two shots. The source data says so only in its note.
export function oncePerBattle(effect: Effect): boolean {
  return /once[- ]per[- ]battle|once\/battle/i.test(`${effect.label} ${effect.note ?? ''}`);
}

// Fold every Shoot outcome above the cap into the cap. 0 means no cap.
export function capShootWoundLoss(
  damageToProb: Map<number, number>,
  cap: number,
): Map<number, number> {
  if (cap <= 0) {
    return damageToProb;
  }
  const capped = new Map<number, number>();
  for (const [dmg, prob] of damageToProb) {
    const lost = Math.min(dmg, cap);
    capped.set(lost, (capped.get(lost) ?? 0) + prob);
  }
  return capped;
}

// One shot, averaged over the target being in cover and in the open.
//
// kill2 tracks whether a once-per-battle protection is still there for the second shot. A first
// shot that would do no damage even with the protection switched off cannot have used it, so the
// second shot still faces it. Any other first shot uses it up, and the second shot is scored
// without it. (A first shot that lands only hits the protection cannot be used on, such as crits
// against a normal-dice protection, also counts as using it up: the engine does not tell them apart.)
export function scoreShot(profile: WeaponProfile, target: Target, defenderEffects: Effect[] = []): ShootScore {
  const total: ShootScore = { dmgShare: 0, kill1: 0, kill2: 0 };
  const everyTurn = defenderEffects.filter(e => !oncePerBattle(e));
  const wounds = target.wounds;
  for (const inCover of [false, true]) {
    const [atk, def] = buildShootModels(profile, target, defenderEffects, inCover);
    const first = capShootWoundLoss(calcDmgProbs(atk, def), def.woundLossCap);
    let second = first;
    if (everyTurn.length < defenderEffects.length) {
      const [atk2, def2] = buildShootModels(profile, target, everyTurn, inCover);
      second = capShootWoundLoss(calcDmgProbs(atk2, def2), def2.woundLossCap);
    }
    // chance the first shot does nothing even unprotected: the protection survives it
    const unused = second === first ? 0 : (second.get(0) ?? 0);
    let kill1 = 0;
    for (const [dmg, prob] of first) {
      total.dmgShare += Math.min(dmg, wounds) / wounds * prob / 2;
      if (dmg >= wounds) kill1 += prob;
      // that harmless first shot is part of the protected shot's zero-damage outcome
      const spent = dmg === 0 ? Math.max(0, prob - unused) : prob;
      for (const [dmg2, prob2] of second) {
        if (dmg + dmg2 >= wounds) total.kill2 += spent * prob2 / 2;
      }
    }
    total.kill1 += kill1 / 2;
    total.kill2 += unused * kill1 / 2; // nothing landed, so the second shot is a protected first shot
  }
  return total;
}

export type FightScore = {
  dealtShare: number; // expected share of the enemy's wounds removed
  takenShare: number; // expected share of our own wounds lost
  kill: number;
  die: number;
};

// One round of melee; `attacker` strikes first. Monte Carlo with a fixed seed, so it is repeatable.
export function scoreFight(
  attacker: WeaponProfile, attackerWounds: number,
  defender: WeaponProfile, defenderWounds: number,
  sims: number, seed: number,
): FightScore
{
  const probs = calcRemainingWoundPairProbs(
    attackerModel(attacker, attackerWounds), attackerModel(defender, defenderWounds),
    FightStrategy.MaxDmgToEnemy, FightStrategy.MaxDmgToEnemy, 1, sims, seed);
  const [mine, theirs] = consolidateWoundPairProbs(probs);
  const score: FightScore = { dealtShare: 0, takenShare: 0, kill: 0, die: 0 };
  for (const [wounds, prob] of theirs) {
    score.dealtShare += (defenderWounds - wounds) / defenderWounds * prob;
    if (wounds <= 0) score.kill += prob;
  }
  for (const [wounds, prob] of mine) {
    score.takenShare += (attackerWounds - wounds) / attackerWounds * prob;
    if (wounds <= 0) score.die += prob;
  }
  return score;
}

// Which abilities are switched on:
//   bare  - printed weapon stats and weapon rules only
//   cards - plus each operative's own card abilities
//   ploys - plus one team-wide effect per side, each side choosing its best for that shot
export type Scenario = 'bare' | 'cards' | 'ploys';
export const scenarios: Scenario[] = ['bare', 'cards', 'ploys'];

export type FieldedOperative = {
  id: string;
  count: number;
  target: Target;
  ranged: WeaponProfile[]; // weapons it can fire every activation
  melee: WeaponProfile;
  attackerEffects: Effect[]; // from its own card
  defenderEffects: Effect[]; // from its own card
};

export type FieldedTeam = {
  id: string;
  operatives: FieldedOperative[];
  attackerPloys: Effect[];
  defenderPloys: Effect[];
};

// Operatives with no melee profile on their card still fight if charged.
const UNARMED: WeaponProfile = parseWeapon({
  name: 'Unarmed', atk: 3, hit: 5, normal_dmg: 1, crit_dmg: 2, rules: [], kind: 'melee',
});

function rawAverageDamage(p: WeaponProfile): number {
  const critChance = Math.max(0, (7 - (p.lethal || 6)) / 6);
  const normChance = Math.max(0, (7 - p.hit) / 6 - critChance);
  return p.atk * (normChance * p.normDmg + critChance * (p.critDmg + p.devastating));
}

function lookupEffects(ids: string[], registry: Record<string, Effect>): Effect[] {
  return ids.map(id => {
    const effect = registry[id];
    if (!effect) throw new Error(`Unknown effect id: ${id}`);
    return effect;
  });
}

// A group is one effect at several strengths that depend on the state of the game (Kauyon grows
// each turning point; Saintly Relics is stronger while INSPIRING). Keep only the base strength,
// which is listed first: the stronger tiers are not available on demand.
function onePerGroup(effects: Effect[]): Effect[] {
  const seenGroups = new Set<string>();
  return effects.filter(effect => {
    if (!effect.group) return true;
    if (seenGroups.has(effect.group)) return false;
    seenGroups.add(effect.group);
    return true;
  });
}

// The source data lists some ranged weapons a second time tagged "melee": "Staff of light (ranged)",
// "Arc rifle1", "Hot‑shot lascarbine" with a non-breaking hyphen, and so on. Each copy has the same
// name (before any bracket) and the same numbers as a ranged weapon on the same card. Left in, it
// could be picked as the operative's melee weapon and a gun would be scored in a fight. A weapon
// named "(melee)" is a real melee profile even when its numbers match a ranged one.
function weaponBaseName(name: string): string {
  return name.replace(/\u2011/g, '-').replace(/\d+$/, '').replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase();
}

export function isRangedDuplicate(w: RawWeapon, card: RawWeapon[]): boolean {
  if (w.kind !== 'melee' || /\(melee\)/i.test(w.name)) {
    return false;
  }
  return card.some(r => r.kind !== 'melee'
    && weaponBaseName(r.name) === weaponBaseName(w.name)
    && r.atk === w.atk && r.hit === w.hit && r.normal_dmg === w.normal_dmg && r.crit_dmg === w.crit_dmg);
}

// Brutal and Shock only exist on melee weapons, so a weapon carrying one with no melee tag
// (Wolf Scouts' "Runic stave") was mis-tagged in the source data.
const MELEE_ONLY_RULE = /^(Brutal|Shock)$/;

export function operativeWeapons(op: RawOperative): WeaponProfile[] {
  return op.weapons
    .filter(w => !isRangedDuplicate(w, op.weapons))
    .map(w => (w.kind !== 'melee' && (w.rules ?? []).some(r => MELEE_ONLY_RULE.test(r)))
      ? parseWeapon({ ...w, kind: 'melee' })
      : parseWeapon(w));
}

// models: [operative id without the faction prefix, how many are fielded]
export function buildFieldedTeam(
  faction: RawFaction,
  models: [string, number][],
  registry: EffectRegistry,
): FieldedTeam
{
  const operatives = models.map(([shortId, count]) => {
    const op = faction.operatives.find(o => shortOperativeId(o.id) === shortId);
    if (!op) {
      throw new Error(`${faction.id}: no operative "${shortId}"`);
    }
    const weapons = operativeWeapons(op).filter(w => !w.limited && !w.support);
    const melee = weapons.filter(w => w.melee).sort((a, b) => rawAverageDamage(b) - rawAverageDamage(a))[0];
    return {
      id: op.id,
      count,
      target: {
        save: op.save,
        wounds: op.wounds,
        // Runes of Khorne: each Goremonger cannot lose more than 8 wounds from one Shoot.
        ...(faction.id === 'goremonger' ? { woundLossCap: 8 } : {}),
      },
      ranged: weapons.filter(w => !w.melee && !w.pointBlank),
      melee: melee ?? UNARMED,
      attackerEffects: onePerGroup(lookupEffects(op.attacker_effects, registry.attacker)),
      defenderEffects: onePerGroup(lookupEffects(op.defender_abilities, registry.defender)),
    };
  });
  return {
    id: faction.id,
    operatives,
    attackerPloys: onePerGroup(lookupEffects(faction.attacker_effects, registry.attacker)),
    defenderPloys: onePerGroup(lookupEffects(faction.defender_effects, registry.defender)),
  };
}

export function shortOperativeId(id: string): string {
  return id.replace(/^[a-z0-9]+-/, '');
}

export type TeamShootScore = ShootScore & {
  shooters: number; // fielded models with a weapon they can fire every activation
};

export type TeamFightScore = {
  dealtShare: number;
  net: number; // dealtShare - takenShare
  kill: number;
};

// Scores teams against each other, caching by the exact Models involved: many operatives share a
// gun or a statline, so a full 46 x 46 table is a few tens of thousands of distinct engine calls.
export class MatchupScorer {
  private shotCache = new Map<string, ShootScore>();
  private fightCache = new Map<string, FightScore>();
  public shootCalcs = 0;
  public fightCalcs = 0;

  public constructor(private fightSims: number = 1500, private fightSeed: number = 24601) {}

  // Profiles are built once per team and never changed afterwards, so their cache key and their
  // "with this effect applied" variants can be remembered per object.
  private profileKeys = new WeakMap<WeaponProfile, string>();
  private withEffect = new WeakMap<WeaponProfile, Map<string, WeaponProfile>>();
  private bestShotCache = new Map<string, ShootScore>();

  private profileKey(profile: WeaponProfile): string {
    let key = this.profileKeys.get(profile);
    if (key === undefined) {
      // only the fields the engines read; two guns with the same numbers share a result
      const { name, limited, support, pointBlank, pistol, torrent, grenade, unknownRules, melee, ...scored } = profile;
      key = JSON.stringify(scored);
      this.profileKeys.set(profile, key);
    }
    return key;
  }

  private applied(profile: WeaponProfile, effect: Effect): WeaponProfile {
    let byEffect = this.withEffect.get(profile);
    if (!byEffect) {
      byEffect = new Map();
      this.withEffect.set(profile, byEffect);
    }
    let result = byEffect.get(effect.id);
    if (!result) {
      result = applyAttackerEffect(profile, effect);
      byEffect.set(effect.id, result);
    }
    return result;
  }

  private shot(profile: WeaponProfile, target: Target, defenderEffects: Effect[], defenderKey: string): ShootScore {
    const key = this.profileKey(profile) + defenderKey;
    let score = this.shotCache.get(key);
    if (!score) {
      score = scoreShot(profile, target, defenderEffects);
      this.shotCache.set(key, score);
      this.shootCalcs++;
    }
    return score;
  }

  // The best shot one operative has at one enemy operative. Higher dmgShare is better for the
  // attacker; the defender picks its ploy knowing the attacker will then pick its best answer.
  public bestShot(
    attacker: FieldedOperative, attackerTeam: FieldedTeam,
    defender: FieldedOperative, defenderTeam: FieldedTeam,
    scenario: Scenario,
  ): ShootScore | undefined
  {
    if (attacker.ranged.length === 0) {
      return undefined;
    }
    const useCards = scenario !== 'bare';
    const defenderCards = useCards ? defender.defenderEffects : [];
    const attackerPloys: (Effect | undefined)[] = [undefined];
    const defenderPloys: (Effect | undefined)[] = [undefined];
    if (scenario === 'ploys') {
      attackerPloys.push(...attackerTeam.attackerPloys);
      defenderPloys.push(...defenderTeam.defenderPloys.filter(e => effectAppliesToOperative(e, defender.id)));
    }

    // Many enemy operatives are the same target (same save, wounds and protections), so the
    // answer for this shooter is shared between them.
    const targetKey = `|${defender.target.save}|${defender.target.wounds}|${defender.target.woundLossCap ?? 0}|${defenderCards.map(e => e.id).join(',')}`;
    const cacheKey = `${attacker.id}|${scenario}${targetKey}|${defenderPloys.map(e => e?.id ?? '').join(',')}`;
    const cached = this.bestShotCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    let worstForAttacker: ShootScore | undefined;
    for (const defenderPloy of defenderPloys) {
      const defenderEffects = defenderPloy ? [...defenderCards, defenderPloy] : defenderCards;
      const defenderKey = `${targetKey}|${defenderPloy?.id ?? ''}`;
      let best: ShootScore | undefined;
      for (const weapon of attacker.ranged) {
        let profile = weapon;
        if (useCards) {
          for (const effect of attacker.attackerEffects) {
            profile = this.applied(profile, effect);
          }
        }
        for (const attackerPloy of attackerPloys) {
          const score = this.shot(
            attackerPloy ? this.applied(profile, attackerPloy) : profile,
            defender.target, defenderEffects, defenderKey);
          if (!best || score.dmgShare > best.dmgShare) best = score;
        }
      }
      if (!worstForAttacker || best!.dmgShare < worstForAttacker.dmgShare) worstForAttacker = best;
    }
    this.bestShotCache.set(cacheKey, worstForAttacker!);
    return worstForAttacker;
  }

  // Average over every (shooter, target) pair, weighted by how many of each model are fielded.
  public shoot(attackers: FieldedTeam, defenders: FieldedTeam, scenario: Scenario): TeamShootScore {
    const total: TeamShootScore = { dmgShare: 0, kill1: 0, kill2: 0, shooters: 0 };
    let weight = 0;
    for (const attacker of attackers.operatives) {
      if (attacker.ranged.length === 0) continue;
      total.shooters += attacker.count;
      for (const defender of defenders.operatives) {
        const score = this.bestShot(attacker, attackers, defender, defenders, scenario)!;
        const w = attacker.count * defender.count;
        total.dmgShare += score.dmgShare * w;
        total.kill1 += score.kill1 * w;
        total.kill2 += score.kill2 * w;
        weight += w;
      }
    }
    if (weight > 0) {
      total.dmgShare /= weight;
      total.kill1 /= weight;
      total.kill2 /= weight;
    }
    return total;
  }

  // Melee uses printed weapon rules only; the ability data does not say which effects apply in a fight.
  public fight(attackers: FieldedTeam, defenders: FieldedTeam): TeamFightScore {
    const total: TeamFightScore = { dealtShare: 0, net: 0, kill: 0 };
    let weight = 0;
    for (const attacker of attackers.operatives) {
      for (const defender of defenders.operatives) {
        const key = `${this.profileKey(attacker.melee)}|${attacker.target.wounds}|${this.profileKey(defender.melee)}|${defender.target.wounds}`;
        let score = this.fightCache.get(key);
        if (!score) {
          score = scoreFight(
            attacker.melee, attacker.target.wounds, defender.melee, defender.target.wounds,
            this.fightSims, this.fightSeed);
          this.fightCache.set(key, score);
          this.fightCalcs++;
        }
        const w = attacker.count * defender.count;
        total.dealtShare += score.dealtShare * w;
        total.net += (score.dealtShare - score.takenShare) * w;
        total.kill += score.kill * w;
        weight += w;
      }
    }
    total.dealtShare /= weight;
    total.net /= weight;
    total.kill /= weight;
    return total;
  }
}
