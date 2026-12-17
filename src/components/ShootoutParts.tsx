import React from 'react';

import { ShootoutOutcome } from 'src/matchup/ShootoutResults';

// Pieces the published shootout tables and the live calculator both show.

export const pct = (value: number) => `${Math.round(value * 100)}%`;
export const oneDecimal = (value: number) => value.toFixed(1);

// Who ends ahead, as one bar: Vespids from the left, Insidiants from the right, ties in between.
export const AheadBar: React.FC<{ run: ShootoutOutcome }> = ({ run }) => (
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

// Operatives killed, and the share of each team that is, by the end of each turning point.
export const KillsTable: React.FC<{ run: ShootoutOutcome }> = ({ run }) => (
  <div className="Matchup-tableWrap">
    <table>
      <thead>
        <tr>
          <th scope="col">By the end of</th>
          {run.a.kills.map((_, tp) => <th key={tp} scope="col">Turning point {tp + 1}</th>)}
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Insidiants killed by Vespids</td>
          {run.a.kills.map((kills, tp) => <td key={tp}>{oneDecimal(kills)}</td>)}
        </tr>
        <tr>
          <td>Vespids killed by Insidiants</td>
          {run.b.kills.map((kills, tp) => <td key={tp}>{oneDecimal(kills)}</td>)}
        </tr>
        <tr>
          <td>Share of the Insidiant team killed</td>
          {run.a.killShare.map((share, tp) => <td key={tp}>{pct(share)}</td>)}
        </tr>
        <tr>
          <td>Share of the Vespid team killed</td>
          {run.b.killShare.map((share, tp) => <td key={tp}>{pct(share)}</td>)}
        </tr>
      </tbody>
    </table>
  </div>
);
