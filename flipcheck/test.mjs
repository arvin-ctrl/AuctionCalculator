import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = '/home/claude/flipcheck';
const MIME = { '.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.png':'image/png' };
const srv = http.createServer((req,res)=>{
  const u = req.url.split('?')[0];
  const f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if(!fs.existsSync(f)){ res.writeHead(404); return res.end('nope'); }
  res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});
  res.end(fs.readFileSync(f));
});
await new Promise(r=>srv.listen(8842,r));

const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:3 });
const p = await ctx.newPage();
const errs = [];
p.on('console', m => { if(m.type()==='error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('PAGEERROR: '+e.message));

await p.goto('http://localhost:8842/index.html', { waitUntil:'networkidle' });
await p.waitForTimeout(500);

const fail = [];
const ok = [];
const check = (name, cond, extra='') => (cond ? ok : fail).push(name + (extra?` — ${extra}`:''));

/* --- boot --- */
check('page boots with no JS errors', errs.length===0, errs.join(' | '));
check('damage rows rendered', await p.locator('[data-dmg]').count() > 30,
      `${await p.locator('[data-dmg]').count()} rows`);
check('cost editor rendered', await p.locator('[data-ce]').count() > 60,
      `${await p.locator('[data-ce]').count()} inputs`);
check('3 comp rows seeded', await p.locator('[data-c]').count() === 9);

/* --- tab navigation --- */
for(const t of ['cond','mech','money','verdict','issues','saved','setup','veh']){
  await p.locator(`nav button[data-t="${t}"]`).click();
  check(`tab ${t} shows`, await p.locator(`#${t}`).isVisible());
}

/* --- VIN validation (known-good VIN, real check digit) --- */
await p.fill('#vin','1HGCM82633A004352');
await p.waitForTimeout(150);
check('valid VIN passes check digit', (await p.locator('#vinstat').textContent()).includes('valid'),
      await p.locator('#vinstat').textContent());
await p.fill('#vin','1HGCM82633A004353');
await p.waitForTimeout(150);
check('bad check digit rejected', (await p.locator('#vinstat').textContent()).includes('fails'));
// leading-I import prefix stripped, lowercase + dashes cleaned
await p.fill('#vin','i1hgcm82633a004352');
await p.waitForTimeout(150);
check('leading I stripped + uppercased', await p.inputValue('#vin') === '1HGCM82633A004352',
      await p.inputValue('#vin'));

/* --- MATH: build a known scenario and compare to hand-computed truth --- */
await p.locator('nav button[data-t="setup"]').click();
await p.fill('#s_rate','85'); await p.fill('#s_panelpaint','325');

await p.locator('nav button[data-t="cond"]').click();
const setSev = async (key, sev) => p.locator(`[data-dmg="${key}"] .chip[data-sev="${sev}"]`).click();
await setSev('front_bumper','s3');    // p280 h2.5  m1.0
await setSev('hood','s2');           // p320 h2.5  m0.7
await setSev('headlight_l','s3');     // p230 h0.8  m1.0

await p.locator('nav button[data-t="money"]').click();
const comps = await p.locator('[data-k="p"]').all();
await comps[0].fill('9000'); await comps[1].fill('9500'); await comps[2].fill('10000');
await p.fill('#f_askdisc','10');
await p.fill('#f_conting','20');
await p.fill('#f_detail','150');
await p.fill('#f_tirecost','0'); await p.fill('#f_mechcost','0'); await p.fill('#f_misc','0');
await p.fill('#f_bp','10'); await p.fill('#f_tax','0'); await p.fill('#f_flatfee','180');
await p.fill('#f_transport','250'); await p.fill('#f_titlefee','120'); await p.fill('#f_broker','0');
await p.fill('#f_sellfee','0'); await p.fill('#f_days','30'); await p.fill('#f_hold','4');
await p.fill('#f_target','1500');
await p.waitForTimeout(300);

// hand math (clean title => haircut 0)
const parts = 280*1.0 + 320*0.7 + 230*1.0;              // 734
const hrs   = 2.5*1.0 + 2.5*0.7 + 0.8*1.0;              // 5.05
const labor = hrs*85;                                    // 429.25
const paint = 2*325;                                     // bumper + hood painted = 650
const base  = parts + labor + paint + 150;               // 1963.25
const recon = base*1.2;                                  // 2355.90
const sale  = 9500*0.9;                                  // 8550
const hold  = 30*4;                                      // 120
const fixed = 250+120+0;                                 // 370
const budget= sale - 0 - hold - recon - fixed - 1500;    // 4204.10
const maxBid= (budget - 180)/1.10;                       // 3658.27

const read = async sel => Number((await p.locator(sel).textContent()).replace(/[^0-9.\-]/g,''));
await p.locator('nav button[data-t="verdict"]').click();
await p.waitForTimeout(200);

check('recon matches hand math', Math.abs(await read('#f_recon') - recon) <= 1,
      `app=${await read('#f_recon')} expected=${recon.toFixed(2)}`);
check('median comp = 9500', await p.inputValue('#f_compmed') === '9500');
check('sale price = 8550', Math.abs(await read('#m_sale') - sale) <= 1, `app=${await read('#m_sale')}`);
check('budget matches', Math.abs(await read('#m_budget') - budget) <= 2, `app=${await read('#m_budget')} expected=${budget.toFixed(2)}`);
check('MAX BID matches hand math', Math.abs(await read('#v_max') - maxBid) <= 2,
      `app=${await read('#v_max')} expected=${maxBid.toFixed(2)}`);

/* profit at max bid must be exactly the target profit — the whole point of the model */
const allinAtMax = await read('#v_allin');
check('profit at max bid == target profit', Math.abs((sale - allinAtMax) - 1500) <= 3,
      `implied profit=${(sale-allinAtMax).toFixed(2)}`);

/* sensitivity table: the 100% row must show ~target profit, and lower bids must profit more */
const rows = await p.locator('#senstbl tr').count();
check('sensitivity table has 6 rows', rows===6, `${rows}`);
const hlProfit = Number((await p.locator('#senstbl tr.hl td:nth-child(3)').textContent()).replace(/[^0-9.\-]/g,''));
check('highlighted row profit ≈ target', Math.abs(hlProfit-1500)<=5, `${hlProfit}`);

/* --- title haircut behaviour --- */
await p.locator('nav button[data-t="veh"]').click();
await p.selectOption('#f_title','Salvage');
await p.waitForTimeout(250);
check('salvage sets 45% haircut', await p.inputValue('#f_haircut')==='45', await p.inputValue('#f_haircut'));
check('salvage shows a warning', await p.locator('#titlewarn .note').count()===1);
await p.locator('nav button[data-t="verdict"]').click();
await p.waitForTimeout(200);
const salvMax = await read('#v_max');
check('salvage max bid drops below clean max bid', salvMax < maxBid, `salvage=${salvMax} clean=${maxBid.toFixed(0)}`);

/* --- red flags fire --- */
await p.locator('nav button[data-t="cond"]').click();
await p.locator('[data-single="f_frame"] .chip[data-v="Frame: CONFIRMED damage"]').click();
await p.locator('nav button[data-t="mech"]').click();
await p.locator('[data-multi="f_engsym"] .chip[data-v="Rod knock"]').click();
await p.locator('nav button[data-t="verdict"]').click();
await p.waitForTimeout(200);
const flagTxt = await p.locator('#flags').textContent();
check('frame damage flagged', /frame damage/i.test(flagTxt));
check('rod knock flagged', /Rod knock/i.test(flagTxt));

/* --- three exits table --- */
check('exit table has 3 rows', await p.locator('#exittbl tr').count()===3);

/* --- save / reload / restore --- */
await p.locator('nav button[data-t="veh"]').click();
await p.fill('#f_year','2013'); await p.fill('#f_make','NISSAN'); await p.fill('#f_model','Altima');
await p.fill('#vin','1HGCM82633A004352');
await p.locator('nav button[data-t="saved"]').click();
await p.locator('#btnsave').click();
await p.waitForTimeout(200);
check('vehicle saved to list', (await p.locator('#savedlist .saved').count())===1);
check('header shows vehicle', (await p.locator('#hdrveh').textContent()).includes('Altima'));

p.on('dialog', d => d.accept());
await p.reload({ waitUntil:'networkidle' });
await p.waitForTimeout(600);
await p.locator('nav button[data-t="saved"]').click();
check('saved list survives reload', (await p.locator('#savedlist .saved').count())===1);

/* --- AI prompt is grounded and populated --- */
await p.locator('nav button[data-t="issues"]').click();
await p.locator('#btnprompt').click();
await p.waitForTimeout(300);
const prompt = await p.inputValue('#promptout');
check('AI prompt generated', prompt.length > 800, `${prompt.length} chars`);
check('AI prompt tells model not to guess', /say so explicitly rather than guessing/.test(prompt));
check('AI prompt asks for the case against', /Argue the case against buying/.test(prompt));

/* --- service worker registers --- */
const swOk = await p.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration(); return !!r;
});
check('service worker registered', swOk);

/* --- screenshots --- */
await p.locator('nav button[data-t="veh"]').click();
await p.screenshot({ path:'/home/claude/flipcheck/shot-vehicle.png' });
await p.locator('nav button[data-t="cond"]').click();
await p.screenshot({ path:'/home/claude/flipcheck/shot-damage.png' });
await p.locator('nav button[data-t="verdict"]').click();
await p.screenshot({ path:'/home/claude/flipcheck/shot-verdict.png', fullPage:true });

console.log('\n=== PASS ('+ok.length+') ===');
ok.forEach(s=>console.log('  ✓ '+s));
if(fail.length){ console.log('\n=== FAIL ('+fail.length+') ==='); fail.forEach(s=>console.log('  ✗ '+s)); }
if(errs.length){ console.log('\nconsole errors:'); errs.forEach(e=>console.log('  ! '+e)); }
console.log('\n'+(fail.length?'RESULT: FAILURES':'RESULT: ALL PASS'));

await b.close(); srv.close();
process.exit(fail.length?1:0);
