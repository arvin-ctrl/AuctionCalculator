# FlipCheck — get it on your phone in 10 minutes

The camera **will not work** from a file you just double-click. Browsers require HTTPS for camera access. So it has to be hosted. GitHub Pages is free and takes about ten minutes.

## Deploy (free, HTTPS, permanent)

1. Create a free account at [github.com](https://github.com) if you don't have one.
2. Click **+ → New repository**. Name it `flipcheck`. Set it to **Public**. Create.
3. On the empty repo page click **uploading an existing file**.
4. Drag in all five files: `index.html`, `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`. Commit.
5. Go to **Settings → Pages**. Under *Source* pick **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
6. Wait about a minute, then open `https://YOUR-USERNAME.github.io/flipcheck/`

That URL is now yours forever. Send it to anyone on your crew.

## Install it on your phone

**iPhone:** open the URL in Safari → Share → *Add to Home Screen*.
**Android:** open in Chrome → menu → *Install app*.

It then launches like an app and works offline.

> **iOS quirk worth knowing:** Apple does not persist camera permission for installed PWAs, so it may ask every launch. If that gets old, just use the URL in Safari instead of the installed icon — the permission sticks there.

## First run — do these three things

1. **Settings → Run connectivity test.** Both NHTSA rows should go green. If they go red, see "If NHTSA is blocked" below.
2. **Settings → Your Shop Numbers.** Set your real labor rate. If you do the work yourself, use your opportunity cost, not `0`. Pricing your own time at zero is how people "make" $800 on a car that ate three weekends.
3. **Settings → Default Repair Costs.** The defaults are mid-range US pricing for a mainstream sedan. They will be **low** for German, luxury, and EV. Spend twenty minutes putting your actual supplier prices in — this is the single highest-value thing you can do to the app.

## Using it at a lot

1. **Vehicle** — scan or type the VIN, hit Decode. Set mileage, title status, keys, lot info.
2. **Damage** — tap severity on anything that's wrong. Costs update live in the footer.
3. **Mechanical** — engine state, symptoms, fluids, dash lights, missing high-ticket parts.
4. **Money** — enter 3+ comps you found. Set your target profit.
5. **Verdict** — your max bid, what you make at each bid level, and whether to walk.

The footer shows recon, max bid, and verdict from every screen. Watch it change as you tap.

**Before you go, on wifi:** open **Known Issues** and load the NHTSA data for the models you expect to see. It's a large download and it caches on the device.

## If NHTSA is blocked

The app has a fallback proxy field in Settings, pre-filled with a public one. If that's unreliable, put up your own Cloudflare Worker (free tier) and paste its URL in:

```js
export default {
  async fetch(req) {
    const target = new URL(req.url).searchParams.get('url');
    if (!target || !/^https:\/\/(vpic\.nhtsa\.dot\.gov|api\.nhtsa\.gov)\//.test(target))
      return new Response('bad target', { status: 400 });
    const r = await fetch(target);
    return new Response(r.body, {
      status: r.status,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
};
```

Then set the proxy field to `https://your-worker.workers.dev/?url=`.

## Your data

Everything is in your browser's `localStorage` on that device. Nothing is uploaded anywhere. That also means **clearing browser data deletes it** — use *Saved → Export backup (JSON)* now and then.

## Updating the app

Edit `index.html`, re-upload it, and **bump `CACHE` in `sw.js`** (`flipcheck-v1` → `flipcheck-v2`). Without that bump the service worker keeps serving the old version.

## Running the test suite

```bash
npm install playwright
node test.mjs
```

35 checks: boot, tab routing, VIN check-digit validation, the max-bid math against hand-computed values, title haircut behaviour, red flag triggers, save/reload persistence, AI prompt generation, and service worker registration.

---

See `SPEC.md` for the full rundown: data sources with 2026 pricing, what's licensable and what isn't, the valuation math, and the build roadmap.
