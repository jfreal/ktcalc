import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RuleDocPage, { MarkdownLink, extractToc, isMarkdownResponse, splitLastUpdated } from 'src/components/RuleDocPage';

// react-markdown / remark-gfm are ESM and are not transformed by CRA's Jest, so
// stub them. The stub renders the raw children, which is enough to assert the
// fetched Markdown reached the renderer; Markdown->HTML rendering is exercised
// in the browser, not here.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div data-testid="md">{children}</div>,
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));

// Smoke tests for the /rules/* pages. fetch is mocked so we exercise the
// loading -> ok and loading -> error transitions without hitting public/rules/.
function renderDoc(file = 'COMBAT_RULES.md', url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <RuleDocPage file={file} />
    </MemoryRouter>,
  );
}

describe('RuleDocPage', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    jest.restoreAllMocks();
  });

  function markdownResponse(text: string, contentType = 'text/markdown') {
    return {
      ok: true,
      status: 200,
      headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null) },
      text: () => Promise.resolve(text),
    };
  }

  it('fetches the doc and passes its content to the renderer', async () => {
    global.fetch = jest.fn().mockResolvedValue(markdownResponse('# Combat Rules')) as unknown as typeof fetch;

    renderDoc();
    const md = await screen.findByTestId('md');
    expect(md.textContent).toContain('# Combat Rules');
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/rules/COMBAT_RULES.md'),
      expect.anything(),
    );
  });

  it('sets the /rules/combat/ title and description from what the page covers', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: () => Promise.resolve('# Combat Rules'),
    }) as unknown as typeof fetch;

    renderDoc('COMBAT_RULES.md');
    await screen.findByTestId('md');
    const description =
      document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
    expect(document.title).toBe('Kill Team 2024 Combat Rules: Defense Dice & Cover | ktcalc');
    expect(document.title.length).toBeLessThan(60);
    expect(description).toBe(
      'Kill Team 2024 combat rules: every operative rolls 3 defense dice. How saves cancel hits, and how cover, Piercing, Obscured and Feel No Pain change it.',
    );
    expect(description.length).toBeLessThan(155);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://ktcalc.com/rules/combat/',
    );
  });

  // /rules/weapon/ is a search landing page (Search Console ticket, Dec 2026):
  // lead with the topic and keep the title and description inside the lengths
  // a results page shows.
  it('gives /rules/weapon/ a search-sized title and description', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      markdownResponse('# Kill Team 2024 Weapon Rules'),
    ) as unknown as typeof fetch;

    renderDoc('WEAPON_RULES.md');
    await screen.findByTestId('md');
    const description = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
    expect(document.title).toBe('Kill Team 2024 Weapon Rules: Lethal, Piercing & More');
    expect(document.title.length).toBeLessThan(60);
    expect(description.startsWith('What each Kill Team 2024 weapon rule does')).toBe(true);
    expect(description.length).toBeLessThan(155);
  });

  it('shows an error message when the fetch fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: () => Promise.resolve(''),
    }) as unknown as typeof fetch;

    renderDoc('MISSING.md');
    await waitFor(() => expect(screen.getByText(/Could not load this document/i)).toBeTruthy());
  });

  // Hosts with SPA fallback answer a missing /rules/*.md with index.html and 200.
  it('shows an error message when a 200 response is the HTML shell', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'text/html' : null) },
      text: () => Promise.resolve('<!DOCTYPE html><html lang="en"><head></head><body></body></html>'),
    }) as unknown as typeof fetch;

    renderDoc('MISSING.md');
    await waitFor(() => expect(screen.getByText(/Could not load this document/i)).toBeTruthy());
    expect(screen.queryByTestId('md')).toBeNull();
  });

  // The rules docs cross-link each other with absolute in-app paths. Those must render
  // as router links, or clicking one reloads the whole app instead of navigating.
  describe('MarkdownLink', () => {
    function renderLink(href?: string) {
      return render(
        <MemoryRouter>
          <MarkdownLink href={href}>text</MarkdownLink>
        </MemoryRouter>,
      );
    }

    it('renders an in-app path as a router link (no reload, no new tab)', () => {
      renderLink('/rules/retained-vs-modified');
      const a = screen.getByRole('link');
      expect(a.getAttribute('href')).toBe('/rules/retained-vs-modified');
      expect(a.getAttribute('target')).toBeNull();
    });

    it('renders an external link as a plain new-tab anchor', () => {
      renderLink('https://example.com/x');
      const a = screen.getByRole('link');
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toContain('noopener');
    });

    it('treats protocol-relative URLs as external, not in-app', () => {
      renderLink('//example.com/x');
      expect(screen.getByRole('link').getAttribute('target')).toBeNull();
    });

    it('leaves an in-page hash as a plain anchor', () => {
      renderLink('#reproducing-this');
      const a = screen.getByRole('link');
      expect(a.getAttribute('href')).toBe('#reproducing-this');
      expect(a.getAttribute('target')).toBeNull();
    });
  });

  it('scrolls to the url hash once the document has loaded', async () => {
    const el = document.createElement('h2');
    el.id = 'reproducing-this';
    const scrollIntoView = jest.fn();
    el.scrollIntoView = scrollIntoView;
    document.body.appendChild(el);
    try {
      global.fetch = jest.fn().mockResolvedValue(
        markdownResponse('## Reproducing this'),
      ) as unknown as typeof fetch;

      renderDoc('WEAPON_BALANCE.md', '/rules/weapon-balance#reproducing-this');
      await screen.findByTestId('md');
      expect(scrollIntoView).toHaveBeenCalled();
    } finally {
      document.body.removeChild(el);
    }
  });

  it('always offers a back link to the help hub', async () => {
    global.fetch = jest.fn().mockResolvedValue(markdownResponse('# X')) as unknown as typeof fetch;

    renderDoc();
    const backLinks = await screen.findAllByRole('link', { name: /Back to How it works/i });
    expect(backLinks.length).toBeGreaterThanOrEqual(1);
    backLinks.forEach((link) => expect(link.getAttribute('href')).toBe('/help'));
  });
});

describe('isMarkdownResponse', () => {
  it('accepts text/markdown even when the body is empty', () => {
    expect(isMarkdownResponse('text/markdown; charset=UTF-8', '')).toBe(true);
  });

  it('accepts a body that does not start with < when the type is missing', () => {
    expect(isMarkdownResponse(null, '# Combat Rules')).toBe(true);
  });

  it('rejects the SPA HTML shell served for a missing doc', () => {
    expect(isMarkdownResponse('text/html', '<!DOCTYPE html><html lang="en">')).toBe(false);
  });
});

describe('splitLastUpdated', () => {
  it('pulls the trailing last-updated line out of the body', () => {
    const { body, lastUpdated } = splitLastUpdated('# T\n\nText\n\n---\n\n*Last updated: September 2026*\n');
    expect(lastUpdated).toBe('September 2026');
    expect(body).not.toContain('Last updated');
    expect(body).toContain('Text');
  });

  it('leaves a doc without one unchanged', () => {
    expect(splitLastUpdated('# T\n\nText\n')).toEqual({ body: '# T\n\nText\n' });
  });
});

describe('extractToc', () => {
  it('lists H2s with the same ids rehypeHeadingIds assigns', () => {
    const md = [
      '# Title',
      '## Defense Mechanics',
      '### Cover',
      '## `Code` and **bold**',
      '```',
      '## not a heading',
      '```',
      '## Defense Mechanics',
      '## `fail_to_norm` and _emphasis_',
      '````',
      '```',
      '## still inside the four-backtick block',
      '````',
    ].join('\n');
    expect(extractToc(md)).toEqual([
      { id: 'defense-mechanics', text: 'Defense Mechanics' },
      { id: 'code-and-bold', text: 'Code and bold' },
      { id: 'defense-mechanics-1', text: 'Defense Mechanics' },
      { id: 'fail_to_norm-and-emphasis', text: 'fail_to_norm and emphasis' },
    ]);
  });
});

