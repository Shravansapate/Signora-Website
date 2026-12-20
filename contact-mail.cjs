'use strict';
const services = [
  'AI Chatbots', 'Voice AI and Telephony', 'Jarvis Assistants', 'Autonomous AI Agents',
  'Business Automation', 'ISL Accessibility', 'Custom AI Solutions', 'Business Partnership', 'Other'
];
const budgets = ['', 'Exploring options', 'Under ₹1 lakh', '₹1–5 lakh', 'Above ₹5 lakh'];
const limits = {name:100,email:254,business:150,phone:32,solution:80,challenge:4000,industry:100,budget:40};
const invalidLine = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
function mailbox(value) {
  if (typeof value !== 'string' || value.length > 254 || invalidLine.test(value)) return false;
  const [local,domain,...rest] = value.split('@');
  return !rest.length && local.length <= 64 && /^[a-z0-9_+%'-]+(?:\.[a-z0-9_+%'-]+)*$/i.test(local) &&
    !!domain && domain.includes('.') && domain.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) &&
    /\.[a-z]{2,63}$/i.test(domain);
}
function validate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
      Object.keys(raw).some(key=>!Object.hasOwn(limits,key) && !['website','consent'].includes(key)) ||
      (raw.website !== undefined && raw.website !== '')) return {error:'Invalid form submission.'};
  const fields={}, data={};
  for (const [key,max] of Object.entries(limits)) {
    const value = raw[key] ?? '';
    if (typeof value !== 'string' || value.length > max ||
        invalidLine.test(key==='challenge' ? value.replace(/[\t\r\n]/g,'') : value)) {
      fields[key]='Remove unsupported characters or shorten this field.';
      continue;
    }
    data[key]=value.normalize('NFC').trim().replace(/\r\n?/g,'\n');
  }
  if (!data.name || !/\p{L}/u.test(data.name)) fields.name='Enter your full name.';
  if (!mailbox(data.email)) fields.email='Enter a valid work email address.';
  if (data.phone && (!/^\+?[\d(). -]+$/.test(data.phone) || !/^\d{7,15}$/.test(data.phone.replace(/\D/g,''))))
    fields.phone='Enter a phone number with 7 to 15 digits.';
  if (!services.includes(data.solution)) fields.solution='Select an AI service or another inquiry type.';
  if (!budgets.includes(data.budget)) fields.budget='Select a listed budget range.';
  if (!data.challenge) fields.challenge='Tell us a little about your project.';
  if (raw.consent !== 'on') fields.consent='Please agree to be contacted about this inquiry.';
  if (Object.keys(fields).length) return {error:'Please check the highlighted fields.',fields};
  return {data};
}

const entities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escape = value=>String(value).replace(/[&<>"']/g,c=>entities[c]);
const acknowledgment = [
  'Thank you for reaching out to Signora AI. We have received your inquiry and look forward to exploring how our intelligent AI solutions can support your requirements.',
  'Our team will review your submission and get back to you as soon as possible.',
  'Best regards,\nTeam Signora AI'
];
function layout(title,content,ref) {
  return `<!doctype html><html lang="en"><body style="margin:0;background:#f5f2eb;color:#141612;font:16px/1.55 Arial,sans-serif">
  <div style="max-width:620px;margin:24px auto;background:#fffdf8">
    <div style="padding:22px 28px;background:#11160f;color:white;font-size:24px"><b>Signora AI</b> <span style="color:#c8ff45">✳</span></div>
    <div style="padding:24px 28px"><h1 style="font-size:25px;line-height:1.2;margin:0 0 20px">${escape(title)}</h1>
    ${content}
    <p style="margin-top:26px;padding-top:15px;border-top:1px solid #d9dfca;color:#52584a;font-size:13px">Inquiry reference &nbsp; ${escape(ref)}</p></div>
  </div></body></html>`;
}
function businessMessage(data,ref,created,config) {
  const rows = [
    ['Full name',data.name],['Work email',data.email],['Company or organization',data.business],
    ['Phone number',data.phone],['Selected service',data.solution],['Project description',data.challenge],
    ['Industry',data.industry],['Budget range',data.budget],['Consent to contact','Yes'],
    ['Submitted (UTC)',new Date(created).toISOString()],['Reference ID',ref]
  ];
  const reply = 'mailto:'+encodeURIComponent(data.email).replace('%40','@');
  const table = rows.map(([label,value])=>`<tr><th align="left" valign="top" style="width:36%;padding:10px 8px 10px 0;color:#526824;border-bottom:1px solid #e4e5da">${label}</th>
    <td style="padding:10px 0;border-bottom:1px solid #e4e5da;overflow-wrap:anywhere">${escape(value||'Not provided').replace(/\n/g,'<br>')}</td></tr>`).join('');
  return {
    from:'Signora AI <'+config.from+'>', to:[config.recipient], reply_to:data.email,
    subject:'New Business Inquiry | Signora AI | '+data.name,
    text:rows.map(([label,value])=>label+': '+(value||'Not provided')).join('\n\n')+'\n\nReply to Customer: '+reply,
    html:layout('New Business Inquiry',`<table style="width:100%;border-collapse:collapse;font-size:15px">${table}</table>
      <p style="margin-top:24px"><a href="${escape(reply)}" style="display:inline-block;color:#141612;background:#c8ff45;padding:13px 22px;border-radius:24px;text-decoration:none;font-weight:bold">Reply to Customer →</a></p>`,ref)
  };
}
function customerMessage(email,ref,config) {
  const subject='Thank you for contacting Signora AI';
  return {
    from:'Team Signora AI <'+config.from+'>', to:[email], reply_to:config.recipient, subject,
    text:acknowledgment.join('\n\n')+'\n\nInquiry reference: '+ref,
    html:layout(subject,acknowledgment.map(p=>'<p>'+p.replace('\n','<br>')+'</p>').join(''),ref)
  };
}
module.exports={services,budgets,limits,mailbox,validate,businessMessage,customerMessage};
