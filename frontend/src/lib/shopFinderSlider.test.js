import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

test('changing the Shop Finder slider updates the submitted search radius', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  const originalFetch = globalThis.fetch;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let server;
  let root;
  let act;
  try {
    const react = await import('react');
    act = react.act;
    const { createRoot } = await import('react-dom/client');
    const { MemoryRouter } = await import('react-router-dom');
    const { createServer } = await import('vite');
    server = await createServer({
      root: fileURLToPath(new URL('../../', import.meta.url)),
      server: { middlewareMode: true, watch: null, ws: false },
      appType: 'custom',
    });
    const { default: ShopFinder } = await server.ssrLoadModule('/src/pages/ShopFinder.jsx');
    const { default: AuthContext } = await server.ssrLoadModule('/src/context/authContext.js');
    const requests = [];
    globalThis.fetch = async (url) => {
      requests.push(new URL(url, 'http://localhost'));
      return { ok: true, json: async () => ({ shops: [] }) };
    };
    root = createRoot(document.getElementById('root'));
    await act(async () => {
      root.render(react.createElement(MemoryRouter, null,
        react.createElement(AuthContext.Provider, { value: { user: null } },
          react.createElement(ShopFinder))));
    });

    const slider = document.querySelector('input[type="range"]');
    const location = document.querySelector('input[placeholder="48212 or Detroit, MI"]');
    const setValue = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
    assert.equal(slider.value, '50');
    assert.equal(slider.max, '200');
    await act(async () => {
      setValue.call(location, '48212');
      location.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      setValue.call(slider, '175');
      slider.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      slider.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    });
    assert.equal(slider.getAttribute('aria-valuetext'), '175 miles');
    await act(async () => {
      document.querySelector('button[type="submit"]').click();
    });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].searchParams.get('radius_miles'), '175');
    assert.equal(requests[0].searchParams.get('location'), '48212');
  } finally {
    if (root) await act(async () => root.unmount());
    if (server) await server.close();
    dom.window.close();
    globalThis.fetch = originalFetch;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
