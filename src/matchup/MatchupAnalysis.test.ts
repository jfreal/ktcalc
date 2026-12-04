import { MatchupValidation, decompose, teamDisplayName, validationMatchesTeams } from 'src/matchup/MatchupAnalysis';

describe('decompose', () => {
  it('finds no matchup edge when every score is just attacker strength plus target toughness', () => {
    const attack = [0.1, 0.3, 0.5];
    const softness = [0.0, 0.1, 0.2];
    const table = attack.map(a => softness.map(s => a + s));
    const d = decompose(table);
    d.edge.forEach(row => row.forEach(e => expect(e).toBeCloseTo(0, 12)));
    expect(d.share.edge).toBeCloseTo(0, 12);
    expect(d.share.attack + d.share.defence).toBeCloseTo(1, 12);
  });

  it('puts a pure rock-paper-scissors table entirely in the matchup edge', () => {
    const table = [
      [0.5, 0.8, 0.2],
      [0.2, 0.5, 0.8],
      [0.8, 0.2, 0.5],
    ];
    const d = decompose(table);
    expect(d.share.edge).toBeCloseTo(1, 12);
    expect(d.edge[0][1]).toBeCloseTo(0.3, 12);
    expect(d.edge[0][2]).toBeCloseTo(-0.3, 12);
  });

  it('reports the average each team scores and the average scored against it', () => {
    const d = decompose([[0.2, 0.4], [0.6, 0.8]]);
    expect(d.attack).toEqual([expect.closeTo(0.3, 12), expect.closeTo(0.7, 12)]);
    expect(d.defence).toEqual([expect.closeTo(0.4, 12), expect.closeTo(0.6, 12)]);
    expect(d.mean).toBeCloseTo(0.5, 12);
  });
});

describe('teamDisplayName', () => {
  it('title-cases shouted names but leaves designations alone', () => {
    expect(teamDisplayName('ANGELS OF DEATH')).toBe('Angels of Death');
    expect(teamDisplayName('HAND OF THE ARCHON')).toBe('Hand of the Archon');
    expect(teamDisplayName('VOID-DANCER TROUPE')).toBe('Void-Dancer Troupe');
    expect(teamDisplayName('XV26 STEALTH BATTLESUITS')).toBe('XV26 Stealth Battlesuits');
  });
});

describe('validationMatchesTeams', () => {
  const row: [number, number, number, number, number, number] = [10, 0.5, 0, 0, 10, 0.2];
  const validation = (teamIds?: string[]) =>
    ({ teamIds, teams: (teamIds ?? ['a', 'b']).map(() => row) } as unknown as MatchupValidation);

  it('accepts a validation file written for the same teams in the same order', () => {
    expect(validationMatchesTeams(validation(['a', 'b']), ['a', 'b'])).toBe(true);
  });

  it('rejects one written for other teams, another order, or with no team list', () => {
    expect(validationMatchesTeams(validation(['a', 'b']), ['b', 'a'])).toBe(false);
    expect(validationMatchesTeams(validation(['a', 'b']), ['a', 'b', 'c'])).toBe(false);
    expect(validationMatchesTeams(validation(undefined), ['a', 'b'])).toBe(false);
  });
});
