import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const settings = /<script id="goatcounter-settings">([\s\S]*?)<\/script>/.exec(html)?.[1];

interface Counter {
  no_onload: boolean;
  path: () => string;
}

/** Run the page's GoatCounter settings against a given address. */
function counterAt(address: string): Counter {
  const url = new URL(address);
  const window: { goatcounter?: Counter } = {};
  new Function('window', 'location', settings!)(window, { pathname: url.pathname, search: url.search });
  return window.goatcounter!;
}

describe('page view counter', () => {
  it('loads its settings before the counter script', () => {
    expect(settings).toBeDefined();
    expect(html.indexOf('goatcounter-settings')).toBeLessThan(html.indexOf('gc.zgo.at/count.js'));
  });

  it('counts the published game by its path, without the query', () => {
    const counter = counterAt('https://gamestudio42.github.io/void-dominion/?replay=reference-varek');
    expect(counter.no_onload).toBe(false);
    expect(counter.path()).toBe('/void-dominion/');
  });

  it('sends nothing from a shared replay link, whose query holds the match', () => {
    const counter = counterAt('https://gamestudio42.github.io/void-dominion/?replay-data=SECRET');
    expect(counter.no_onload).toBe(true);
  });

  it('sends nothing from a pull request preview', () => {
    const counter = counterAt('https://gamestudio42.github.io/void-dominion/pr-preview/pr-34/');
    expect(counter.no_onload).toBe(true);
  });
});
