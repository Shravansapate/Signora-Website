(() => {
  const form=document.querySelector('#enquiry');
  if(!form){
    window.__signoraModuleReady?.('contact',{status:'degraded',reason:'The inquiry form is unavailable.'});
    return;
  }
  const status=form.querySelector('.inquiry-result');
  const submit=form.querySelector('[type=submit]');
  const controls=[...form.querySelectorAll('input,select,textarea')];
  const prompt=submit.innerHTML;
  let sending=false;
  const labels={
    name:'Enter your full name.',email:'Enter a valid work email address.',
    solution:'Choose a service or inquiry type.',challenge:'Tell us a little about your project.',
    consent:'Please agree to be contacted about this inquiry.'
  };

  function announce(text,error=false){
    status.hidden=false;
    status.setAttribute('role',error?'alert':'status');
    status.textContent=text;
  }
  function invalid(fields){
    const names=Object.keys(fields);
    for(const name of names){
      const control=form.elements.namedItem(name);
      if(!control)continue;
      control.setAttribute('aria-invalid','true');
      control.closest('details')?.setAttribute('open','');
    }
    const first=form.elements.namedItem(names[0]);
    announce(fields[names[0]],true);
    if(first){
      status.id='inquiry-error';
      first.setAttribute('aria-describedby',status.id);
      first.focus();
    }
  }
  function clearErrors(){
    for(const control of controls){
      control.removeAttribute('aria-invalid');
      control.removeAttribute('aria-describedby');
    }
    status.hidden=true;
    status.removeAttribute('id');
  }
  function check(data){
    const issues={};
    for(const field of controls){
      const value=field.value.trim();
      if(!field.validity.valid || (field.required && !value))
        issues[field.name]=labels[field.name]||'Please check this field.';
    }
    if(!/\p{L}/u.test(data.name))issues.name=labels.name;
    if(!/^[^\s@]+@[^\s@]+\.[a-z]{2,63}$/i.test(data.email))issues.email=labels.email;
    if(data.phone && (!/^\+?[\d(). -]+$/.test(data.phone)||!/^\d{7,15}$/.test(data.phone.replace(/\D/g,''))))
      issues.phone='Enter a phone number with 7 to 15 digits.';
    return issues;
  }
  async function post(url,data){
    const response=await fetch(url,{
      method:'POST',credentials:'same-origin',redirect:'error',
      headers:{'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify(data),signal:AbortSignal.timeout(15000)
    });
    const body=await response.json();
    return {code:response.status,body};
  }
  form.noValidate=true;
  form.addEventListener('input',event=>{
    if(!sending && event.target.hasAttribute('aria-invalid'))clearErrors();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending)return;
    clearErrors();
    const data=Object.fromEntries(new FormData(form));
    const issues=check(data);
    if(Object.keys(issues).length)return invalid(issues);
    sending=true;
    form.setAttribute('aria-busy','true');
    submit.disabled=true;
    submit.textContent='Sending…';
    controls.forEach(control=>control.disabled=true);
    let response;
    try{
      response=await post(form.action,data);
      const deadline=Date.now()+45000;
      if(response.code===202){
        submit.textContent='Checking delivery…';
        announce('Waiting for confirmation from the receiving mail server.');
      }
      while(response.code===202 && response.body.reference && Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,2200));
        response=await post('/api/contact/status',{reference:response.body.reference});
      }
    }catch{
      response={code:0,body:{error:'We couldn’t confirm delivery. Check your connection and retry with the same details.'}};
    }finally{
      sending=false;
      form.removeAttribute('aria-busy');
      submit.disabled=false;
      controls.forEach(control=>control.disabled=false);
      submit.innerHTML=prompt;
    }
    const {code,body}=response;
    if(code===200 && body?.delivered===true && body.reference && body.message){
      form.reset();
      form.classList.add('inquiry-complete');
      announce(body.message+' Reference: '+body.reference);
      status.focus({preventScroll:true});
      status.scrollIntoView({block:'nearest',behavior:'instant'});
    }else if(body?.fields){
      invalid(body.fields);
    }else{
      const message=code===202?body.message:body?.error;
      announce(message||'We couldn’t send your inquiry. Please try again.',true);
      submit.textContent=code===202?'Check delivery':'Retry inquiry';
      status.focus({preventScroll:true});
      status.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  });
  window.__signoraModuleReady?.('contact',{status:'ready'});
})();
