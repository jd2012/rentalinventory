import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {chromium} from '@playwright/test';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
test('browser checkout, persisted due date, return, inventory/admin, individual and multipage labels', {timeout:90000}, async()=>{
 let mf,browser,server;
 try{
 mf=new Miniflare({modules:true,scriptPath:'worker/worker.js',compatibilityDate:'2026-08-06',d1Databases:['DB'],bindings:{MOUNTAIN_VILLAGE_PIN:'1234',CANYONS_VILLAGE_PIN:'1234',ADMIN_TOKEN:'browser-admin'}});
 const db=await mf.getD1Database('DB');
 const schema=await readFile('worker/schema.sql','utf8');for(const sql of schema.replace(/--[^\n]*/g,'').split(';').filter(s=>s.trim()))await db.prepare(sql).run();
 const migration=(await readFile('worker/migrations/0002_shared_workflows.sql','utf8'))+'\n'+(await readFile('worker/migrations/0003_resorts_shops.sql','utf8'))+'\n'+(await readFile('worker/migrations/0006_pending_rental_checkout.sql','utf8'))+'\n'+(await readFile('worker/migrations/0007_remove_guest_age.sql','utf8'))+'\n'+(await readFile('worker/migrations/0008_inventory_acquisition.sql','utf8'));for(const sql of migration.replace(/--[^\n]*/g,'').match(/\s*(?:CREATE TRIGGER[\s\S]*?\nEND;|[^;]+;)/g))await db.prepare(sql.trim()).run();
 server=createServer(async(req,res)=>{
  try{
   if(req.url.startsWith('/api/')){let body='';for await(const c of req)body+=c;const r=await mf.dispatchFetch('http://localhost'+req.url,{method:req.method,headers:req.headers,body:body||undefined});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}
   else {const path=resolve('site','.'+(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!path.startsWith(resolve('site')+'/'))throw new Error('Bad path');res.setHeader('Content-Type',({'.html':'text/html','.mjs':'application/javascript','.js':'application/javascript','.css':'text/css'})[extname(path)]||'text/plain');res.end(await readFile(path));}
  }catch(e){res.writeHead(500);res.end(String(e));}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByRole('button',{name:'Park City',exact:true}).click();await page.getByRole('button',{name:'Mountain Village',exact:true}).click();await page.locator('#pinInput').fill('1234');await page.locator('#pinGo').click();await page.locator('#pinModal').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Inventory & labels',exact:true}).click();
 await page.locator('#serialNumber').fill('1');await page.getByLabel('Acquisition year').fill('2024');await page.locator('#inventoryForm [name=size]').fill('110 cm');assert.equal(await page.locator('#barcodeText').textContent(),'MV-SK-110CM-001');await page.getByRole('button',{name:'Create item',exact:true}).click();
 await page.locator('#inventoryRows .item').first().waitFor();
 await page.getByRole('button',{name:'Print label',exact:true}).click();await page.getByRole('button',{name:'Preview labels'}).click();
 assert.deepEqual(await db.prepare('SELECT serial_number, acquisition_year FROM inventory WHERE gear_id=?').bind('MV-SK-110CM-001').first(),{serial_number:'001',acquisition_year:2024});
 const frame=page.frameLocator('#labelPreview');await frame.locator('svg').waitFor();assert.equal(await frame.locator('.sheet').count(),1);assert.equal(await frame.locator('.label strong').textContent(),'MV-SK-110CM-001');
 await frame.getByRole('button',{name:'Close preview'}).click();
 for(let n=2;n<=31;n++)await db.prepare("INSERT INTO inventory(gear_id,gear_type,status,shop_id) VALUES(?,'Ski','ACTIVE','mountain-village')").bind('SKI-TEST-'+String(n).padStart(3,'0')).run();
 await page.locator('#inventorySearch').click();await page.locator('#inventoryRows .item').nth(30).waitFor();
 await page.locator('#inventoryQuery').fill('SKI-TEST-015');await page.locator('#inventoryFeedback').getByText('Showing 1 items',{exact:false}).waitFor();assert.equal(await page.locator('#inventoryRows .item').count(),1);
 await page.locator('#inventoryQuery').fill('NOT-A-BARCODE');await page.locator('#inventoryFeedback').getByText('No matches',{exact:false}).waitFor();assert.equal(await page.locator('#inventoryRows .item').count(),0);
 await page.locator('#clearInventorySearch').click();await page.locator('#inventoryRows .item').nth(30).waitFor();
 await page.locator('#selectPage').click();await page.locator('#printSelected').click();await page.locator('#labelMode').selectOption('sheet');await page.getByRole('button',{name:'Preview labels'}).click();
 assert.equal(await page.frameLocator('#labelPreview').locator('.sheet').count(),2);assert.equal(await page.frameLocator('#labelPreview').locator('svg').count(),31);
 const codes=await page.frameLocator('#labelPreview').locator('.label strong').allTextContents();assert.equal(new Set(codes).size,31);
 await mkdir('test-results',{recursive:true});await page.locator('#labelPreview').screenshot({path:'test-results/labels.png'});
 await page.frameLocator('#labelPreview').getByRole('button',{name:'Close preview'}).click();
 await page.getByRole('button',{name:'Lookup',exact:true}).click();await page.getByRole('button',{name:'Manage rental by pass',exact:true}).click();await page.locator('#coPass').fill('PASS-BROWSER');await page.locator('#coPass').press('Enter');await page.locator('#coGear').waitFor({state:'visible'});await page.waitForFunction(()=>!document.getElementById('coGear').disabled);assert.equal(await page.locator('#modal').isVisible(),false);
 await page.locator('#coGear').fill('MV-SK-110CM-001');await page.locator('#coGear').press('Enter');await page.locator('#modalYes').click();await page.locator('#tab-added.active').waitFor();await page.locator('#addedDone').click();await page.locator('#reviewDue').fill('2099-02-02');await page.locator('#reviewDue').click();await page.locator('dialog[open] td[title="2099-02-01"] .ant-picker-cell-inner').click();assert.equal(await page.locator('#reviewDue').inputValue(),'2099-02-01');await page.locator('#finishRental').click();await page.locator('#tab-checkout.active').waitFor();
 let row=await db.prepare("SELECT * FROM rentals WHERE pass_id='PASS-BROWSER'").first();assert.equal(row.due_date,'2099-02-01');
 await page.getByRole('button',{name:'Database',exact:true}).click();await page.locator('#adminKey').fill('browser-admin');await page.getByRole('button',{name:'Unlock database'}).click();await page.locator('#adminContent').waitFor({state:'visible'});
 await page.getByRole('button',{name:'Export records'}).click();
 await page.getByRole('button',{name:'Export JSON backup'}).waitFor();
 await page.keyboard.press('Escape');await page.locator('#exportOptions').waitFor({state:'hidden'});
 await page.locator('#adminSearch').fill('MV-SK-110CM-001');
 await page.locator('#recordsSearchForm button').click();
 await page.locator('#databaseStats').getByText('1 record on this page',{exact:true}).waitFor();
 await page.locator('#adminRecords').getByRole('button',{name:'Edit',exact:true}).first().click();const editDialog=page.getByRole('dialog',{name:'Edit record'});await editDialog.getByRole('button',{name:'Cancel'}).click();await editDialog.waitFor({state:'hidden'});await page.locator('#adminRecords').getByRole('button',{name:'Edit',exact:true}).first().click();assert.equal(await editDialog.getByLabel('Acquisition year').inputValue(),'2024');await editDialog.getByLabel('Acquisition year').fill('2025');await page.locator('#recordFields [name=notes]').fill('Checked in browser');await page.getByRole('button',{name:'Save changes',exact:true}).click();await page.locator('#recordEditor').waitFor({state:'hidden'});
 assert.equal((await db.prepare("SELECT acquisition_year FROM inventory WHERE gear_id='MV-SK-110CM-001'").first()).acquisition_year,2025);
 assert.equal((await db.prepare("SELECT notes FROM inventory WHERE gear_id='MV-SK-110CM-001'").first()).notes,'Checked in browser');
 await page.locator('#adminTable').selectOption('rentals');await page.locator('#adminRecords').getByText('2099-02-01',{exact:true}).waitFor();await page.screenshot({path:'test-results/database.png',fullPage:true});
 await page.getByRole('button',{name:'Return',exact:true}).click();await page.locator('#reScan').fill('MV-SK-110CM-001');await page.locator('#reScan').press('Enter');await page.locator('#reResult').getByText('RETURNED',{exact:true}).waitFor();
 row=await db.prepare("SELECT * FROM rentals WHERE pass_id='PASS-BROWSER'").first();assert.equal(row.status,'CLOSED');
 await page.getByRole('button',{name:'Open app menu',exact:true}).click();
 await page.mouse.click(2,2);await page.locator('#appMenuDialog').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Open app menu',exact:true}).click();
 await page.getByRole('button',{name:'Close app menu'}).click();
 await page.getByRole('button',{name:'Open app menu',exact:true}).click();
 const opened = page.waitForEvent('popup');
 await page.getByRole('link',{name:'About',exact:true}).click();
 const about = await opened;
 await about.getByRole('heading',{name:'About Rental Inventory'}).waitFor();
 await about.getByText('Web version 0.1.5',{exact:true}).waitFor();
 assert.match(await about.getByRole('link',{name:'Report issue'}).getAttribute('href'), /^mailto:/);
 await about.getByRole('link',{name:'Privacy policy'}).waitFor();
 await about.getByRole('link',{name:'Support',exact:true}).waitFor();
 await about.close();
 await page.getByRole('button',{name:'Open app menu',exact:true}).click();
 await page.getByRole('button',{name:'Lock app',exact:true}).click();
 await page.locator('#pinModal').waitFor({state:'visible'});
 assert.match(await page.locator('#selectedLocation').textContent(), /Mountain Village/);
 assert.equal(await page.locator('#pinInput').inputValue(),'');
 assert.equal(await page.locator('main').evaluate(element => element.inert),true);
 await page.locator('#pinInput').fill('9999');
 await page.locator('#pinGo').click();
 await page.locator('#pinErr').waitFor({state:'visible'});
 await page.locator('#pinInput').fill('1234');
 await page.locator('#pinGo').click();
 await page.locator('#pinModal').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Open app menu',exact:true}).click();
 await page.getByRole('button',{name:'Change shop',exact:true}).click();
 await page.getByRole('button',{name:'Park City',exact:true}).click();await page.getByRole('button',{name:'Canyons Village',exact:true}).click();
 await page.locator('#pinModal').waitFor({state:'visible'});assert.equal(await page.locator('#pinInput').inputValue(),'');
 await page.locator('#pinInput').fill('1234');await page.locator('#pinGo').click();await page.locator('#pinModal').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Inventory & labels',exact:true}).click();
 await page.locator('#inventorySearch').click();await page.waitForTimeout(300);assert.equal(await page.locator('#inventoryRows .item').count(),0);
 await page.locator('#serialNumber').fill('007');await page.locator('#inventoryType').selectOption('Snowboard Boot');await page.locator('#gearSize').fill('26.5');await page.getByRole('button',{name:'Create item',exact:true}).click();await page.locator('#inventoryRows .item').first().waitFor();
 assert.equal((await db.prepare("SELECT shop_id FROM inventory WHERE gear_id='CV-BSB-26.5-007'").first()).shop_id,'canyons-village');
 await page.getByRole('button',{name:'Database',exact:true}).click();await page.locator('#adminKey').fill('browser-admin');await page.getByRole('button',{name:'Unlock database'}).click();await page.locator('#adminContent').waitFor({state:'visible'});
 const deleteRow=page.locator('#adminRecords tr').filter({hasText:'CV-BSB-26.5-007'});
 await deleteRow.getByRole('button',{name:'Delete',exact:true}).click();await page.locator('#modalNo').click();assert.ok(await db.prepare("SELECT 1 FROM inventory WHERE gear_id='CV-BSB-26.5-007'").first());
 await deleteRow.getByRole('button',{name:'Delete',exact:true}).click();await page.locator('#modalYes').click();await deleteRow.waitFor({state:'detached'});
 assert.equal(await db.prepare("SELECT 1 FROM inventory WHERE gear_id='CV-BSB-26.5-007'").first(),null);
 await page.getByRole('button',{name:'Dashboard',exact:true}).click();
 await page.getByRole('heading',{name:'Overview'}).waitFor();
 await page.screenshot({path:'test-results/dashboard.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.locator('#overviewNew').focus();
 await page.keyboard.press('Enter');
 assert.equal(await page.locator('[aria-current=page]').textContent(),'New rental');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
 await page.getByLabel('Guest name',{exact:true}).fill('Browser Guest');
 assert.equal(await page.getByLabel('Age',{exact:true}).count(),0);
 await page.locator('#pendingCreate').getByLabel('Due back',{exact:true}).fill('2099-02-02');
 await page.getByRole('button',{name:'Save pending rental'}).click();
 await page.getByRole('button',{name:'Open rental for Browser Guest'}).click();
 const field=page.locator('#pendingAdd').getByLabel('Equipment barcode');
 await field.waitFor();
 assert.equal(await field.evaluate(element=>element===document.activeElement),true);
 await db.prepare("INSERT INTO inventory(gear_id,gear_type,status,shop_id) VALUES('CANYON-PENDING','Ski','ACTIVE','canyons-village')").run();
 await field.fill('CANYON-PENDING');await field.press('Enter');
 await page.locator('#pendingGear').getByText('CANYON-PENDING',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Review checkout'}).click();
 await page.locator('#pendingReviewTitle').waitFor();
 assert.equal(await page.locator('#pendingReviewTitle').evaluate(element=>element===document.activeElement),true);
 await page.screenshot({path:'test-results/pending-mobile-web.png',fullPage:true});
 await page.locator('#pendingFinish').getByRole('button',{name:'Finish rental'}).click();
 await page.getByText('Rental activated',{exact:true}).waitFor();
 assert.equal((await db.prepare("SELECT due_date FROM rentals WHERE guest_name='Browser Guest'").first()).due_date,'2099-02-02');
 for (const width of [320, 768, 1440]) {
  await page.setViewportSize({width, height: 900});
  for (const label of ['Dashboard', 'New rental', 'Pending rentals', 'Return', 'Lookup', 'Inventory & labels', 'Database']) {
   const tab = page.getByRole('navigation', {name: 'Rental operations'}).getByRole('button', {name: label, exact: true});
   assert.ok((await tab.boundingBox()).height >= 44, label + ' touch target');
   await tab.click();
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label + ' at ' + width);
  }
 }
 for (const width of [390, 768, 1440, 1920]) {
  await page.setViewportSize({width,height:900});
  await page.getByRole('button',{name:'Dashboard',exact:true}).click();
  const newRental = await page.locator('#overviewNew').boundingBox();
  const returns = await page.locator('#overviewReturn').boundingBox();
  assert.equal(returns.y > newRental.y,width <= 550,'dashboard actions stack only on narrow screens');
  const footer = await page.locator('footer').boundingBox();
  assert.ok(footer.y + footer.height >= 899,'short views reach the viewport bottom');
  await page.screenshot({path:'test-results/viewport-dashboard-'+width+'.png',fullPage:true});
  await page.locator('#overviewNew').click();
  const guest = await page.locator('#pendingCreate [name=guestName]').boundingBox();
  const due = await page.locator('#pendingCreate [name=dueDate]').boundingBox();
  assert.equal(due.y > guest.y,width < 864,'rental fields stack below the form breakpoint');
  await page.screenshot({path:'test-results/viewport-rental-'+width+'.png',fullPage:true});
 }
 await page.getByRole('button', {name: 'Open app menu', exact: true}).focus();
 await page.keyboard.press('Tab');
 assert.equal(await page.getByRole('button', {name: 'Dashboard', exact: true}).evaluate(element => {
  const style = getComputedStyle(element);
  return style.outlineStyle === 'solid' && style.outlineWidth === '3px';
 }), true);
 assert.deepEqual(errors,[]);
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Inventory & labels',exact:true}).click();await page.screenshot({path:'test-results/mobile-web.png',fullPage:true});
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));if(mf)await mf.dispose();}
});
