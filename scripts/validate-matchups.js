// Checks the matchup table against real tournament results and writes the summary the matchup
// page shows (public/data/matchup-validation.json).
//
// Real results: the public game log behind https://skillteam.org
// (https://raw.githubusercontent.com/matijamandurov/kt-data/refs/heads/main/data.json.gz).
// Download it, then:
//
//   node scripts/validate-matchups.js <data.json.gz>
//
// Only aggregates leave this script: the game log has player names, the output has none.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Same hash as matchupsFingerprint in src/matchup/MatchupAnalysis.ts (MatchupAnalysis.test.ts checks
// the two agree on the committed files). The page draws these figures only when it matches the
// matchups.json it loaded, so figures from an older table are never shown under a newer one.
function matchupsFingerprint(results) {
  const text = JSON.stringify(results);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const MIN_GAMES_PER_PAIRING = 40; // below this a pairing's real win rate is mostly luck
const TOP_EDGES = 30;

const [gamesPath] = process.argv.slice(2);
if (!gamesPath) {
  console.error('usage: node scripts/validate-matchups.js <data.json.gz>');
  process.exit(1);
}

const dataDir = path.join(__dirname, '..', 'public', 'data');
const model = JSON.parse(fs.readFileSync(path.join(dataDir, 'matchups.json'), 'utf8'));
const modelFingerprint = matchupsFingerprint(model);
const roster = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'matchup', 'data', 'factions.json'), 'utf8'));
const real = JSON.parse(zlib.gunzipSync(fs.readFileSync(gamesPath)).toString('utf8'));

// The game log's faction names -> the matchup table's team ids.
const ALIASES = {
  'Brood Brothers': 'brood-brother',
  'Elucidian Starstriders': 'elucidian-starstrider',
  'Fellgor Ravagers': 'fellgor-ravager',
  'Goremongers': 'goremonger',
  'Imperial Navy Breachers': 'imperial-navy-breacher',
  'Inquisitorial Agents': 'inquisitorial-agent',
  'Warp Coven': 'warpcoven',
  'Veteran Guardsmen': 'death-korps', // the team's name before it was renamed
};
const ids = model.teams.map((t) => t.id);
const indexOfId = new Map(ids.map((id, i) => [id, i]));
// A game with no faction name recorded maps to no team, so it is skipped and reported like any other.
const teamIndex = (name) => typeof name === 'string'
  ? indexOfId.get(ALIASES[name] || name.toLowerCase().replace(/ /g, '-'))
  : undefined;

const n = ids.length;
const grid = () => ids.map(() => new Array(n).fill(0));
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

// games[a][b]: games team a played against team b (every game appears once from each side)
const games = grid(), wins = grid(), killDiff = grid();
const tacDiff = grid();
// Not every game records kill or tac-op scores: each average divides by the games that did.
const killGames = grid(), tacGames = grid();
// win rate by how many kill points a player finished ahead or behind, from -MAX_KILL_GAP to +MAX_KILL_GAP
const MAX_KILL_GAP = 4;
const byKillGap = Array.from({ length: 2 * MAX_KILL_GAP + 1 }, () => ({ rows: 0, won: 0 }));
const winsSquared = grid(), killDiffSquared = grid(); // for how much one game's result varies
let firstDate = '9999', lastDate = '0000';
const unmapped = new Map(); // game-log faction name the table has no team for -> games skipped
for (const g of real.games) {
  const a = teamIndex(g.faction), b = teamIndex(g.opponent);
  if (a === undefined || b === undefined) {
    for (const [index, name] of [[a, g.faction], [b, g.opponent]]) {
      if (index === undefined) unmapped.set(name, (unmapped.get(name) || 0) + 1);
    }
    continue;
  }
  if (a === b) continue;
  games[a][b] += 1;
  const won = g.result === 'WIN' ? 1 : g.result === 'DRAW' ? 0.5 : 0;
  wins[a][b] += won;
  winsSquared[a][b] += won * won;
  if (typeof g.kill === 'number' && typeof g.oppKill === 'number') {
    killDiff[a][b] += g.kill - g.oppKill;
    killDiffSquared[a][b] += (g.kill - g.oppKill) ** 2;
    killGames[a][b] += 1;
    const bucket = byKillGap[Math.max(-MAX_KILL_GAP, Math.min(MAX_KILL_GAP, g.kill - g.oppKill)) + MAX_KILL_GAP];
    bucket.rows += 1;
    bucket.won += won;
  }
  if (typeof g.tac === 'number' && typeof g.oppTac === 'number') {
    tacDiff[a][b] += g.tac - g.oppTac;
    tacGames[a][b] += 1;
  }
  if (g.date < firstDate) firstDate = g.date;
  if (g.date > lastDate) lastDate = g.date;
}

// A faction name the table can't place drops its games from every number below, so say which.
if (unmapped.size > 0) {
  console.warn('Skipped games with a faction name that matches no team (a team the table does not have, or a renamed one to add to ALIASES):');
  for (const [name, count] of [...unmapped].sort((x, y) => y[1] - x[1])) console.warn(`  ${name}: ${count}`);
}

const rowTotal = (m, i) => m[i].reduce((sum, v) => sum + v, 0);
const teamGames = ids.map((_, i) => rowTotal(games, i));
// A team with no games would average to NaN and poison every correlation that includes it.
const noGames = ids.filter((_, i) => teamGames[i] === 0 || rowTotal(killGames, i) === 0 || rowTotal(tacGames, i) === 0);
if (noGames.length > 0) {
  console.error(`No real games with results and scores for: ${noGames.join(', ')}. Map their game-log names in ALIASES.`);
  process.exit(1);
}
const teamWinRate = ids.map((_, i) => rowTotal(wins, i) / teamGames[i]);
const teamKillDiff = ids.map((_, i) => rowTotal(killDiff, i) / rowTotal(killGames, i));
const teamTacDiff = ids.map((_, i) => rowTotal(tacDiff, i) / rowTotal(tacGames, i));
// average wounds across the operatives on each team's datacards
const rosterById = new Map(roster.factions.map((f) => [f.id, f]));
const teamWounds = ids.map((id) => mean(rosterById.get(id).operatives.map((o) => o.wounds)));
// average chance this team kills in one fight it starts, across every opponent
const teamMeleeKill = model.melee.kill.map(mean);

// The matchup edge, exactly as the page computes it (src/matchup/MatchupAnalysis.ts decompose).
function edgeOf(table) {
  const attack = table.map(mean);
  const defence = table.map((_, d) => mean(table.map((row) => row[d])));
  const overall = mean(attack);
  return table.map((row, a) => row.map((value, d) => value - attack[a] - defence[d] + overall));
}

// Correlation weighted by how many games back each pairing.
function correlation(xs, ys, weights) {
  const total = weights.reduce((sum, w) => sum + w, 0);
  const mx = xs.reduce((sum, x, i) => sum + x * weights[i], 0) / total;
  const my = ys.reduce((sum, y, i) => sum + y * weights[i], 0) / total;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += weights[i] * (xs[i] - mx) * (ys[i] - my);
    sxx += weights[i] * (xs[i] - mx) ** 2;
    syy += weights[i] * (ys[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

// One entry per pair of teams with enough games. "Residual" is what is left of the real result
// once each team's overall record is taken out: the real-world counterpart of the model's edge.
const pairings = [];
for (let a = 0; a < n; a++) {
  for (let b = a + 1; b < n; b++) {
    const played = games[a][b];
    const killPlayed = killGames[a][b], tacPlayed = tacGames[a][b];
    if (played < MIN_GAMES_PER_PAIRING || killPlayed < 2 || tacPlayed < 1) continue;
    const winRate = wins[a][b] / played;
    const kills = killDiff[a][b] / killPlayed;
    // how far luck alone moves this pairing's average: one game's variance over the games behind it
    const luck = (sumOfSquares, average, count) => (sumOfSquares / count - average ** 2) / (count - 1);
    pairings.push({
      a, b, played, winRate, kills,
      tac: tacDiff[a][b] / tacPlayed,
      winLuck: luck(winsSquared[a][b], winRate, played),
      killLuck: luck(killDiffSquared[a][b], kills, killPlayed),
      winResidual: winRate - (0.5 + (teamWinRate[a] - teamWinRate[b]) / 2),
      killResidual: kills - (teamKillDiff[a] - teamKillDiff[b]) / 2,
    });
  }
}
const weights = pairings.map((p) => p.played);
const bothWays = (table) => pairings.map((p) => table[p.a][p.b] - table[p.b][p.a]);
const column = (key) => pairings.map((p) => p[key]);
const round = (value) => Math.round(value * 1000) / 1000;

const shooting = model.shoot.cards.kill2;
const melee = model.melee.net;
const shootEdge = bothWays(edgeOf(shooting));
const meleeEdge = bothWays(edgeOf(melee));

// --- Whole-team shooting: every shooter fires once, as a share of the enemy team removed. ---
const sizes = model.teams.map((t) => t.models);
const shooters = model.teams.map((t) => t.shooters);
const wholeTeam = model.shoot.cards.dmgShare.map((row, a) => row.map((share, d) => share * shooters[a] / sizes[d]));

// --- Fitted mix: the weights on shooting and melee that best match real results. ---
// Weighted least squares with no constant term: swapping the two teams must flip the prediction.
function fitWeights(rows, targets, rowWeights) {
  const k = rows[0].length;
  const A = Array.from({ length: k }, () => new Array(k).fill(0));
  const b = new Array(k).fill(0);
  rows.forEach((row, i) => {
    for (let p = 0; p < k; p++) {
      b[p] += rowWeights[i] * row[p] * targets[i];
      for (let q = 0; q < k; q++) A[p][q] += rowWeights[i] * row[p] * row[q];
    }
  });
  for (let p = 0; p < k; p++) { // Gauss-Jordan elimination
    const pivot = A[p][p];
    // a fold where one input never varies has no unique fit; stop rather than write NaN correlations
    if (Math.abs(pivot) < 1e-12) throw new Error(`fitWeights: singular system at column ${p} (${rows.length} rows)`);
    for (let q = 0; q < k; q++) A[p][q] /= pivot;
    b[p] /= pivot;
    for (let r = 0; r < k; r++) {
      if (r === p) continue;
      const factor = A[r][p];
      for (let q = 0; q < k; q++) A[r][q] -= factor * A[p][q];
      b[r] -= factor * b[p];
    }
  }
  return b;
}
const predict = (row, fitted) => row.reduce((sum, v, j) => sum + v * fitted[j], 0);
const pick = (list, indexes) => indexes.map((i) => list[i]);

// The fit is scored only on pairings it was not fitted on. `groups` lists which pairings to hold
// out together; a pairing held out more than once gets the average of its predictions.
function heldOutCorrelation(rows, targets, groups) {
  const sum = new Array(rows.length).fill(0), count = new Array(rows.length).fill(0);
  for (const held of groups) {
    if (held.length === 0) continue;
    const heldSet = new Set(held);
    const rest = rows.map((_, i) => i).filter((i) => !heldSet.has(i));
    const fitted = fitWeights(pick(rows, rest), pick(targets, rest), pick(weights, rest));
    for (const i of held) { sum[i] += predict(rows[i], fitted); count[i] += 1; }
  }
  return correlation(sum.map((v, i) => v / count[i]), targets, weights);
}
const FOLDS = 5;
const gameFolds = Array.from({ length: FOLDS }, (_, f) => pairings.map((_, i) => i).filter((i) => (i * 7919) % FOLDS === f));
const teamFolds = ids.map((_, t) => pairings.map((_, i) => i).filter((i) => pairings[i].a === t || pairings[i].b === t));

// The best correlation any model could reach: real results are part luck, and luck can't be predicted.
function ceiling(targets, luckVariances) {
  const total = weights.reduce((sum, w) => sum + w, 0);
  const average = targets.reduce((sum, y, i) => sum + y * weights[i], 0) / total;
  const observed = targets.reduce((sum, y, i) => sum + weights[i] * (y - average) ** 2, 0) / total;
  const luck = luckVariances.reduce((sum, v, i) => sum + weights[i] * v, 0) / total;
  return Math.sqrt(Math.max(0, 1 - luck / observed));
}

const features = pairings.map((_, i) => [bothWays(shooting)[i], bothWays(melee)[i]]);
function fitReport(targets, luckVariances) {
  const [shoot, fight] = fitWeights(features, targets, weights);
  return {
    weights: { shoot: round(shoot), melee: round(fight) },
    heldOutPairings: round(heldOutCorrelation(features, targets, gameFolds)),
    heldOutTeams: round(heldOutCorrelation(features, targets, teamFolds)),
    ceiling: round(ceiling(targets, luckVariances)),
  };
}

// --- How much of the real kill-score difference is the pairing itself? ---
// Give every team one strength number, fitted so strength(a) - strength(b) matches the real
// difference as closely as possible. What the strengths leave over is pairing-specific or luck.
function killSplit() {
  const strength = new Array(n).fill(0);
  for (let pass = 0; pass < 500; pass++) {
    for (let t = 0; t < n; t++) {
      let sum = 0, total = 0;
      for (const p of pairings) {
        if (p.a === t) { sum += p.played * (p.kills + strength[p.b]); total += p.played; }
        else if (p.b === t) { sum += p.played * (strength[p.a] - p.kills); total += p.played; }
      }
      if (total > 0) strength[t] = sum / total;
    }
  }
  const total = weights.reduce((sum, w) => sum + w, 0);
  const weighted = (value) => pairings.reduce((sum, p) => sum + p.played * value(p), 0) / total;
  const all = weighted((p) => p.kills ** 2);
  // the fit used up one number per team, so the leftover is scaled up to stay honest
  const leftOver = weighted((p) => (p.kills - (strength[p.a] - strength[p.b])) ** 2)
    * pairings.length / (pairings.length - (n - 1));
  const luck = weighted((p) => p.killLuck);
  return {
    teams: round(1 - leftOver / all),
    pairing: round((leftOver - luck) / all),
    luck: round(luck / all),
  };
}

const biggest = pairings.map((_, i) => i)
  .sort((x, y) => Math.abs(shootEdge[y]) - Math.abs(shootEdge[x]))
  .slice(0, TOP_EDGES);
const sameDirection = biggest.filter((i) => Math.sign(shootEdge[i]) === Math.sign(pairings[i].winResidual)).length;

const out = {
  // the table's team order; the page checks it against matchups.json before drawing any chart
  teamIds: ids,
  // the table these figures were computed from; the page draws them only when this matches
  modelFingerprint,
  source: { site: 'https://skillteam.org', name: 'Kill Team Stars and Celebrities' },
  games: teamGames.reduce((sum, v) => sum + v, 0) / 2,
  from: firstDate,
  to: lastDate,
  pairings: pairings.length,
  minGamesPerPairing: MIN_GAMES_PER_PAIRING,
  // how well the model's difference between two teams tracks the real difference
  strength: {
    shootVsKills: round(correlation(bothWays(shooting), column('kills'), weights)),
    meleeVsKills: round(correlation(bothWays(melee), column('kills'), weights)),
    shootVsWins: round(correlation(bothWays(shooting), column('winRate'), weights)),
    meleeVsWins: round(correlation(bothWays(melee), column('winRate'), weights)),
    shootVsTac: round(correlation(bothWays(shooting), column('tac'), weights)),
  },
  // win rate by kill-point gap: [gap, win rate, games]; the end rows hold that gap or bigger
  winByKillGap: byKillGap.map((bucket, i) => [
    i - MAX_KILL_GAP, bucket.rows > 0 ? round(bucket.won / bucket.rows) : 0, i === MAX_KILL_GAP ? bucket.rows / 2 : bucket.rows,
  ]),
  // one row per team, in the table's team order: [games, real win rate, real kill-score gap per game,
  // real tac-op gap per game, average wounds on its datacards, model chance to kill in one fight]
  teams: ids.map((_, i) => [
    teamGames[i], round(teamWinRate[i]), round(teamKillDiff[i]), round(teamTacDiff[i]),
    round(teamWounds[i]), round(teamMeleeKill[i]),
  ]),
  // team-level links, weighted by games
  teamLinks: {
    meleeKillVsWins: round(correlation(teamMeleeKill, teamWinRate, teamGames)),
    woundsVsKills: round(correlation(teamWounds, teamKillDiff, teamGames)),
    woundsVsTac: round(correlation(teamWounds, teamTacDiff, teamGames)),
  },
  // how well the model's matchup edge tracks the real matchup-specific part
  edge: {
    shootVsKills: round(correlation(shootEdge, column('killResidual'), weights)),
    meleeVsKills: round(correlation(meleeEdge, column('killResidual'), weights)),
    shootVsWins: round(correlation(shootEdge, column('winResidual'), weights)),
    meleeVsWins: round(correlation(meleeEdge, column('winResidual'), weights)),
  },
  // every shooter fires once, as a share of the enemy team: a whole-team version of the shooting number
  wholeTeam: {
    shootVsKills: round(correlation(bothWays(wholeTeam), column('kills'), weights)),
    shootVsWins: round(correlation(bothWays(wholeTeam), column('winRate'), weights)),
  },
  // shooting and melee mixed with the weights that best match real results, scored on pairings
  // (heldOutPairings) and on whole teams (heldOutTeams) left out of the fit
  fit: {
    kills: fitReport(column('kills'), column('killLuck')),
    wins: fitReport(pairings.map((p) => p.winRate - 0.5), column('winLuck')),
  },
  // share of the real kill-score differences that comes from overall team strength, from the
  // pairing itself, and from luck
  killSplit: killSplit(),
  // one row per pairing, for the charts: [team a, team b, games, model shooting difference,
  // real kill-score difference, model shooting edge, real pairing-specific kill-score difference,
  // real tac-op difference]
  points: pairings.map((p, i) => [
    p.a, p.b, p.played, round(bothWays(shooting)[i]), round(p.kills), round(shootEdge[i]), round(p.killResidual), round(p.tac),
  ]),
  biggestEdges: { checked: biggest.length, sameDirection },
  // spread of real matchup-specific win rate, next to what luck alone produces at these game counts
  realEdgeSpread: round(Math.sqrt(mean(pairings.map((p) => p.winResidual ** 2)))),
  luckSpread: round(Math.sqrt(mean(pairings.map((p) => 0.25 / p.played)))),
};

fs.writeFileSync(path.join(dataDir, 'matchup-validation.json'), JSON.stringify(out) + '\n');
console.log(JSON.stringify({ ...out, points: `${out.points.length} rows`, teams: `${out.teams.length} rows` }, null, 2));
