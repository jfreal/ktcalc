// Reads the published shootout results (public/data/shootout-vespid-insidiants.json, written by
// the harness in src/ShootoutVespidInsidiants.test.ts). Types and small helpers only: the page
// must not pull the simulation or the faction data into the bundle.

export type ShootoutSideResult = {
  kills: number[]; // enemy operatives killed by the end of each turning point
  killShare: number[]; // as a share of the enemy team
  woundShare: number[]; // share of the enemy team's wounds removed
  ahead: number; // chance it ends having killed a larger share of the enemy team
  silenced: number; // chance it ends with every enemy shooter dead
};

// a is always the Vespid Stingwings, b the Celestian Insidiants
export type ShootoutOutcome = {
  a: ShootoutSideResult;
  b: ShootoutSideResult;
  level: number; // chance both ended on the same kill share
};

export type ShootoutRun = ShootoutOutcome & {
  vespids: string; // list id
  insidiants: string;
  ploys: string[]; // the Insidiant strategy ploys used, where the level limits them
};

export type ShootoutShot = {
  team: 'vespids' | 'insidiants';
  shooter: string;
  gun: string;
  state: string;
  target: string;
  damage: number; // average damage to a full-health target
  kill: number; // chance to kill it outright
};

export type ShootoutLevelId = 'guns' | 'rules' | 'drone' | 'ploys' | 'max';

export type ShootoutLevelResult = {
  id: ShootoutLevelId;
  runs: ShootoutRun[]; // every Vespid list against every Insidiant list
  standStill: ShootoutRun[]; // the same with Aerial Agility off; empty where the level does not have it
  random: ShootoutOutcome; // the first run with nobody choosing targets
  shots: ShootoutShot[];
};

export type ShootoutList = { id: string; label: string; models: [string, number][] };

export type ShootoutData = {
  sims: number;
  seed: number;
  turningPoints: number;
  coverChance: number;
  vespidLists: ShootoutList[];
  insidiantLists: ShootoutList[];
  ployNames: Record<string, string>;
  levels: ShootoutLevelResult[];
};

export type ShootoutLevelText = {
  id: ShootoutLevelId;
  title: string;
  adds: string; // one line: what this level adds to the one before
  vespids: string[];
  insidiants: string[];
};

// What each level switches on, in the words of the team rules. Each level keeps everything from
// the levels before it.
export const shootoutLevelText: ShootoutLevelText[] = [
  {
    id: 'guns',
    title: 'Guns only',
    adds: 'Weapons as printed, with their own weapon rules. No team rules and no abilities.',
    vespids: ['Neutron Fragment, which is printed on the rail rifle: a target that is hit and lives takes D3 damage each time it activates.'],
    insidiants: ['Nothing beyond the weapons.'],
  },
  {
    id: 'rules',
    title: 'Team rules',
    adds: 'Every rule that costs no command points and needs no positioning, beyond the Vespids moving or flying before they shoot.',
    vespids: [
      'Neutron Charge: Piercing 1 on neutron weapons. It needs the bearer to have moved or flown first, and every Vespid is taken to have done so.',
      'Communion: D3 points each turning point, one more while the Oversight Drone is alive. Without a point a Vespid may only shoot the closest enemy. A second point rerolls one attack dice.',
      'Communion Helm: the Strain Leader spends one point for free in each activation.',
      'Warrior Instincts: Accurate 1 for a Warrior on a shot that spends no point: no reroll, and at the closest enemy.',
      'Camouflaged: shots at the Shadestrain lose Piercing, and its cover saves are critical saves. The drone ignores Piercing too.',
    ],
    insidiants: [
      'Inspiration: an operative that kills a Vespid becomes INSPIRING for the rest of the battle. Its weapons have Severe.',
      'Inspired Strikes: +1 Critical Dmg for an INSPIRING Warrior.',
      'Spiritual Mentor: when the Superior activates, it makes one more operative INSPIRING before it shoots. A Superior killed first inspires nobody.',
      'Inspirational Pyre: a Cremator that wounds without killing makes one more operative INSPIRING, once a turning point.',
      'Holy Example: an INSPIRING Superior shoots with Ceaseless (Fervent Hate, free for itself).',
      'Saintly Relics: a 6 ignores one attack dice, rolled on one D6, or two for an INSPIRING target. One dice a turning point, two a battle.',
    ],
  },
  {
    id: 'drone',
    title: 'Plus Aerial Guidance',
    adds: 'The Oversight Drone’s buff on every Vespid shot: each shooter within 6" of the drone, each target in its sight.',
    vespids: ['Aerial Guidance: Lethal 5+ and Saturate on every ranged weapon, while the drone is alive.'],
    insidiants: ['Nothing new. They can end the buff by killing the drone.'],
  },
  {
    id: 'ploys',
    title: 'Plus ploys',
    adds: 'The strategy ploys that about two command points a turning point pay for.',
    vespids: [
      'Airborne Predators: Balanced. It needs the bearer to have moved in the same activation, and every Vespid is taken to have done so. (The Strain Leader’s Commune rule makes one strategy ploy free.)',
      'Aerial Agility: a 5+ ignores one normal hit in each Shoot action. It only works against a shooter that moved in the same activation.',
    ],
    insidiants: [
      'The two of these three that serve them best: Suspect & Eliminate (Punishing against two marked Vespids), Suffering & Sacrifice (Balanced for a shooter that has lost wounds), Wrathful Determination (reroll one defence dice).',
    ],
  },
  {
    id: 'max',
    title: 'Everything, every shot',
    adds: 'A ceiling, not a real game: every buff on every shot, whatever it would cost.',
    vespids: ['Communion points never run out: free choice of target and a reroll on every shot. A Warrior shooting its closest enemy takes Warrior Instincts where that is better.'],
    insidiants: [
      'Every operative INSPIRING from the first shot.',
      'All three strategy ploys at once.',
      'Fervent Hate (Ceaseless) on every shot.',
    ],
  },
];

// Vespids' lead: chance they end ahead minus the chance the Insidiants do.
export const vespidLead = (run: ShootoutOutcome) => run.a.ahead - run.b.ahead;

// The run where each side fields the list that does best for it on average at this level.
export function headlineRun(level: ShootoutLevelResult): ShootoutRun {
  const averageLead = (runs: ShootoutRun[]) => runs.reduce((sum, r) => sum + vespidLead(r), 0) / runs.length;
  const best = (key: 'vespids' | 'insidiants', sign: number): string => {
    const ids = Array.from(new Set(level.runs.map(r => r[key])));
    let choice = ids[0], choiceLead = -Infinity;
    for (const id of ids) {
      const lead = sign * averageLead(level.runs.filter(r => r[key] === id));
      if (lead > choiceLead) {
        choice = id;
        choiceLead = lead;
      }
    }
    return choice;
  };
  const vespids = best('vespids', 1), insidiants = best('insidiants', -1);
  return level.runs.find(r => r.vespids === vespids && r.insidiants === insidiants) ?? level.runs[0];
}

// "strain-leader" -> "Strain Leader"
export function operativeLabel(id: string): string {
  return id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}
