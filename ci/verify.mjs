// Vercel build gate for the committed export, weights and index.
import {createHash} from 'node:crypto';
import {readFileSync as read,statSync} from 'node:fs';
import assert from 'node:assert/strict';
const meta=JSON.parse(read('mesh/data/manifest.json'));
assert.equal(meta.count,102000);
assert.equal(meta.shards.reduce((x,y)=>x+y),meta.count);
for(const [n,digest] of meta.sha256.entries()){
 assert.equal(createHash("sha256").update(read("mesh/data/"+n+".pack")).digest("hex"),digest);
}
for(const name of ['aws.vec','docs.vec','services.json','catalog.gz'])assert.ok(statSync("mesh/data/"+name).size>0);
const html=read('public/index.html','utf8');
assert.ok(html.includes("AWS reference") && html.includes("Tech docs"));
for(const [,p] of html.matchAll(/(?:href|src)="(\/_next\/[^"]+)"/g))assert.ok(statSync("public"+p).size);
for(const name of ["python-worker.js","api-docs.html","openapi.json","operations.json","doc-names.json","ai/run.js","ai/words.json","querymesh.svg","space-grotesk-headline.woff","orbit-day.webp","orbit-night.webp"]){
 assert.ok(read('web/public/'+name).equals(read('public/'+name)),name);
}
assert.equal(JSON.parse(read("public/operations.json")).length,meta.kinds.operation);
let bytes=0;
for(let i=0;i<6;i++)bytes+=statSync("public/ai/mini-"+i+".bin").size;
assert.ok([23058408,23150568].includes(bytes));
console.log("Verified export, index, operation names, model and API docs");
const {meta: guides, docs} = JSON.parse(read("web/app/snapshot.json","utf8"));
const vectors = read("public/ai/guides.bin");
assert.ok(vectors.equals(read("web/public/ai/guides.bin")));
assert.equal(createHash("sha256").update(vectors).digest("hex"),guides.vectorHash);
assert.equal(vectors.length,docs.length*384*4);
assert.equal(guides.documents,docs.length);
assert.equal(new Set(docs.map(d=>d.id)).size,docs.length);
console.log("Verified paired guide snapshot and vectors for", docs.length, "articles");
