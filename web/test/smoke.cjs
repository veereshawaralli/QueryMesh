const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
 try {
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.setDefaultTimeout(30000);
 await page.goto(process.env.SITE||'http://127.0.0.1:8080/',{waitUntil:'networkidle'});
 const input=page.getByRole("combobox");
 await input.fill("git stahs");
 await input.press("ArrowDown");
 await input.press("Enter");
 await page.locator("#hit-0").waitFor();
 assert.equal(await input.inputValue(),"git stash");
 await page.getByLabel("QueryMesh home").click();
 await page.getByText('Async timeout',{exact:true}).click();
 await page.locator('.summary button').waitFor();
 console.log(await page.locator('.summary').innerText());
 await page.locator('.summary button').click();
 assert.ok((await page.locator('dialog[open] p').first().innerText()).includes('wait_for'));
 await page.getByLabel('Close',{exact:true}).click();
 await page.getByText('AWS reference',{exact:true}).click();
 await input.fill("s3 GetObejct");
 await page.getByRole('option',{name:'s3 GetObject',exact:true}).click();
 await page.locator('.summary button').waitFor();
 assert.match(await page.locator('.reader h2').innerText(),/s3 · GetObject/);
 console.log(await page.locator('.summary').innerText());
 await page.locator('.summary button').click();
 assert.match(await page.locator('dialog[open] a').getAttribute('href'),/botocore.*s3/);
 await page.getByLabel('Close',{exact:true}).click();
 await page.setViewportSize({width:375,height:812});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.getByRole('button',{name:'Search performance'}).click();
 assert.match(await page.locator('dialog[open]').innerText(),/Last 3 searches/);
 assert.equal(await page.locator('.chart i').count(),3);
 await page.getByText("All three workers online",{exact:false}).waitFor();
 assert.equal(await page.locator(".nodes b").count(),3);
 await page.keyboard.press("Escape");
 await page.getByText('Docs',{exact:true}).click();
 await page.getByText('Developer API',{exact:false}).click();
 await page.getByText('Run',{exact:true}).click();
 await page.locator('#response').filter({hasText:'s3/operation/GetObject'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('Browser checks passed');
 } catch(e){console.error((await browser.contexts()[0].pages()[0].locator('body').innerText()).slice(0,850));throw e}
 finally{await browser.close()}
})()
