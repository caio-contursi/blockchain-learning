const assert=require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const {resolve}=require('node:path');
const tools=__dirname+'/node_modules';
const {chromium}=require(tools+'/playwright-core');
const base=process.argv[2]||'http://localhost:8080';
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [375,899,900,1280]) for(const [locale,colorScheme] of [['pt-BR','light'],['en','dark']]){
   const context=await browser.newContext({viewport:{width,height:900},locale,colorScheme});
   await context.addInitScript(()=>{for(const lab of ['hash','block','chain','distributed','tokens','coinbase'])localStorage.setItem('blocolab.tour.lab-'+lab,'seen')});
   const page=await context.newPage();
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text())});
   await page.goto(base+'/#laboratorio');
   const h1=page.getByRole('heading',{level:1,name:locale==='pt-BR'?'Laboratório':'Laboratory',exact:true});
   await h1.waitFor();
   const tutorial=page.locator('#lab-tutorial');
   const playground=page.locator('.lab-home-playground');
   assert.equal(await tutorial.getAttribute('open'),'');
   assert.ok(await page.locator('#lab-tutorial-content').isVisible());
   const t=await tutorial.boundingBox(), p=await playground.boundingBox();
   if(width<900){
    assert.ok(Math.abs(t.x-p.x)<1);
    assert.ok(t.y+t.height<p.y);
   } else{
    assert.ok(t.x+t.width<p.x);
    assert.ok(Math.abs(t.y-p.y)<1);
    if(width===1280) assert.ok(t.width>=350&&t.width<=360);
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.equal(await playground.locator('a').count(),7);
   assert.equal(await playground.locator('[data-lab-progress]').count(),7);
   assert.equal(await playground.locator('[data-status="notStarted"]').count(),7);
   await page.addScriptTag({path:tools+'/axe-core/axe.min.js'});
   const a11y=await page.evaluate(async()=>(await axe.run('.lab-home',{
    runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}
   })).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));
   assert.deepEqual(a11y,[]);
   if(width===1280 && locale==='en'){
    await page.screenshot({fullPage:true,path:resolve('target/e2e/lab-layout-1280.png')});
   }
   const status=locale==='pt-BR'?'done':'skipped';
   await page.evaluate(value=>localStorage.setItem('blocolab.labTutorial',value),status);
   await page.reload();
   await h1.waitFor();
   const replay=page.locator('#lab-tutorial-toggle');
   assert.equal(await tutorial.getAttribute('open'),null);
   assert.equal(await page.locator('#lab-tutorial-content').isVisible(),false);
   assert.ok(await replay.getByText(locale==='pt-BR'?'Ver tutorial':'View tutorial').isVisible());
   if(width===375){
    assert.ok(await replay.evaluate(el=>{
     const [label,action]=el.querySelector('h2').children;
     return Math.abs(label.getBoundingClientRect().y-action.getBoundingClientRect().y)<1;
    }));
    if(locale==='pt-BR')await page.screenshot({fullPage:true,path:resolve('target/e2e/lab-layout-375.png')});
   }
   await replay.press('Enter');
   assert.equal(await tutorial.getAttribute('open'),'');
   assert.ok(await page.locator('#lab-tutorial-content').isVisible());
   assert.equal(await page.evaluate(()=>localStorage.getItem('blocolab.labTutorial')),status);
   await playground.locator('a[href="#lab-hash"]').press('Enter');
   await page.locator('#rea-hash-input').waitFor();
   await page.locator('#complete-lab').click();
   await page.goto(base+'/#laboratorio');
   await h1.waitFor();
   assert.equal(await playground.locator('[data-lab-progress="lab-hash"]').getAttribute('data-status'),'complete');
   assert.deepEqual(errors,[]);
   await context.close();
   console.log(width,locale,colorScheme,'layout, tutorial disclosure, progress and scoped axe passed');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
