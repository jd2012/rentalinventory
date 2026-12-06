import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('App Store metadata and in-app public links lead to the matching contact pages',async()=>{
  const cfg=JSON.parse(await readFile('mobile/store.config.json','utf8')).apple.info['en-US'];
  const mobile=await readFile('mobile/App.tsx','utf8');
  assert.ok(mobile.includes('https://rentals.jd2012.work/'));
  for(const [slug,key] of [['support','supportUrl'],['privacy','privacyPolicyUrl']]){
    const url=new URL(cfg[key]);
    assert.equal(url.origin,'https://rentals.jd2012.work');
    assert.equal(url.pathname,'/'+slug+'.html');
    assert.ok(mobile.includes("openPage('"+slug+"')"));
    const page=await readFile('site'+url.pathname,'utf8');
    assert.deepEqual([...page.matchAll(/href="mailto:([^"]+)"[^>]*>([^<]+)/g)].map(m=>m.slice(1)),[['Support@rentals.jd2012.work','Support@rentals.jd2012.work']]);
  }
});
