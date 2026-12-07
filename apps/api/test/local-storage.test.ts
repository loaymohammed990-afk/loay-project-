import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,access,rmdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {PDFDocument} from 'pdf-lib';
import {Media} from '../src/media';
import {localMediaPath,mediaPublicUrl} from '../src/storage';

test('local storage validates, writes, serves and deletes files while R2 remains independent',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'loay-media-'));
 const saved={...process.env};Object.assign(process.env,{MEDIA_STORAGE_PROVIDER:'local',LOCAL_UPLOAD_DIR:directory,NODE_ENV:'test',LOCAL_MEDIA_BASE_URL:'http://localhost:3000/api/v1/public/media',R2_PUBLIC_BASE_URL:'https://cdn.example.test'});
 const records:any[]=[];let used=false;
 const store:any={exclusive:(fn:any)=>fn(),audit:async()=>{},models:{media:{create:async(input:any)=>{const r={...input,_id:(records.length+1).toString(16).padStart(24,'0'),status:'ready'};records.push(r);return {...r,toObject:()=>r};},findOne:(query:any)=>({lean:async()=>records.find(r=>Object.entries(query).every(([k,v])=>r[k]===v))}),updateOne:async(query:any,u:any)=>Object.assign(records.find(r=>r._id===query._id),u.$set)},profile:{exists:async()=>false},settings:{exists:async()=>false},projects:{exists:async()=>used},certificates:{exists:async()=>false},"skill-groups":{exists:async()=>false}}};
 const media=new Media(store);const s3Commands:any[]=[];media.client=(()=>({send:async(command:any)=>{s3Commands.push(command);return {};}}))as any;
 try{
  const png=await sharp({create:{width:16,height:16,channels:3,background:'#3388bb'}}).png().toBuffer();
  const image=await media.upload({buffer:png,size:png.length,mimetype:'image/png',originalname:'test.png'} as any,{kind:'portrait',altAr:'صورة اختبار',altEn:'Test image'},'owner');
  assert.equal(image.storageProvider,'local');await access(localMediaPath(image.key));assert.equal(s3Commands.length,0);assert.match(image.publicUrl,/^http:\/\/localhost:3000\/api\/v1\/public\/media\//);
  const served=await media.localFile(...image.key.split('/') as [string,string]);assert.equal(served.mimeType,'image/webp');assert.equal((await sharp(served.buffer).metadata()).format,'webp');
  const pdf=await PDFDocument.create();pdf.addPage();const bytes=Buffer.from(await pdf.save());
  const cv=await media.upload({buffer:bytes,size:bytes.length,mimetype:'application/pdf',originalname:'cv.pdf'} as any,{kind:'cv',altAr:'',altEn:''},'owner');assert.equal((await media.localFile(...cv.key.split('/') as [string,string])).buffer.subarray(0,5).toString(),'%PDF-');
  used=true;await assert.rejects(()=>media.remove(image._id,'owner'),(e:any)=>e.getStatus()===409);used=false;
  process.env.MEDIA_STORAGE_PROVIDER='r2';assert.equal(mediaPublicUrl(image),image.publicUrl);await media.remove(image._id,'owner');await assert.rejects(()=>access(localMediaPath(image.key)));await assert.rejects(()=>media.localFile(...image.key.split('/') as [string,string]));
  const remote=await media.upload({buffer:png,size:png.length,mimetype:'image/png',originalname:'test.png'}as any,{kind:'portrait',altAr:'صورة',altEn:'Image'},'owner');assert.equal(remote.storageProvider,'r2');assert.equal(s3Commands[0].constructor.name,'PutObjectCommand');
  process.env.MEDIA_STORAGE_PROVIDER='local';await media.remove(remote._id,'owner');assert.equal(s3Commands[1].constructor.name,'DeleteObjectCommand');
  assert.throws(()=>localMediaPath('../secret'));await assert.rejects(()=>media.localFile('portrait','../../.env'));
  await media.remove(cv._id,'owner');
 }finally{
  for(const key of ['MEDIA_STORAGE_PROVIDER','LOCAL_UPLOAD_DIR','NODE_ENV','LOCAL_MEDIA_BASE_URL','R2_PUBLIC_BASE_URL']){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}
  for(const dir of ['portrait','cv'])await rmdir(path.join(directory,dir)).catch(e=>{if(e.code!=='ENOENT')throw e;});await rmdir(directory);
 }
});
