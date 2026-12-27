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
 await page.getByText('Async timeout',{exact:true}).click();
 await page.locator('.summary button').waitFor();
 console.log(await page.locator('.summary').innerText());
 await page.locator('.summary button').click();
 assert.ok((await page.locator('dialog p').first().innerText()).includes('wait_for'));
 await page.getByLabel('Close',{exact:true}).click();
 await page.getByText('AWS reference',{exact:true}).click();
 await page.getByText('S3 object',{exact:true}).click();
 await page.locator('.summary button').waitFor();
 assert.match(await page.locator('.reader h2').innerText(),/s3 · GetObject/);
 console.log(await page.locator('.summary').innerText());
 await page.locator('.summary button').click();
 assert.match(await page.locator('dialog a').getAttribute('href'),/botocore.*s3/);
 await page.getByLabel('Close',{exact:true}).click();
 await page.setViewportSize({width:375,height:812});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 console.log('Browser checks passed');
 } catch(e){console.error((await browser.contexts()[0].pages()[0].locator('body').innerText()).slice(0,850));throw e}
 finally{await browser.close()}
})()
