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

// Vespid Stingwings against Celestian Insidiants, as two shootout teams.
//
// Weapon and operative numbers come from the matchup data. Every ability here was read from the
// team rules published on Warhammer Community (Vespid Stingwings, October 2026 update; Celestian
// Insidiants, November 2026 update) and is written out by hand, because the ability data that
// feeds the matchup table is a looser summary (it gives the Oversight Drone Saturate only, and
// Saintly Relics no cap).
//
// What is switched on depends on the level; each level adds to the one before:
//   guns  - the weapons as printed, nothing else
//   rules - every rule that costs no command points and needs no positioning
//   drone - the Oversight Drone's Aerial Guidance on every Vespid shot (each shooter within 6" of
//           the drone, each target in the drone's sight)
//   ploys - the ploys about two command points a turning point pay for
//   max   - every buff on every shot, whatever it would cost

export type ShootoutLevel = 'guns' | 'rules' | 'drone' | 'ploys' | 'max';
export const shootoutLevels: ShootoutLevel[] = ['guns', 'rules', 'drone', 'ploys', 'max'];

const atLeast = (level: ShootoutLevel, wanted: ShootoutLevel) =>
  shootoutLevels.indexOf(level) >= shootoutLevels.indexOf(wanted);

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

export type VespidList = 'mixed' | 'warriors';

export const vespidLists: Record<VespidList, { label: string; models: [string, number][] }> = {
  mixed: {
    label: 'One of each specialist, five Warriors',
    models: [['warrior', 5], ['strain-leader', 1], ['longsting', 1], ['shadestrain', 1], ['skyblast', 1],
      ['swarmguard', 1], ['oversight-drone', 1]],
  },
  warriors: {
    label: 'Nine Warriors',
    models: [['warrior', 9], ['strain-leader', 1], ['oversight-drone', 1]],
  },
};

const VESPID_GUNS: Record<string, string[]> = {
  'strain-leader': ['Neutron blaster'],
  'warrior': ['Neutron blaster'],
  'longsting': ['Neutron rail rifle (standard)', 'Neutron rail rifle (aimed)'],
  'shadestrain': ['Neutron sting'],
  'skyblast': ['Neutron grenade launcher'],
  'swarmguard': ['Flamer (standard)'],
  'oversight-drone': [],
};

function vespidGuns(shortId: string, level: ShootoutLevel, state: ShotState): ShootoutGun[] {
  // With Communion points to spare, a Warrior still chooses between the reroll and Warrior Instincts.
  if (level === 'max' && shortId === 'warrior' && !state.boosted) {
    return [...vespidGuns(shortId, 'ploys', { ...state, boosted: true }), ...vespidGuns(shortId, 'ploys', state)];
  }
  const op = operative('vespid-stingwings', shortId);
  return VESPID_GUNS[shortId].map(name => {
    const p = weapon(op, name);
    // Neutron Fragment is printed on the rail rifle itself
    const extra = /rail rifle/.test(name) ? { fragment: true } : {};
    if (!atLeast(level, 'rules')) {
      return toGun(p, 0, extra);
    }

    // Neutron Charge: a neutron weapon has Piercing 1 once its bearer has moved or flown
    if (/neutron/i.test(name)) applyWeaponRule(p, 'Piercing', 1);
    // Aerial Guidance: the Oversight Drone gives ranged weapons Lethal 5+ and Saturate
    if (state.supported && atLeast(level, 'drone')) {
      applyWeaponRule(p, 'Lethal', 5);
      applyWeaponRule(p, 'Saturate', null);
    }
    // Communion: one point rerolls one attack dice
    const communion = state.boosted || level === 'max';
    // Warrior Instincts: Accurate 1 on a shot that spends no Communion point
    if (shortId === 'warrior' && !communion) applyWeaponRule(p, 'Accurate', 1);
    // Airborne Predators (strategy ploy): Balanced in an activation in which the bearer moved
    const predators = atLeast(level, 'ploys');
    return toGun(p, (communion ? 1 : 0) + (predators ? 1 : 0), extra);
  });
}

// agility: false leaves Aerial Agility off even where the level has it. The ploy only works
// against a shooter that moved (or was set up) in the same activation, so an enemy that stands
// still to shoot takes it away.
export function vespidTeam(level: ShootoutLevel, list: VespidList = 'mixed', agility: boolean = true): ShootoutTeam {
  const operatives = vespidLists[list].models.map(([shortId, count]): ShootoutOperative => {
    const op = operative('vespid-stingwings', shortId);
    const free = atLeast(level, 'rules');
    // Camouflaged (Shadestrain): cover saves against it are critical saves
    const camouflaged = free && shortId === 'shadestrain';
    // Aerial Agility (strategy ploy): a 5+ to ignore one normal hit, against a shooter that moved
    const agile = agility && atLeast(level, 'ploys');
    return {
      name: shortId,
      count,
      wounds: op.wounds,
      save: op.save,
      guns: state => vespidGuns(shortId, level, state),
      support: 'oversight-drone',
      // Communion Helm: the Strain Leader spends one Communion point for free in each activation
      freePoints: shortId === 'strain-leader' ? 1 : 0,
      // the drone and the Shadestrain ignore Piercing
      ignoresPiercing: free && (shortId === 'oversight-drone' || shortId === 'shadestrain'),
      defence: (defender, inCover) => {
        if (camouflaged && inCover) {
          defender.autoNorms = 0;
          defender.autoCrits = 1;
        }
        if (agile) defender.abilities.add(Ability.AerialAgility);
      },
    };
  });
  const team: ShootoutTeam = { name: 'Vespid Stingwings', operatives };
  if (atLeast(level, 'rules') && level !== 'max') {
    // Communion: D3 points each turning point, one more while the drone is in the killzone.
    // Without a point a Vespid may only shoot the closest enemy.
    team.points = (rng, alive) => 1 + Math.floor(rng() * 3) + (alive('oversight-drone') ? 1 : 0);
    team.closestOnly = true;
  }
  return team;
}

// ---------------------------------------------------------------------------------------------
// Celestian Insidiants
// ---------------------------------------------------------------------------------------------

export type InsidiantList = 'warriors' | 'cremators';

export const insidiantLists: Record<InsidiantList, { label: string; models: [string, number][] }> = {
  warriors: {
    label: 'Superior and eight Warriors',
    models: [['warrior', 8], ['superior', 1]],
  },
  cremators: {
    label: 'Superior, six Warriors, two Cremators',
    models: [['warrior', 6], ['cremator', 2], ['superior', 1]],
  },
};

// The Superior here takes the relic stakethrower and relic bolt pistol, not the 3" inferno pistol.
// A Warrior carries both of its guns.
const INSIDIANT_GUNS: Record<string, string[]> = {
  'superior': ['Relic bolt pistol', 'Relic condemnor stakethrower'],
  'warrior': ['Bolt pistol', 'Condemnor stakethrower'],
  'cremator': ['Hand flamer (standard)'],
};

export type InsidiantPloy = 'suspect' | 'suffering' | 'wrathful';
export const insidiantPloys: InsidiantPloy[] = ['suspect', 'suffering', 'wrathful'];

export const insidiantPloyNames: Record<InsidiantPloy, string> = {
  suspect: 'Suspect & Eliminate',
  suffering: 'Suffering & Sacrifice',
  wrathful: 'Wrathful Determination',
};

function insidiantGuns(
  shortId: string, level: ShootoutLevel, ploys: InsidiantPloy[], state: ShotState,
): ShootoutGun[]
{
  const op = operative('celestian-insidiants', shortId);
  return INSIDIANT_GUNS[shortId].map(name => {
    const p = weapon(op, name);
    if (!atLeast(level, 'rules')) {
      return toGun(p);
    }
    // Inspirational Pyre is printed on the Cremator's card
    const extra = shortId === 'cremator' ? { kindles: true } : {};
    if (state.inspired) {
      // Inspiration: an INSPIRING operative's weapons have Severe
      applyWeaponRule(p, 'Severe', null);
      // Inspired Strikes (Warrior): +1 Critical Dmg while INSPIRING
      if (shortId === 'warrior') p.critDmg += 1;
      // Holy Example: an INSPIRING Superior uses one firefight ploy on itself for free each
      // turning point: Fervent Hate, Ceaseless against a target without the IMPERIUM keyword
      if (shortId === 'superior') applyWeaponRule(p, 'Ceaseless', null);
    }
    // Fervent Hate on every shot costs a command point each time: only at the top level
    if (level === 'max') applyWeaponRule(p, 'Ceaseless', null);
    // Suspect & Eliminate (strategy ploy): Punishing against a target with a Suspicion token
    if (ploys.includes('suspect') && state.marked) applyWeaponRule(p, 'Punishing', null);
    // Suffering & Sacrifice (strategy ploy): Balanced for a shooter that has lost wounds
    const suffering = ploys.includes('suffering') && state.wounded;
    return toGun(p, suffering ? 1 : 0, extra);
  });
}

// ploys: the strategy ploys in use. Ignored below the ploys level; all three at the top level.
export function insidiantTeam(
  level: ShootoutLevel,
  list: InsidiantList = 'warriors',
  ploys: InsidiantPloy[] = ['suspect', 'suffering'],
): ShootoutTeam
{
  const active = level === 'max' ? insidiantPloys : atLeast(level, 'ploys') ? ploys : [];
  const operatives = insidiantLists[list].models.map(([shortId, count]): ShootoutOperative => {
    const op = operative('celestian-insidiants', shortId);
    return {
      name: shortId,
      count,
      wounds: op.wounds,
      save: op.save,
      guns: state => insidiantGuns(shortId, level, active, state),
      // Wrathful Determination (strategy ploy): reroll one defence dice while on an Engage order
      defence: defender => {
        if (active.includes('wrathful')) defender.reroll = Ability.Balanced;
      },
    };
  });
  const team: ShootoutTeam = { name: 'Celestian Insidiants', operatives };
  if (atLeast(level, 'rules')) {
    team.inspiration = {
      onKillOfWounds: 6, // Inspiration: incapacitating an operative with 6 or more wounds
      mentor: 'superior', // Spiritual Mentor: one friendly operative each turning point
      everyone: level === 'max',
    };
    // Saintly Relics: one D6 (two if INSPIRING), a 6 ignores one attack dice; one dice a turning
    // point and two a battle
    team.relics = {
      mode: SaintlyRelicsNormal, inspiredMode: SaintlyRelicsInspiring, perTurningPoint: 1, perBattle: 2,
    };
  }
  // Suspect & Eliminate marks one operative and every other within 2" of it: taken as two
  if (active.includes('suspect')) team.marks = 2;
  return team;
}
