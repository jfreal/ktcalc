// Reads the published matchup table (public/data/matchups.json, written by the harness in
// src/MatchupMatrix.test.ts) and splits each number into the part explained by how good the
// attacker is, the part explained by how tough the target is, and what is left: the matchup edge.

export type MatchupTeam = {
  id: string;
  name: string;
  checked: boolean; // false = the fielded team list is a draft nobody has confirmed
  models: number;
  shooters: number;
};

export type ShootTables = { dmgShare: number[][]; kill1: number[][]; kill2: number[][] };
export type MeleeTables = { dealtShare: number[][]; net: number[][]; kill: number[][] };

export type MatchupResults = {
  source: { repo: string; commit: string; correctedAgainst?: string; correctedOn?: string };
  teams: MatchupTeam[];
  shoot: Record<'bare' | 'cards' | 'ploys', ShootTables>;
  melee: MeleeTables;
  meta: {
    fightSims: number;
    skippedEffects: string[];
    unknownRules: [string, number][];
  };
};

// The table checked against real tournament games (public/data/matchup-validation.json, written by
// scripts/validate-matchups.js). Every number under strength and edge is a correlation: 0 means no
// link with the real results, 1 a perfect one.
export type MatchupValidation = {
  teamIds?: string[]; // the team order every index below refers to
  modelFingerprint?: string; // matchupsFingerprint() of the matchups.json these figures were computed from
  source: { site: string; name: string };
  games: number;
  from: string;
  to: string;
  pairings: number;
  minGamesPerPairing: number;
  strength: {
    shootVsKills: number; meleeVsKills: number; shootVsWins: number; meleeVsWins: number; shootVsTac: number;
  };
  // [kill-point gap, win rate, games]; the first and last rows hold that gap or bigger
  winByKillGap: [number, number, number][];
  // one row per team, in team order: [games, real win rate, real kill-score gap per game, real tac-op
  // gap per game, average wounds on its datacards, model chance to kill in one fight]
  teams: [number, number, number, number, number, number][];
  teamLinks: { meleeKillVsWins: number; woundsVsKills: number; woundsVsTac: number };
  edge: { shootVsKills: number; meleeVsKills: number; shootVsWins: number; meleeVsWins: number };
  // every shooter fires once, as a share of the enemy team removed
  wholeTeam: { shootVsKills: number; shootVsWins: number };
  // shooting and melee mixed with the weights that best match real results
  fit: { kills: MatchupFit; wins: MatchupFit };
  // shares of the real kill-score differences: overall team strength, the pairing itself, luck
  killSplit: { teams: number; pairing: number; luck: number };
  // one row per pairing: [team a, team b, games, model shooting difference, real kill-score
  // difference, model shooting edge, real pairing-specific kill-score difference, real tac-op difference]
  points: [number, number, number, number, number, number, number, number][];
  biggestEdges: { checked: number; sameDirection: number };
  realEdgeSpread: number;
  luckSpread: number;
};

export type MatchupFit = {
  weights: { shoot: number; melee: number };
  heldOutPairings: number; // correlation on pairings left out of the fit
  heldOutTeams: number; // correlation on teams left out of the fit: the harder, fairer test
  ceiling: number; // the best any model could reach, because real results are part luck
};

export type Decomposition = {
  mean: number;
  attack: number[]; // each team's average as the attacker, against every team
  defence: number[]; // the average every team scores against this team
  // edge[a][d]: how far the real number sits above what the two averages predict.
  // Positive means team a does better against team d than its general strength explains.
  edge: number[][];
  // share of the table's variation explained by each part (they add up to 1)
  share: { attack: number; defence: number; edge: number };
};

const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

// table[a][d] is team a's score when attacking team d.
export function decompose(table: number[][]): Decomposition {
  const n = table.length;
  const attack = table.map(average);
  const defence = table.map((_, d) => average(table.map(row => row[d])));
  const mean = average(attack);

  let total = 0, fromAttack = 0, fromDefence = 0, fromEdge = 0;
  const edge = table.map((row, a) => row.map((value, d) => {
    const e = value - attack[a] - defence[d] + mean;
    total += (value - mean) ** 2;
    fromAttack += (attack[a] - mean) ** 2;
    fromDefence += (defence[d] - mean) ** 2;
    fromEdge += e * e;
    return e;
  }));

  const share = total > 0
    ? { attack: fromAttack / total, defence: fromDefence / total, edge: fromEdge / total }
    : { attack: 0, defence: 0, edge: 0 };
  return { mean, attack, defence, edge, share: n > 0 ? share : { attack: 0, defence: 0, edge: 0 } };
}

// "ANGELS OF DEATH" -> "Angels of Death"; words with digits ("XV26") stay as printed.
export function teamDisplayName(name: string): string {
  const small = new Set(['OF', 'THE']);
  return name.replace(/[^\s-]+/g, (word, offset: number) => {
    if (/\d/.test(word)) return word;
    if (offset > 0 && small.has(word)) return word.toLowerCase();
    return word.charAt(0) + word.slice(1).toLowerCase();
  });
}

export type MetricId = 'shootDmg' | 'shootKill1' | 'shootKill2' | 'meleeNet' | 'meleeKill';
export type ScenarioId = 'bare' | 'cards' | 'ploys';

export const metrics: { id: MetricId; label: string; shooting: boolean; help: string }[] = [
  { id: 'shootDmg', label: 'Shooting: wounds removed per shot', shooting: true,
    help: 'Average share of the target’s wounds one shot removes.' },
  { id: 'shootKill1', label: 'Shooting: kill in one shot', shooting: true,
    help: 'Chance a single shot takes the target from full wounds to zero.' },
  { id: 'shootKill2', label: 'Shooting: kill in two shots', shooting: true,
    help: 'Chance two shots at the same target kill it.' },
  { id: 'meleeNet', label: 'Melee: net trade', shooting: false,
    help: 'Share of the enemy’s wounds removed minus the share of your own lost, in one fight you start.' },
  { id: 'meleeKill', label: 'Melee: kill in one fight', shooting: false,
    help: 'Chance the enemy is dead after one fight you start.' },
];

export const scenarioLabels: Record<ScenarioId, string> = {
  bare: 'Weapon stats and rules only',
  cards: 'Plus operative abilities',
  ploys: 'Plus one team ability each side',
};

export function tableFor(results: MatchupResults, metric: MetricId, scenario: ScenarioId): number[][] {
  switch (metric) {
    case 'shootDmg': return results.shoot[scenario].dmgShare;
    case 'shootKill1': return results.shoot[scenario].kill1;
    case 'shootKill2': return results.shoot[scenario].kill2;
    case 'meleeNet': return results.melee.net;
    case 'meleeKill': return results.melee.kill;
  }
}

// FNV-1a (32-bit) over the table as JSON.stringify writes it once parsed. scripts/validate-matchups.js
// stamps its output with the same hash (the two copies are held together by MatchupAnalysis.test.ts),
// so the page can tell whether the real-games figures were computed from the scores it is showing.
export function matchupsFingerprint(results: unknown): string {
  const text = JSON.stringify(results);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

// The validation file and the table are regenerated separately (the table takes about 21 minutes).
// Its charts index teams by position and its figures come from the table's scores, so they are only
// drawn when the validation file was computed from this exact table: same scores (the fingerprint),
// and so the same teams in the same order; otherwise a chart would show figures from an older model
// or put the wrong names on its dots.
export function validationMatchesTeams(validation: MatchupValidation, teamIds: string[], fingerprint: string): boolean {
  const ids = validation.teamIds;
  return validation.modelFingerprint === fingerprint
    && !!ids && ids.length === teamIds.length && ids.every((id, i) => id === teamIds[i])
    && validation.teams.length === teamIds.length;
}
