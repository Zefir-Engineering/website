/*
 * These scripts ship straight to production through jsDelivr @latest, on pages
 * nobody can run a build against. A broken hand-off is silent: the seller still
 * reaches the form, the lead is just attributed to nothing.
 *
 * So the real files are loaded here against a fake DOM and one visitor is sent
 * through every exit a Webflow page has to the seller lead form.
 *
 * Run with: node --test
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';

const DIR = new URL('.', import.meta.url).pathname;
const read = (file) => readFileSync(DIR + file, 'utf8');

const PROPAGATION = ['search_params_propagation.js'];
const REDIRECT = ['landing.js'];

/* jQuery is only used here to register ready-callbacks and to look up elements that never match. */
const jqueryStub = () => ({ length: 0, each() {}, find: () => jqueryStub(), on() {}, keypress() {}, val: () => '' });

/* One page load: the given scripts run against `href` and a document holding `links`. */
const loadPage = (href, links, scripts) => {
  const location = new URL(href);
  let redirectedTo = null;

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

  const windowLocation = {
    origin: location.origin,
    search: location.search,
    pathname: location.pathname,
    get href() {
      return location.href;
    },
    set href(value) {
      redirectedTo = value;
    },
  };

  const document = { cookie: '', querySelectorAll: (selector) => (selector === 'a' ? anchors : []) };
  const window = { location: windowLocation, document };
  const sandbox = {
    window,
    document,
    location: windowLocation,
    localStorage: { setItem() {} },
    URL,
    URLSearchParams,
    $: (argument) => (typeof argument === 'function' ? argument() : jqueryStub()),
  };

  runInNewContext(scripts.map(read).join('\n;\n'), sandbox);

  return {
    hrefs: anchors.map((anchor) => anchor.href),
    followCta: () => {
      sandbox.window.zefirRedirectToSellerLeadForm();
      return redirectedTo;
    },
  };
};

const paramsOn = (url) => Object.fromEntries(new URL(url, 'https://www.zefir.fr').searchParams);
const SLF = '/offre/demande/v2';

describe('a visitor arriving from a campaign', () => {
  it('reaches the form with the campaign untouched and the page identified', () => {
    const { hrefs } = loadPage(
      `https://www.zefir.fr/lp/vendre-vite?utm_source=adwords&utm_campaign=q3&gclid=abc`,
      [SLF],
      PROPAGATION
    );

    assert.deepEqual(paramsOn(hrefs[0]), {
      utm_source: 'adwords',
      utm_campaign: 'q3',
      gclid: 'abc',
      landing_page: 'lp/vendre-vite',
    });
  });

  it('keeps being attributed to the page it landed on after browsing elsewhere', () => {
    const { hrefs } = loadPage('https://www.zefir.fr/a-propos?landing_page=lp/vendre-vite', [SLF], PROPAGATION);

    assert.equal(paramsOn(hrefs[0]).landing_page, 'lp/vendre-vite');
  });
});

describe('a visitor arriving with no campaign', () => {
  it('still identifies the page, and adds nothing else', () => {
    const { hrefs } = loadPage('https://www.zefir.fr/lp/vendre-vite', [SLF], PROPAGATION);

    assert.deepEqual(paramsOn(hrefs[0]), { landing_page: 'lp/vendre-vite' });
  });

  it('names the home page rather than sending an empty slug', () => {
    const { hrefs } = loadPage('https://www.zefir.fr/', [SLF], PROPAGATION);

    assert.equal(paramsOn(hrefs[0]).landing_page, 'index');
  });
});

describe('links that already carry their own parameters', () => {
  it('keep their value, exactly once', () => {
    // Three landing pages link to the form with ?redirect=pricing_platform. Appending the page's
    // own parameters on top would leave two, and the form reads whichever comes first.
    const { hrefs } = loadPage(
      'https://www.zefir.fr/lp/vendre-rapidement?utm_source=facebook&redirect=other',
      [`${SLF}?redirect=pricing_platform`],
      PROPAGATION
    );

    assert.deepEqual([...new URL(hrefs[0]).searchParams.getAll('redirect')], ['pricing_platform']);
    assert.equal(paramsOn(hrefs[0]).utm_source, 'facebook');
  });
});

describe('links that leave the site', () => {
  it('are left alone', () => {
    const external = ['https://calendly.com/conseiller-zefir/questions', '#top', 'mailto:contact@zefir.fr'];
    const { hrefs } = loadPage('https://www.zefir.fr/lp/vendre-vite', external, PROPAGATION);

    assert.deepEqual(hrefs, external);
  });
});

describe('the address form and the sticky CTA', () => {
  // Both hand off through redirectToSellerLeadForm rather than location.pathname, which could
  // only ever keep the query string it was given.
  it('carry the campaign and the page to the form', () => {
    const page = loadPage('https://www.zefir.fr/lp/vendre-vite?utm_source=crm&utm_content=email_j1', [], REDIRECT);
    const destination = page.followCta();

    assert.equal(new URL(destination).pathname, SLF);
    assert.deepEqual(paramsOn(destination), {
      utm_source: 'crm',
      utm_content: 'email_j1',
      landing_page: 'lp/vendre-vite',
    });
  });

  it('never overwrite a landing_page the campaign set itself', () => {
    const page = loadPage('https://www.zefir.fr/lp/vendre-vite?landing_page=crm_special', [], REDIRECT);

    assert.equal(paramsOn(page.followCta()).landing_page, 'crm_special');
  });
});
