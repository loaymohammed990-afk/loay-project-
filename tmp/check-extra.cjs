const {chromium,expect}=require('@playwright/test');
const data=require('../src/data/portfolio.json');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({reducedMotion:'reduce'});
const p={...data,settings:{defaultLocale:'en',defaultTheme:'light',themePreset:'original',siteTitle:{},siteDescription:{}},content:{ar:{},en:{},enabled:{home:true,projects:true,skills:true,contact:true,about:true,services:true}},skillGroups:[],heroTechnologies:Array.from({length:8},(_,i)=>({id:String(i),label:'tech'+i,image:'/favicon.svg'}))};
p.profile.cv='/test.pdf';p.profile.portrait='/projects/al-wassabi.svg';
await page.route('**/public/portfolio',r=>r.fulfill({json:p}));
await page.route('**/test.pdf',r=>r.fulfill({body:'%PDF-fake'}));
await page.route('**/missing.png',r=>r.fulfill({status:404}));
await page.goto('http://127.0.0.1:5173');
await expect(page.locator('.portrait')).toHaveAttribute('src',p.profile.portrait);await expect(page.locator('.nav-cv')).toBeVisible();
p.profile.portrait='/missing.png';await page.reload();await expect(page.locator('.portrait')).toHaveAttribute('src','/hero-portrait.png');await expect(page.locator('.hero-technologies img')).toHaveCount(7);
for(let lang of ['en','ar']){
for(let width of [1672,1440,1280,1261,1100,1001,900,768,430,375,320]){
await page.setViewportSize({width,height:850});await page.evaluate(async()=>{await document.fonts.ready;await document.querySelector('.portrait').decode()});
const sizes=await page.evaluate(()=>{let last=document.querySelector('.nav-actions').getBoundingClientRect(),nav=document.querySelector('.desktop-nav').getBoundingClientRect();return [document.documentElement.scrollWidth,Math.round(last.left),Math.round(last.right),Math.round(nav.right)]});
console.log(lang,width,sizes);if(width===1280||width===375)await page.screenshot({path:'tmp/extra'+lang+width+'.png'});
}await page.locator('.language-button').click()}
}finally{await browser.close()}})()
