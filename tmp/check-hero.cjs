const {chromium} = require('@playwright/test');
const data=require('../src/data/portfolio.json');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage({reducedMotion:'reduce'});
page.on('pageerror',e=>console.log(e.message));
const p={...data,settings:{defaultLocale:'ar',defaultTheme:'dark',themePreset:'original',siteTitle:{},siteDescription:{}},content:{ar:{},en:{},enabled:{home:true,projects:true,skills:true,contact:true,about:true,services:true}},skillGroups:[],heroTechnologies:[]};
await page.route('**/public/portfolio',r=>r.fulfill({json:p}));
await page.goto('http://127.0.0.1:5173');
for(const [width,height] of [[1672,941],[390,844],[1366,768],[1024,768],[768,1024],[320,660]]){
await page.setViewportSize({width,height});await page.locator('.portrait').waitFor({timeout:4000});await page.evaluate(async()=>{await document.fonts.ready;await document.querySelector('.portrait').decode()});
console.log(await page.evaluate(()=>{let el=document.querySelector('.hero-statement'); let clone=el.cloneNode(true); el.parentElement.append(clone);clone.style.width='max-content';let ratio=el.offsetWidth/clone.offsetWidth;clone.remove();return ratio}));console.log(width,await page.evaluate(()=>[document.documentElement.scrollWidth,...['.hero-section','.hero-name','.hero-statement','.hero-copy','.hero-actions'].map(s=>document.querySelector(s).offsetHeight)]));
await page.screenshot({path:'tmp/hero'+width+'.png'});
if(width===390){await page.locator('.menu-button').click();await page.locator('a[href="#projects"]').first().click();await page.evaluate(()=>scrollTo(0,0))}
}
}finally{await browser.close()}})()

