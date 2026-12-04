import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import MatchupPage, { edgeColor, trend } from 'src/components/MatchupPage';
import { MatchupResults, MatchupValidation, matchupsFingerprint } from 'src/matchup/MatchupAnalysis';

// Three teams in a rock-paper-scissors loop, so every pairing has a clear edge.
const rps = [
  [0.5, 0.8, 0.2],
  [0.2, 0.5, 0.8],
  [0.8, 0.2, 0.5],
];
const flat = [
  [0.5, 0.5, 0.5],
  [0.5, 0.5, 0.5],
  [0.5, 0.5, 0.5],
];
const shootTables = { dmgShare: flat, kill1: flat, kill2: rps };

function fixture(checked: boolean): MatchupResults {
  return {
    source: { repo: 'https://example.test/repo', commit: 'abc' },
    teams: [
      { id: 'rock', name: 'ROCK SQUAD', checked, models: 6, shooters: 6 },
      { id: 'paper', name: 'PAPER OF THE WIND', checked, models: 10, shooters: 9 },
      { id: 'scissors', name: 'XV26 SCISSORS', checked, models: 8, shooters: 8 },
    ],
    shoot: { bare: shootTables, cards: shootTables, ploys: shootTables },
    melee: { dealtShare: flat, net: flat, kill: flat },
    meta: { fightSims: 1500, skippedEffects: ['x (y)'], unknownRules: [['Poison*', 12]] },
  };
}

function renderPage() {
  return render(<MemoryRouter><MatchupPage /></MemoryRouter>);
}

describe('MatchupPage', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  const validation: MatchupValidation = {
    source: { site: 'https://example.test/results', name: 'Real Results Site' },
    teamIds: ['rock', 'paper', 'scissors'],
    games: 64024, from: '2024-11-23', to: '2026-11-30', pairings: 525, minGamesPerPairing: 40,
    strength: { shootVsKills: 0.43, meleeVsKills: 0.28, shootVsWins: 0.04, meleeVsWins: 0.19, shootVsTac: -0.35 },
    winByKillGap: [[-1, 0.2, 500], [0, 0.5, 300], [1, 0.8, 500]],
    teams: [[900, 0.55, 0.4, -0.3, 13, 0.3], [700, 0.45, -0.2, 0.1, 8, 0.1], [500, 0.5, 0.1, 0.2, 10, 0.2]],
    teamLinks: { meleeKillVsWins: 0.39, woundsVsKills: 0.44, woundsVsTac: -0.35 },
    edge: { shootVsKills: 0.07, meleeVsKills: 0.19, shootVsWins: 0.02, meleeVsWins: 0.12 },
    wholeTeam: { shootVsKills: -0.1, shootVsWins: -0.15 },
    fit: {
      kills: { weights: { shoot: 0.785, melee: -0.093 }, heldOutPairings: 0.47, heldOutTeams: 0.43, ceiling: 0.92 },
      wins: { weights: { shoot: -0.046, melee: 0.036 }, heldOutPairings: 0.24, heldOutTeams: 0.21, ceiling: 0.8 },
    },
    killSplit: { teams: 0.682, pairing: 0.166, luck: 0.152 },
    points: [
      [0, 1, 120, 0.3, 0.9, 0.1, -0.2, -0.6], [0, 2, 80, -0.2, -0.5, -0.05, 0.3, 0.4], [1, 2, 60, 0.1, 0.2, 0.02, 0.1, 0],
    ],
    biggestEdges: { checked: 30, sameDirection: 16 },
    realEdgeSpread: 0.075, luckSpread: 0.058,
  };

  // The page loads two files; the real-results check is optional. Unless told otherwise, the check
  // is stamped as computed from the table being served.
  function mockData(
    results: MatchupResults,
    withValidation = false,
    served: MatchupValidation = { ...validation, modelFingerprint: matchupsFingerprint(results) },
  ) {
    global.fetch = jest.fn((url: string) => Promise.resolve(
      url.includes('matchup-validation')
        ? { ok: withValidation, status: withValidation ? 200 : 404, json: () => Promise.resolve(served) }
        : { ok: true, status: 200, json: () => Promise.resolve(results) },
    )) as unknown as typeof fetch;
  }

  it('lists the selected team’s matchups with the best one first', async () => {
    mockData(fixture(true));
    renderPage();

    const attacking = await screen.findByRole('table', { name: 'Rock Squad attacking' });
    const rows = within(attacking).getAllByRole('row').slice(1);
    // rock beats paper (0.8) and loses to scissors (0.2) in this fixture
    expect(rows[0].textContent).toContain('Paper of the Wind');
    expect(rows[0].textContent).toContain('80.0%');
    expect(rows[0].textContent).toContain('+30.0');
    expect(rows[1].textContent).toContain('XV26 Scissors');
    expect(rows[1].textContent).toContain('−30.0');
  });

  it('puts the attacker the team handles best first when defending', async () => {
    mockData(fixture(true));
    renderPage();

    const defending = await screen.findByRole('table', { name: 'Rock Squad defending' });
    const rows = within(defending).getAllByRole('row').slice(1);
    // paper attacking rock scores 0.2, scissors attacking rock scores 0.8
    expect(rows[0].textContent).toContain('Paper of the Wind');
    expect(rows[0].textContent).toContain('20.0%');
  });

  it('names the defending table\'s edge as the attacker\'s, since its color is from the picked team\'s side', async () => {
    mockData(fixture(true));
    renderPage();

    const defending = await screen.findByRole('table', { name: 'Rock Squad defending' });
    expect(within(defending).getByRole('columnheader', { name: 'Attacker’s edge' })).toBeTruthy();
    const attacking = screen.getByRole('table', { name: 'Rock Squad attacking' });
    expect(within(attacking).getByRole('columnheader', { name: 'Edge' })).toBeTruthy();
  });

  it('opens an attacking team from its row in the full grid, which a keyboard can reach', async () => {
    mockData(fixture(true));
    const { container } = renderPage();

    await screen.findByRole('table', { name: 'Rock Squad attacking' });
    const grid = container.querySelector('.Matchup-grid') as HTMLElement;
    const rowHeads = within(grid).getAllByRole('rowheader');
    fireEvent.click(within(rowHeads[2]).getByRole('button', { name: 'XV26 Scissors' }));
    expect(screen.getByRole('table', { name: 'XV26 Scissors attacking' })).toBeTruthy();
  });

  it('switches team from the picker', async () => {
    mockData(fixture(true));
    renderPage();

    fireEvent.change(await screen.findByLabelText('Team'), { target: { value: '2' } });
    expect(screen.getByRole('table', { name: 'XV26 Scissors attacking' })).toBeTruthy();
  });

  it('warns that the numbers are drafts while team lists are unconfirmed', async () => {
    mockData(fixture(false));
    renderPage();
    expect(await screen.findByText(/Draft numbers/)).toBeTruthy();
    expect(screen.getByText(/3 of 3 teams/)).toBeTruthy();
  });

  it('drops the draft warning once every team list is confirmed', async () => {
    mockData(fixture(true));
    renderPage();
    await screen.findByRole('table', { name: 'Rock Squad attacking' });
    expect(screen.queryByText(/Draft numbers/)).toBeNull();
  });

  it('disables the abilities choice for melee, which ignores it', async () => {
    mockData(fixture(true));
    renderPage();

    const abilities = await screen.findByLabelText('Abilities') as HTMLSelectElement;
    expect(abilities.disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Measure'), { target: { value: 'meleeNet' } });
    expect(abilities.disabled).toBe(true);
  });

  it('shows how the table compares with real games, and says it does not predict wins', async () => {
    mockData(fixture(true), true);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Checked against real games' })).toBeTruthy();
    const main = screen.getByRole('main').textContent!;
    expect(main).toContain('It does not predict who wins');
    expect(main).toContain('64,024 tournament games');
    const row = screen.getByText('Shooting, team against team').closest('tr')!;
    expect(row.textContent).toContain('0.43');
    expect(row.textContent).toContain('0.04');
    expect(screen.getByRole('link', { name: /Real Results Site/ }).getAttribute('href'))
      .toBe('https://example.test/results');
  });

  it('limits the fitted-mix sentence to kill scores, and says how it does on wins', async () => {
    mockData(fixture(true), true);
    renderPage();
    await screen.findByRole('heading', { name: 'Checked against real games' });
    const main = screen.getByRole('main').textContent!.replace(/\s+/g, ' ');
    // fixture: mix 0.43 vs shooting 0.43 for kills; mix 0.21 vs best single 0.19 for wins
    expect(main).toContain('does no better than the plain shooting number for kill scores (0.43 against 0.43)');
    expect(main).toContain('For wins it does a little better than shooting or melee alone (0.21)');
  });

  it('shows the whole-team score, the fitted mix scored on left-out teams, and the limit', async () => {
    mockData(fixture(true), true);
    renderPage();

    const wholeTeam = (await screen.findByText('Whole-team shooting: every shooter fires once')).closest('tr')!;
    expect(wholeTeam.textContent).toContain('−0.10');
    expect(wholeTeam.textContent).toContain('−0.15');
    // the left-out-teams score, not the easier left-out-pairings one
    const fitted = screen.getByText('Shooting and melee, mixed to fit real games').closest('tr')!;
    expect(fitted.textContent).toContain('0.43');
    expect(fitted.textContent).toContain('0.21');
    expect(fitted.textContent).not.toContain('0.47');
    const limit = screen.getByText('Best any model could score').closest('tr')!;
    expect(limit.textContent).toContain('0.92');
    expect(limit.textContent).toContain('0.80');
  });

  it('splits real kill gaps into strength, pairing and luck, with one dot per pairing', async () => {
    mockData(fixture(true), true);
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Does the pairing matter in real games?' })).toBeTruthy();
    const main = screen.getByRole('main').textContent!;
    expect(main).toContain('68.2% of the variation');
    expect(main).toContain('16.6% is the pairing');
    expect(main).toContain('15.2% is luck');
    const charts = container.querySelectorAll('.Matchup-scatter');
    expect(charts).toHaveLength(7);
    expect(charts[0].querySelectorAll('circle')).toHaveLength(3);
    expect(charts[0].querySelector('circle title')!.textContent)
      .toBe('Rock Squad against Paper of the Wind: model +30, real +0.9 kill points, 120 games');
    // the second chart plots the edge columns, not the strength ones
    expect(charts[1].querySelector('circle title')!.textContent).toContain('model +10, real −0.2');
  });

  it('charts win rate by kill gap, shooting against tac op, and the team-level links', async () => {
    mockData(fixture(true), true);
    const { container } = renderPage();

    await screen.findByRole('heading', { name: 'Why out-killing does not mean winning here' });
    const chart = (title: string) => screen.getByRole('img', { name: title });
    const bars = chart('Real games: win rate by kill-point gap');
    expect(bars.querySelectorAll('rect')).toHaveLength(3);
    expect(bars.querySelector('rect title')!.textContent).toBe('Kill-point gap −1+: won 20.0% of 500 games');
    expect(bars.textContent).toContain('80%');

    // tac op is the last column of a pairing row
    expect(chart('Better shooting, fewer tac op points (−0.35)').querySelector('circle title')!.textContent)
      .toBe('Rock Squad against Paper of the Wind: model +30, real −0.6 tac op points, 120 games');
    const melee = chart('Teams: melee and real win rate (0.39)');
    expect(melee.querySelectorAll('circle')).toHaveLength(3);
    expect(melee.querySelector('circle title')!.textContent)
      .toBe('Rock Squad: melee kill 30.0%, real win rate 55.0%, 900 games');
    // the highest and lowest team are named on the chart
    expect([...melee.querySelectorAll('.Matchup-dotLabel')].map(e => e.textContent))
      .toEqual(['Paper of the Wind', 'Rock Squad']);
    expect(chart('Teams: tougher models, more kills (0.44)').querySelector('circle title')!.textContent)
      .toBe('Rock Squad: 13.0 wounds, real +0.4 kill points per game, 900 games');
    expect(chart('Teams: tougher models, fewer tac op points (−0.35)').querySelector('circle title')!.textContent)
      .toBe('Rock Squad: 13.0 wounds, real −0.3 tac op points per game, 900 games');
    expect(container.querySelectorAll('.Matchup-scatter')).toHaveLength(7);
  });

  it('fits the trend line through the points, weighted by games', () => {
    const line = trend([
      { x: 0, y: 1, games: 10, label: '' },
      { x: 1, y: 3, games: 10, label: '' },
      { x: 2, y: 5, games: 10, label: '' },
    ]);
    expect(line.slope).toBeCloseTo(2);
    expect(line.intercept).toBeCloseTo(1);
    expect(trend([])).toEqual({ slope: 0, intercept: 0 });
  });

  it('hides the real-results check when it was written for a different team list', async () => {
    const reordered = fixture(true);
    reordered.teams.reverse();
    mockData(reordered, true);
    const { container } = renderPage();

    await screen.findByRole('table', { name: 'XV26 Scissors attacking' });
    expect(screen.queryByRole('heading', { name: 'Checked against real games' })).toBeNull();
    expect(container.querySelectorAll('.Matchup-scatter')).toHaveLength(0);
  });

  it('hides the real-results check when it was computed from other scores for the same teams', async () => {
    const older = fixture(true);
    older.shoot.cards = { ...shootTables, kill2: flat };
    mockData(fixture(true), true, { ...validation, modelFingerprint: matchupsFingerprint(older) });
    const { container } = renderPage();

    await screen.findByRole('table', { name: 'Rock Squad attacking' });
    expect(screen.queryByRole('heading', { name: 'Checked against real games' })).toBeNull();
    expect(container.querySelectorAll('.Matchup-scatter')).toHaveLength(0);
  });

  it('reads the win rate two kill points ahead from the real-results file', async () => {
    const withTwo = { ...validation, winByKillGap: [[-2, 0.18, 400], [0, 0.5, 300], [2, 0.82, 400]] as [number, number, number][] };
    mockData(fixture(true), true, { ...withTwo, modelFingerprint: matchupsFingerprint(fixture(true)) });
    renderPage();
    expect(await screen.findByText(/finish two kill points ahead and you win 82\.0% of games/)).toBeTruthy();
  });

  it('still works when the real-results check is missing', async () => {
    mockData(fixture(true), false);
    renderPage();
    await screen.findByRole('table', { name: 'Rock Squad attacking' });
    expect(screen.queryByRole('heading', { name: 'Checked against real games' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Methodology' })).toBeTruthy();
  });

  it('shows an error when the data cannot be loaded', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;
    renderPage();
    expect(await screen.findByText(/Could not load the matchup data/)).toBeTruthy();
  });
});

describe('edgeColor', () => {
  it('is green for an edge and red against one, and stronger for a bigger edge', () => {
    expect(edgeColor(0.1, 0.1)).toContain('46, 125, 50');
    expect(edgeColor(-0.1, 0.1)).toContain('198, 40, 40');
    const alpha = (color: string) => Number(color.match(/([\d.]+)\)$/)![1]);
    expect(alpha(edgeColor(0.1, 0.1))).toBeGreaterThan(alpha(edgeColor(0.01, 0.1)));
    expect(alpha(edgeColor(5, 0.1))).toBe(alpha(edgeColor(0.1, 0.1)));
  });
});
