# FlipCheck — Full Rundown

A field tool for buying cars at auctions and junkyards. Scan a VIN, log what's wrong with it, get a defensible maximum bid before the hammer drops.

Built July 2026. All data sources verified live this month.

---

## 1. The uncomfortable part, first

**You cannot buy the number you actually want.** Manheim MMR, Black Book, and J.D. Power Values are the wholesale books dealers bid against. All three are B2B-only with unpublished pricing and no self-serve path. Manheim's MMR Additional Terms (v3, dated 3-5-2026) say it outright: *"Under no circumstances shall Cox Data Output be made available in a consumer-facing website, application or other consumer-accessible source."* Any app that promises you MMR is either lying or getting shut down.

**What's actually reachable at $0–50/month is retail asking prices and realized salvage auction prices.** Asking prices run 15–25% above what cars sell for, and retail runs 25–40% above wholesale. So the app cannot hand you a wholesale value. What it can do — and what actually makes money — is work backward from *your* realistic exit price through *your* real costs to a maximum bid. That is a better tool than a book value anyway, because MMR doesn't know your labor rate, your storage cost, or that you already have a spare transmission on the shelf.

**Second uncomfortable part: "AI tells you what breaks on this car" is the weakest feature you asked for, unless it's grounded.** An LLM asked cold will confidently invent a specific failure for a low-volume trim. But NHTSA publishes every consumer complaint ever filed, free, tagged by component. Count them and you get the answer from evidence: for a 2003 Accord that's 2,013 complaints sorted into POWER TRAIN, AIR BAGS, ENGINE, and so on, with real counts. That's not an AI feature, it's a query — and it's strictly better than one. The AI layer sits on top and reasons over those counts instead of its own memory.

---

## 2. Web app vs. native app

**Ship a PWA.** Reasons, in order of weight:

| | PWA | Native |
|---|---|---|
| Distribution | Send a URL. Anyone on your crew has it in 10 seconds. | App Store review, TestFlight, or sideloading for each person |
| Camera / VIN scan | Works. `getUserMedia` has worked in standalone iOS PWAs since 13.4, torch since ~17.5 | Works, marginally better |
| Updates | Push to the repo, everyone has it | Resubmit, wait, hope people update |
| Cost | $0 | $99/yr Apple + $25 Google, plus build tooling |
| Offline | Service worker caches the app; your data is on-device | Better, but only marginally for this use case |

**The one real PWA weakness on iOS:** camera permission is not persisted for installed PWAs, so it re-prompts most launches. Annoying, not blocking. The escape hatch is to run it in Safari rather than installed, which keeps the permission grant.

Go native later only if you find yourself in dead-signal steel buildings often enough that offline photo sync matters. Wrap the same web app in Capacitor at that point — you won't rewrite anything.

---

## 3. Field list — everything the app captures

### Identity
VIN (scanned or typed, ISO 3779 check digit validated) · year · make · model · trim/series · body class · drive type · displacement · cylinders · fuel type · transmission · curb weight

### Odometer & title — the biggest value levers
Mileage · odometer status (actual / not actual / exceeds mechanical limits / broken) · **title status** (clean, salvage, rebuilt, flood, lemon, junk/COD, bill of sale only, no title, parts-only) · title state · title in hand vs. auction holds 15–30 days · keys (2+ / 1 / none)

Title status alone drives a preset haircut: salvage ~45%, flood ~55%, rebuilt ~30%, parts-only ~85%. Editable, because your market isn't the national average.

### Lot context
Source (Copart / IAA / public auction / dealer auction / junkyard / tow yard / private / gov surplus) · lot # · sale date · location · **primary damage code** using the auction taxonomy (front end, rear end, side, all over, rollover, undercarriage, hail, water/flood, burn-engine, burn-interior, vandalism, mechanical, stripped, missing parts, biohazard) · secondary damage · run-and-drive verified / starts / won't start / airbags deployed / cat missing / engine or trans removed · auction's estimated retail value (captured for reference and ignored by the math, because it's inflated)

### Structural — separate section, checked first
Frame/unibody clean vs. suspect vs. confirmed, then itemized: frame rack pull & measure · inner apron/wheelhouse · frame rail section · A/B/C pillar · floor pan section · strut tower

### Body panels — 19 items, each with a severity
Front bumper · hood · grille · radiator support · radiator/condenser · L/R fender · 4 doors · L/R quarter panel · rocker · roof · trunk/hatch · rear bumper · L/R mirror.
Severity: OK → Scratch (35% of cost) → Dent (70%) → Damaged (100%) → Missing (115%).

### Glass, lighting, wheels
Windshield · back glass · door glass · L/R headlight · taillight · wheels · tire set. Severity: OK → Chip/crack → Broken → Missing. Plus worst-corner tread depth.

### Rust
Level (none / surface / scaling / **perforation**) and location (rockers, quarters, arches, floor pan, frame rails, subframe, brake & fuel lines, strut towers). Perforation in rockers or rails is a structural repair, not cosmetic — the app flags it as a stop.

### Mechanical
Engine state (runs & drives / runs not driven / cranks no start / no crank / seized / not tested) · noises and smoke (rod knock, lifter tick, chain rattle, turbo whine, blue/white/black smoke, misfire, overheats, exhaust bubbles in coolant) · fluids (milky oil, oil in coolant, burnt trans fluid, low oil, leaks) · airbags & SRS · suspension per corner · steering rack · brakes · A/C · catalytic converter · battery · alternator · starter · head gasket · used engine · used transmission · key programming · ECU/BCM

### Dash & codes
11 warning lights · OBD-II codes typed in · state emissions/inspection requirement

### Missing high-ticket items
Cat converter · battery · wheels · airbags cut out · head unit · engine harness cut · ECU · degraded or missing HV battery

### Interior
Seats · dash pad · headliner · carpet · steering wheel + clockspring · infotainment · odor remediation · trim. Plus a dedicated **flood evidence** checklist: water line, silt in crevices, musty odor, rust on seat rails, corroded connectors, spare well dry.

### Money
3+ comps (price / mileage / source) · asking→selling discount % · title haircut % · realistic sale price · parts (auto) · labor hours × your rate (auto) · paint per panel (auto) · tires · mechanical · detail · misc · **contingency %** · buyer premium % · sales tax % · flat auction fees · transport · title & reg · broker fee · listing fees · days to sell · holding cost per day · target profit

---

## 4. How the max-bid math works

This is the part most flipper apps get wrong. Auction fees scale with the bid, so you can't just subtract them — you have to solve for the bid.

```
recon      = (parts + labor + paint + tires + mech + detail + misc) × (1 + contingency%)
sale       = median_comp × (1 − asking_discount%) × (1 − title_haircut%)
budget     = sale − selling_fees − (days × holding/day) − recon
             − transport − title − broker − target_profit

MAX BID    = (budget − flat_auction_fees) ÷ (1 + buyer_premium% + tax%)
```

Verified: at exactly the max bid, profit equals your target profit to the dollar. Below it, profit rises. That's the whole guarantee.

Then three things get layered on:

**Sensitivity table.** Profit and ROI at 50%, 70%, 85%, 100%, 115%, 130% of your max. You look at this before the lane opens so you know your walk-away number instead of discovering it mid-auction.

**Verdict.** BID if bidding 30% under your ceiling still nets >18% margin. THIN if it only works at the ceiling. WALK if the max is under $300 or negative.

**Three exits.** Retail flip vs. part out + scrap the hulk vs. scrap whole. Each with its own net and its own max bid. On rough cars the parts exit often beats the retail exit, and knowing that legitimately raises your safe bid. Scrap defaults to $165/ton — the July 2026 midpoint for a complete junk car delivered ($120–$225 range from actual yard quotes on iScrapApp; mill-delivered shredded is $419/tonne but you'll never see that).

---

## 5. Red flags the app raises automatically

Confirmed frame damage · rust perforation · any flood evidence · milky oil or oil in coolant · rod knock · seized engine · airbags deployed · cat converter missing · no key · no title · SRS light on · odometer not actual · EV/hybrid (HV battery can exceed the car's value and isn't visible) · contingency under 15% · fewer than 3 comps.

Each one comes with the *reason*, not just the flag — so it's useful at 6am at a lot when you're tired.

---

## 6. Data sources — what's in, what's out, what it costs

### Wired in and free, no API key

| Source | Endpoint | What you get |
|---|---|---|
| NHTSA vPIC | `vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/{vin}?format=json` | ~140 fields per VIN. **Always returns HTTP 200** — failure is inside `ErrorCode`, never trust the status code |
| NHTSA Complaints | `api.nhtsa.gov/complaints/complaintsByVehicle?make=&model=&modelYear=` | Every complaint, tagged by component. Note the keys are **lowercase** here (`count`/`results`) and **capitalized** on vPIC — that inconsistency is the #1 integration gotcha |
| NHTSA Recalls | `api.nhtsa.gov/recalls/recallsByVehicle?...` | Campaign #, component, summary, remedy, park-it flags. Keys are `Count`/`Message`/**`results`** — lowercase results, capitalized siblings |

Complaints have **no pagination** — one model year can be several MB in a single response. The app caches the aggregate on-device and discards the raw payload. Pull it on wifi before you leave.

### Worth adding later, priced

| Provider | Free tier | Entry paid | Gets you |
|---|---|---|---|
| **MarketCheck** | 500 calls/mo, 100-mile radius cap | $299/mo + per-call | Best retail comps engine. Auction inventory $0.008/call, private party $0.01, VIN price history $0.006 (6 years back) |
| **Vehicle Databases** | 15 credits, no card | $50 one-time / 200 credits | **Sales History API** — actual recorded sale prices with seller type (dealer/auction/private), not modeled estimates. Also 80M auction records with damage codes and repair estimates. Best value on this list for a flipper |
| **API Auctions** (`apiauctions.io`) | 10 req/hr | **$0.01/req, $25 min, never expires** | Realized Copart (10.4M) and IAAI (8.1M) final bids. "No dealer account needed." Cheapest realized-price data anywhere |
| **Auto.dev** | 1,000 calls/mo | $299/mo | Clean listings API, but **no valuation endpoint** |
| **VinAudit Market Value** | undefined trial | pricing gated behind a business-email form | The only self-serve API with a `known_damage` parameter (frame_damage, airbags_deployed, salvage, rollback…) and `type=wholesale`. Closest thing to salvage-aware valuation you can buy |

**Free and useful right now, no integration needed:** `bidhistory.org`, `saleshistory.org`, and `mashcar.com` publish Copart/IAAI sold prices with no login. **Terapeak** inside eBay Seller Hub is free to all sellers with a 3-year sold-price lookback — the best used-parts comp source that exists for an individual (UI and CSV only, no API). Manheim's Used Vehicle Value Index is a free `.xlsx` for market direction (mid-June 2026: 213.9, +3.6% YoY).

### Confirmed dead ends — don't spend a weekend on these
Manheim MMR (contractually barred from consumer apps) · Black Book · J.D. Power API (phone-only ordering) · KBB/Cox · Carfax · AutoCheck · Edmunds Developer API (**discontinued**, first-party confirmed) · DataOne (will reject an individual) · Carketa · ACV/ADESA (dealer license) · Car-Part.com (their Bidmate product is literally this app, and it's recycler-gated; their ToS bans automated access and their robots.txt blocks ClaudeBot by name) · eBay Finding API (**decommissioned Feb 2025** — the classic free sold-comps route is gone) · eBay Marketplace Insights (approval-gated, affiliate tracking required).

### Salvage buying without a dealer license
IAA's **Public Buyer** membership is $200/yr and explicitly *"does not require a business license."* Copart runs a segregated no-license-required inventory; 22 states restrict the rest. Broker route is ~$190/yr (SalvageReseller, AutoBidMaster, Salvagebid) plus a refundable deposit.

---

## 7. VIN scanning — the engineering detail that matters

Door-jamb VIN barcodes are **USS Code 39**; windshield and newer parts labels are **Data Matrix**.

**Native `BarcodeDetector` does not work on iOS.** caniuse marks iOS Safari 17.0 → 26.5 as disabled-by-default; WebKit bug #281848 is still NEW and unassigned, last confirmed broken on the iOS 26 beta. It works on Chrome Android and macOS/ChromeOS only.

So the app tries native, feature-detects `code_39` support properly, and falls back to **`barcode-detector` v3.2.1** (ZXing-C++ compiled to WASM, published 2026-07-12, 1.26M weekly downloads). Two package traps: it renamed off the `@sec-ant/` scope, and v3.2.1 ships **no `.min.js`**, so the README's CDN URLs 404. The working path is `dist/iife/polyfill.js`.

**The validation layer buys more accuracy than swapping decoders.** The pipeline:

1. Strip Code 39's `*` start/stop delimiters
2. Drop a leading `I` at length 18 — that's the imported-vehicle prefix
3. Reject unless `/^[A-HJ-NPR-Z0-9]{17}$/` — a real VIN never contains I, O, or Q
4. **Validate the ISO 3779 check digit** (weighted mod-11, X = 10). This catches essentially every single-character misread
5. Require **2 identical valid decodes** before accepting

Note the asymmetry in step 2 vs. 3: strip a *leading* `I` as a prefix, but reject an *interior* `I` as a decode error.

Camera requirements: HTTPS, `playsinline muted autoplay` on the video (without `playsinline` iOS forces fullscreen and the frame grab breaks), `getUserMedia` from a user gesture, and request 1920×1080 — 640×480 will not reliably read a long low-contrast door-jamb barcode. Torch is feature-detected via `track.getCapabilities().torch`.

---

## 8. Architecture

Deliberately boring:

```
index.html    one file — UI, math, NHTSA calls, storage. No build step, no framework.
sw.js         service worker: caches the shell + WASM decoder, never caches NHTSA responses
manifest.json PWA install metadata
icon-*.png
```

- **No backend.** NHTSA needs no key and (pending your own check — see below) sends permissive CORS.
- **No accounts.** Data lives in `localStorage` on the device. Export to CSV or JSON for backup.
- **Fallback proxy** field in Settings, used only if a direct call is refused.
- **Everything except VIN decode and the NHTSA pull works offline.**

**One thing to verify yourself:** I could not confirm NHTSA's CORS headers from this environment. Open the app, go to Settings, hit *Run connectivity test*. If both rows go green you're done. If they go red, put a Cloudflare Worker in front — it's about ten lines — and paste its URL into the proxy field.

**Security note:** if you ever add a paid API, its key cannot live in this file. Anyone with the URL can read it. Paid keys go behind a Worker.

---

## 9. Build phases

**Phase 0 — done, in your hands now.** VIN scan + decode, full condition capture, cost model, max-bid math, sensitivity, three exits, red flags, NHTSA-grounded failure analysis, grounded AI prompt, save/export.

**Phase 1 — two evenings of your own data.** Replace the default repair costs in Settings with your actual supplier prices and your real labor rate. Then log the next 10 cars you look at *including the ones you skip*, and after they sell, enter what you actually got. Ten real data points beat any API.

**Phase 2 — ~$75 one-time.** Vehicle Databases $50/200-credit test pack for recorded sale prices, plus API Auctions $25 for realized Copart/IAAI final bids. Both need a tiny Cloudflare Worker to hold the keys. This is the point where the app stops estimating and starts knowing.

**Phase 3 — only if the volume justifies it.** MarketCheck Basic at $299/mo for live retail comps with automatic median calculation, so you stop typing comps by hand.

**Phase 4 — if your crew grows past ~5 people.** Supabase or similar for shared inspection history, so everyone benefits from what everyone else looked at. This is the point where it becomes a real product and the data licensing questions get serious.

---

## 10. Running cost

| Phase | Monthly | One-time |
|---|---|---|
| Now | **$0** | $0 |
| + GitHub Pages hosting | **$0** | 10 minutes |
| Phase 2 data | $0 | ~$75 |
| Phase 3 comps | $299 | — |

---

## Sources

**NHTSA:** [vPIC API](https://vpic.nhtsa.dot.gov/api/) · [DecodeVinValues](https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/1HGCM82633A004352?format=json) · [complaintsByVehicle](https://api.nhtsa.gov/complaints/complaintsByVehicle?make=honda&model=accord&modelYear=2003) · [recallsByVehicle](https://api.nhtsa.gov/recalls/recallsByVehicle?make=honda&model=accord&modelYear=2003)

**Valuation & comps:** [MarketCheck pricing](https://www.marketcheck.com/apis/pricing/) · [Vehicle Databases pricing](https://vehicledatabases.com/pricing) · [VD Sales History API](https://vehicledatabases.com/sales-history-api) · [Auto.dev pricing](https://www.auto.dev/pricing) · [VinAudit Market Value API](https://www.vinaudit.com/vehicle-market-value-api-doc) · [CarsXE pricing](https://carsxe.com/pricing) · [Edmunds API discontinued](https://help.edmunds.com/hc/en-us/articles/4414038118679-Edmunds-Developer-API)

**Wholesale & auction:** [MMR Additional Terms v3](https://www.coxautoinc.com/terms/wp-content/uploads/sites/3/MMR-Additional_Terms.pdf) · [developer.manheim.com](https://developer.manheim.com/) · [Manheim UVVI mid-June 2026](https://www.coxautoinc.com/insights/manheim-used-vehicle-value-index-mid-june-2026-trends/) · [J.D. Power Used Car Guide](https://www.jdpower.com/business/used-car-guide/) · [apiauctions.io](https://apiauctions.io/) · [bidhistory.org](https://en.bidhistory.org/) · [IAA non-licensed buyer fees](https://www.iaai.com/marketing/standard-iaa-non-licensed-buyer-fees) · [Copart no-license-required inventory](https://www.copart.com/vehicle-search-featured/nolicenserequired) · [CarProxy state regulations](https://carproxy.com/regulations)

**Salvage & scrap:** [SteelBenchmarker history.pdf](https://steelbenchmarker.com/history.pdf) · [iScrapApp — complete car](https://iscrapapp.com/metals/complete-car/) · [Rockaway Recycling prices](https://rockawayrecycling.com/scrap-metal-prices/) · [KBB values FAQ — 20–40% salvage rule](https://www.kbb.com/faq/values/) · [Edmunds — salvage title value](https://help.edmunds.com/hc/en-us/articles/206102547-What-is-the-value-of-a-salvage-title-vehicle) · [Car-Part Pro user agreement](https://prohome.car-part.com/terms.htm) · [Terapeak free for sellers](https://export.ebay.com/en/resources/important-updates/ebay-news-archive/terapeak) · [eBay API deprecation status](https://developer.ebay.com/develop/get-started/api-deprecation-status)

**Barcode scanning:** [caniuse BarcodeDetector](https://caniuse.com/mdn-api_barcodedetector) · [WebKit #281848 — Shape Detection broken on iOS](https://bugs.webkit.org/show_bug.cgi?id=281848) · [WebKit #185448 — getUserMedia in standalone PWA](https://bugs.webkit.org/show_bug.cgi?id=185448) · [WebKit #243075 — torch on iOS](https://bugs.webkit.org/show_bug.cgi?id=243075) · [npm barcode-detector](https://www.npmjs.com/package/barcode-detector) · [Dynamsoft — scanning VIN codes](https://www.dynamsoft.com/blog/imaging/barcode/scanning-vin-codes-barcode-reader/) · [STRICH — iOS PWA camera access](https://kb.strich.io/article/29-camera-access-issues-in-ios-pwa)
