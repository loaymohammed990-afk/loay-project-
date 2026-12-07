const {chromium}=require('@playwright/test');
const {createRequire}=require('module');
const path=require('path');
const api=createRequire(path.resolve('apps/api/package.json'));
api('dotenv').config({path:'apps/api/.env'});
api('reflect-metadata');
const mongoose=api('mongoose');
const {Store}=api('./dist/store.js');
const {Cms}=api('./dist/cms.js');
(async()=>{
const db=await mongoose.createConnection(process.env.MONGODB_URI,{autoIndex:false,autoCreate:false,serverSelectionTimeoutMS:6000}).asPromise();
let data;
try{data=await new Cms(new Store(db)).portfolio()}finally{await db.close()}
console.log(data.heroTechnologies.length,!!data.profile.portrait,!!data.profile.cv);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({reducedMotion:'reduce'});
await page.route('**/public/portfolio',r=>r.fulfill({json:data}));
await page.goto('http://127.0.0.1:5173');
for(const [width,height] of [[1672,941],[390,844]]){
await page.setViewportSize({width,height});await page.locator('.portrait').waitFor({timeout:6000});await page.evaluate(async()=>{await document.fonts.ready;await document.querySelector('.portrait').decode()});
const end=await page.locator('.hero-section').evaluate(el=>el.getBoundingClientRect().bottom);
await page.screenshot({path:'output/hero-'+(width===390?'mobile':'desktop')+'.png',clip:{x:0,y:0,width,height:Math.min(height,Math.floor(end))}});
}
}finally{await browser.close()}})().catch(e=>{console.log(e.name,e.code);process.exitCode=1})
