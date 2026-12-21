import React from 'react';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from 'src/App';

// App imports RuleDocPage, which imports react-markdown / remark-gfm. Those
// packages are ESM and CRA's Jest does not transform them.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div data-testid="md">{children}</div>,
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(global as unknown as { ResizeObserver: typeof ResizeObserverStub }).ResizeObserver = ResizeObserverStub;

it('app renders without crashing', () => {
  render(<BrowserRouter><App /></BrowserRouter>);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Kill Team 2024 Shooting Calculator');
  expect(screen.queryByText('Something went wrong:')).toBeNull();
});
