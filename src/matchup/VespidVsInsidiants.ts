import Model from 'src/Model';
import Ability from 'src/Ability';
import factionData from 'src/matchup/data/factions.json';
import { SaintlyRelicsInspiring, SaintlyRelicsNormal } from 'src/SaintlyRelics';
import {
  RawFaction,
  RawOperative,
  WeaponProfile,
  applyWeaponRule,
  attackerModel,
  operativeWeapons,
  shortOperativeId,
} from 'src/matchup/Matchup';
import { ShootoutGun, ShootoutOperative, ShootoutTeam, ShotState } from 'src/matchup/Shootout';
import {
  InsidiantList,
  InsidiantOptions,
  InsidiantPloy,
  ShootoutLevel,
  VespidList,
  VespidOptions,
  insidiantLists,
  insidiantOptions,
  vespidLists,
  vespidOptions,
} from 'src/matchup/ShootoutSetup';

export * from 'src/matchup/ShootoutSetup';

// Vespid Stingwings against Celestian Insidiants, as two shootout teams.
//
// Weapon and operative numbers come from the matchup data. Every ability here was read from the
// team rules published on Warhammer Community (Vespid Stingwings, October 2026 update; Celestian
// Insidiants, November 2026 update) and is written out by hand, because the ability data that
// feeds the matchup table is a looser summary (it gives the Oversight Drone Saturate only, and
// Saintly Relics no cap).
//
// Each rule has its own switch (VespidOptions and InsidiantOptions, in ShootoutSetup), so a
// calculator can turn them on and off one by one. This file turns a set of switches into a team.

const factions = factionData.factions as RawFaction[];

function operative(factionId: string, shortId: string): RawOperative {
  const faction = factions.find(f => f.id === factionId)!;
  const op = faction.operatives.find(o => shortOperativeId(o.id) === shortId);
  if (!op) throw new Error(`${factionId}: no operative "${shortId}"`);
  return op;
}

function weapon(op: RawOperative, name: string): WeaponProfile {
  const found = operativeWeapons(op).find(w => !w.melee && w.name === name);
  if (!found) throw new Error(`${op.id}: no ranged weapon "${name}"`);
  return { ...found, abilities: [...found.abilities] };
}

// rerolls: how many single-dice rerolls from different rules apply (Balanced, a Communion point)
function toGun(p: WeaponProfile, rerolls: number = 0, extra: Partial<ShootoutGun> = {}): ShootoutGun {
  const attacker: Model = attackerModel({ ...p, balanced: p.balanced || rerolls > 0 });
  if (rerolls >= 2 && !p.ceaseless && !p.relentless) {
    attacker.reroll = Ability.DoubleBalanced;
  }
  return { name: p.name, attacker, saturate: p.saturate, ...extra };
}

// ---------------------------------------------------------------------------------------------
// Vespid Stingwings
// ---------------------------------------------------------------------------------------------

const VESPID_GUNS: Record<string, string[]> = {
  'strain-leader': ['Neutron blaster'],
  'warrior': ['Neutron blaster'],
  'longsting': ['Neutron rail rifle (standard)', 'Neutron rail rifle (aimed)'],
  'shadestrain': ['Neutron sting'],
  'skyblast': ['Neutron grenade launcher'],
  'swarmguard': ['Flamer (standard)'],
  'oversight-drone': [],
};

function vespidGuns(shortId: string, o: VespidOptions, state: ShotState): ShootoutGun[] {
  // With Communion points that never run out, a Warrior shooting its closest enemy still chooses
  // between the reroll and Warrior Instincts.
  const instincts = o.warriorInstincts && shortId === 'warrior';
  if (o.communion === 'free' && instincts && !state.boosted && !state.paidTarget) {
    const withPoints: VespidOptions = { ...o, communion: 'points' };
    return [...vespidGuns(shortId, withPoints, { ...state, boosted: true }), ...vespidGuns(shortId, withPoints, state)];
  }
  const op = operative('vespid-stingwings', shortId);
  return VESPID_GUNS[shortId].map(name => {
    const p = weapon(op, name);
    // Neutron Fragment is printed on the rail rifle itself
    const extra = /rail rifle/.test(name) ? { fragment: true } : {};

    if (o.neutronCharge && /neutron/i.test(name)) applyWeaponRule(p, 'Piercing', 1);
    // Aerial Guidance: Lethal 5+ and Saturate on ranged weapons
    if (state.supported && o.droneShare > 0) {
      applyWeaponRule(p, 'Lethal', 5);
      applyWeaponRule(p, 'Saturate', null);
    }
    // Communion: one point rerolls one attack dice
    const reroll = o.communion === 'free' || (o.communion === 'points' && state.boosted);
    // Warrior Instincts: Accurate 1 on a shot that spends no Communion point at all, neither on
    // the reroll nor on picking a target other than the closest enemy
    if (instincts && !reroll && !state.paidTarget) applyWeaponRule(p, 'Accurate', 1);
    return toGun(p, (reroll ? 1 : 0) + (o.airbornePredators ? 1 : 0), extra);
  });
}

export function buildVespids(o: VespidOptions): ShootoutTeam {
  const operatives = vespidLists[o.list].models.map(([shortId, count]): ShootoutOperative => {
    const op = operative('vespid-stingwings', shortId);
    const camouflaged = o.camouflage && shortId === 'shadestrain';
    return {
      name: shortId,
      count,
      wounds: op.wounds,
      save: op.save,
      guns: state => vespidGuns(shortId, o, state),
      support: 'oversight-drone',
      // Communion Helm: the Strain Leader spends one Communion point for free in each activation.
      // With points that never run out, every Vespid's choice of target is paid for.
      freePoints: shortId === 'strain-leader' || o.communion === 'free' ? 1 : 0,
      ignoresPiercing: o.camouflage && (shortId === 'oversight-drone' || shortId === 'shadestrain'),
      defence: (defender, inCover, dodge) => {
        if (camouflaged && inCover) {
          defender.autoNorms = 0;
          defender.autoCrits = 1;
        }
        // Aerial Agility: a 5+ to ignore one normal hit
        if (dodge) defender.abilities.add(Ability.AerialAgility);
      },
    };
  });
  const team: ShootoutTeam = {
    name: 'Vespid Stingwings', operatives, supportChance: o.droneShare, dodgeChance: o.agilityShare,
  };
  if (o.communion === 'points') {
    team.points = (rng, alive) => 1 + Math.floor(rng() * 3) + (alive('oversight-drone') ? 1 : 0);
  }
  // Which enemy is closest matters even with endless points: a Warrior that pays to pick another
  // target has spent a point, and so has no Warrior Instincts on that shot.
  if (o.communion !== 'off') team.closestOnly = true;
  return team;
}

export function vespidTeam(level: ShootoutLevel, list: VespidList = 'mixed', agility: boolean = true): ShootoutTeam {
  return buildVespids(vespidOptions(level, list, agility));
}

// ---------------------------------------------------------------------------------------------
// Celestian Insidiants
// ---------------------------------------------------------------------------------------------

// The Superior here takes the relic stakethrower and relic bolt pistol, not the 3" inferno pistol.
// A Warrior carries both of its guns.
const INSIDIANT_GUNS: Record<string, string[]> = {
  'superior': ['Relic bolt pistol', 'Relic condemnor stakethrower'],
  'warrior': ['Bolt pistol', 'Condemnor stakethrower'],
  'cremator': ['Hand flamer (standard)'],
};

function insidiantGuns(shortId: string, o: InsidiantOptions, state: ShotState): ShootoutGun[] {
  const op = operative('celestian-insidiants', shortId);
  const canInspire = o.inspiration || o.inspiredAtStart > 0;
  return INSIDIANT_GUNS[shortId].map(name => {
    const p = weapon(op, name);
    // Inspirational Pyre is printed on the Cremator's card
    const extra = o.inspiration && shortId === 'cremator' ? { kindles: true } : {};
    if (state.inspired && canInspire) {
      // an INSPIRING operative's weapons have Severe
      applyWeaponRule(p, 'Severe', null);
      // Inspired Strikes (Warrior): +1 Critical Dmg while INSPIRING
      if (shortId === 'warrior') p.critDmg += 1;
      // Holy Example: Ceaseless against a target without the IMPERIUM keyword
      if (o.holyExample && shortId === 'superior') applyWeaponRule(p, 'Ceaseless', null);
    }
    if (state.sometimes && o.ferventHateShare > 0) applyWeaponRule(p, 'Ceaseless', null);
    if (o.suspect && state.marked) applyWeaponRule(p, 'Punishing', null);
    return toGun(p, o.suffering && state.wounded ? 1 : 0, extra);
  });
}

export function buildInsidiants(o: InsidiantOptions): ShootoutTeam {
  const operatives = insidiantLists[o.list].models.map(([shortId, count]): ShootoutOperative => {
    const op = operative('celestian-insidiants', shortId);
    return {
      name: shortId,
      count,
      wounds: op.wounds,
      save: op.save,
      guns: state => insidiantGuns(shortId, o, state),
      defence: defender => {
        if (o.wrathful) defender.reroll = Ability.Balanced;
      },
    };
  });
  const team: ShootoutTeam = { name: 'Celestian Insidiants', operatives, sometimes: o.ferventHateShare };
  if (o.inspiration || o.inspiredAtStart > 0) {
    team.inspiration = o.inspiration
      ? { onKillOfWounds: 6, mentor: 'superior', startChance: o.inspiredAtStart }
      : { startChance: o.inspiredAtStart };
  }
  if (o.relics) {
    team.relics = {
      mode: SaintlyRelicsNormal, inspiredMode: SaintlyRelicsInspiring, perTurningPoint: 1, perBattle: 2,
    };
  }
  // Suspect & Eliminate marks one operative and every other within 2" of it: taken as two
  if (o.suspect) team.marks = 2;
  return team;
}

export function insidiantTeam(
  level: ShootoutLevel,
  list: InsidiantList = 'warriors',
  ploys: InsidiantPloy[] = ['suspect', 'suffering'],
): ShootoutTeam
{
  return buildInsidiants(insidiantOptions(level, list, ploys));
}
