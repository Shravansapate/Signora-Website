const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {createContact,configFrom}=require('../contact-api.cjs');
const {validate,services,businessMessage,customerMessage}=require('../contact-mail.cjs');
const data={name:'A Test',email:'a+test@example.org',phone:'+91 12345 67890',business:'A & B',
 solution:'AI Chatbots',industry:'Education',challenge:'This is <b>untrusted</b>\nSecond line.',consent:'on',budget:''};

test('accept all nine categories and only permitted input',()=>{
 assert.equal(services.length,9);
 for(const solution of services)assert.equal(validate({...data,solution}).data.solution,solution);
 for(const changes of [
  {name:'A\r\nBcc: x@example.org'}, {name:'  '}, {email:'x@example.org\n'},
  {email:'a@example.org,b@example.org'}, {email:'wrong@localhost'}, {email:['a@example.org']},
  {business:'bad\0value'}, {solution:'invalid'}, {website:'bot'}, {phone:'no'},
  {challenge:' '}, {challenge:'x'.repeat(4001)}, {consent:''}, {budget:'invalid'},
  {to:'someone@example.org'}, {reply_to:'someone@example.org'}, {subject:'override'}
 ])assert.ok(validate({...data,...changes}).error);
 assert.equal(configFrom({}),null);
 assert.equal(configFrom({RESEND_API_KEY:'re_invalid',CONTACT_FROM_EMAIL:'a@gmail.com'}),null);
});

test('inspect templates only: correct routing, escaped content, plain text, date and reference',()=>{
 const config={recipient:'workwithsignora@gmail.com',from:'contact@example.org'};
 const ref='SIG-template-check';
 const mail=businessMessage(validate(data).data,ref,0,config);
 assert.deepEqual(mail.to,[config.recipient]);assert.equal(mail.reply_to,data.email);
 assert.equal(mail.subject,'New Business Inquiry | Signora AI | A Test');
 assert.ok(mail.html.includes('mailto:a%2Btest@example.org'));
 assert.ok(mail.html.includes('A &amp; B'));
 assert.ok(mail.html.includes('&lt;b&gt;untrusted&lt;/b&gt;<br>Second line.'));
 for(const value of [ref,data.phone,data.solution,data.industry,'1970-01-01T00:00:00.000Z']){
  assert.ok(mail.text.includes(value));assert.ok(mail.html.includes(value));
 }
 const ack=customerMessage(data.email,ref,config);
 assert.deepEqual(ack.to,[data.email]);assert.equal(ack.reply_to,config.recipient);
 assert.equal(ack.subject,'Thank you for contacting Signora AI');
 assert.ok(ack.text.includes('Our team will review your submission'));
 assert.ok(!ack.html.includes(data.challenge));assert.ok(!ack.text.includes(data.name));
});

test('HTTP rejection, request limits and missing-provider behavior without sending mail',async t=>{
 const handler=createContact({});
 const server=http.createServer((req,res)=>handler(req,res,req.url==='/status'));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 const post=(body,src=origin,type='application/json',url='/')=>fetch(origin+url,{
   method:'POST',headers:{origin:src,'content-type':type},body:typeof body==='string'?body:JSON.stringify(body)});
 assert.equal((await fetch(origin)).status,405);
 assert.equal((await post(data,'https://unrelated.example')).status,403);
 assert.equal((await post(data,origin,'text/plain')).status,415);
 assert.equal((await post('{')).status,400);
 assert.equal((await post('name=A&name=B',origin,'application/x-www-form-urlencoded')).status,400);
 assert.equal((await post('x'.repeat(25000))).status,413);
 assert.equal((await post({...data,website:'spam'})).status,422);
 assert.equal((await post({...data,email:'bad'})).status,422);
 assert.equal((await post({reference:'unknown'},origin,'application/json','/status')).status,400);
 const response=await post(data);
 assert.equal(response.status,503);assert.equal(response.headers.get('cache-control'),'no-store');
 const failure=await response.json();assert.ok(failure.error);assert.equal(failure.delivered,undefined);
 assert.ok(!JSON.stringify(failure).includes(data.email));
 for(let i=0;i<5;i++)await post({});
 assert.equal((await post(data)).status,429);
});

test('provider outage preserves retry identity and does not store form text',async t=>{
 const fs=require('node:fs');
 const path=require('node:path');
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'signora-outage-'));
 const handler=createContact({CONTACT_DATA_DIR:dir,RESEND_API_KEY:'re_offline_test_only',CONTACT_FROM_EMAIL:'contact@example.org'});
 const server=http.createServer((req,res)=>handler(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 const localFetch=global.fetch;
 const attempts=[];
 // Never contact Resend or manufacture a provider acceptance/delivery event.
 t.mock.method(global,'fetch',async(url,options)=>{
   attempts.push({url,key:options.headers['Idempotency-Key'],body:options.body});
   throw new Error('Offline');
 });
 const send=()=>localFetch(origin,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)});
 for(let i=0;i<2;i++){
   const response=await send();
   assert.equal(response.status,502);
   const body=await response.json();
   assert.ok(body.error);assert.equal(body.delivered,undefined);
 }
 assert.equal(attempts.length,2);
 assert.equal(attempts[0].url,'https://api.resend.com/emails');
 assert.match(attempts[0].key,/^inquiry\/SIG-/);
 assert.deepEqual(attempts[0],attempts[1]);
 const bytes=fs.readFileSync(path.join(dir,'contact.sqlite'));
 for(const field of [data.name,data.email,data.challenge])assert.equal(bytes.includes(field),false);
});

test('Vercel uses no disk queue, rejects forged receipts and retries with the same provider key',async t=>{
 const env={VERCEL:'1',RESEND_API_KEY:'re_offline_test_only',CONTACT_FROM_EMAIL:'contact@example.org',
   CONTACT_DATA_DIR:__filename,RESEND_WEBHOOK_SECRET:'whsec_dGVzdA=='};
 const localFetch=global.fetch,attempts=[];
 t.mock.method(global,'fetch',async(url,options)=>{
   attempts.push({url,key:options.headers['Idempotency-Key'],body:options.body});
   throw new Error('Offline');
 });
 let handler=createContact(env);
 const server=http.createServer((req,res)=>handler(req,res,req.url==='/status',req.url==='/webhook'));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 const time=String(Date.now());
 const post=(path,body)=>localFetch(origin+path,{method:'POST',
   headers:{origin,'content-type':'application/json','x-inquiry-time':time},
   body:JSON.stringify(body)});
 assert.equal((await post('/status',{reference:'0'.repeat(36)+'.'+time+'.'+'0'.repeat(64)})).status,400);
 assert.equal((await post('/webhook',{type:'email.delivered'})).status,401);
 const {Webhook}=await import('svix');
 const raw=JSON.stringify({type:'signora.healthcheck',data:{}});
 const now=new Date(),id='msg_health';
 const signature=new Webhook(env.RESEND_WEBHOOK_SECRET).sign(id,now,raw);
 const signed=await localFetch(origin+'/webhook',{method:'POST',body:raw,headers:{
   'svix-id':id,'svix-signature':signature,'svix-timestamp':String(Math.floor(now.getTime()/1000))
 }});
 assert.equal(signed.status,200);
 assert.equal(attempts.length,0);
 assert.equal((await post('/',data)).status,502);
 handler=createContact(env);
 assert.equal((await post('/',data)).status,502);
 assert.equal(attempts.length,2);
 assert.deepEqual(attempts[0],attempts[1]);
 assert.match(attempts[0].key,/^inquiry\/SIG-/);
 const mail=JSON.parse(attempts[0].body);
 assert.equal(mail.reply_to,data.email);
 assert.deepEqual(mail.to,['workwithsignora@gmail.com']);
 assert.equal(mail.tags[0].value,attempts[0].key.split('/')[1]);
});
