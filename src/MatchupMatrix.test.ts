import fs from 'fs';
import factionData from 'src/matchup/data/factions.json';
import abilityData from 'src/matchup/data/abilities.json';
import { fieldedTeams } from 'src/matchup/FieldedTeams';
import {
  EffectRegistry,
  FieldedTeam,
  MatchupScorer,
  RawFaction,
  buildFieldedTeam,
  operativeWeapons,
  scenarios,
  skippedEffects,
} from 'src/matchup/Matchup';

// Harness for the team-vs-team matchup table: scores every fielded kill team against every other
// through the Shoot and Fight engines and writes the full result as JSON.
//
// Skipped unless MATCHUP_OUT is set, so it costs nothing in the normal suite. Run with:
//   CI=true MATCHUP_OUT=/tmp/matchup.json npx react-scripts test --watchAll=false \
//     --testPathPattern MatchupMatrix
//
// Shooting is exact. Melee is Monte Carlo with a fixed seed and simulation count, so a re-run
// reproduces the same numbers. The melee half takes several minutes.
const OUT = process.env.MATCHUP_OUT;
const maybeDescribe = OUT ? describe : describe.skip;

const FIGHT_SIMS = 1500;
const FIGHT_SEED = 24601;

maybeDescribe('matchup matrix', () => {
  it('scores every team against every team', () => {
    const factions = factionData.factions as RawFaction[];
    const registry = abilityData as unknown as EffectRegistry;
    const teams: FieldedTeam[] = factions.map(f => buildFieldedTeam(f, fieldedTeams[f.id].models, registry));
    const scorer = new MatchupScorer(FIGHT_SIMS, FIGHT_SEED);

    const shoot: Record<string, { dmgShare: number[][]; kill1: number[][]; kill2: number[][] }> = {};
    for (const scenario of scenarios) {
      const table = { dmgShare: [] as number[][], kill1: [] as number[][], kill2: [] as number[][] };
      for (const attackers of teams) {
        const scores = teams.map(defenders => scorer.shoot(attackers, defenders, scenario));
        table.dmgShare.push(scores.map(s => s.dmgShare));
        table.kill1.push(scores.map(s => s.kill1));
        table.kill2.push(scores.map(s => s.kill2));
      }
      shoot[scenario] = table;
    }

    const melee = { dealtShare: [] as number[][], net: [] as number[][], kill: [] as number[][] };
    for (const attackers of teams) {
      const scores = teams.map(defenders => scorer.fight(attackers, defenders));
      melee.dealtShare.push(scores.map(s => s.dealtShare));
      melee.net.push(scores.map(s => s.net));
      melee.kill.push(scores.map(s => s.kill));
    }

    // what the model left out, so the output never implies more coverage than it has
    const unknownRules = new Map<string, number>();
    for (const faction of factions) {
      for (const op of faction.operatives) {
        for (const w of operativeWeapons(op)) {
          for (const rule of w.unknownRules) {
            unknownRules.set(rule, (unknownRules.get(rule) ?? 0) + 1);
          }
        }
      }
    }

    // 4 decimals is far finer than the model's accuracy and keeps the published file small
    const rounded = (_key: string, value: unknown) =>
      typeof value === 'number' ? Math.round(value * 10000) / 10000 : value;

    fs.writeFileSync(OUT!, JSON.stringify({
      source: factionData.source,
      teams: teams.map(t => ({
        id: t.id,
        name: factions.find(f => f.id === t.id)!.name,
        checked: fieldedTeams[t.id].checked,
        models: t.operatives.reduce((n, o) => n + o.count, 0),
        shooters: t.operatives.reduce((n, o) => n + (o.ranged.length > 0 ? o.count : 0), 0),
      })),
      shoot,
      melee,
      meta: {
        fightSims: FIGHT_SIMS,
        fightSeed: FIGHT_SEED,
        shootCalcs: scorer.shootCalcs,
        fightCalcs: scorer.fightCalcs,
        skippedEffects: Array.from(skippedEffects).sort(),
        unknownRules: Array.from(unknownRules).sort((a, b) => b[1] - a[1]),
      },
    }, rounded));

    expect(teams.length).toBe(factions.length);
  });
});
