const $ = id => document.getElementById(id);
const input = $('password');
let requestId = 0;
let controller;
const colors = {Weak:'#b84d3e', Medium:'#a07112', Strong:'#237347'};
function reset() {
  requestId++; controller?.abort();
  $('submit').disabled=false; $('submit-label').textContent='Check strength';
  $('strength').textContent='Ready to check'; $('strength').style.color='';
  $('result-summary').textContent='Enter a password to see how it measures up.';
  $('h5-result').textContent=$('pkl-result').textContent='Awaiting input';
  $('h5-result').style.color=$('pkl-result').style.color='';
  $('meter-fill').style.strokeDasharray='0 100'; $('clear').hidden=true; $('error').hidden=true;
  ['length','uppercase','lowercase','digits','special'].forEach(k=>$('f-'+k).textContent='—');
  $('count').textContent=Array.from(input.value).length;
}
input.addEventListener('input',reset);
$('reveal').addEventListener('click',()=>{
  const show=input.type==='password'; input.type=show?'text':'password';
  $('reveal').setAttribute('aria-pressed',String(show));
  $('reveal').setAttribute('aria-label',show?'Hide password':'Show password');
  $('reveal').title=show?'Hide password':'Show password';
});
$('clear').addEventListener('click',()=>{input.value='';input.type='password';$('reveal').setAttribute('aria-pressed','false');$('reveal').setAttribute('aria-label','Show password');$('reveal').title='Show password';reset();input.focus()});
document.querySelectorAll('[data-example]').forEach(b=>b.addEventListener('click',()=>{input.value=b.dataset.example;reset();$('check-form').requestSubmit()}));
$('check-form').addEventListener('submit',async event=>{
  event.preventDefault(); reset(); const id=requestId; controller=new AbortController();
  $('submit').disabled=true; $('submit-label').textContent='Checking both models…';
  const timeout=setTimeout(()=>controller?.abort(),15000);
  try {
    const response=await fetch('/api/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:input.value}),signal:controller.signal,cache:'no-store'});
    const data=await response.json(); if(id!==requestId)return;
    if(!response.ok)throw new Error(data.error || 'The checker is unavailable. Please try again.');
    $('strength').textContent=data.strength; $('strength').style.color=colors[data.strength];
    $('meter-fill').style.stroke=colors[data.strength]; $('meter-fill').style.strokeDasharray=({Weak:28,Medium:62,Strong:100}[data.strength])+' 100';
    $('result-summary').textContent=data.disagreement?'The models disagree. Showing the lower rating to be cautious.':({Weak:'Both models rate this password as weak. Try a longer, less predictable password.',Medium:'Both models rate this password as medium. More length can help improve it.',Strong:'Both models rate this password as strong. Keep it unique and avoid reuse.'}[data.strength]);
    for(const [key,label] of Object.entries(data.predictions)){ $(key+'-result').textContent=label;$(key+'-result').style.color=colors[label] }
    for(const [key,value] of Object.entries(data.features)) $('f-'+key).textContent=value;
    $('clear').hidden=false;
  } catch(error) { if(id===requestId){$('error').textContent=error.name==='AbortError'?'The check timed out. Please try again.':error.message;$('error').hidden=false} }
  finally {clearTimeout(timeout);if(id===requestId){$('submit').disabled=false;$('submit-label').textContent='Check strength'}}
});
fetch('/api/health',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
  $('model-status').lastChild.textContent=data.ready?'2 trained models connected':'Models unavailable';
}).catch(()=>{$('model-status').textContent='Connection unavailable'});
