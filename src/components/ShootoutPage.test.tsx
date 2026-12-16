import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import ShootoutPage from 'src/components/ShootoutPage';
import {
  ShootoutData,
  ShootoutLevelId,
  ShootoutLevelResult,
  ShootoutOutcome,
  ShootoutRun,
  headlineRun,
  operativeLabel,
  shootoutLevelText,
  vespidLead,
} from 'src/matchup/ShootoutResults';

// a battle the Vespids end ahead in with this chance, the Insidiants the rest of the time
function outcome(vespidsAhead: number): ShootoutOutcome {
  const side = (ahead: number, kills: number) => ({
    kills: [kills / 4, kills / 2, kills * 0.75, kills],
    killShare: [0.1, 0.2, 0.3, 0.4],
    woundShare: [0.15, 0.25, 0.35, 0.45],
    ahead,
    silenced: 0.01,
  });
  return { a: side(vespidsAhead, 6), b: side(1 - vespidsAhead, 8), level: 0 };
}

const run = (vespids: string, insidiants: string, ahead: number, ploys: string[] = []): ShootoutRun =>
  ({ vespids, insidiants, ploys, ...outcome(ahead) });

// mixed is the Vespids' better list and cremators the Insidiants', at every level
function level(id: ShootoutLevelId, ahead: number, ploys: string[] = [], standStill?: number): ShootoutLevelResult {
  const runs = [
    run('mixed', 'warriors', ahead + 0.1, ploys), run('mixed', 'cremators', ahead, ploys),
    run('warriors', 'warriors', ahead - 0.05, ploys), run('warriors', 'cremators', ahead - 0.15, ploys),
  ];
  return {
    id,
    runs,
    standStill: standStill === undefined ? [] : [run('mixed', 'cremators', standStill, ploys)],
    random: outcome(0.9),
    shots: [
      { team: 'vespids', shooter: 'strain-leader', gun: 'Neutron blaster', state: 'drone alive', target: 'warrior', damage: 9.39, kill: 0.574 },
      { team: 'insidiants', shooter: 'warrior', gun: 'Bolt pistol', state: '', target: 'warrior', damage: 4.86, kill: 0.179 },
    ],
  };
}

const fixture: ShootoutData = {
  sims: 10000,
  seed: 24601,
  turningPoints: 4,
  coverChance: 0.5,
  vespidLists: [
    { id: 'mixed', label: 'One of each specialist, five Warriors', models: [['warrior', 5], ['strain-leader', 1], ['longsting', 1], ['shadestrain', 1], ['skyblast', 1], ['swarmguard', 1], ['oversight-drone', 1]] },
    { id: 'warriors', label: 'Nine Warriors', models: [['warrior', 9], ['strain-leader', 1], ['oversight-drone', 1]] },
  ],
  insidiantLists: [
    { id: 'warriors', label: 'Superior and eight Warriors', models: [['warrior', 8], ['superior', 1]] },
    { id: 'cremators', label: 'Superior, six Warriors, two Cremators', models: [['warrior', 6], ['cremator', 2], ['superior', 1]] },
  ],
  ployNames: { suffering: 'Suffering & Sacrifice', wrathful: 'Wrathful Determination' },
  levels: [
    level('guns', 0.26), level('rules', 0.45), level('drone', 0.65),
    level('ploys', 0.85, ['suffering', 'wrathful'], 0.71), level('max', 0.72, [], 0.6),
  ],
};

function renderPage() {
  return render(<MemoryRouter><ShootoutPage /></MemoryRouter>);
}

// The published level table. The calculator's "Start from" buttons carry the same level names,
// so level buttons are looked up inside this table.
async function levelTable(): Promise<HTMLElement> {
  return (await screen.findByText('Level and what it adds')).closest('table') as HTMLElement;
}

function serve(data: unknown, ok = true) {
  global.fetch = jest.fn(() => Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(data) })) as any;
}

describe('shootout results helpers', () => {
  it('picks each side\'s best list for the headline', () => {
    const headline = headlineRun(fixture.levels[0]);
    expect(headline.vespids).toBe('mixed');
    expect(headline.insidiants).toBe('cremators');
    expect(vespidLead(headline)).toBeCloseTo(0.26 - 0.74, 10);
  });

  it('names an operative from its id', () => {
    expect(operativeLabel('strain-leader')).toBe('Strain Leader');
    expect(operativeLabel('warrior')).toBe('Warrior');
  });

  it('describes all five levels in order', () => {
    expect(shootoutLevelText.map(l => l.id)).toEqual(['guns', 'rules', 'drone', 'ploys', 'max']);
  });
});

describe('ShootoutPage', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('shows who ends ahead at every level', async () => {
    serve(fixture);
    renderPage();
    const rows = within(await levelTable()).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(5);
    expect(rows[0].textContent).toContain('26%');
    expect(rows[0].textContent).toContain('74%');
    expect(rows[3].textContent).toContain('85%');
    expect(within(rows[2]).getByRole('img').getAttribute('aria-label')).toBe('Vespids ahead 65%, Insidiants ahead 35%');
  });

  it('opens on the drone level and lists everything in use up to it', async () => {
    serve(fixture);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Level 3: Plus Aerial Guidance' })).toBeTruthy();
    expect(screen.getByText(/Aerial Guidance: Lethal 5\+ and Saturate/)).toBeTruthy();
    const detail = within(screen.getByRole('region', { name: 'Level 3: Plus Aerial Guidance' }));
    expect(detail.getByText(/Neutron Charge: Piercing 1/)).toBeTruthy(); // from the level before
    expect(detail.queryByText(/Airborne Predators/)).toBeNull(); // from the level after
    expect(detail.queryByText(/Insidiants that stand still/)).toBeNull();
  });

  it('switches level when one is picked', async () => {
    serve(fixture);
    renderPage();
    const levels = within(await levelTable());
    fireEvent.click(levels.getByRole('button', { name: '4. Plus ploys' }));
    expect(screen.getByRole('heading', { name: 'Level 4: Plus ploys' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Level 4: Plus ploys' })).getByText(/Airborne Predators:/)).toBeTruthy();
    expect(screen.getByText('Ploys chosen at this level: Suffering & Sacrifice and Wrathful Determination.')).toBeTruthy();
    const still = screen.getByText(/Insidiants that stand still/).closest('li')!;
    expect(still.textContent).toContain('71%');
    expect(still.textContent).toContain('85%');
    expect(levels.getByRole('button', { name: '4. Plus ploys' }).getAttribute('aria-pressed')).toBe('true');
    // the random-target run is compared with the same lists under focused fire
    const random = screen.getByText(/Nobody choosing targets/).closest('li')!;
    expect(random.textContent).toContain('against superior and eight warriors');
    expect(random.textContent).toContain('90%');
    expect(random.textContent).toContain('not 95%');
  });

  it('shows kills by turning point, the list table and the one-shot table', async () => {
    serve(fixture);
    renderPage();
    const kills = (await screen.findByText('Insidiants killed by Vespids')).closest('tr')!;
    expect(kills.textContent).toContain('1.5'); // 6 / 4
    expect(kills.textContent).toContain('6.0');
    expect(screen.getByText(/out of 9 Insidiants\s+and 11 Vespids/)).toBeTruthy();

    const lists = screen.getByText('Vespids ahead, by list').closest('table')!;
    const nine = within(lists).getByText('Nine Warriors').closest('tr')!;
    expect(nine.textContent).toContain('60%'); // 0.65 - 0.05 against eight Warriors
    expect(nine.textContent).toContain('50%'); // 0.65 - 0.15 against the Cremators

    const leader = screen.getByText('Vespid Strain Leader').closest('tr')!;
    expect(leader.textContent).toContain('Neutron blaster');
    expect(leader.textContent).toContain('drone alive');
    expect(leader.textContent).toContain('9.4');
    expect(leader.textContent).toContain('57%');
    const warrior = screen.getByText('Insidiant Warrior').closest('tr')!;
    expect(warrior.textContent).toContain('always');
  });

  it('says how many battles were rolled and links back to the matchup page', async () => {
    serve(fixture);
    renderPage();
    expect(await screen.findByText(/10,000 battles for each setup/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Team matchups' }).getAttribute('href')).toBe('/matchups');
  });

  it('carries the calculator, and links to it from the top', async () => {
    serve(fixture);
    renderPage();
    await levelTable();
    expect(screen.getByRole('heading', { name: 'Calculator: set every switch yourself' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'the calculator' }).getAttribute('href')).toBe('#calculator');
  });

  it('reports a failed load', async () => {
    serve({}, false);
    renderPage();
    expect(await screen.findByText(/Could not load the shootout data \(Error: HTTP 404\)/)).toBeTruthy();
  });
});
