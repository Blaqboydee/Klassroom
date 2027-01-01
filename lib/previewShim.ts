// lib/previewShim.ts — script injected at the top of every HTML preview.
//
// The preview runs in a sandboxed iframe with an opaque origin (no
// allow-same-origin), so the browser refuses it real storage: touching
// window.localStorage throws a SecurityError and student code that saves
// scores, todos or settings crashes. This swaps in working in-memory
// localStorage / sessionStorage for the life of the preview. Data is not shared
// with Klassroom and is gone when the preview reloads.

const SHIM = `(function () {
  function makeStorage() {
    var data = Object.create(null);
    var api = {
      getItem: function (k) { k = String(k); return k in data ? data[k] : null; },
      setItem: function (k, v) { data[String(k)] = String(v); },
      removeItem: function (k) { delete data[String(k)]; },
      clear: function () { data = Object.create(null); },
      key: function (i) { var ks = Object.keys(data); return i >= 0 && i < ks.length ? ks[i] : null; }
    };
    // configurable: a Proxy may only hide/report properties that aren't locked on its target
    Object.defineProperty(api, "length", { get: function () { return Object.keys(data).length; }, configurable: true });
    // Also support localStorage.score = 5 / localStorage["score"] / Object.keys(localStorage)
    return new Proxy(api, {
      get: function (t, p) { if (p in t) return t[p]; return typeof p === "string" && p in data ? data[p] : undefined; },
      set: function (t, p, v) { if (p in t) return false; data[String(p)] = String(v); return true; },
      deleteProperty: function (t, p) { delete data[String(p)]; return true; },
      has: function (t, p) { return p in t || p in data; },
      ownKeys: function () { return Object.keys(data); },
      getOwnPropertyDescriptor: function (t, p) {
        if (typeof p === "string" && p in data) return { value: data[p], writable: true, enumerable: true, configurable: true };
        return undefined;
      }
    });
  }
  ["localStorage", "sessionStorage"].forEach(function (name) {
    var works = false;
    try { var s = window[name]; s.setItem("__klassroom__", "1"); s.removeItem("__klassroom__"); works = true; } catch (e) {}
    if (works) return;
    try { Object.defineProperty(window, name, { value: makeStorage(), configurable: true, enumerable: true, writable: false }); } catch (e) {}
  });
})();`;

/** Put the storage shim first inside <head> (or the document) so it runs before any student script. */
export function injectPreviewShim(html: string): string {
  const tag = `<script data-klassroom-preview>${SHIM}</script>`;
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, (m) => `${m}${tag}`);
  if (/<html\b[^>]*>/i.test(html)) return html.replace(/<html\b[^>]*>/i, (m) => `${m}<head>${tag}</head>`);
  return `${tag}${html}`;
}
