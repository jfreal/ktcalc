import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import 'src/components/MatchupPage.css';
import Seo from 'src/components/Seo';
import {
  Decomposition,
  MatchupResults,
  MatchupValidation,
  MetricId,
  ScenarioId,
  decompose,
  metrics,
  scenarioLabels,
  tableFor,
  teamDisplayName,
  matchupsFingerprint,
  validationMatchesTeams,
} from 'src/matchup/MatchupAnalysis';
import * as T from 'src/theme';

// Plain CSS can't import theme.ts, so the colors this page needs are passed as custom properties.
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
  | { status: 'ok'; results: MatchupResults }
  | { status: 'error'; message: string };

const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
const signed = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}`;
const points100 = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value * 100).toFixed(0)}`;
// a correlation, with a real minus sign like every other number on the page
const corr = (value: number) => value.toFixed(2).replace('-', '−');
const wholePct = (value: number) => `${Math.round(value * 100)}%`;
const oneDecimal = (value: number) => value.toFixed(1);
const points = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value * 100).toFixed(1)}`;

// Green for an edge in the attacker's favor, red against, stronger color for a bigger edge.
// `scale` is the edge that gets full color.
export function edgeColor(edge: number, scale: number): string {
  const strength = Math.min(1, Math.abs(edge) / scale);
  const alpha = (0.08 + 0.72 * strength).toFixed(2);
  return edge >= 0 ? `rgba(46, 125, 50, ${alpha})` : `rgba(198, 40, 40, ${alpha})`;
}

type ScatterPoint = { x: number; y: number; games: number; label: string };

// Line of best fit through the points, each weighted by its games.
export function trend(points: ScatterPoint[]): { slope: number; intercept: number } {
  const total = points.reduce((sum, p) => sum + p.games, 0);
  if (total <= 0) return { slope: 0, intercept: 0 };
  const mx = points.reduce((sum, p) => sum + p.x * p.games, 0) / total;
  const my = points.reduce((sum, p) => sum + p.y * p.games, 0) / total;
  const sxy = points.reduce((sum, p) => sum + p.games * (p.x - mx) * (p.y - my), 0);
  const sxx = points.reduce((sum, p) => sum + p.games * (p.x - mx) ** 2, 0);
  const slope = sxx > 0 ? sxy / sxx : 0;
  return { slope, intercept: my - slope * mx };
}

type ScatterProps = {
  title: string;
  xLabel: string;
  yLabel: string;
  points: ScatterPoint[];
  xFormat: (value: number) => string;
  yFormat: (value: number) => string;
  tip: (point: ScatterPoint) => string; // hover text for one dot
  // true: both axes run the same distance either side of zero (for gaps between two teams)
  centered?: boolean;
  labelExtremes?: boolean; // name the highest and lowest dot
};

// One dot per pairing or team: the model's (or datacard's) number across, the real result up.
const Scatter: React.FC<ScatterProps> = (
  { title, xLabel, yLabel, points, xFormat, yFormat, tip, centered = true, labelExtremes = false },
) => {
  const W = 340, H = 280, left = 44, right = 10, top = 10, bottom = 38;
  if (points.length === 0) return null;
  const range = (values: number[]): [number, number] => {
    if (centered) {
      const reach = Math.max(0.01, ...values.map(Math.abs));
      return [-reach, reach];
    }
    const low = Math.min(...values), high = Math.max(...values);
    const pad = Math.max((high - low) * 0.06, 0.001);
    // padding must not push a scale of chances or wounds below zero
    return [low >= 0 ? Math.max(0, low - pad) : low - pad, high + pad];
  };
  const [x0, x1] = range(points.map(p => p.x));
  const [y0, y1] = range(points.map(p => p.y));
  const sx = (x: number) => left + (x - x0) / (x1 - x0) * (W - left - right);
  const sy = (y: number) => top + (y1 - y) / (y1 - y0) * (H - top - bottom);
  const line = trend(points);
  const yAt = (x: number) => Math.max(y0, Math.min(y1, line.intercept + line.slope * x));
  const byHeight = [...points].sort((p, q) => p.y - q.y);
  const named = labelExtremes && points.length > 1 ? [byHeight[0], byHeight[byHeight.length - 1]] : [];
  return (
    <figure className="Matchup-scatter">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {y0 < 0 && y1 > 0 && <line className="Matchup-axis" x1={left} x2={W - right} y1={sy(0)} y2={sy(0)} />}
        {x0 < 0 && x1 > 0 && <line className="Matchup-axis" x1={sx(0)} x2={sx(0)} y1={top} y2={H - bottom} />}
        {points.map((p, i) => (
          <circle key={i} className="Matchup-dot" cx={sx(p.x)} cy={sy(p.y)} r={3.5}>
            <title>{tip(p)}</title>
          </circle>
        ))}
        <line className="Matchup-trend" x1={sx(x0)} x2={sx(x1)} y1={sy(yAt(x0))} y2={sy(yAt(x1))} />
        {named.map((p, i) => (
          <text
            key={p.label}
            className="Matchup-dotLabel"
            x={Math.max(left + 4, Math.min(W - right - 4, sx(p.x)))}
            y={sy(p.y) + (i === 0 ? 14 : -7)}
            textAnchor={sx(p.x) > (left + W - right) / 2 ? 'end' : 'start'}
          >
            {p.label}
          </text>
        ))}
        <text className="Matchup-tick" x={left} y={H - bottom + 14} textAnchor="start">{xFormat(x0)}</text>
        <text className="Matchup-tick" x={W - right} y={H - bottom + 14} textAnchor="end">{xFormat(x1)}</text>
        <text className="Matchup-tick" x={left - 4} y={top + 10} textAnchor="end">{yFormat(y1)}</text>
        <text className="Matchup-tick" x={left - 4} y={H - bottom} textAnchor="end">{yFormat(y0)}</text>
        <text className="Matchup-axisLabel" x={(left + W - right) / 2} y={H - 6} textAnchor="middle">{xLabel}</text>
        <text
          className="Matchup-axisLabel"
          transform={`translate(12 ${(top + H - bottom) / 2}) rotate(-90)`}
          textAnchor="middle"
        >
          {yLabel}
        </text>
      </svg>
    </figure>
  );
};

// Win rate for each kill-point gap: one bar per gap, the value printed on top.
const WinByKillGap: React.FC<{ title: string; rows: [number, number, number][] }> = ({ title, rows }) => {
  const W = 340, H = 280, left = 10, right = 10, top = 22, bottom = 38;
  const slot = (W - left - right) / rows.length;
  const height = (rate: number) => rate * (H - top - bottom);
  const gapLabel = (gap: number, i: number) =>
    `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${Math.abs(gap)}${i === 0 || i === rows.length - 1 ? '+' : ''}`;
  return (
    <figure className="Matchup-scatter">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {rows.map(([gap, rate, games], i) => (
          <g key={gap}>
            <rect
              className="Matchup-bar"
              x={left + i * slot + 2}
              y={H - bottom - height(rate)}
              width={slot - 4}
              height={Math.max(height(rate), 1)}
              rx={3}
            >
              <title>{`Kill-point gap ${gapLabel(gap, i)}: won ${pct(rate)} of ${games.toLocaleString('en-US')} games`}</title>
            </rect>
            <text className="Matchup-tick" x={left + (i + 0.5) * slot} y={H - bottom - height(rate) - 4} textAnchor="middle">
              {`${Math.round(rate * 100)}%`}
            </text>
            <text className="Matchup-tick" x={left + (i + 0.5) * slot} y={H - bottom + 14} textAnchor="middle">
              {gapLabel(gap, i)}
            </text>
          </g>
        ))}
        <line className="Matchup-axis" x1={left} x2={W - right} y1={H - bottom} y2={H - bottom} />
        <text className="Matchup-axisLabel" x={W / 2} y={H - 6} textAnchor="middle">
          Kill points ahead or behind at the end
        </text>
      </svg>
    </figure>
  );
};

const pairingTip = (unit: string) => (p: ScatterPoint) =>
  `${p.label}: model ${points100(p.x)}, real ${signed(p.y)} ${unit}, ${p.games} games`;

type Row = { team: number; value: number; expected: number; edge: number };

function rowsFor(d: Decomposition, table: number[][], team: number, attacking: boolean): Row[] {
  const rows: Row[] = [];
  for (let other = 0; other < table.length; other++) {
    if (other === team) continue;
    const [a, def] = attacking ? [team, other] : [other, team];
    rows.push({
      team: other,
      value: table[a][def],
      expected: d.attack[a] + d.defence[def] - d.mean,
      edge: d.edge[a][def],
    });
  }
  // best matchups for the selected team first: a high edge when attacking, a low one when defending
  return rows.sort((x, y) => attacking ? y.edge - x.edge : x.edge - y.edge);
}

const MatchupPage: React.FC = () => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [metric, setMetric] = useState<MetricId>('shootKill2');
  const [scenario, setScenario] = useState<ScenarioId>('cards');
  const [selected, setSelected] = useState(0);
  // optional: the page is complete without it, so a failed load just hides the section
  const [loadedValidation, setValidation] = useState<MatchupValidation | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${process.env.PUBLIC_URL || ''}/data/matchups.json`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((results: MatchupResults) => setState({ status: 'ok', results }))
      .catch((e) => {
        if (e.name === 'AbortError') return;
        setState({ status: 'error', message: String(e) });
      });
    fetch(`${process.env.PUBLIC_URL || ''}/data/matchup-validation.json`, { signal: controller.signal })
      .then((r) => r.ok ? r.json() : undefined)
      .then((v: MatchupValidation | undefined) => setValidation(v))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // The sections arrive after first paint, so the browser's own hash scroll has already missed.
  // Once they exist, scroll to the one the URL names (#methodology, #real-results, ...).
  const { hash } = useLocation();
  const loaded = state.status === 'ok';
  const validationLoaded = loadedValidation !== undefined;
  useEffect(() => {
    if (!loaded || hash.length < 2) return;
    let id: string;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch {
      return;
    }
    document.getElementById(id)?.scrollIntoView();
  }, [loaded, validationLoaded, hash]);

  const results = state.status === 'ok' ? state.results : undefined;
  const metricInfo = metrics.find(m => m.id === metric)!;
  const table = useMemo(() => results ? tableFor(results, metric, scenario) : [], [results, metric, scenario]);
  const d = useMemo(() => decompose(table), [table]);
  const names = useMemo(() => results ? results.teams.map(t => teamDisplayName(t.name)) : [], [results]);
  // drawn only when it was computed from this exact table (same scores, same teams in the same order)
  const fingerprint = useMemo(() => results ? matchupsFingerprint(results) : '', [results]);
  const validation = results && loadedValidation
    && validationMatchesTeams(loadedValidation, results.teams.map(t => t.id), fingerprint) ? loadedValidation : undefined;

  const twoAhead = validation?.winByKillGap.find(([gap]) => gap === 2);

  // full color at the edge only the top 2% of pairings exceed, so one outlier doesn't wash out the grid
  const colorScale = useMemo(() => {
    const sizes = d.edge.flatMap((row, a) => row.filter((_, def) => def !== a).map(Math.abs)).sort((x, y) => x - y);
    return sizes.length > 0 ? Math.max(sizes[Math.floor(sizes.length * 0.98)], 0.001) : 1;
  }, [d]);

  const order = useMemo(
    () => names.map((_, i) => i).sort((x, y) => d.attack[y] - d.attack[x]),
    [names, d]);

  function teamButton(team: number) {
    return (
      <button type="button" className="Matchup-teamButton" onClick={() => setSelected(team)}>
        {names[team]}
      </button>
    );
  }

  function matchupTable(caption: string, attacking: boolean) {
    const rows = rowsFor(d, table, selected, attacking);
    return (
      <section>
        <div className="Matchup-tableWrap">
          <table>
            <caption>{caption}</caption>
            <thead>
              <tr>
                <th scope="col">{attacking ? 'Target' : 'Attacker'}</th>
                <th scope="col">Result</th>
                <th scope="col" title="What the two teams' averages predict">Expected</th>
                {attacking
                  ? <th scope="col" title="Result minus expected, in percentage points">Edge</th>
                  : (
                    <th scope="col" title="The attacker's result minus expected, in percentage points. Green means the attacker does worse than expected, which is good for this team.">
                      Attacker&rsquo;s edge
                    </th>
                  )}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.team}>
                  <td>{teamButton(row.team)}</td>
                  <td>{pct(row.value)}</td>
                  <td>{pct(row.expected)}</td>
                  <td style={{ background: edgeColor(attacking ? row.edge : -row.edge, colorScale) }}>
                    {points(row.edge)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const draftCount = results ? results.teams.filter(t => !t.checked).length : 0;

  return (
    <main className="Matchup" style={themeVars}>
      <Seo
        title="Kill Team 2024 Team Matchups: Who Counters Whom | ktcalc"
        description="Every Kill Team 2024 team scored against every other through the ktcalc shoot and fight engines, with the matchup edge separated from general team strength."
        path="/matchups/"
      />
      <h1>Kill Team 2024 team matchups</h1>
      <p className="Matchup-lede">
        Every kill team scored against every other with the same engines as the calculators. Most of any result is
        simply a strong attacker or a tough target. The <strong>edge</strong> column removes both, and shows what is
        left: how much better or worse a team does against one particular opponent than its general strength
        predicts.
      </p>
      <p className="Matchup-lede">
        One pairing in depth:{' '}
        <Link to="/matchups/vespid-stingwings-vs-celestian-insidiants">
          Vespid Stingwings against Celestian Insidiants, shot by shot
        </Link>.
      </p>

      {state.status === 'loading' && <p>Loading&hellip;</p>}
      {state.status === 'error' && (
        <p className="Matchup-error">Could not load the matchup data ({state.message}).</p>
      )}

      {results && (
        <>
          {draftCount > 0 && (
            <p className="Matchup-draft">
              <strong>Draft numbers.</strong> The fielded team for {draftCount} of {results.teams.length} teams
              is a first draft that nobody who plays the team has confirmed yet. Read the table as a rough
              guide, not a ranking.
            </p>
          )}

          <div className="Matchup-controls">
            <label>
              Team
              <select value={selected} onChange={e => setSelected(Number(e.target.value))}>
                {names.map((name, i) => <option key={results.teams[i].id} value={i}>{name}</option>)}
              </select>
            </label>
            <label>
              Measure
              <select value={metric} onChange={e => setMetric(e.target.value as MetricId)}>
                {metrics.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <label>
              Abilities
              <select
                value={scenario}
                disabled={!metricInfo.shooting}
                onChange={e => setScenario(e.target.value as ScenarioId)}
              >
                {(Object.keys(scenarioLabels) as ScenarioId[]).map(id => (
                  <option key={id} value={id}>{scenarioLabels[id]}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="Matchup-help">
            {metricInfo.help}{' '}
            {metricInfo.shooting
              ? 'Averaged over the target in cover and in the open.'
              : 'Melee uses printed weapon rules only; the abilities setting does not apply.'}{' '}
            Across all pairings, attacker strength explains {pct(d.share.attack)} of the variation, target toughness{' '}
            {pct(d.share.defence)}, and the matchup itself {pct(d.share.edge)}.
          </p>

          <h2>{names[selected]}: best and worst matchups</h2>
          <div className="Matchup-pair">
            {matchupTable(`${names[selected]} attacking`, true)}
            {matchupTable(`${names[selected]} defending`, false)}
          </div>

          <h2>All teams</h2>
          <div className="Matchup-tableWrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Team</th>
                  <th scope="col" title="Models in the fielded team used here">Models</th>
                  <th scope="col" title="Average result when this team attacks, across every opponent">Attacking</th>
                  <th scope="col" title="Average result opponents get against this team; lower is tougher">Against it</th>
                </tr>
              </thead>
              <tbody>
                {order.map(team => (
                  <tr key={team} className={team === selected ? 'Matchup-selectedRow' : undefined}>
                    <td>{teamButton(team)}</td>
                    <td>{results.teams[team].models}</td>
                    <td>{pct(d.attack[team])}</td>
                    <td>{pct(d.defence[team])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>Every pairing</h2>
          <p className="Matchup-help" style={{ marginTop: 0 }}>
            Rows attack, columns defend. Color is the edge only. Hover a cell for the numbers; click it, or the
            team&rsquo;s name at the start of its row, to open the attacking team.
          </p>
          <div className="Matchup-tableWrap" style={{ border: 0 }}>
            <table className="Matchup-grid">
              <thead>
                <tr>
                  <td />
                  {names.map((name, def) => (
                    <th key={def} scope="col"><div className="Matchup-gridColHead">{name}</div></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {names.map((name, a) => (
                  <tr key={a}>
                    <th scope="row">{teamButton(a)}</th>
                    {names.map((defName, def) => a === def
                      ? <td key={def} className="Matchup-cell is-self" />
                      : (
                        <td
                          key={def}
                          className={'Matchup-cell' + (a === selected || def === selected ? ' is-highlight' : '')}
                          style={{ background: edgeColor(d.edge[a][def], colorScale) }}
                          title={`${name} attacking ${defName}: ${pct(table[a][def])}, edge ${points(d.edge[a][def])}`}
                          onClick={() => setSelected(a)}
                        />
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="Matchup-legend">
            <span>Worse than expected</span>
            <div
              className="Matchup-legendBar"
              style={{
                background: `linear-gradient(to right, ${edgeColor(-colorScale, colorScale)}, #fff, ${edgeColor(colorScale, colorScale)})`,
              }}
            />
            <span>Better than expected (full color at {points(colorScale)} points)</span>
          </div>

          {validation && (
            <>
              <h2 id="real-results">Checked against real games</h2>
              <p className="Matchup-notes">
                This table tracks who out-kills whom. It does <strong>not</strong> predict who wins. Compared with{' '}
                {validation.games.toLocaleString('en-US')} tournament games ({validation.from} to {validation.to}) from{' '}
                <a href={validation.source.site} target="_blank" rel="noopener noreferrer">
                  {validation.source.name}<span className="sr-only"> (opens in a new tab)</span>
                </a>, across the {validation.pairings} pairings with at least {validation.minGamesPerPairing} games:
              </p>
              <div className="Matchup-tableWrap" style={{ maxWidth: '760px' }}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">This table&rsquo;s number</th>
                      <th scope="col" title="Kill points scored minus kill points conceded, per game">Real kill-score difference</th>
                      <th scope="col">Real win rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Shooting, team against team</td>
                      <td>{corr(validation.strength.shootVsKills)}</td>
                      <td>{corr(validation.strength.shootVsWins)}</td>
                    </tr>
                    <tr>
                      <td>Melee, team against team</td>
                      <td>{corr(validation.strength.meleeVsKills)}</td>
                      <td>{corr(validation.strength.meleeVsWins)}</td>
                    </tr>
                    <tr>
                      <td>Whole-team shooting: every shooter fires once</td>
                      <td>{corr(validation.wholeTeam.shootVsKills)}</td>
                      <td>{corr(validation.wholeTeam.shootVsWins)}</td>
                    </tr>
                    <tr>
                      <td>Shooting and melee, mixed to fit real games</td>
                      <td>{corr(validation.fit.kills.heldOutTeams)}</td>
                      <td>{corr(validation.fit.wins.heldOutTeams)}</td>
                    </tr>
                    <tr>
                      <td>Best any model could score</td>
                      <td>{corr(validation.fit.kills.ceiling)}</td>
                      <td>{corr(validation.fit.wins.ceiling)}</td>
                    </tr>
                    <tr>
                      <td>Shooting matchup edge</td>
                      <td>{corr(validation.edge.shootVsKills)}</td>
                      <td>{corr(validation.edge.shootVsWins)}</td>
                    </tr>
                    <tr>
                      <td>Melee matchup edge</td>
                      <td>{corr(validation.edge.meleeVsKills)}</td>
                      <td>{corr(validation.edge.meleeVsWins)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="Matchup-help">
                Each number is a correlation: 0 is no link with the real result, 1 is a perfect one. For the{' '}
                {validation.biggestEdges.checked} biggest shooting edges here, the real win rate leaned the same way
                in {validation.biggestEdges.sameDirection}. Real matchup-specific win rates vary by{' '}
                {(validation.realEdgeSpread * 100).toFixed(1)} points, and luck alone at these game counts gives{' '}
                {(validation.luckSpread * 100).toFixed(1)}, so real matchup effects are small and hard to measure.
                Games are won on objectives; kills are one part of the score.
              </p>
              <p className="Matchup-help">
                Two more attempts. Counting a whole team&rsquo;s shooting (every shooter fires once, as a share of
                the enemy team) matches real kill scores{' '}
                {validation.wholeTeam.shootVsKills < validation.strength.shootVsKills ? 'worse' : 'no worse'} than
                one shot does ({corr(validation.wholeTeam.shootVsKills)} against{' '}
                {corr(validation.strength.shootVsKills)}). A likely reason: big teams rarely get every gun a
                target. Mixing shooting and melee with the weights that best fit real games, then scoring the mix
                on teams left out of the fit, does{' '}
                {validation.fit.kills.heldOutTeams > validation.strength.shootVsKills ? 'slightly better' : 'no better'}{' '}
                than the plain shooting number for kill scores ({corr(validation.fit.kills.heldOutTeams)} against{' '}
                {corr(validation.strength.shootVsKills)}). For wins it{' '}
                {validation.fit.wins.heldOutTeams > Math.max(validation.strength.shootVsWins, validation.strength.meleeVsWins)
                  ? 'does a little better than shooting or melee alone' : 'does no better than the better of shooting and melee'}{' '}
                ({corr(validation.fit.wins.heldOutTeams)}), still far from the limit in the last row: real
                results are part luck, so no model can reach 1. The gap between that row and the rest is what dice
                maths alone does not explain.
              </p>
            </>
          )}

          {validation && (
            <>
              <h2 id="pairing-effect">Does the pairing matter in real games?</h2>
              <p className="Matchup-notes">
                A little, and this table mostly misses it. Take the real kill-score gap in every pairing.{' '}
                <strong>{pct(validation.killSplit.teams)}</strong> of the variation is one team simply being stronger
                than the other against everyone. <strong>{pct(validation.killSplit.pairing)}</strong> is the pairing
                itself: this team does better or worse against that one than both records predict.{' '}
                <strong>{pct(validation.killSplit.luck)}</strong> is luck. Each dot below is one pairing.
              </p>
              <div className="Matchup-pair">
                <Scatter
                  title={`Overall strength: the model sees it (${corr(validation.strength.shootVsKills)})`}
                  xLabel="Model: two-shot kill gap, points"
                  yLabel="Real kill-score gap"
                  xFormat={points100}
                  yFormat={signed}
                  tip={pairingTip('kill points')}
                  points={validation.points.map(([a, b, games, x, y]) => (
                    { x, y, games, label: `${names[a]} against ${names[b]}` }
                  ))}
                />
                <Scatter
                  title={`Pairing effect: the model misses it (${corr(validation.edge.shootVsKills)})`}
                  xLabel="Model: shooting edge gap, points"
                  yLabel="Real pairing-only kill gap"
                  xFormat={points100}
                  yFormat={signed}
                  tip={pairingTip('kill points')}
                  points={validation.points.map(([a, b, games, , , x, y]) => (
                    { x, y, games, label: `${names[a]} against ${names[b]}` }
                  ))}
                />
              </div>
              <p className="Matchup-help">
                Left: dots climb to the right, so teams the model rates higher do score more kills. Right: the same
                pairings with both teams&rsquo; overall records taken out. The line is nearly flat. The model&rsquo;s
                shooting edge says almost nothing about which pairings really go better or worse. Hover a dot for the
                teams. The number in each title is the correlation.
              </p>
            </>
          )}

          {validation && (
            <>
              <h2 id="kills-and-wins">Why out-killing does not mean winning here</h2>
              <p className="Matchup-notes">
                Game by game, kills matter a lot
                {twoAhead
                  ? <>: finish two kill points ahead and you win {pct(twoAhead[1])} of games.</>
                  : '.'}
                But teams that shoot well score fewer tac op points, by about as much as they gain on kills. The two
                cancel, so the shooting numbers on this page say nothing about who wins. Melee is the one number
                here that leans the same way as real win rates.
              </p>
              <div className="Matchup-pair">
                <WinByKillGap title="Real games: win rate by kill-point gap" rows={validation.winByKillGap} />
                <Scatter
                  title={`Better shooting, fewer tac op points (${corr(validation.strength.shootVsTac)})`}
                  xLabel="Model: two-shot kill gap, points"
                  yLabel="Real tac-op gap"
                  xFormat={points100}
                  yFormat={signed}
                  tip={pairingTip('tac op points')}
                  points={validation.points.map(([a, b, games, x, , , , y]) => (
                    { x, y, games, label: `${names[a]} against ${names[b]}` }
                  ))}
                />
                <Scatter
                  title={`Teams: melee and real win rate (${corr(validation.teamLinks.meleeKillVsWins)})`}
                  xLabel="Model: chance to kill in one fight"
                  yLabel="Real win rate"
                  xFormat={wholePct}
                  yFormat={wholePct}
                  centered={false}
                  labelExtremes
                  tip={p => `${p.label}: melee kill ${pct(p.x)}, real win rate ${pct(p.y)}, ${p.games} games`}
                  points={validation.teams.map(([games, y, , , , x], team) => ({ x, y, games, label: names[team] }))}
                />
                <Scatter
                  title={`Teams: tougher models, more kills (${corr(validation.teamLinks.woundsVsKills)})`}
                  xLabel="Average wounds on the team's datacards"
                  yLabel="Real kill-score gap per game"
                  xFormat={oneDecimal}
                  yFormat={signed}
                  centered={false}
                  labelExtremes
                  tip={p => `${p.label}: ${oneDecimal(p.x)} wounds, real ${signed(p.y)} kill points per game, ${p.games} games`}
                  points={validation.teams.map(([games, , y, , x], team) => ({ x, y, games, label: names[team] }))}
                />
                <Scatter
                  title={`Teams: tougher models, fewer tac op points (${corr(validation.teamLinks.woundsVsTac)})`}
                  xLabel="Average wounds on the team's datacards"
                  yLabel="Real tac-op gap per game"
                  xFormat={oneDecimal}
                  yFormat={signed}
                  centered={false}
                  labelExtremes
                  tip={p => `${p.label}: ${oneDecimal(p.x)} wounds, real ${signed(p.y)} tac op points per game, ${p.games} games`}
                  points={validation.teams.map(([games, , , y, x], team) => ({ x, y, games, label: names[team] }))}
                />
              </div>
              <p className="Matchup-help">
                Bars: the two end bars hold gaps of four or more. Pairing chart: one dot per pairing. Team charts: one
                dot per team, weighted by games played when the line is fitted; the highest and lowest team are
                named. A link between two things is not proof that one causes the other.
              </p>
            </>
          )}

          <h2 id="methodology">Methodology</h2>
          <ol className="Matchup-notes">
            <li>
              <strong>Data.</strong> Operative statlines, weapons and abilities come from{' '}
              <a href={results.source.repo} target="_blank" rel="noopener noreferrer">
                Ballistica Imperialis<span className="sr-only"> (opens in a new tab)</span>
              </a>, used with permission, and were corrected against the official team rules on Warhammer
              Community (the 2 December 2026 update).
            </li>
            <li>
              <strong>Fielded teams.</strong> Each team is scored as one typical list: named operatives and how many
              of each. Every attacker-and-target pair of operatives counts once per model fielded on each side, so
              ten troopers weigh ten times one specialist.
            </li>
            <li>
              <strong>Weapon choice.</strong> An operative uses whichever of its weapons scores best against that
              target. Left out of its options: weapons with a Limited rule (frag and krak grenades, for example),
              bombs, off-board support fire, and guns that reach less than 6&quot;. A grenade launcher is an ordinary
              gun and stays in.
            </li>
            <li>
              <strong>Shooting.</strong> One shot from a full-wounds target, resolved exactly by the{' '}
              <Link to="/rules/combat">shoot engine</Link> and averaged over the target in cover and in the open.
              Damage is capped at the target&rsquo;s wounds, so overkill counts for nothing.
            </li>
            <li>
              <strong>Melee.</strong> One fight the attacking operative starts, both sides at full wounds and playing
              for maximum damage, resolved by the <Link to="/rules/fight">fight engine</Link>:{' '}
              {results.meta.fightSims.toLocaleString('en-US')} simulated fights per pairing with a fixed seed. Printed
              weapon rules only.
            </li>
            <li>
              <strong>Abilities.</strong> Three settings for shooting: weapon stats and rules only; plus each
              operative&rsquo;s own card abilities; plus one team ability each side, where attacker and defender each
              use their single best ploy or equipment effect on every shot. Real games limit that, so the third
              setting is an upper bound. An ability that grows through the game is used at its base strength.
            </li>
            <li>
              <strong>The edge.</strong> For each measure, a pairing&rsquo;s expected result is the attacker&rsquo;s
              average against all teams, plus the average all teams score against the target, minus the overall
              average. The edge is the real result minus that. It is what is left once &ldquo;good guns&rdquo; and
              &ldquo;tough bodies&rdquo; are taken out.
            </li>
            <li>
              <strong>Not modelled.</strong> Movement, range bands, line of sight, objectives, activation order and
              count, and injured operatives. Blast and Torrent are scored against one target, so weapons that hit
              several models are undervalued. {results.meta.unknownRules.length} bespoke weapon rules (Poison,
              Blaze, Soulstrike and similar){results.meta.skippedEffects.length > 0
                ? ` and ${results.meta.skippedEffects.length} abilities`
                : ''} have no equivalent in the engines and are ignored.
            </li>
            <li>
              <strong>Real-games check.</strong> Each pairing&rsquo;s number is the model&rsquo;s result for team A
              against team B minus the reverse, compared with the real kill-score difference and win rate, weighted
              by games played. The fitted mix is a weighted least-squares fit, scored only on teams left out of the
              fit. The limit comes from how much one game&rsquo;s result varies inside a pairing.
            </li>
            <li>
              <strong>Repeatable.</strong> The table is written by a harness in the test suite, and the
              real-results check by a script next to it, so anyone can re-run both and get the same numbers.
            </li>
          </ol>
        </>
      )}
    </main>
  );
};

export default MatchupPage;
