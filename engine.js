'use strict'
const fields=['title','abstract','authors','year','journal','doi','pmid']
const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const words=s=>new Set(norm(s).split(' ').filter(x=>x.length>2))
function csvRows(s){
 const rows=[];let row=[],v='',quote=false
 for(let i=0;i<s.length;i++){
  let c=s[i]
  if(c==='"'){
   if(quote&&s[i+1]==='"'){v+='"';i++}else quote=!quote
  }else if(!quote&&(c===','||c==='\n')){
   row.push(v.trim());v=''
   if(c==='\n'){rows.push(row);row=[]}
  }else v+=c
 }
 if(quote)throw Error('Incomplete CSV quotation')
 row.push(v.trim());rows.push(row)
 return rows.filter(r=>r.some(Boolean))
}
function parse(s){
 s=s.trim().replace(/\r\n?/g,'\n')
 let data=[]
 if(/^(@\w+\s*[{(])/m.test(s)){
  for(let entry of s.split(/^@\w+\s*[{(]/m).slice(1)){
   let r={},re=/(\w+)\s*=\s*/g,m
   while((m=re.exec(entry))){
    let pos=re.lastIndex,c=entry[pos],end=pos,depth=0
    if(c==='{'){do{if(entry[end]==='{')depth++;if(entry[end]==='}')depth--;end++}while(end<entry.length&&depth)}
    else if(c==='"'){end=pos+1;while(end<entry.length&&entry[end]!=='"')end++;end++}
    else while(end<entry.length&&!/[,\n}]/.test(entry[end]))end++
    r[m[1].toLowerCase()]=entry.slice(pos,end).replace(/[{}"]/g,'').trim()
    re.lastIndex=end
   }
   data.push(r)
  }
 }else if(/^(TY  -|PMID\s*-|%0 )/m.test(s)){
  for(let entry of s.split(/(?=^(?:TY  -|PMID\s*-|%0 ))/m).filter(x=>x.trim())){
   let r={},last
   for(let line of entry.split('\n')){
    let m=line.match(/^([A-Z0-9]{2,4})\s*-\s?(.*)$/)||line.match(/^(%.) (.*)$/)
    if(m){last=m[1];r[last]=[r[last],m[2]].filter(Boolean).join('; ')}
    else if(last&&line.trim())r[last]+=' '+line.trim()
   }
   data.push({title:r.TI||r.T1||r['%T'],abstract:r.AB||r.N2||r['%X'],authors:r.FAU||r.AU||r.A1||r['%A'],year:r.PY||r.DP||r.Y1||r['%D'],journal:r.JT||r.JO||r.T2||r.TA||r['%J'],doi:r.DO||r['%R']||r.AID?.match(/10\.\S+/)?.[0],pmid:r.PMID})
  }
 }else{
  const [head,...rows]=csvRows(s)
  data=rows.map(row=>Object.fromEntries(head.map((key,i)=>[norm(key),row[i]])))
 }
 if(!data.length||data.some(r=>!r.title&&!r['article title']))throw Error('No complete records. Check Title columns or citation tags.')
 return data.map(r=>{
  r.title ||=r['article title'];r.authors ||=r.author;r.year ||=r['publication year'];r.journal ||=r['journal book']
  const a=Object.fromEntries(fields.map(f=>[f,String(r[f]||'').trim()]))
  a.year=a.year.match(/\d{4}/)?.[0]||''
  a.doi=a.doi.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i,'').toLowerCase()
  return a
 })
}
function duplicates(rows){
 const keys=new Map(),pairs=[],buckets=new Map()
 for(const r of rows){
  const title=norm(r.title),tokens=words(title)
  let hit
  for(const [key,val] of [['DOI',r.doi],['PMID',r.pmid],['Title',title]]){
   if(!val)continue
   let k=key+val
   if(keys.has(k))hit||=[keys.get(k),r,key]
   else keys.set(k,r)
  }
  const bucket=title.slice(0,14)
  let pool=buckets.get(bucket)||[]
  if(!hit&&tokens.size>=5)for(const [other,set] of pool){
   if(r.year&&other.year&&r.year!==other.year)continue
   let match=[...tokens].filter(t=>set.has(t)).length
   if(2*match/(set.size+tokens.size)>=.88){hit=[other,r,'Similar title'];break}
  }
  if(hit)pairs.push(hit)
  else {pool.push([r,tokens]);buckets.set(bucket,pool.slice(-80))}
 }
 return pairs
}
function verdict(r,stage){
 const v=r[stage]||{}
 return v.final||(!v.a?'Pending':!v.b?v.a:v.a===v.b&&v.a!=='Maybe'?v.a:'Conflict')
}
function agreement(rows,stage){
 const paired=rows.map(r=>r[stage]).filter(v=>v?.a&&v.b)
 let n=paired.length
 if(!n)return '—'
 const count=(key,d)=>paired.filter(v=>v[key]===d).length
 let expected=['Include','Maybe','Exclude'].reduce((a,d)=>a+count('a',d)*count('b',d)/n/n,0)
 return expected===1?'—':((paired.filter(v=>v.a===v.b).length/n-expected)/(1-expected)).toFixed(2)
}
// Smoothed multinomial naive Bayes on binary word features. Never assigns decisions.
function rank(rows,query){
 let counts=[new Map(),new Map()],totals=[0,0],n=[0,0],vocab=new Set(),q=words(query)
 let docs=rows.map(r=>[r,words(r.title+' '+r.abstract)])
 for(const [r,set] of docs){
  const i=['Exclude','Include'].indexOf(r.ta?.a)
  if(i<0)continue
  n[i]++
  for(const t of set){vocab.add(t);totals[i]++;counts[i].set(t,(counts[i].get(t)||0)+1)}
 }
 let trained=Math.min(...n)>=3
 let scores=new Map()
 for(const [r,set] of docs){
  let score=0
  for(const t of set){
   if(trained&&vocab.has(t))score+=Math.log(((counts[1].get(t)||0)+1)/(totals[1]+vocab.size))-Math.log(((counts[0].get(t)||0)+1)/(totals[0]+vocab.size))
   else if(!trained&&q.has(t))score++
  }
  scores.set(r.id,score)
 }
 return {scores,trained}
}
function csv(rows){
 return '\uFEFF'+rows.map(row=>row.map(x=>'"'+String(x??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
}
if(typeof module!=='undefined')module.exports={parse,duplicates,verdict,agreement,rank,csv,csvRows}
