import React, { useEffect, useState } from 'react';

import { AheadBar, KillsTable, pct } from 'src/components/ShootoutParts';
import { isPrerender } from 'src/isPrerender';
import { ShootoutOutcome, shootoutLevelText } from 'src/matchup/ShootoutResults';
import {
  InsidiantList,
  InsidiantOptions,
  ShootoutLevel,
  ShootoutSetup,
  VespidList,
  VespidOptions,
  insidiantLists,
  presetSetup,
  vespidLists,
} from 'src/matchup/ShootoutSetup';

// The live shootout: every rule has a switch, every sometimes-rule a share, and the battles are
// fought again in the browser each time one moves. The simulation (and the team data it needs)
// is loaded on first use, so the rest of the site does not carry it.

const DEFAULT_BATTLES = 3000;
const SEED = 24601; // fixed, so the same switches always give the same answer
const SETTLE_MS = 150; // wait for a slider to stop moving before fighting
const SLICE_MS = 30; // fight this long, then let the page draw

type Outcome = {
  battles: number;
  result: ShootoutOutcome;
  stale: boolean; // the switches have moved since; the battles for them have not been fought yet
};

type Props = {
  battles?: number; // battles per setup
};

// Whole points either way that the "ahead" chances are good to, 19 times in 20.
export function marginPoints(share: number, battles: number): number {
  if (battles <= 0) return 100;
  return Math.max(1, Math.ceil(196 * Math.sqrt(share * (1 - share) / battles)));
}

const Check: React.FC<{
  label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void;
}> = ({ label, hint, checked, onChange }) => (
  <label className="Shootout-check">
    <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
    <span>
      {label}
      {hint && <span className="Shootout-hint"> {hint}</span>}
    </span>
  </label>
);

const Share: React.FC<{
  label: string; hint?: string; value: number; onChange: (value: number) => void;
}> = ({ label, hint, value, onChange }) => (
  <label className="Shootout-share">
    <span>
      {label}: <strong>{pct(value)}</strong>
      {hint && <span className="Shootout-hint"> {hint}</span>}
    </span>
    <input
      type="range"
      min={0}
      max={100}
      step={5}
      value={Math.round(value * 100)}
      aria-valuetext={pct(value)}
      onChange={e => onChange(Number(e.target.value) / 100)}
    />
  </label>
);

const ShootoutCalculator: React.FC<Props> = ({ battles = DEFAULT_BATTLES }) => {
  const [setup, setSetup] = useState<ShootoutSetup>(() => presetSetup('drone'));
  const [outcome, setOutcome] = useState<Outcome | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const setVespids = (change: Partial<VespidOptions>) =>
    setSetup(current => ({ ...current, vespids: { ...current.vespids, ...change } }));
  const setInsidiants = (change: Partial<InsidiantOptions>) =>
    setSetup(current => ({ ...current, insidiants: { ...current.insidiants, ...change } }));

  useEffect(() => {
    // a saved page must not freeze one run's numbers into its HTML
    if (isPrerender()) return undefined;
    let cancelled = false;
    let timer = 0;
    setRunning(true);
    setError(undefined);
    setOutcome(current => current && { ...current, stale: true });

    // the earlier result, if there is one, stays on screen marked as stale
    const fail = (e: unknown) => {
      if (cancelled) return;
      setError(String(e));
      setRunning(false);
    };
    const start = async () => {
      try {
        const [{ prepareShootout }, { buildVespids, buildInsidiants }] = await Promise.all([
          import('src/matchup/Shootout'),
          import('src/matchup/VespidVsInsidiants'),
        ]);
        if (cancelled) return;
        const runner = prepareShootout(buildVespids(setup.vespids), buildInsidiants(setup.insidiants), {
          seed: SEED, coverChance: setup.cover, obscuredChance: setup.obscured,
        });
        const slice = () => {
          if (cancelled) return;
          try {
            const began = Date.now();
            do {
              runner.run(Math.min(10, battles - runner.battles()));
            } while (runner.battles() < battles && Date.now() - began < SLICE_MS);
            setOutcome({ battles: runner.battles(), result: runner.result(), stale: false });
            if (runner.battles() < battles) timer = window.setTimeout(slice, 0);
            else setRunning(false);
          }
          catch (e) {
            fail(e); // a later slice runs from a timer, outside the try below
          }
        };
        slice();
      }
      catch (e) {
        fail(e);
      }
    };
    timer = window.setTimeout(start, SETTLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [setup, battles]);

  const v = setup.vespids, i = setup.insidiants;
  const result = outcome?.result;
  const margin = outcome ? marginPoints(Math.max(outcome.result.a.ahead, outcome.result.b.ahead), outcome.battles) : 0;

  return (
    <section className="Shootout-calc" aria-labelledby="calculator">
      <h2 id="calculator">Calculator: set every switch yourself</h2>
      <p className="Matchup-notes">
        Turn a rule on or off, or set how many shots it applies to. Each change fights{' '}
        {battles.toLocaleString('en-US')} new battles in your browser, with the same rules as the table above.
      </p>

      <div className="Shootout-presets" role="group" aria-label="Start from a level">
        <span>Start from:</span>
        {shootoutLevelText.map((level, n) => (
          <button key={level.id} type="button" onClick={() => setSetup(presetSetup(level.id as ShootoutLevel))}>
            {n + 1}. {level.title}
          </button>
        ))}
      </div>

      <div className="Shootout-result" aria-live="polite">
        {result ? (
          <>
            <div className={outcome!.stale ? 'Shootout-resultLine Shootout-stale' : 'Shootout-resultLine'}>
              <strong>Vespids ahead {pct(result.a.ahead)}</strong>
              <AheadBar run={result} />
              <strong>Insidiants ahead {pct(result.b.ahead)}</strong>
            </div>
            <p className="Matchup-help">
              {outcome!.stale
                ? error
                  ? 'This result is from before the last change, not for the switches as they are now.'
                  : 'Fighting new battles for these switches.'
                : running
                  ? `Fighting: ${outcome!.battles.toLocaleString('en-US')} of ${battles.toLocaleString('en-US')} battles.`
                  : outcome!.battles < battles
                    ? `Stopped after ${outcome!.battles.toLocaleString('en-US')} of ${battles.toLocaleString('en-US')} battles, so this result is unfinished.`
                    : `${outcome!.battles.toLocaleString('en-US')} battles. Good to about ${margin} points either way.`}
            </p>
          </>
        ) : (
          !error && <p className="Matchup-help">The result shows here once the first battles are fought.</p>
        )}
        {error && <p className="Matchup-help" role="alert">Could not run the shootout ({error}).</p>}
      </div>

      <div className="Shootout-panels">
        <fieldset>
          <legend>The table</legend>
          <Share
            label="Shots at a target in cover"
            hint="One cover save each."
            value={setup.cover}
            onChange={cover => setSetup(current => ({ ...current, cover }))}
          />
          <Share
            label="Shots at an obscured target"
            hint="Crits count as normal hits, and one hit is discarded."
            value={setup.obscured}
            onChange={obscured => setSetup(current => ({ ...current, obscured }))}
          />
        </fieldset>

        <fieldset>
          <legend>Vespid Stingwings</legend>
          <label className="Shootout-select">
            Kill team
            <select value={v.list} onChange={e => setVespids({ list: e.target.value as VespidList })}>
              {(Object.keys(vespidLists) as VespidList[]).map(id => (
                <option key={id} value={id}>{vespidLists[id].label}</option>
              ))}
            </select>
          </label>
          <Check
            label="Neutron Charge"
            hint="Piercing 1 on neutron weapons. The Vespid must have moved or flown."
            checked={v.neutronCharge}
            onChange={neutronCharge => setVespids({ neutronCharge })}
          />
          <label className="Shootout-select">
            Communion
            <select
              value={v.communion}
              onChange={e => setVespids({ communion: e.target.value as VespidOptions['communion'] })}
            >
              <option value="off">Off: shoot anyone, no reroll</option>
              <option value="points">Points: D3 (+1 with the drone)</option>
              <option value="free">Points never run out</option>
            </select>
          </label>
          <Check
            label="Warrior Instincts"
            hint="Accurate 1 for a Warrior on a shot that spends no point: no reroll, closest enemy."
            checked={v.warriorInstincts}
            onChange={warriorInstincts => setVespids({ warriorInstincts })}
          />
          <Check
            label="Camouflaged"
            hint="The Shadestrain and the drone ignore Piercing; the Shadestrain's cover saves are crits."
            checked={v.camouflage}
            onChange={camouflage => setVespids({ camouflage })}
          />
          <Share
            label="Vespid shots with Aerial Guidance"
            hint="Lethal 5+ and Saturate, while the drone is alive."
            value={v.droneShare}
            onChange={droneShare => setVespids({ droneShare })}
          />
          <Check
            label="Airborne Predators"
            hint="Balanced. The Vespid must have moved or flown in that activation."
            checked={v.airbornePredators}
            onChange={airbornePredators => setVespids({ airbornePredators })}
          />
          <Share
            label="Insidiant shots Aerial Agility works against"
            hint="A 5+ ignores one normal hit. The shooter must have moved."
            value={v.agilityShare}
            onChange={agilityShare => setVespids({ agilityShare })}
          />
        </fieldset>

        <fieldset>
          <legend>Celestian Insidiants</legend>
          <label className="Shootout-select">
            Kill team
            <select value={i.list} onChange={e => setInsidiants({ list: e.target.value as InsidiantList })}>
              {(Object.keys(insidiantLists) as InsidiantList[]).map(id => (
                <option key={id} value={id}>{insidiantLists[id].label}</option>
              ))}
            </select>
          </label>
          <Check
            label="Inspiration"
            hint="A kill, the Superior and a Cremator each make an operative INSPIRING."
            checked={i.inspiration}
            onChange={inspiration => setInsidiants({ inspiration })}
          />
          <Share
            label="Insidiants INSPIRING from the first shot"
            hint="Severe, and +1 Critical Dmg for a Warrior."
            value={i.inspiredAtStart}
            onChange={inspiredAtStart => setInsidiants({ inspiredAtStart })}
          />
          <Check
            label="Holy Example"
            hint="Ceaseless for an INSPIRING Superior."
            checked={i.holyExample}
            onChange={holyExample => setInsidiants({ holyExample })}
          />
          <Check
            label="Saintly Relics"
            hint="A 6 ignores one attack dice. One a turning point, two a battle."
            checked={i.relics}
            onChange={relics => setInsidiants({ relics })}
          />
          <Check
            label="Suspect & Eliminate"
            hint="Punishing against two marked Vespids."
            checked={i.suspect}
            onChange={suspect => setInsidiants({ suspect })}
          />
          <Check
            label="Suffering & Sacrifice"
            hint="Balanced for a shooter that has lost wounds. The battle decides who has."
            checked={i.suffering}
            onChange={suffering => setInsidiants({ suffering })}
          />
          <Check
            label="Wrathful Determination"
            hint="Reroll one defence dice."
            checked={i.wrathful}
            onChange={wrathful => setInsidiants({ wrathful })}
          />
          <Share
            label="Insidiant shots with Fervent Hate"
            hint="Ceaseless. A command point each time."
            value={i.ferventHateShare}
            onChange={ferventHateShare => setInsidiants({ ferventHateShare })}
          />
        </fieldset>
      </div>

      {result && (
        <div className={outcome!.stale ? 'Shootout-stale' : undefined}>
          <h3>Kills by turning point, with these switches</h3>
          <KillsTable run={result} />
        </div>
      )}
    </section>
  );
};

export default ShootoutCalculator;
