import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import 'src/components/MatchupPage.css';
import 'src/components/ShootoutPage.css';
import Seo from 'src/components/Seo';
import {
  ShootoutData,
  ShootoutLevelId,
  ShootoutLevelResult,
  ShootoutOutcome,
  ShootoutRun,
  headlineRun,
  operativeLabel,
  shootoutLevelText,
} from 'src/matchup/ShootoutResults';
import * as T from 'src/theme';

export const SHOOTOUT_PATH = '/matchups/vespid-stingwings-vs-celestian-insidiants';

const RULES_URL = 'https://www.warhammer-community.com/en-gb/downloads/kill-team/';

// Plain CSS can't import theme.ts, so the colors this page needs are passed as custom properties.
// The names are the matchup page's, because this page reuses its stylesheet.
const themeVars: React.CSSProperties = {
  ['--matchup-ink' as any]: T.textInk,
  ['--matchup-body' as any]: T.textBody,
  ['--matchup-muted' as any]: T.textMuted,
  ['--matchup-border' as any]: T.borderSoft,
  ['--matchup-subtle' as any]: T.subtleBg,
  ['--matchup-strip' as any]: T.stripBg,
  ['--matchup-zebra' as any]: T.zebraOdd,
  ['--matchup-link' as any]: T.link,
  ['--matchup-error' as any]: T.error,
};

type LoadState =
  | { status: 'loading' }
  | { status: 'ok'; data: ShootoutData }
  | { status: 'error'; message: string };

const pct = (value: number) => `${Math.round(value * 100)}%`;
const oneDecimal = (value: number) => value.toFixed(1);

// Who ends ahead, as one bar: Vespids from the left, Insidiants from the right, ties in between.
const AheadBar: React.FC<{ run: ShootoutOutcome }> = ({ run }) => (
  <div
    className="Shootout-bar"
    role="img"
    aria-label={`Vespids ahead ${pct(run.a.ahead)}, Insidiants ahead ${pct(run.b.ahead)}`}
  >
    <span className="Shootout-barVespid" style={{ width: `${run.a.ahead * 100}%` }} />
    <span className="Shootout-barTied" style={{ width: `${run.level * 100}%` }} />
    <span className="Shootout-barInsidiant" style={{ width: `${run.b.ahead * 100}%` }} />
  </div>
);

const ShootoutPage: React.FC = () => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [selected, setSelected] = useState<ShootoutLevelId>('drone');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${process.env.PUBLIC_URL || ''}/data/shootout-vespid-insidiants.json`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: ShootoutData) => setState({ status: 'ok', data }))
      .catch((e) => {
        if (e.name === 'AbortError') return;
        setState({ status: 'error', message: String(e) });
      });
    return () => controller.abort();
  }, []);

  const data = state.status === 'ok' ? state.data : undefined;
  const levelResult = (id: ShootoutLevelId): ShootoutLevelResult | undefined => data?.levels.find(l => l.id === id);
  const listLabel = (lists: ShootoutData['vespidLists'], id: string) => lists.find(l => l.id === id)?.label ?? id;
  const ployList = (run: ShootoutRun) => run.ploys.map(p => data?.ployNames[p] ?? p).join(' and ');

  const text = shootoutLevelText.find(l => l.id === selected)!;
  const level = levelResult(selected);
  const headline = level ? headlineRun(level) : undefined;
  const upTo = shootoutLevelText.slice(0, shootoutLevelText.indexOf(text) + 1);
  const stillRun = level && headline
    ? level.standStill.find(r => r.vespids === headline.vespids && r.insidiants === headline.insidiants)
    : undefined;

  return (
    <main className="Matchup Shootout" style={themeVars}>
      <Seo
        title="Vespid Stingwings vs Celestian Insidiants: Whose Shooting Is Better? | ktcalc"
        description="A Kill Team 2024 shootout between Vespid Stingwings and Celestian Insidiants, simulated shot by shot at five levels of buffs, from bare guns to every ability at once."
        path={`${SHOOTOUT_PATH}/`}
      />
      <p className="Shootout-crumb"><Link to="/matchups">Team matchups</Link></p>
      <h1>Vespid Stingwings vs Celestian Insidiants: the shootout</h1>
      <p className="Matchup-lede">
        Both teams stand in range and trade shots for four turning points, one operative at a time. Dead operatives
        stop shooting. The question is who has killed the larger share of the other team at the end, and how
        that answer moves as abilities are switched on.
      </p>

      {state.status === 'loading' && <p>Loading&hellip;</p>}
      {state.status === 'error' && (
        <p className="Matchup-error">Could not load the shootout data ({state.message}).</p>
      )}

      {data && (
        <>
          <h2>Level by level</h2>
          <p className="Matchup-help" style={{ marginTop: 0 }}>
            Each level keeps everything from the levels above it. Each side fields the list that does best for it.
            Pick a level to see its details below.
          </p>
          <div className="Matchup-tableWrap">
            <table className="Shootout-levels">
              <thead>
                <tr>
                  <th scope="col">Level and what it adds</th>
                  <th scope="col">Vespids ahead</th>
                  <th scope="col" aria-label="Chart" />
                  <th scope="col">Insidiants ahead</th>
                </tr>
              </thead>
              <tbody>
                {shootoutLevelText.map((l, i) => {
                  const result = levelResult(l.id);
                  if (!result) return null;
                  const run = headlineRun(result);
                  return (
                    <tr key={l.id} className={l.id === selected ? 'Matchup-selectedRow' : undefined}>
                      <td className="Shootout-level">
                        <button
                          type="button"
                          className="Matchup-teamButton"
                          aria-pressed={l.id === selected}
                          onClick={() => setSelected(l.id)}
                        >
                          {i + 1}. {l.title}
                        </button>
                        <span className="Shootout-adds">{l.adds}</span>
                      </td>
                      <td>{pct(run.a.ahead)}</td>
                      <td className="Shootout-barCell"><AheadBar run={run} /></td>
                      <td>{pct(run.b.ahead)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="Matchup-legend">
            <span className="Shootout-swatch Shootout-barVespid" /> Vespid Stingwings ahead
            <span className="Shootout-swatch Shootout-barInsidiant" /> Celestian Insidiants ahead
          </p>

          {level && headline && (
            <>
              <h2 id="level">Level {shootoutLevelText.indexOf(text) + 1}: {text.title}</h2>
              <p className="Matchup-notes">{text.adds}</p>
              <div className="Matchup-pair">
                <section>
                  <h3>Vespid Stingwings use</h3>
                  <ul className="Matchup-notes">
                    {upTo.flatMap(l => l.vespids).map((line, i) => <li key={i}>{line}</li>)}
                  </ul>
                </section>
                <section>
                  <h3>Celestian Insidiants use</h3>
                  <ul className="Matchup-notes">
                    {upTo.flatMap(l => l.insidiants).filter(line => !/^Nothing/.test(line) || upTo.length === 1)
                      .map((line, i) => <li key={i}>{line}</li>)}
                  </ul>
                  {headline.ploys.length > 0 && (
                    <p className="Matchup-help">Ploys chosen at this level: {ployList(headline)}.</p>
                  )}
                </section>
              </div>

              <h3>Kills by turning point</h3>
              <p className="Matchup-help" style={{ marginTop: 0 }}>
                Vespids: {listLabel(data.vespidLists, headline.vespids).toLowerCase()}. Insidiants:{' '}
                {listLabel(data.insidiantLists, headline.insidiants).toLowerCase()}. Average operatives killed so
                far, out of {modelCount(data.insidiantLists, headline.insidiants)} Insidiants
                and {modelCount(data.vespidLists, headline.vespids)} Vespids.
              </p>
              <div className="Matchup-tableWrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">By the end of</th>
                      {headline.a.kills.map((_, tp) => <th key={tp} scope="col">Turning point {tp + 1}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Insidiants killed by Vespids</td>
                      {headline.a.kills.map((kills, tp) => <td key={tp}>{oneDecimal(kills)}</td>)}
                    </tr>
                    <tr>
                      <td>Vespids killed by Insidiants</td>
                      {headline.b.kills.map((kills, tp) => <td key={tp}>{oneDecimal(kills)}</td>)}
                    </tr>
                    <tr>
                      <td>Share of the Insidiant team killed</td>
                      {headline.a.killShare.map((share, tp) => <td key={tp}>{pct(share)}</td>)}
                    </tr>
                    <tr>
                      <td>Share of the Vespid team killed</td>
                      {headline.b.killShare.map((share, tp) => <td key={tp}>{pct(share)}</td>)}
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>Does the list matter?</h3>
              <div className="Matchup-tableWrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Vespids ahead, by list</th>
                      {data.insidiantLists.map(list => <th key={list.id} scope="col">vs {list.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {data.vespidLists.map(vespids => (
                      <tr key={vespids.id}>
                        <td>{vespids.label}</td>
                        {data.insidiantLists.map(insidiants => {
                          const run = level.runs.find(r => r.vespids === vespids.id && r.insidiants === insidiants.id);
                          return <td key={insidiants.id}>{run ? pct(run.a.ahead) : ''}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3>One shot at a Warrior</h3>
              <p className="Matchup-help" style={{ marginTop: 0 }}>
                What one Shoot action does to an enemy Warrior on full wounds, in cover half the time.
              </p>
              <div className="Matchup-tableWrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Shooter</th>
                      <th scope="col" className="Shootout-text">Weapon</th>
                      <th scope="col" className="Shootout-text">When</th>
                      <th scope="col">Average damage</th>
                      <th scope="col">Kills outright</th>
                    </tr>
                  </thead>
                  <tbody>
                    {level.shots.map((shot, i) => (
                      <tr key={i}>
                        <td>{shot.team === 'vespids' ? 'Vespid' : 'Insidiant'} {operativeLabel(shot.shooter)}</td>
                        <td className="Shootout-text">{shot.gun}</td>
                        <td className="Shootout-text">{shot.state || 'always'}</td>
                        <td>{oneDecimal(shot.damage)}</td>
                        <td>{pct(shot.kill)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3>What could change this</h3>
              <ul className="Matchup-notes">
                {stillRun && (
                  <li>
                    <strong>Insidiants that stand still.</strong> Aerial Agility needs the shooter to have moved.
                    With it off, the Vespids end ahead {pct(stillRun.a.ahead)} of the time,
                    not {pct(headline.a.ahead)}.
                  </li>
                )}
                <li>
                  <strong>Nobody choosing targets.</strong> {listLabel(data.vespidLists, level.runs[0].vespids)}{' '}
                  against {listLabel(data.insidiantLists, level.runs[0].insidiants).toLowerCase()}: with every shot
                  aimed at a random enemy, the Vespids end ahead {pct(level.random.a.ahead)} of the time,
                  not {pct(level.runs[0].a.ahead)}. Focused fire helps the Insidiants more.
                </li>
              </ul>
            </>
          )}

          <h2 id="methodology">What this is, and what it is not</h2>
          <ul className="Matchup-notes">
            <li>
              It measures shooting only. Nobody moves, charges, fights or scores objectives. On the{' '}
              <Link to="/matchups#real-results">team matchups page</Link>, shooting scores track kill points in
              real games but not wins.
            </li>
            <li>
              Everyone is in range and in sight. Insidiant bolt pistols reach 8&quot; and hand flamers 6&quot;, so
              on a real board a team that flies has a say in whether this shootout happens at all.
            </li>
            <li>
              Blast and Torrent hit one target. Neutron Fallout markers, Neutron Overload, grenades and the
              Skytorch Assault are left out, as are every melee rule and the Insidiants&rsquo; Martyrdom rule.
            </li>
            <li>
              Each shot&rsquo;s damage comes from the same exact engine as the shooting calculator. The order of
              events is rolled: {data.sims.toLocaleString('en-US')} battles for each setup.
            </li>
            <li>
              The target of each shot is in cover half the time. An operative under half its wounds hits on one
              worse. Who activates first each turning point is a coin flip.
            </li>
            <li>
              Both sides pick targets the same way: the shot most likely to kill, with enemy shooters that have
              not fired yet first.
            </li>
            <li>
              Abilities were read from the team rules on{' '}
              <a href={RULES_URL} target="_blank" rel="noopener noreferrer">Warhammer Community</a>: Vespid
              Stingwings with the October 2026 update, Celestian Insidiants with the November 2026 update.
            </li>
          </ul>
        </>
      )}
    </main>
  );
};

function modelCount(lists: ShootoutData['vespidLists'], id: string): number {
  const list = lists.find(l => l.id === id);
  return list ? list.models.reduce((sum, [, count]) => sum + count, 0) : 0;
}

export default ShootoutPage;
