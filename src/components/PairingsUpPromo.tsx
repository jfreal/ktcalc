import React, { useEffect, useState } from 'react';
import { Container } from 'react-bootstrap';

import 'src/components/PairingsUpPromo.css';

// Cross-promo strip for Pairings Up (formerly Auspex Fatalis), the league app
// from the same author. Sits directly under the header on every route.
// Dismissal is a per-browser convenience only, so storage failures (private
// mode, blocked site data) just mean the strip shows again. The storage key
// keeps its old name so anyone who hid the Auspex banner stays opted out.
const DISMISS_KEY = 'auspexPromoDismissed';
const PAIRINGS_UP_URL = 'https://pairingsup.com/?utm_source=ktcalc&utm_medium=banner';

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

// The Pairings Up mark: two facing chevrons, drawn from the same outline as
// the app's own logo (auxf `PairingsMark`), in its colours for a dark ground.
const CHEVRON = 'M0 0 H63 L227 164 V212 L63 376 H0 V296 L108 188 L0 80 Z';

const PairingsUpMark: React.FC = () => (
  <svg
    className='PairingsUpPromo-logo'
    viewBox='-16 -16 529 408'
    width={23}
    height={18}
    aria-hidden='true'
    focusable='false'
  >
    <path fill='#efe6d2' d={CHEVRON} />
    <g transform='translate(497 0) scale(-1 1)'>
      <path fill='#cc7168' d={CHEVRON} />
    </g>
  </svg>
);

const PairingsUpPromo: React.FC = () => {
  // Start visible to match the react-snap prerendered HTML, then apply a
  // stored dismissal after hydration so the first client render agrees.
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (readDismissed()) {
      setDismissed(true);
    }
  }, []);

  if (dismissed) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore: the strip is hidden for this visit either way
    }
  };

  return (
    <aside className='PairingsUpPromo' aria-label='Pairings Up'>
      <Container className='PairingsUpPromo-container'>
        <PairingsUpMark />
        <span className='PairingsUpPromo-text'>
          <strong>Pairings Up</strong>
          <span className='PairingsUpPromo-pitch'>
            {' '}runs your Kill Team league: schedule, scores, standings and finals.
          </span>
        </span>
        <a
          className='PairingsUpPromo-link'
          href={PAIRINGS_UP_URL}
          target='_blank'
          rel='noopener noreferrer'
        >
          Start a Kill Team league &rarr;
          <span className='sr-only'> (opens in a new tab)</span>
        </a>
        <button
          type='button'
          className='PairingsUpPromo-close'
          aria-label='Hide the Pairings Up banner'
          onClick={dismiss}
        >
          &times;
        </button>
      </Container>
    </aside>
  );
};

export default PairingsUpPromo;
