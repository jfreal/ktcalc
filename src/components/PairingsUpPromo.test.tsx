import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { render, screen, fireEvent } from '@testing-library/react';

import PairingsUpPromo from 'src/components/PairingsUpPromo';

afterEach(() => {
  window.localStorage.clear();
});

it('links to Pairings Up in a new tab', () => {
  render(<PairingsUpPromo />);
  const link = screen.getByRole('link', { name: /Start a Kill Team league/i });
  expect(link.getAttribute('href')).toMatch(/^https:\/\/pairingsup\.com\//);
  expect(link.getAttribute('target')).toBe('_blank');
});

it('hides and stays hidden after dismissal', () => {
  const { unmount } = render(<PairingsUpPromo />);
  fireEvent.click(screen.getByRole('button', { name: /Hide the Pairings Up banner/i }));
  expect(screen.queryByRole('link', { name: /Start a Kill Team league/i })).toBeNull();
  unmount();

  render(<PairingsUpPromo />);
  expect(screen.queryByRole('link', { name: /Start a Kill Team league/i })).toBeNull();
});

it('starts visible so hydration matches the prerendered banner', () => {
  window.localStorage.setItem('auspexPromoDismissed', '1');
  const html = ReactDOMServer.renderToString(<PairingsUpPromo />);
  expect(html).toMatch(/Start a Kill Team league/);
});
