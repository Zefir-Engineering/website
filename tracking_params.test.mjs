/*
 * These scripts ship straight to production through jsDelivr @latest, on pages nobody can run a
 * build against, so the tracking a campaign paid for breaks silently: the seller still reaches the
 * form, the lead is just attributed to the wrong thing.
 *
 * The real script is loaded here against a fake DOM and one visitor is sent through.
 *
 * Run with: node --test
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';

const SCRIPT = readFileSync(new URL('./search_params_propagation.js', import.meta.url).pathname, 'utf8');
const SLF = '/offre/demande/v2';

/* One page load at `href`, with `links` in the document; returns their rewritten hrefs. */
const loadPage = (href, links) => {
  const location = new URL(href);

  const anchors = links.map((initial) => {
    let current = initial;
    return {
      getAttribute: () => current,
      setAttribute: (_name, value) => {
        current = value;
      },
      get href() {
        return current;
      },
    };
  });

  const window = { location: { href: location.href, origin: location.origin } };
  const document = { querySelectorAll: (selector) => (selector === 'a' ? anchors : []) };

  runInNewContext(SCRIPT, {
    window,
    document,
    URL,
    URLSearchParams,
    $: (argument) => (typeof argument === 'function' ? argument() : {}),
  });

  return anchors.map((anchor) => anchor.href);
};

const paramsOn = (url) => Object.fromEntries(new URL(url, 'https://www.zefir.fr').searchParams);

describe('a visitor arriving from a campaign', () => {
  it('carries their parameters onto the links they can click', () => {
    const [href] = loadPage('https://www.zefir.fr/lp/vendre-vite?utm_source=adwords&utm_campaign=q3&gclid=abc', [SLF]);

    assert.deepEqual(paramsOn(href), { utm_source: 'adwords', utm_campaign: 'q3', gclid: 'abc' });
  });

  it('leaves external, anchor and mailto links alone', () => {
    const untouched = ['https://calendly.com/conseiller-zefir/questions', '#top', 'mailto:contact@zefir.fr'];
    const hrefs = loadPage('https://www.zefir.fr/lp/vendre-vite?utm_source=adwords', untouched);

    assert.deepEqual(hrefs, untouched);
  });
});

describe('a link that already carries a parameter', () => {
  it('keeps its own value, exactly once', () => {
    // Several landing pages link to the form with ?redirect=pricing_platform. Appending the page's
    // parameters on top left two, and the reader takes whichever comes first.
    const [href] = loadPage('https://www.zefir.fr/lp/vendre-rapidement?utm_source=facebook&redirect=other', [
      `${SLF}?redirect=pricing_platform`,
    ]);

    assert.deepEqual([...new URL(href).searchParams.getAll('redirect')], ['pricing_platform']);
    assert.equal(paramsOn(href).utm_source, 'facebook');
  });
});

describe('a visitor arriving with nothing', () => {
  it('leaves every link untouched', () => {
    const hrefs = loadPage('https://www.zefir.fr/lp/vendre-vite', [SLF, '/a-propos']);

    assert.deepEqual(hrefs, [SLF, '/a-propos']);
  });
});
