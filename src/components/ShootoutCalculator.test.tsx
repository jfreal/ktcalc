import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import ShootoutCalculator, { marginPoints } from 'src/components/ShootoutCalculator';
import { isPrerender } from 'src/isPrerender';
import { buildVespids } from 'src/matchup/VespidVsInsidiants';

// jsdom counts as a prerender, where the calculator stays idle; these tests are a visitor
jest.mock('src/isPrerender', () => ({ isPrerender: jest.fn(() => false) }));

// the real teams, behind a spy so one test can make a run fail
jest.mock('src/matchup/VespidVsInsidiants', () => {
  const actual = jest.requireActual('src/matchup/VespidVsInsidiants');
  return { ...actual, buildVespids: jest.fn(actual.buildVespids) };
});

const BATTLES = 60; // enough to see a result move, few enough to be quick

// the "Vespids ahead N%" figure once the run for the current switches has finished
async function settled(): Promise<number> {
  const done = await screen.findByText(new RegExp(`^${BATTLES} battles\\. Good to about`), undefined, { timeout: 20000 });
  const line = within(done.closest('.Shootout-result') as HTMLElement).getByText(/^Vespids ahead \d+%$/);
  return Number(/(\d+)%/.exec(line.textContent!)![1]);
}

// waits for the run the last change started: the "Fighting" line or an unfinished count shows first
async function afterChange(change: () => void): Promise<number> {
  change();
  await waitFor(() => expect(screen.queryByText(/Good to about/)).toBeNull(), { timeout: 20000 });
  return settled();
}

const slider = (name: RegExp) => screen.getByRole('slider', { name }) as HTMLInputElement;
const box = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

describe('marginPoints', () => {
  it('shrinks as battles are added and is widest for an even result', () => {
    expect(marginPoints(0.5, 2000)).toBe(3);
    expect(marginPoints(0.5, 10000)).toBe(1);
    expect(marginPoints(0.9, 2000)).toBeLessThan(marginPoints(0.5, 2000));
    expect(marginPoints(1, 2000)).toBe(1); // never claims to be exact
    expect(marginPoints(0.5, 0)).toBe(100);
  });
});

describe('ShootoutCalculator', () => {
  beforeEach(() => {
    (isPrerender as jest.Mock).mockReturnValue(false);
    // CRA resets every mock before each test, so the spy is pointed back at the real builder
    (buildVespids as jest.Mock).mockImplementation(
      jest.requireActual('src/matchup/VespidVsInsidiants').buildVespids);
  });

  it('opens on the drone level and fights without being asked', async () => {
    render(<ShootoutCalculator battles={BATTLES} />);
    expect(slider(/Vespid shots with Aerial Guidance/).value).toBe('100');
    expect(slider(/Aerial Agility/).value).toBe('0');
    expect(slider(/target in cover/).value).toBe('50');
    expect(slider(/obscured target/).value).toBe('0');
    expect(box(/Neutron Charge/).checked).toBe(true);
    expect(box(/Airborne Predators/).checked).toBe(false);
    expect(box(/Saintly Relics/).checked).toBe(true);
    expect(screen.getByText(/result shows here/)).toBeTruthy();

    const ahead = await settled();
    expect(ahead).toBeGreaterThan(0);
    expect(ahead).toBeLessThan(100);
    expect(screen.getByRole('img', { name: /^Vespids ahead \d+%, Insidiants ahead \d+%$/ })).toBeTruthy();
    expect(screen.getByText('Kills by turning point, with these switches')).toBeTruthy();
    expect(screen.getByText('Insidiants killed by Vespids')).toBeTruthy();
  }, 30000);

  it('loads a level into the switches and fights again', async () => {
    render(<ShootoutCalculator battles={BATTLES} />);
    const drone = await settled();

    const guns = await afterChange(() => fireEvent.click(screen.getByRole('button', { name: '1. Guns only' })));
    expect(slider(/Vespid shots with Aerial Guidance/).value).toBe('0');
    expect(box(/Neutron Charge/).checked).toBe(false);
    expect(box(/Inspiration/).checked).toBe(false);
    expect((screen.getByRole('combobox', { name: 'Communion' }) as HTMLSelectElement).value).toBe('off');
    expect(guns).toBeLessThan(drone); // bare guns favour the Insidiants

    fireEvent.click(screen.getByRole('button', { name: '5. Everything, every shot' }));
    expect(slider(/Fervent Hate/).value).toBe('100');
    expect(slider(/INSPIRING from the first shot/).value).toBe('100');
    expect((screen.getByRole('combobox', { name: 'Communion' }) as HTMLSelectElement).value).toBe('free');
    await settled();
  }, 60000);

  it('fights again when one switch or one share moves', async () => {
    render(<ShootoutCalculator battles={BATTLES} />);
    const start = await settled();

    // no drone buff at all: worse for the Vespids
    const noDrone = await afterChange(() =>
      fireEvent.change(slider(/Vespid shots with Aerial Guidance/), { target: { value: '0' } }));
    expect(slider(/Vespid shots with Aerial Guidance/).closest('label')!.textContent).toContain('Aerial Guidance: 0%');
    expect(noDrone).toBeLessThan(start);

    // every Insidiant INSPIRING and hating from the first shot: worse again
    const inspired = await afterChange(() => {
      fireEvent.change(slider(/INSPIRING from the first shot/), { target: { value: '100' } });
      fireEvent.change(slider(/Fervent Hate/), { target: { value: '100' } });
    });
    expect(inspired).toBeLessThan(noDrone);

    // a switch and a select take part too
    fireEvent.click(box(/Wrathful Determination/));
    expect(box(/Wrathful Determination/).checked).toBe(true);
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Kill team' })[0], { target: { value: 'warriors' } });
    expect((screen.getAllByRole('combobox', { name: 'Kill team' })[0] as HTMLSelectElement).value).toBe('warriors');
    await settled();
  }, 90000);

  it('shows a failed run next to the earlier result, and recovers on the next change', async () => {
    render(<ShootoutCalculator battles={BATTLES} />);
    await settled();

    (buildVespids as jest.Mock).mockImplementationOnce(() => { throw new Error('no such team'); });
    fireEvent.click(box(/Neutron Charge/));
    const alert = await screen.findByRole('alert', undefined, { timeout: 20000 });
    expect(alert.textContent).toContain('Could not run the shootout (Error: no such team).');
    // the earlier answer and its kills table stay, marked as out of date; nothing claims to be fighting
    expect(screen.getByText(/^Vespids ahead \d+%$/).closest('.Shootout-stale')).toBeTruthy();
    expect(screen.getByText('Kills by turning point, with these switches').closest('.Shootout-stale')).toBeTruthy();
    expect(screen.getByText(/from before the last change/)).toBeTruthy();
    expect(screen.queryByText(/Fighting/)).toBeNull();

    // the next change runs normally and replaces both
    fireEvent.click(box(/Neutron Charge/));
    await settled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/^Vespids ahead \d+%$/).closest('.Shootout-stale')).toBeNull();
  }, 60000);

  it('shows a failed first run where the result would be', async () => {
    (buildVespids as jest.Mock).mockImplementationOnce(() => { throw new Error('no such team'); });
    render(<ShootoutCalculator battles={BATTLES} />);
    const alert = await screen.findByRole('alert', undefined, { timeout: 20000 });
    expect(alert.textContent).toContain('Could not run the shootout');
    expect(screen.queryByText(/result shows here/)).toBeNull();
  }, 30000);

  it('stays idle while a page is being prerendered', async () => {
    (isPrerender as jest.Mock).mockReturnValue(true);
    render(<ShootoutCalculator battles={BATTLES} />);
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(screen.getByText(/result shows here/)).toBeTruthy();
    expect(screen.queryByText(/Vespids ahead/)).toBeNull();
    expect(screen.queryByText(/Fighting/)).toBeNull();
  });
});
