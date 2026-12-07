// Read-only check against the already-running public site; API responses are
// intercepted only inside this isolated browser. No database records change.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.QA_URL||'http://localhost:5173';
const api=process.env.QA_API_URL||'http://localhost:3000/api/v1/public/portfolio';
const response=await fetch(api);assert.equal(response.status,200);
const current=await response.json(),previous=structuredClone(current);
const group=previous.skillGroups.find(g=>g.items.length>0);assert.ok(group);
const added=group.items.pop();
const count=data=>data.skillGroups.reduce((n,g)=>n+g.items.length,0);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();let version='old',requests=0;
 await page.route('**/public/portfolio',route=>{requests++;return route.fulfill({status:version==='error'?503:200,contentType:'application/json',body:JSON.stringify(version==='current'?current:previous)});});
 await page.goto(base);await page.locator('.skill-pills span').first().waitFor();assert.equal(await page.locator('.skill-pills span').count(),count(previous));
 const refresh=async()=>{const next=page.waitForResponse(r=>r.url().endsWith('/public/portfolio'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await next;};
 version='current';await refresh();await page.locator('.skill-pills span').filter({hasText:added.label.trim()}).first().waitFor();assert.equal(await page.locator('.skill-pills span').count(),count(current));
 version='error';await refresh();assert.equal(await page.locator('.skill-pills span').count(),count(current));
 version='old';await page.waitForFunction(expected=>document.querySelectorAll('.skill-pills span').length===expected,count(previous),{timeout:20000});
 await page.unroute('**/public/portfolio');await refresh();await page.waitForFunction(expected=>document.querySelectorAll('.skill-pills span').length===expected,count(current));
 const skill=page.locator('.skill-pills span').filter({hasText:added.label.trim()}).first();await skill.scrollIntoViewIfNeeded();assert.equal(await skill.isVisible(),true);
 console.log(JSON.stringify({focusRefresh:true,backgroundFailurePreservesContent:true,periodicRefresh:true,actualPublishedSkills:count(current),addedSkill:added.label.trim(),requests}));
}finally{await browser.close();}
