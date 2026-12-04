import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Cms} from '../src/cms';
import {Errors} from '../src/app';

test('Arabic project identifiers are validation errors, not server errors', async()=>{
 let writes=0;
 const store:any={exclusive:(fn:any)=>fn(),models:{projects:{create:async()=>{writes++;}}}};
 const cms=new Cms(store);
 const data={id:'مبيامنبي',name:{ar:'يسبيس',en:'بييبي'},category:'project',description:{ar:'وصف المشروع',en:'Project description'},image:'/projects/al-wassabi.svg',illustrative:true};
 let error:any;try{await cms.create('projects',{data},'owner');}catch(e){error=e;}
 assert.ok(error);assert.equal(writes,0);
 let status=0,body:any;
 const response={status:(n:number)=>{status=n;return response;},json:(b:any)=>{body=b;}};
 const host:any={switchToHttp:()=>({getResponse:()=>response})};
 new Errors().catch(error,host);
 assert.equal(status,422);assert.equal(body.code,'VALIDATION_ERROR');assert.equal(body.details[0].path[0],'id');assert.match(body.details[0].message,/my-project/);
 new Errors().catch({name:'ZodError',issues:error.issues},host);
 assert.equal(status,422);
});

test('missing project request body cannot cause an internal error',async()=>{
 const cms=new Cms({exclusive:(fn:any)=>fn()} as any);
 await assert.rejects(()=>cms.create('projects',undefined,'owner'),(error:any)=>error.name==='ZodError');
});
