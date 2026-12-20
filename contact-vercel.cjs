'use strict';
const {createHmac,timingSafeEqual}=require('node:crypto');

const {mailbox,businessMessage,customerMessage}=require('./contact-mail.cjs');

// Resend owns the durable record. A browser can check just its signed receipt.
// A verified delivery webhook can finish the acknowledgment after the tab closes.
module.exports=function createVercelContact({config,env,resend,delivered,failed,success,pending,retry,limited,allow}){
  const mac=value=>createHmac('sha256',config.key).update(value).digest('hex');
  const lifetime=23*3600000;
  const receipt=(id,created)=>id+'.'+created+'.'+mac('status/'+id+'/'+created);
  async function submit(data,stamp){
    const now=Date.now();
    const created=Number(stamp)||now;
    if(!Number.isSafeInteger(created)||created>now+300000||created<now-lifetime)
      return [400,{error:'Check the date and time on your device, then retry.'}];
    const email=data.email.toLowerCase();
    const digest=mac('inquiry/'+created+'/'+JSON.stringify(data));
    const ref='SIG-'+[digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
    if(!allow('customer:'+mac(email),3,3600000))return [429,{error:limited}];
    const mail=businessMessage(data,ref,created,config);
    mail.tags=[{name:'signora_ref',value:ref},{name:'signora_reply',value:mac(ref+'/'+email)}];
    const sent=await resend(config,null,mail,'inquiry/'+ref);
    return [202,{reference:receipt(sent.id,created),message:pending}];
  }

  async function check(id,webhook=false){
    const sent=await resend(config,id);
    const tag=name=>sent.tags?.find(t=>t.name===name)?.value;
    const ref=tag('signora_ref');
    const reply=Array.isArray(sent.reply_to)?sent.reply_to[0]:sent.reply_to;
    if(!ref||!mailbox(reply)||tag('signora_reply')!==mac(ref+'/'+reply.toLowerCase())||
       sent.to?.length!==1||sent.to[0].toLowerCase()!==config.recipient.toLowerCase())
      throw new Error('Invalid envelope');
    if(failed.has(sent.last_event))return [502,{error:'Delivery failed. Please check your details and retry.',terminal:true}];
    if(!delivered.has(sent.last_event))return [202,{message:pending}];
    // A simultaneous webhook and status poll use the very same provider key.
    try{
      await resend(config,null,customerMessage(reply,ref,config),'ack/'+ref);
    }catch(error){
      if(webhook)throw error;
      console.warn('Contact acknowledgment pending. Check Resend delivery events.');
    }
    return [200,{delivered:true,reference:ref,message:success}];
  }

  async function status(token){
    const invalid=[400,{error:'Invalid or expired inquiry receipt.'}];
    if(typeof token!=='string'||!/^[-a-f0-9]{36}\.\d{13}\.[a-f0-9]{64}$/.test(token))return invalid;
    const [id,created]=token.split('.');
    if(Date.now()-Number(created)>lifetime||!timingSafeEqual(Buffer.from(receipt(id,created)),Buffer.from(token)))return invalid;
    const response=await check(id);
    if(response[0]===202)response[1].reference=token;
    return response;
  }

  async function webhook(req){
    if(!env.RESEND_WEBHOOK_SECRET)return [503,{error:retry}];
    let size=0,event;
    const chunks=[];
    for await(const chunk of req){
      size+=chunk.length;
      if(size>65536)return [413,{}];
      chunks.push(chunk);
    }
    const {Webhook}=await import('svix');
    try{
      const raw=Buffer.concat(chunks).toString('utf8');
      new Webhook(env.RESEND_WEBHOOK_SECRET).verify(raw,req.headers);
      event=JSON.parse(raw);
    }catch{return [401,{}]}
    if(event.type!=='email.delivered'||!event.data?.tags?.signora_ref)return [200,{}];
    const age=Date.now()-Date.parse(event.created_at);
    if(!Number.isFinite(age)||age>lifetime)return [200,{}];
    const [code]=await check(event.data.email_id,true);
    return [code===202?503:200,{}];
  }
  return {submit,status,webhook};
};
