import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {Miniflare} from 'miniflare';
const shop='app-review', shopPin='review-local-test', livePin='live-local-test';
const dbs={DB:'main-test',REVIEW_DB:'review-test'};
async function execute(db,text){
  const statements=text.replace(/--[^\n]*/g,'').match(/\s*(?:CREATE TRIGGER[\s\S]*?\nEND;|[^;]+;)/g) || [];
  for(const statement of statements) await db.prepare(statement.trim()).run();
}
async function init(db){
  const migrations=(await readdir('worker/migrations')).filter(n=>n.endsWith('.sql')).sort();
  for(const n of migrations) await execute(db,await readFile('worker/migrations/'+n,'utf8'));
}
function setup(config){
  return new Miniflare({modules:true,scriptPath:'worker/worker.js',compatibilityDate:'2026-08-06',d1Databases:config?dbs:{DB:'main-test'},bindings:{MOUNTAIN_VILLAGE_PIN:livePin,ADMIN_TOKEN:'admin-local-test',...(config?{REVIEW_SHOP_PIN:shopPin}:{})}});
}
async function request(mf,path,body,id=shop,pin=shopPin){
  const r=await mf.dispatchFetch('http://localhost'+path,{method:body===undefined?'GET':'POST',headers:{'x-shop-id':id,authorization:'Bearer '+pin,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,data:await r.json()};
}
test('review location is disabled when it has no dedicated database and credential',async()=>{
  const mf=setup(false);
  try{
    await init(await mf.getD1Database('DB'));
    assert.equal((await request(mf,'/api/health')).status,404);
    assert.ok(!(await request(mf,'/api/locations')).data.shops.some(s=>s.id===shop));
  }finally{await mf.dispose();}
});
test('review fixtures check out and return without reaching the production database',async()=>{
  const mf=setup(true);
  try{
    const live=await mf.getD1Database('DB'), demo=await mf.getD1Database('REVIEW_DB');
    await Promise.all([init(live),init(demo)]);
    await execute(demo,await readFile('review/seed.sql','utf8'));
    assert.ok((await request(mf,'/api/locations')).data.shops.some(s=>s.id===shop));
    assert.equal((await request(mf,'/api/health')).status,200);
    assert.equal((await request(mf,'/api/health',undefined,shop,livePin)).status,401);
    assert.equal((await request(mf,'/api/health',undefined,'mountain-village',shopPin)).status,401);
    assert.equal((await request(mf,'/api/admin/records?table=rentals')).status,403);
    assert.equal((await request(mf,'/api/export')).status,403);
    assert.equal((await request(mf,'/api/inventory/gear',{gearId:'REVIEW-SKI-101'},'mountain-village',livePin)).data.inventory,null);
    const passId='REVIEW-PASS-001';
    const created=await request(mf,'/api/rentals/new',{passId});
    assert.equal(created.status,200,JSON.stringify(created.data));
    const rentalId=created.data.rental.id;
    for(const gearId of ['REVIEW-SKI-101','REVIEW-BOOT-102']){
      assert.equal((await request(mf,'/api/items/add',{passId,rentalId,gearId})).status,200);
    }
    assert.equal((await request(mf,'/api/rentals/finish',{rentalId,dueDate:'2099-12-01'})).status,200);
    assert.equal((await request(mf,'/api/return/preview',{code:'REVIEW-SKI-101'})).data.items.length,2);
    assert.equal((await request(mf,'/api/return/pass',{passId})).data.returned,2);
    assert.equal((await live.prepare('SELECT COUNT(*) AS n FROM rentals').first()).n,0);
    assert.equal((await demo.prepare('SELECT status FROM rentals WHERE rental_id=?').bind(rentalId).first()).status,'CLOSED');
  }finally{await mf.dispose();}
});
