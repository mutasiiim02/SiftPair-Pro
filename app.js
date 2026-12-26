'use strict'
const $=s=>document.querySelector(s), uid=()=>crypto.randomUUID()
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const tabs={ta:'Screen',ft:'Full text',duplicates:'Duplicates',extract:'Extraction',team:'Reviewers',report:'Reports',log:'History'}
const choices=['Include','Maybe','Exclude']
const reasons=['Wrong population','Wrong intervention','Wrong comparator','Wrong outcome','Wrong design','Wrong publication type','Full text unavailable','Other']
const formFields=['Population','Intervention','Comparator','Outcomes','Design','Sample size','Effect estimate','Evidence & page','Limitations','Bias judgment','Bias rationale']
const btn=(act,label,id='',cls='')=>`<button type="button" data-action="${act}" data-id="${esc(id)}" class="${cls}">${esc(label)}</button>`
const input=(label,key,value='',multi=false)=>`<label>${esc(label)}${multi?`<textarea id="${key}">${esc(value)}</textarea>`:`<input id="${key}" value="${esc(value)}">`}</label>`
const select=(key,list,value)=>`<select id="${key}" aria-label="${key}">${list.map(v=>`<option ${value===v?'selected':''}>${esc(v)}</option>`).join('')}</select>`
const pill=v=>`<span class="pill ${[...choices,'Conflict','Pending'].includes(v)?v:'neutral'}">${esc(v)}</span>`
const box=html=>`<section class="box">${html}</section>`
const warn=m=>$('#notice').textContent=m
let db,p,tab='ta',filter='Pending',search='',sort='Import order',focusId='',page=0,expanded=false,objectURL,year='',tag='',serial=Promise.resolve()
const req=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})
async function write(key,value){
 const tx=db.transaction('store','readwrite')
 tx.objectStore('store').put(value,key)
 return new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})
}
const read=key=>req(db.transaction('store').objectStore('store').get(key))
function empty(title,name='Reviewer A'){
 return {version:1,key:uid(),id:uid(),title,name,criteria:'',positive:'',negative:'',rows:[],log:[],extra:[],peer:{},dismiss:[],linked:false}
}
function sample(){
 const x=empty('Fluids in sepsis & heart failure','Mutasim')
 x.demo=true
 x.criteria='Adults with sepsis and pre-existing heart failure. Include original comparative studies of IV fluid volume reporting mortality.'
 x.positive='sepsis, heart failure, mortality, septic shock'
 x.negative='pediatric, children, narrative review'
 const examples=[
 ['Early crystalloid volume and survival in adults with sepsis and heart failure','Anderson','2024','Retrospective cohort','We compared initial crystalloid volumes in 1,248 adults with sepsis and established heart failure across four hospitals. Exposure groups were defined by fluid volume administered during the first three hours. The primary outcome was 30-day mortality. Secondary outcomes included ventilation and intensive care admission.','Include'],
 ['Restrictive versus liberal fluids in pediatric septic shock','Hassan','2023','Randomized trial','The trial enrolled 324 children aged 2–15 years with septic shock. Two resuscitation strategies were compared using 28-day survival.','Exclude'],
 ['Ventricular dysfunction during septic shock','Chen','2025','Conference abstract','Echocardiographic findings in 96 critically ill patients were reviewed. Baseline cardiac history and fluid exposure were incompletely described.','Maybe'],
 ['Early resuscitation in sepsis with reduced ejection fraction','Rahman','2022','Multicentre cohort','Among adults with pre-existing heart failure and sepsis, hospital mortality was compared across categories of six-hour fluid volume.','Include'],
 ['Diuretic resistance after admission for acute heart failure','Wilson','2021','Prospective cohort','Patients with active infection or sepsis were excluded. Investigators measured urine output after diuretic therapy.','Exclude'],
 ['Fluid balance and mortality in septic adults with chronic heart failure','Ibrahim','2024','Registry study','We compared cumulative fluid administration and ICU mortality in 682 adults with sepsis and heart failure.','Include'],
 ['Contemporary approaches to resuscitation in cardiac disease','Patel','2023','Narrative review','A narrative review of fluid selection in adults with cardiovascular disease. No original patient observations were collected.','Exclude'],
 ['Individualized resuscitation in severe sepsis','Kim','2025','Observational study','A cohort of 938 adults was evaluated for early fluid exposure and mortality. Cardiovascular subgroups were identified but heart failure was not separately described.','Include']]
 x.rows=examples.map(([title,author,year,journal,abstract],i)=>({id:uid(),title,authors:author+' et al.',year,journal,abstract,doi:'',pmid:'',source:'Fictional sample',sample:i}))
 x.rows.push({...x.rows[0],id:uid(),source:'Second sample library'})
 x.exampleVotes=examples.map(a=>a[5])
 return x
}
function persist(){
 const snapshot=structuredClone(p)
 serial=serial.then(async()=>{await write('p:'+snapshot.key,snapshot);await write('active',snapshot.key)}).catch(()=>warn('Local save failed. Export a backup before leaving.'))
 return serial
}
function log(action,r,detail=''){
 p.log.push({time:new Date().toISOString(),user:p.name,action,id:r?.id||'',detail})
}
async function start(){
 const open=indexedDB.open('siftpair-pro',1)
 open.onupgradeneeded=()=>open.result.createObjectStore('store')
 db=await req(open)
 const active=await read('active')
 p=active&&await read('p:'+active)
 if(!p){p=sample();await persist()}
 render()
 if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>warn('Offline cache unavailable.'))
}
function modal(title,html){
 $('#modal').innerHTML=`<div class="row spread"><h2>${esc(title)}</h2>${btn('close','Close')}</div>${html}`
 $('#modal').showModal()
}
const close=()=>$('#modal').close()
function go(next=tab){
 tab=next;filter=['ta','ft'].includes(tab)?'Pending':'All';search=year=tag=focusId='';page=0;expanded=false;render()
}
const activeRows=()=>p.rows.filter(r=>!r.removed)
const stageRows=s=>activeRows().filter(r=>s==='ta'||verdict(r,'ta')==='Include')
const current=()=>p.rows.find(r=>r.id===focusId)
const split=x=>(x||'').split(',').map(x=>x.trim()).filter(Boolean)
function highlighted(txt){
 const inc=split(p.positive),neg=split(p.negative),terms=[...inc,...neg].slice(0,80)
 if(!terms.length)return esc(txt)
 const re=new RegExp('('+terms.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi')
 return String(txt||'').split(re).map((t,i)=>i%2?`<mark class="${neg.some(n=>n.toLowerCase()===t.toLowerCase())?'neg':''}">${esc(t)}</mark>`:esc(t)).join('')
}
function metrics(rows,s){
 return `<div class="metrics">${['All','Pending',...choices,'Conflict'].map(v=>`<button data-action="filter" data-id="${v}" class="${filter===v?'chosen':''}"><small>${v}</small><b>${v==='All'?rows.length:rows.filter(r=>verdict(r,s)===v).length}</b></button>`).join('')}</div>`
}
function filtered(rows,s){
 const q=search.toLowerCase()
 let list=rows.filter(r=>(filter==='All'||verdict(r,s)===filter)&&(!year||r.year===year)&&(!tag||split(r.tags).includes(tag))&&(!q||[...fields,'tags','source'].some(k=>r[k]?.toLowerCase().includes(q))))
 let hint=''
 if(sort==='Relevance'){
  const {scores,trained}=rank(rows,p.criteria+' '+p.positive)
  list.sort((a,b)=>scores.get(b.id)-scores.get(a.id))
  hint=trained?'Learned from title decisions':'Keyword overlap until 3 includes and 3 excludes'
 }
 if(sort==='Newest')list.sort((a,b)=>Number(b.year||0)-Number(a.year||0))
 return {list,hint}
}
function queue(rows,list,hint){
 const years=[...new Set(rows.map(r=>r.year).filter(Boolean))].sort().reverse()
 const tags=[...new Set(rows.flatMap(r=>split(r.tags)))]
 const pages=Math.ceil(list.length/40)
 return `<section class="box queueWrap ${expanded?'expanded':''}"><div class="row spread"><b>${list.length} references</b><span class="mobile">${btn('expand',expanded?'Hide list':'Browse & filter')}</span></div>
 <div class="mobileHide"><label>Search library<input id="search" placeholder="Title, DOI, author…" value="${esc(search)}"></label>
 <div class="row">${select('sort',['Import order','Relevance','Newest'],sort)}${select('year',['All years',...years],year||'All years')}${tags.length?select('tag',['All labels',...tags],tag||'All labels'):''}</div>
 <small>${hint}</small><hr><div class="queue">${list.slice(page*40,page*40+40).map(r=>`<button class="item ${r.id===focusId?'chosen':''}" data-action="open" data-id="${esc(r.id)}"><small>${esc(r.year)} · ${esc(tab==='extract'?'Included':verdict(r,tab))}</small>${esc(r.title)}</button>`).join('')}</div>
 ${pages>1?`<div class="row">${page?btn('page','←',page-1):''} ${page+1}/${pages} ${page+1<pages?btn('page','→',page+1):''}</div>`:''}</div></section>`
}
function pdfPanel(r){
 return `<div class="row">${btn('pdf',r.pdf?'Replace PDF':'Attach local PDF')}${r.pdf?btn('viewpdf','Open PDF'):''}${r.doi?`<a href="https://doi.org/${encodeURIComponent(r.doi).replaceAll('%2F','/')}" target="_blank" rel="noopener noreferrer">DOI ↗</a>`:''}</div><div id="viewer"></div><details><summary>Local AI · screening & PICO</summary>${location.origin==='http://127.0.0.1:8877'?input('Optional full-text excerpt (replaces abstract)','excerpt','',true)+btn('assist','Ask local model')+'<div id="assistant"></div>':'Run local_ai.py with Ollama on a computer to use model suggestions. This static site uses local relevance ranking and keyword matching only.'}</details>`
}
function article(r){
 const v=r[tab]||{},conflict=verdict(r,tab)==='Conflict',locked=!!p.peer[tab]
 return `<article class="box paper"><div class="row spread"><div class="eyebrow">Reference ${p.rows.indexOf(r)+1} · ${esc(r.year)}</div>${pill(verdict(r,tab))}</div>
 <h2>${highlighted(r.title)}</h2><p class="sub">${esc([r.authors,r.journal,r.source].filter(Boolean).join(' · '))}</p>
 ${pdfPanel(r)}
 <hr><div class="eyebrow">Abstract</div><div class="abstract">${highlighted(r.abstract||'No abstract supplied. Check the original publication.')}</div>
 ${v.b?box(`<b>${esc(p.name)}</b> · ${esc(v.a)} ${esc(v.reason)}<br><b>${esc(p.peer[tab])}</b> · ${esc(v.b)} ${esc(v.peerReason)}<p>${esc(v.peerNotes)}</p>${v.final?'Resolution: '+esc(v.final)+' '+esc(v.finalReason):''}`):''}
 ${!locked||conflict?`<label>Exclusion reason ${select('reason',['Choose reason',...reasons],v.reason)}</label>
 ${input('Decision notes','notes',conflict?'':v.notes||'',true)}
 <div class="actions">${choices.filter(d=>!(conflict&&d==='Maybe')).map(d=>btn('vote',(conflict?'Resolve: ':'')+d,d,d)).join('')}</div>
 <small>${conflict?'Original votes are preserved.':'1 Include · 2 Maybe · 3 Exclude · Notes save with your decision.'}</small>`:'Paired votes locked. See Reviewers to reopen.'}
 </article>`
}
function sidebar(r){
 return `<aside class="box sidebar"><div class="eyebrow">Review protocol</div><p>${esc(p.criteria||'Set eligibility criteria before screening.')}</p>
 ${btn('settings','Edit criteria')}<hr><h3>Reference labels</h3>${input('Comma separated','tags',r.tags)}${btn('tags','Save labels')}<hr>
 <h3>Highlights</h3><p>${split(p.positive).map(t=>`<mark>${esc(t)}</mark>`).join(' ')}</p><p>${split(p.negative).map(t=>`<mark class="neg">${esc(t)}</mark>`).join(' ')}</p>
 <hr><small>${esc(p.name)} · ${p.peer[tab]?'Paired review':'Independent screening'}<br>Saved on this device only</small></aside>`
}
function extraction(r){
 return box(`<h2>${esc(r.title)}</h2>${pdfPanel(r)}<details><summary>Read abstract</summary>${highlighted(r.abstract)}</details>
 <div class="row">${btn('suggest','Find PICO sentences')}${btn('addfield','+ Field')}</div><div id="suggestions"></div>
 ${formFields.concat(p.extra).map((f,i)=>input(f,'f'+i,r.data?.[i],true)).join('')}
 ${btn('saveData','Save extraction','','primary')}`)
}
function work(){
 const ext=tab==='extract'
 const rows=ext?stageRows('ft').filter(r=>verdict(r,'ft')==='Include'):stageRows(tab)
 const {list,hint}=filtered(rows,tab)
 if(!list.some(r=>r.id===focusId))focusId=list[0]?.id||''
 const r=current()
 page=Math.min(page,Math.max(0,Math.ceil(list.length/40)-1))
 const done=rows.filter(r=>r[tab]?.a).length
 return (ext?'':metrics(rows,tab)+`<small>${done} of ${rows.length} first decisions · ${esc(p.name)}</small><progress value="${done}" max="${rows.length||1}"></progress>`)+
 `<div class="grid">${queue(rows,list,hint)}${r?(ext?extraction(r):article(r)+sidebar(r)):box(`<h2>${rows.length?'Queue clear':ext?'Include a full text to extract data':tab==='ft'?'Include an abstract to start full-text review':'Import your references'}</h2>${btn('reset','Clear filters')} ${btn('go','Reviewers','team')} ${btn('go','Reports','report')}`)}</div>`
}
function dupView(){
 const pairs=duplicates(activeRows()).filter(([a,b])=>!p.dismiss.includes(a.id+b.id))
 return box(`<h2>${pairs.length} possible matches</h2>Compare sources before removing a citation. ${btn('restoreAll','Reset duplicate decisions')}`)+pairs.slice(0,80).map(([a,b,k])=>box(`<div class="eyebrow">${k} match</div>${[a,b].map(r=>`<h3>${esc(r.title)}</h3><p>${esc([r.authors,r.year,r.doi,r.source].join(' · '))}</p><details><summary>Abstract</summary>${esc(r.abstract)}</details>${btn('remove','Remove this copy',r.id)}<hr>`).join('')}${btn('keep','Keep both',a.id+b.id,'primary')}`)).join('')
}
function team(){
 return box(`<h2>Independent review by file exchange</h2><p>Finish deduplication first. Send a blank round to your partner. They open it under Reviews → Open file, enter their name and return a completed ballot. Attach PDFs separately. Compare only after both finish.</p>
 <p>First reviewer · ${esc(p.name)} · ${btn('settings','Settings')}</p>${btn('restore','Open file')}`)+['ta','ft'].map(s=>{
 const rows=stageRows(s),n=rows.filter(r=>r[s]?.a).length
 return box(`<h2>${tabs[s]}</h2><p>${n} / ${rows.length} decisions · Partner: ${esc(p.peer[s]||'Not compared')} · Cohen’s κ ${agreement(rows,s)}</p><div class="row">${p.peer[s]?btn('reopen','Reopen round',s):btn('blank','Blank round',s)+btn('ballot','Save my ballot',s)+btn('merge','Compare ballot',s,'primary')+(p.demo&&s==='ta'?btn('simulate','Compare simulated reviewer',s):'')}${btn('conflicts','See conflicts',s)}</div>`)
 }).join('')
}
function report(){
 const a=activeRows(),b=stageRows('ft'),count=(rows,s,d)=>rows.filter(r=>verdict(r,s)===d).length
 const lines=[['Records imported',p.rows.length],['Duplicates removed',p.rows.length-a.length],['Records in screening',a.length],['Abstracts excluded',count(a,'ta','Exclude')],['Awaiting a final abstract decision',a.length-b.length-count(a,'ta','Exclude')],['Advanced to full text',b.length],['Full texts excluded',count(b,'ft','Exclude')],['Awaiting a final full-text decision',b.filter(r=>!['Include','Exclude'].includes(verdict(r,'ft'))).length],['Included reports',count(b,'ft','Include')]]
 return box(`<div class="row spread"><h2>Selection flow</h2>${btn('print','Print / PDF')}</div><p>Live record counts. Check retrieval and group reports by study before PRISMA reporting.</p><div class="flow">${lines.map(([k,v])=>`<div>${k} &nbsp; <b>${v}</b></div>`).join('')}</div>
 <h3>Full-text exclusion reasons</h3>${reasons.map(reason=>[reason,b.filter(r=>verdict(r,'ft')==='Exclude'&&(r.ft.finalReason||r.ft.reason)===reason).length]).filter(x=>x[1]).map(x=>x.join(' · ')).join('<br>')||'None recorded'}`)
}
function render(){
 if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null}
 $('#projectName').textContent=p.title+' ▾'
 $('#tabs').innerHTML=Object.entries(tabs).map(([s,t])=>btn('go',t,s,tab===s?'active':'')).join('')
 const views={duplicates:dupView,report,team,log:()=>box('<h2>Recent activity</h2>'+p.log.slice(-250).reverse().map(e=>`<p>${esc(e.time)} · ${esc(e.user)} · ${esc(e.action)} · ${esc(e.detail)} · ${esc(e.id)}</p>`).join(''))}
 $('#app').innerHTML=`<div class="row spread"><div><div class="eyebrow">${p.demo?'Fictional demo · ':''}${tabs[tab]}</div><h1>${esc(p.title)}</h1></div>${btn('projects','Switch / new review')}</div>`+(views[tab]||work)()
}
function download(name,data,type='text/plain'){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type}));a.download='SiftPair-'+name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function pick(accept,fn,multiple=false){
 const u=$('#upload');u.value='';u.accept=accept;u.multiple=multiple
 u.onchange=async()=>{try{if(u.files.length)await fn(multiple?[...u.files]:u.files[0])}catch(e){alert(e.message)}}
 u.click()
}
function exportData(mode){
 if(mode==='backup')return download('backup.json',JSON.stringify({type:'backup',project:p}))
 if(mode==='log')return download('history.csv',csv([['Time','User','Action','Record','Detail'],...p.log.map(e=>[e.time,e.user,e.action,e.id,e.detail])]))
 if(mode==='ris')return download('included.ris',stageRows('ft').filter(r=>verdict(r,'ft')==='Include').map(r=>['TY  - JOUR','TI  - '+r.title,...r.authors.split('; ').map(x=>'AU  - '+x),'PY  - '+r.year,'DO  - '+r.doi,'JO  - '+r.journal,'AB  - '+r.abstract,'ER  - '].join('\n')).join('\n\n'))
 const head=['ID',...fields,'Source','Labels','Removed','Reviewer',...['ta','ft'].flatMap(s=>['My vote','Reason','Notes','Peer','Peer vote','Peer reason','Peer notes','Resolution','Final reason','Final notes','Status'].map(x=>s+' '+x)),...formFields,...p.extra]
 const data=p.rows.map(r=>[r.id,...fields.map(f=>r[f]),r.source,r.tags,!!r.removed,p.name,...['ta','ft'].flatMap(s=>{
  let v=r[s]||{}
  return [v.a,v.reason,v.notes,p.peer[s],v.b,v.peerReason,v.peerNotes,v.final,v.finalReason,v.finalNotes,r.removed||s==='ft'&&verdict(r,'ta')!=='Include'?'N/A':verdict(r,s)]
 }),...formFields.concat(p.extra).map((_,i)=>r.data?.[i])])
 download('review.csv',csv([head,...data]),'text/csv')
}
function pack(s,blank){
 const rows=stageRows(s)
 if(!rows.length)throw Error('No eligible references yet.')
 if(!blank&&rows.some(r=>!r[s]?.a))throw Error('Complete this round first.')
 return {type:blank?'blank':'ballot',stage:s,id:p.id,title:p.title,criteria:p.criteria,positive:p.positive,negative:p.negative,name:blank?'':p.name,
 rows:rows.map(r=>blank?Object.fromEntries(['id',...fields,'source'].map(k=>[k,r[k]])):{id:r.id,a:r[s].a,reason:r[s].reason,notes:r[s].notes})}
}
function compare(s,b){
 const rows=stageRows(s)
 if(!rows.length||rows.some(r=>!r[s]?.a))throw Error('Finish all your decisions first.')
 if(b.type!=='ballot'||b.stage!==s||b.id!==p.id||b.criteria!==p.criteria||typeof b.name!=='string'||!b.name.trim()||b.name===p.name||b.rows.length!==rows.length||rows.some((r,i)=>r.id!==b.rows[i].id||!choices.includes(b.rows[i].a)||(b.rows[i].a==='Exclude'&&!reasons.includes(b.rows[i].reason))))throw Error('Choose a complete ballot from a different reviewer of this exact round.')
 if(s==='ta'&&p.rows.some(r=>r.ft?.a))throw Error('Title comparison must happen before full-text decisions. Use a pre-full-text backup.')
 rows.forEach((r,i)=>Object.assign(r[s],{b:b.rows[i].a,peerReason:b.rows[i].reason,peerNotes:b.rows[i].notes}))
 p.peer[s]=b.name;log('Compare '+s,null,b.name);persist();go(s);filter='Conflict';render()
}
async function loadFile(f){
 let b=JSON.parse(await f.text()),x
 if(b.type==='backup'){
  x=b.project
  if(x.version!==1||!Array.isArray(x.rows)||!x.rows.every(r=>typeof r.title==='string'&&typeof r.id==='string'))throw Error('Invalid backup')
  x.key=uid();x.rows.forEach(r=>delete r.pdf)
 }else if(b.type==='blank'&&['ta','ft'].includes(b.stage)&&b.rows.length){
  const name=prompt('Your reviewer name')?.trim()
  if(!name)return
  x=empty(b.title,name);x.id=b.id;x.criteria=b.criteria;x.positive=b.positive;x.negative=b.negative;x.round=b.stage
  x.rows=b.rows.map(r=>({...Object.fromEntries(['id',...fields,'source'].map(k=>[k,String(r[k]||'')])),...(b.stage==='ft'?{ta:{a:'Include'}}:{})}))
 }else throw Error('Open a blank round or backup. Use Compare ballot for completed votes.')
 p=x;await persist();go(x.round||'ta')
}
async function projects(){
 await serial
 const keys=await req(db.transaction('store').objectStore('store').getAllKeys())
 const list=await Promise.all(keys.filter(k=>k.startsWith('p:')).map(read))
 modal('Reviews',`<div class="row">${btn('new','New review','','primary')}${btn('restore','Open file')}${btn('sample','Fresh demo')}${btn('settings','Current settings')}</div><hr>${list.map(x=>btn('switch',x.title+' · '+x.name+' · '+x.rows.length,x.key,'item')).join('')}<p>Stored only in this browser. Export backups regularly.</p>`)
}
function settings(isNew){
 const x=isNew?empty('',''):p
 modal(isNew?'Create review':'Review settings',input('Review title','title',x.title)+input('Reviewer name','name',x.name)+input('Eligibility criteria','criteria',x.criteria,true)+input('Positive keywords, comma separated','positive',x.positive)+input('Negative keywords, comma separated','negative',x.negative)+btn('saveSettings','Save',isNew?'new':'','primary'))
}
function vote(d){
 const r=current(),v=r[tab]||{},resolution=verdict(r,tab)==='Conflict'
 if(p.round&&tab!==p.round)throw Error('This file is for '+tabs[p.round]+' only.')
 if(tab==='ta'&&r.ft?.a)throw Error('This record has a full-text decision. Its screening vote is locked.')
 if(tab==='ta'&&p.peer.ft)throw Error('Reopen the full-text round first.')
 const reason=d==='Exclude'?$('#reason').value:'',notes=$('#notes').value.trim()
 if(d==='Exclude'&&(!reasons.includes(reason)||reason==='Other'&&!notes))throw Error('Choose an exclusion reason. For Other, add a note.')
 if(resolution)v.final=d,v.finalReason=reason,v.finalNotes=notes
 else Object.assign(v,{a:d,reason,notes})
 r[tab]=v;log((resolution?'Resolve ':'Vote ')+tab,r,JSON.stringify(v))
 const {list}=filtered(stageRows(tab),tab)
 const pos=list.indexOf(r)
 focusId=list[pos+1]?.id||list.find(x=>!x[tab]?.a)?.id||list[0]?.id||''
 page=Math.max(0,Math.floor(list.findIndex(x=>x.id===focusId)/40))
 persist();render();window.scrollTo(0,0)
}
function mutable(){
 if(p.round||p.peer.ta||p.peer.ft)throw Error('Library locked for paired review.')
}
async function act(a,id){
 const r=current()
 if(a==='close')return close()
 if(a==='go')return go(id)
 if(a==='projects')return projects()
 if(a==='new'||a==='settings')return settings(a==='new')
 if(a==='saveSettings'){
  const data=Object.fromEntries(['title','name','criteria','positive','negative'].map(k=>[k,$('#'+k).value.trim()]))
  if(!data.title||!data.name)throw Error('Enter a title and reviewer name.')
  if(id==='new')p=empty(data.title,data.name)
  else if((p.round||p.peer.ta||p.peer.ft)&&(p.criteria!==data.criteria||p.name!==data.name))throw Error('Name and criteria locked for paired review.')
  Object.assign(p,data);log('Review settings',null,p.criteria);close();persist();return go(id?'ta':tab)
 }
 if(a==='sample'||a==='switch'){
  p=a==='sample'?sample():await read('p:'+id);close();persist();return go(p.round||'ta')
 }
 if(a==='restore'){close();return pick('.json',loadFile)}
 if(a==='import'){
  mutable()
  return modal('Add references',`<p>Import UTF-8 RIS, CSV, PubMed NBIB, EndNote tagged text or basic BibTeX. CSV requires a Title column.</p>${p.demo?'<p>This is a fictional demo. Start a new review for your own studies.</p>'+btn('new','New review'):btn('files','Choose files','','primary')+input('Or paste citations','paste','',true)+btn('paste','Import text')}`)
 }
 if(a==='files'||a==='paste'){
  const add=async files=>{
   const rows=[]
   for(const f of files)for(const item of parse(await f.text()))rows.push({...item,id:uid(),source:f.name})
   p.rows=p.rows.concat(rows);log('Import',null,rows.length+' references');close();persist();go(duplicates(activeRows()).length?'duplicates':'ta')
  }
  return a==='paste'?add([{name:'Pasted',text:()=>$('#paste').value}]):pick('.ris,.csv,.txt,.enw,.bib,.nbib',add,true)
 }
 if(a==='export')return modal('Export review',`<p>Backups include notes and decisions. Local PDFs are separate. Keep copies of the originals.</p><div class="row">${btn('download','Backup JSON','backup','primary')}${btn('download','Review CSV','csv')}${btn('download','History CSV','log')}${btn('download','Included RIS','ris')}</div>`)
 if(a==='download')return exportData(id)
 if(a==='reset'){go(tab);filter='All'}
 if(a==='filter'){filter=id;focusId='';page=0}
 if(a==='open'){focusId=id;expanded=false}
 if(a==='page'){page=Number(id);focusId=filtered(tab==='extract'?stageRows('ft').filter(x=>verdict(x,'ft')==='Include'):stageRows(tab),tab).list[page*40]?.id}
 if(a==='expand'){$('.queueWrap').classList.toggle('expanded');expanded=!expanded;$('.mobile button').textContent=expanded?'Hide list':'Browse & filter';return}
 if(a==='vote')return vote(id)
 if(a==='tags'){r.tags=$('#tags').value;log('Labels',r,r.tags);persist();warn('Labels saved.');return}
 if(a==='remove'||a==='keep'||a==='restoreAll'){
  mutable()
  if(a==='remove'){
   const item=p.rows.find(x=>x.id===id)
   if(item.ta?.a)throw Error('Keep reviewed records. Remove the unreviewed copy.')
   item.removed=true;log('Duplicate removed',item)
  }else if(a==='keep')p.dismiss.push(id)
  else {p.dismiss=[];p.rows.forEach(x=>delete x.removed);log('Reset duplicates')}
  persist()
 }
 if(a==='pdf')return pick('.pdf',async f=>{
  if(await f.slice(0,5).text()!=='%PDF-')throw Error('Select a PDF file.')
  await write('pdf:'+p.key+r.id,f);r.pdf=true;log('PDF attached',r);await persist()
  const host=$('#viewer');host.innerHTML=btn('viewpdf','View attached PDF')
 })
 if(a==='viewpdf'){
  const file=await read('pdf:'+p.key+r.id)
  if(!file)throw Error('Reattach the original PDF.')
  if(objectURL)URL.revokeObjectURL(objectURL)
  objectURL=URL.createObjectURL(file.slice(0,file.size,'application/pdf'))
  $('#viewer').innerHTML=`<a href="${objectURL}" target="_blank" rel="noopener">Open separately ↗</a><iframe title="Study PDF" src="${objectURL}"></iframe>`
  return
 }
 if(a==='assist'){
  const target=$('#assistant')
  target.textContent='Reading the supplied text locally…'
  const res=await fetch('/assist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({criteria:p.criteria,article:r.title+' '+($('#excerpt').value.trim()||r.abstract)})})
  if(!res.ok){target.textContent='Check Ollama and the selected model.';return}
  target.innerHTML='<p>Verify all suggestions. No votes or extraction data changed.</p>'+Object.entries(await res.json()).map(([k,v])=>'<p><b>'+esc(k)+'</b> · '+esc(v)+'</p>').join('')
  return
 }
 if(a==='suggest'){
  const groups=[/patients|adults|participants|children|enrolled/i,/intervention|therapy|received|administered/i,/versus|compared|control|placebo/i,/outcome|mortality|survival|endpoint/i]
  $('#suggestions').innerHTML='<p>Keyword matches only. Verify in the paper.</p>'+groups.map((re,i)=>`<p><b>${formFields[i]}</b> · ${esc(r.abstract.split(/(?<=[.!?])\s+/).find(t=>re.test(t))||'No match')}</p>`).join('')
  return
 }
 if(a==='addfield'||a==='saveData'){
  r.data=formFields.concat(p.extra).map((_,i)=>$('#f'+i).value)
  if(a==='addfield'){const key=prompt('Field name')?.trim();if(key)p.extra.push(key)}
  log('Extraction saved',r);persist();warn('Extraction saved.')
 }
 if(a==='print')return window.print()
 if(a==='blank'||a==='ballot'){
  if(p.round&&p.round!==id)throw Error('Wrong review round')
  return download(id+'-'+a+'.json',JSON.stringify(pack(id,a==='blank')))
 }
 if(a==='merge')return pick('.json',async f=>compare(id,JSON.parse(await f.text())))
 if(a==='simulate'){
  const b=pack(id,false);b.name='Simulated reviewer'
  b.rows.forEach((v,i)=>{v.a=p.exampleVotes[stageRows(id)[i].sample];v.reason=v.a==='Exclude'?'Wrong population':'';v.notes='Simulation'})
  return compare(id,b)
 }
 if(a==='conflicts'){go(id);filter='Conflict'}
 if(a==='reopen'){
  if(id==='ta'&&p.rows.some(x=>x.ft?.a))throw Error('Full-text review has begun.')
  if(!confirm('Remove partner decisions and resolutions for this stage? Export a backup first.'))return
  for(const x of stageRows(id))for(const k of ['b','peerReason','peerNotes','final','finalReason','finalNotes'])delete x[id][k]
  delete p.peer[id];log('Reopened '+id);persist()
 }
 render()
}
function run(action,id){warn('');act(action,id).catch(e=>alert(e.message))}
document.onclick=e=>{const b=e.target.closest('[data-action]');if(b)run(b.dataset.action,b.dataset.id)}
document.onkeydown=e=>{
 if(e.target===document.body&&!$('#modal').open&&$('#reason')&&['1','2','3'].includes(e.key)&&document.querySelector('[data-action="vote"][data-id="'+choices[e.key-1]+'"]'))run('vote',choices[e.key-1])
}
document.onchange=e=>{
 const {id,value}=e.target
 if(!['sort','year','tag'].includes(id))return
 if(id==='sort')sort=value
 if(id==='year')year=value==='All years'?'':value
 if(id==='tag')tag=value==='All labels'?'':value
 page=0;focusId='';render()
}
document.oninput=e=>{
 if(e.target.id!=='search')return
 search=e.target.value;page=0;focusId='';render();$('#search').focus()
}
start().catch(e=>{if(!p)p=sample();render();warn('Browser storage unavailable. Export before closing. '+e.message)})
