// True while a build-time tool is rendering the page to save its HTML: react-snap (the Netlify
// build) or jsdom (scripts/prerender.js, the Cloudflare build, and the unit tests). Work that only
// a visitor needs, and whose result must not be frozen into the saved page, checks this first.
export function isPrerender(): boolean {
  return typeof navigator !== 'undefined' && /ReactSnap|jsdom/i.test(navigator.userAgent);
}
