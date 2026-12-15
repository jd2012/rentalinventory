import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const asset=(name)=>fileURLToPath(new URL('../site/'+name,import.meta.url));

test('both Zebra rolls preserve two printer dots and quiet zones for near-limit IDs', async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try{
    const page=await browser.newPage();
    await page.addScriptTag({path:asset('vendor/JsBarcode.all.min.js')});
    await page.addScriptTag({path:asset('labels.js')});
    for(const mode of ['zebra125','zebra100']){
      await page.evaluate((mode)=>window.RentalLabels.preview(
        ['MV-SKI-0001','SKI-ABC-XYZ'].map(gearId=>({gearId,gearType:'Ski'})),{mode,copies:1,offset:0}),mode);
      const labels=await page.frameLocator('#labelPreview').locator('.label').evaluateAll(nodes=>nodes.map(label=>{
        const svg=label.querySelector('svg');
        const pxPerIn=96;
        const view={width:Number(svg.getAttribute("viewBox").split(" ")[2])};
        const svgBox=svg.getBoundingClientRect();
        const barBox=svg.querySelector('g').getBoundingClientRect();
        return {modules:view.width/2,dots:svgBox.width/pxPerIn*203/(view.width/2),
          leftQuiet:(barBox.left-svgBox.left)/svgBox.width*(view.width/2),
          rightQuiet:(svgBox.right-barBox.right)/svgBox.width*(view.width/2),
          labelHeight:label.getBoundingClientRect().height/pxPerIn};
      }));
      assert.deepEqual(labels.map(x=>x.modules),[165,176]);
      for(const axis of labels){
        assert.ok(Math.abs(axis.dots-2)<0.001,`${mode}: ${axis.modules} modules at ${axis.dots} dots`);
        assert.ok(axis.leftQuiet>9.98 && axis.rightQuiet>9.98,'both quiet zones must be retained');
        assert.equal(axis.labelHeight,mode==='zebra100'?1:1.25);
      }
      await assert.rejects(page.evaluate(mode=>window.RentalLabels.preview(
        [{gearId:'SKI-ABC-XYZQ'}],{mode,copies:1,offset:0}),mode),/Barcode too long for this label size/);
    }
  }finally{await browser.close();}
});
