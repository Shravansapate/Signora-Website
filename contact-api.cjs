'use strict';
const {randomUUID,createHmac}=require('node:crypto');
const {isIP}=require('node:net');
const fs=require('node:fs');
const path=require('node:path');
const {mailbox,validate,businessMessage,customerMessage}=require('./contact-mail.cjs');
const HOUR=3600000;
const unavailable='This form is temporarily unavailable. Your inquiry has not been sent.';
const pending='We’re still checking delivery. Retry with the same details to check again.';
const success='Thank you for reaching out! Your inquiry has been received. We look forward to building something meaningful together.';
const retry='We couldn’t confirm delivery. Your details are still here. Please retry.';
const limited='Too many attempts. Please wait before trying again.';
const delivered=new Set(['delivered','opened','clicked']);
const failed=new Set(['bounced','failed','suppressed','canceled','complained']);

function configFrom(env){
  const key=env.RESEND_API_KEY?.trim();
  const recipient=env.CONTACT_RECIPIENT_EMAIL?.trim()||'workwithsignora@gmail.com';
  const from=env.CONTACT_FROM_EMAIL?.trim();
  if (!key || !/^re_[A-Za-z0-9_-]+$/.test(key) || !mailbox(from) || !mailbox(recipient) ||
      /@(gmail\.com|resend\.dev)$/i.test(from)) return null;
  return {key,recipient,from};
}

async function resend(config,id,message,key){
  const headers={Authorization:'Bearer '+config.key};
  if(message){
    headers['Content-Type']='application/json';
    headers['Idempotency-Key']=key;
  }
  const response=await fetch('https://api.resend.com/emails'+(id?'/'+encodeURIComponent(id):''),{
    method:message?'POST':'GET',headers,body:message?JSON.stringify(message):undefined,
    signal:AbortSignal.timeout(9000),redirect:'error'
  });
  if(!response.ok){
    await response.body?.cancel();
    // Never print provider bodies, addresses, form data or credentials.
    throw new Error('Resend HTTP '+response.status);
  }
  const result=await response.json();
  if(typeof result.id!=='string' || !result.id || (id && id!==result.id)) throw new Error('Invalid provider response');
  return result;
}

// A single long-running Node process owns the queue. No submitted text, email
// addresses or IPs are stored in SQLite. Resend holds the actual email.
function openQueue(config,dir){
  const {DatabaseSync}=require('node:sqlite');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(path.join(dir,'contact.sqlite'));
  db.exec(`CREATE TABLE IF NOT EXISTS inquiries(
    ref TEXT PRIMARY KEY, fingerprint TEXT UNIQUE NOT NULL, customer TEXT NOT NULL,
    created INTEGER NOT NULL, business_id TEXT, business_state TEXT NOT NULL DEFAULT 'new',
    ack_id TEXT, ack_state TEXT NOT NULL DEFAULT 'waiting', due INTEGER, attempts INTEGER DEFAULT 0
  ); CREATE INDEX IF NOT EXISTS due_idx ON inquiries(due);`);
  const hash=value=>createHmac('sha256',config.key).update(value).digest('hex');
  const lookup=db.prepare('SELECT * FROM inquiries WHERE ref=?');
  const existing=db.prepare('SELECT * FROM inquiries WHERE fingerprint=?');
  const inflight=new Set();
  const prune=()=>db.prepare('DELETE FROM inquiries WHERE created < ?').run(Date.now()-24*HOUR);
  prune();
  const cleanup=setInterval(prune,60000);
  cleanup.unref();

  function result(row){
    if(row.business_state==='delivered')return [200,{delivered:true,reference:row.ref,message:success}];
    if(row.business_state==='failed')return [502,{error:'The inquiry was not delivered. Please try again.'}];
    if(row.business_state==='new')return [503,{error:retry}];
    return [202,{reference:row.ref,message:pending}];
  }

  async function submit(data){
    const fingerprint=hash(JSON.stringify(data));
    const customer=hash(data.email.toLowerCase());
    const now=Date.now();
    let row=existing.get(fingerprint);
    if(row?.business_state==='failed' && now-row.created>=60000){
      db.prepare('UPDATE inquiries SET fingerprint=ref WHERE ref=?').run(row.ref);
      row=null;
    }
    if(!row){
      const count=db.prepare('SELECT COUNT(*) AS n FROM inquiries WHERE customer=? AND created>?').get(customer,now-HOUR);
      if(count.n>=3)return [429,{error:limited}];
      const ref='SIG-'+randomUUID();
      db.prepare('INSERT INTO inquiries(ref,fingerprint,customer,created) VALUES(?,?,?,?)').run(ref,fingerprint,customer,now);
      row=lookup.get(ref);
    }
    if(row.business_id)return result(row);
    if(inflight.has(row.ref))return [202,{reference:row.ref,message:pending}];
    inflight.add(row.ref);
    try{
      const mail=businessMessage(data,row.ref,row.created,config);
      const sent=await resend(config,null,mail,'inquiry/'+row.ref);
      db.prepare("UPDATE inquiries SET business_id=?,business_state='checking',due=? WHERE ref=?")
        .run(sent.id,Date.now()+800,row.ref);
      return result(lookup.get(row.ref));
    }finally{inflight.delete(row.ref)}
  }

  // Poll independently of the browser. A queued or sent event is not delivery.
  // Retry transient failures with the same key, even after a server restart.
  let working=false;
  const timer=setInterval(async()=>{
    if(working)return;
    working=true;
    let job;
    try{
      job=db.prepare('SELECT * FROM inquiries WHERE due<=? ORDER BY due LIMIT 1').get(Date.now());
      if(!job)return;
      const delay=Math.min(300000,1600*2**Math.min(job.attempts,8));
      db.prepare('UPDATE inquiries SET due=?,attempts=attempts+1 WHERE ref=?').run(Date.now()+delay,job.ref);
      const sent=await resend(config,job.ack_id||job.business_id);
      const event=sent.last_event;
      if(job.ack_id){
        if(delivered.has(event)||failed.has(event)){
          db.prepare('UPDATE inquiries SET ack_state=?,due=NULL WHERE ref=?')
            .run(delivered.has(event)?'delivered':'failed',job.ref);
          if(failed.has(event))console.warn('Contact acknowledgment delivery failed.');
        }
        return;
      }
      if(failed.has(event)){
        if(job.business_state!=='delivered')
          db.prepare("UPDATE inquiries SET business_state='failed',due=NULL WHERE ref=?").run(job.ref);
        return;
      }
      if(!delivered.has(event))return;
      const reply=Array.isArray(sent.reply_to)?sent.reply_to[0]:sent.reply_to;
      if(!mailbox(reply) || hash(reply.toLowerCase())!==job.customer ||
        !Array.isArray(sent.to) || !sent.to.some(to=>to.toLowerCase()===config.recipient.toLowerCase()))
        throw new Error('Unexpected provider envelope');
      if(job.business_state!=='delivered'){
        db.prepare("UPDATE inquiries SET business_state='delivered',attempts=0,due=? WHERE ref=?").run(Date.now()+2000,job.ref);
      }
      const ack=await resend(config,null,customerMessage(reply,job.ref,config),'ack/'+job.ref);
      db.prepare("UPDATE inquiries SET ack_id=?,ack_state='checking',attempts=0,due=? WHERE ref=?")
        .run(ack.id,Date.now()+2000,job.ref);
    }catch{
      if(!job||job.attempts===0||job.attempts===5)console.warn('Contact delivery check or acknowledgment pending. Check Resend configuration and activity.');
    }finally{working=false}
  },1000);
  timer.unref();
  return {
    submit,
    status(ref){
      const row=lookup.get(ref);
      if(!row)return [404,{error:retry}];
      if(inflight.has(ref))return [202,{reference:ref,message:pending}];
      return result(row);
    }
  };
}

function createContact(env=process.env){
  const config=configFrom(env);
  const buckets=new Map();
  const directory=env.CONTACT_DATA_DIR||path.join(__dirname,'.contact-data');
  const serverless=env.VERCEL==='1'||!!env.VERCEL_URL;
  let queue;
  if(config){
    try{queue=serverless ? require('./contact-vercel.cjs')({config,env,resend,delivered,failed,success,pending,retry,limited,allow}) : openQueue(config,directory)}
    catch{console.warn(serverless?'Contact delivery disabled. Check serverless integration setup.':'Contact delivery disabled. Check private storage permissions.')}
  }
  const clean=setInterval(()=>{for(const [k,b] of buckets)if(b.until<=Date.now())buckets.delete(k)},60000);
  clean.unref();
  function allow(key,max,period){
    let bucket=buckets.get(key);
    if(!bucket||bucket.until<=Date.now()){
      if(buckets.size>=10000)return false;
      bucket={until:Date.now()+period,count:0};
      buckets.set(key,bucket);
    }
    return ++bucket.count<=max;
  }
  return async function contact(req,res,statusOnly=false,webhook=false){
    const send=(code,payload)=>{
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',...(code===405?{Allow:'POST'}:{})});
      res.end(JSON.stringify(payload));
    };
    try{
      if(req.method!=='POST')return send(405,{error:'Use POST.'});
      if(webhook){
        if(!queue?.webhook)return send(503,{});
        return send(...await queue.webhook(req));
      }
      const origin=req.headers.origin;
      const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host);
      const expected=env.CONTACT_PUBLIC_ORIGIN || (local?'http://':'https://')+req.headers.host;
      if(!origin || origin!==expected || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))
        return send(403,{error:'Submit this form from the Signora AI website.'});
      const real=(serverless || env.CONTACT_TRUST_PROXY==='1') && req.headers['x-real-ip'];
      const ip=real && isIP(real)?real:req.socket.remoteAddress;
      if(!allow((statusOnly?'status:':'post:')+ip,statusOnly?180:12,statusOnly?60000:600000))
        return send(429,{error:limited});
      const type=req.headers['content-type']?.split(';')[0].trim();
      if(type!=='application/json' && type!=='application/x-www-form-urlencoded')return send(415,{error:'Unsupported form encoding.'});
      const sizeLimit=statusOnly?512:24576;
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>sizeLimit)return send(413,{error:'Your inquiry is too long. Please shorten it.'});
        chunks.push(chunk);
      }
      let body;
      try{
        const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
        if(type==='application/json')body=JSON.parse(text);
        else{
          const params=new URLSearchParams(text);
          body=Object.fromEntries(params);
          if(params.size!==Object.keys(body).length)throw new Error();
        }
      }catch{return send(400,{error:'Invalid submission.'})}
      const input=statusOnly?null:validate(body);
      if(input?.error)return send(422,input);
      if(statusOnly && !serverless && !/^SIG-[a-f0-9-]{36}$/.test(body?.reference||''))return send(400,{error:'Invalid reference.'});
      if(!queue)return send(503,{error:unavailable});
      if(!statusOnly && !allow('site',30,60000))return send(429,{error:limited});
      const output=statusOnly?await queue.status(body?.reference):await queue.submit(input.data,req.headers['x-inquiry-time']);
      return send(...output);
    }catch{
      console.warn('Contact request failed. Check private storage, connectivity and Resend activity.');
      if(!res.headersSent)send(502,{error:retry});
    }
  };
}
module.exports={createContact,configFrom};

// Read-only operator check. Never print customer details or provider responses.
async function verifyDelivery(){
  const envFile=path.join(__dirname,'.env');
  if(fs.existsSync(envFile))process.loadEnvFile(envFile);
  const config=configFrom(process.env);
  const ref=process.argv[2];
  if(!config){
    console.error('Cannot check live delivery. Configure RESEND_API_KEY and CONTACT_FROM_EMAIL, and check CONTACT_RECIPIENT_EMAIL.');
    process.exitCode=1;return;
  }
  if(!/^SIG-[a-f0-9-]{36}$/.test(ref||'')){
    console.error('Provide an inquiry reference from a real submission.');
    process.exitCode=1;return;
  }
  const dir=process.env.CONTACT_DATA_DIR||path.join(__dirname,'.contact-data');
  const db=new (require('node:sqlite').DatabaseSync)(path.join(dir,'contact.sqlite'),{readOnly:true});
  const record=db.prepare('SELECT business_id, ack_id, customer FROM inquiries WHERE ref=?').get(ref);
  db.close();
  if(!record?.business_id){
    console.error('No provider ID available for this reference in the local 24-hour history.');
    process.exitCode=1;return;
  }
  const business=await resend(config,record.business_id);
  const reply=Array.isArray(business.reply_to)?business.reply_to[0]:business.reply_to;
  const ack=record.ack_id?await resend(config,record.ack_id):null;
  const checks={
    'Business recipient matches':business.to?.[0]?.toLowerCase()===config.recipient.toLowerCase(),
    'Business delivery confirmed':delivered.has(business.last_event),
    'Reply-To matches submitted address':mailbox(reply)&&createHmac('sha256',config.key).update(reply.toLowerCase()).digest('hex')===record.customer,
    'Acknowledgment recipient matches':!!ack && ack.to?.[0]?.toLowerCase()===reply?.toLowerCase(),
    'Acknowledgment delivery confirmed':!!ack && delivered.has(ack.last_event)
  };
  for(const [label,ok] of Object.entries(checks))console.log(label,ok?'confirmed':'unconfirmed');
  if(!Object.values(checks).every(Boolean))process.exitCode=1;
}
if(require.main===module)verifyDelivery().catch(()=>{
  console.error('Live check unavailable. Check the database path, Resend key permissions and provider status.');
  process.exitCode=1;
});
