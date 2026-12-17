// The switches of the Vespid Stingwings against Celestian Insidiants shootout: which lists, which
// rules, and how often the sometimes-rules apply. Plain data and presets only, so a page can show
// the controls without loading the simulation; VespidVsInsidiants.ts turns them into teams.
//
// The published levels are presets of these switches; each level adds to the one before:
//   guns  - the weapons as printed, nothing else
//   rules - every rule that costs no command points and needs no positioning (the Vespids are
//           taken to move or fly before each shot, which Neutron Charge and Airborne Predators need)
//   drone - the Oversight Drone's Aerial Guidance on every Vespid shot (each shooter within 6" of
//           the drone, each target in the drone's sight)
//   ploys - the ploys about two command points a turning point pay for
//   max   - every buff on every shot, whatever it would cost

export type ShootoutLevel = 'guns' | 'rules' | 'drone' | 'ploys' | 'max';
export const shootoutLevels: ShootoutLevel[] = ['guns', 'rules', 'drone', 'ploys', 'max'];

const atLeast = (level: ShootoutLevel, wanted: ShootoutLevel) =>
  shootoutLevels.indexOf(level) >= shootoutLevels.indexOf(wanted);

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

export type VespidOptions = {
  list: VespidList;
  // Neutron Charge: Piercing 1 on a neutron weapon once its bearer has moved or flown
  neutronCharge: boolean;
  // Communion. points: D3 a turning point, one more while the drone is alive; without a point a
  // Vespid may only shoot the closest enemy, and a second point rerolls one attack dice.
  // free: the points never run out, so any target and the reroll on every shot.
  communion: 'off' | 'points' | 'free';
  // Warrior Instincts: Accurate 1 for a Warrior on a shot that spends no Communion point, neither
  // on the reroll nor on picking a target other than the closest enemy
  warriorInstincts: boolean;
  // Camouflaged: shots at the Shadestrain lose Piercing and its cover saves are critical saves.
  // The Oversight Drone ignores Piercing too.
  camouflage: boolean;
  // Aerial Guidance: the share of Vespid shots the living drone gives Lethal 5+ and Saturate
  // (the shooter within 6" of the drone, the target in the drone's sight)
  droneShare: number;
  // Airborne Predators (strategy ploy): Balanced in an activation in which the bearer moved
  airbornePredators: boolean;
  // Aerial Agility (strategy ploy): the share of enemy shots it works against. It needs the
  // shooter to have moved, or been set up, in the same activation.
  agilityShare: number;
};

// agility: false leaves Aerial Agility off even where the level has it, for an enemy that stands
// still to shoot.
export function vespidOptions(level: ShootoutLevel, list: VespidList = 'mixed', agility: boolean = true): VespidOptions {
  const rules = atLeast(level, 'rules');
  return {
    list,
    neutronCharge: rules,
    communion: !rules ? 'off' : level === 'max' ? 'free' : 'points',
    warriorInstincts: rules,
    camouflage: rules,
    droneShare: atLeast(level, 'drone') ? 1 : 0,
    airbornePredators: atLeast(level, 'ploys'),
    agilityShare: agility && atLeast(level, 'ploys') ? 1 : 0,
  };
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

export type InsidiantPloy = 'suspect' | 'suffering' | 'wrathful';
export const insidiantPloys: InsidiantPloy[] = ['suspect', 'suffering', 'wrathful'];

export const insidiantPloyNames: Record<InsidiantPloy, string> = {
  suspect: 'Suspect & Eliminate',
  suffering: 'Suffering & Sacrifice',
  wrathful: 'Wrathful Determination',
};

export type InsidiantOptions = {
  list: InsidiantList;
  // Inspiration: a kill makes the killer INSPIRING; Spiritual Mentor (the Superior) and
  // Inspirational Pyre (a Cremator that wounds without killing) each make one more so a turning point
  inspiration: boolean;
  // the share of the team that is INSPIRING from the first shot
  inspiredAtStart: number;
  // Holy Example: an INSPIRING Superior uses Fervent Hate on itself for free
  holyExample: boolean;
  // Saintly Relics: a 6 ignores one attack dice, on one D6, or two for an INSPIRING target;
  // one dice a turning point, two a battle
  relics: boolean;
  // Suspect & Eliminate (strategy ploy): Punishing against a target with a Suspicion token
  suspect: boolean;
  // Suffering & Sacrifice (strategy ploy): Balanced for a shooter that has lost wounds
  suffering: boolean;
  // Wrathful Determination (strategy ploy): reroll one defence dice while on an Engage order
  wrathful: boolean;
  // Fervent Hate (firefight ploy, a command point each time): the share of shots with Ceaseless
  ferventHateShare: number;
};

// ploys: the strategy ploys in use. Ignored below the ploys level; all three at the top level.
export function insidiantOptions(
  level: ShootoutLevel,
  list: InsidiantList = 'warriors',
  ploys: InsidiantPloy[] = ['suspect', 'suffering'],
): InsidiantOptions
{
  const rules = atLeast(level, 'rules');
  const active = level === 'max' ? insidiantPloys : atLeast(level, 'ploys') ? ploys : [];
  return {
    list,
    inspiration: rules,
    inspiredAtStart: level === 'max' ? 1 : 0,
    holyExample: rules,
    relics: rules,
    suspect: active.includes('suspect'),
    suffering: active.includes('suffering'),
    wrathful: active.includes('wrathful'),
    ferventHateShare: level === 'max' ? 1 : 0,
  };
}

// ---------------------------------------------------------------------------------------------
// One whole shootout
// ---------------------------------------------------------------------------------------------

export type ShootoutSetup = {
  vespids: VespidOptions;
  insidiants: InsidiantOptions;
  cover: number; // share of shots at a target in cover (0..1)
  obscured: number; // share of shots at an obscured target (0..1)
};

// The published level, with the list that does best for each side and, at the ploys level, the
// pair of strategy ploys that does best for the Insidiants.
export function presetSetup(level: ShootoutLevel): ShootoutSetup {
  return {
    vespids: vespidOptions(level, 'mixed'),
    insidiants: insidiantOptions(level, 'cremators', ['suffering', 'wrathful']),
    cover: 0.5,
    obscured: 0,
  };
}
