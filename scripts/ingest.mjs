import fs from 'node:fs'; import crypto from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
const OUT='data/news.json', MAX_NEW=+(process.env.MAX_NEW||8), MAX_KEEP=600;
const MODEL=process.env.ANTHROPIC_MODEL||'claude-sonnet-5-5';
const sources=JSON.parse(fs.readFileSync('config/sources.json','utf8')).feeds;
const db=fs.existsSync(OUT)?JSON.parse(fs.readFileSync(OUT,'utf8')):{meta:{},articles:[]};
const log=[]; const L=m=>{console.log(m);log.push(`${new Date().toISOString()} ${m}`)};
const id=u=>crypto.createHash('sha1').update(u.split('?')[0]).digest('hex').slice(0,16);
const norm=t=>t.toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim();
const strip=h=>String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const CATS={Economy:/rbi|budget|gdp|inflation|bank|repo|tax|gst|trade|econom/i,Polity:/parliament|supreme court|high court|constitution|election|bill|amendment|lok sabha|rajya sabha|assembly/i,Environment:/climate|forest|wildlife|pollution|biodiversity|tiger|elephant|wetland|ramsar|environment/i,'Science & Technology':/isro|satellite|space|research|technology|drdo|vaccine|chandrayaan|gaganyaan/i,'History & Culture':/archaeolog|keezhadi|temple|heritage|tamil language|inscription|unesco|excavation/i,'Government Schemes':/scheme|yojana|mission|welfare|subsid|pension|programme|thittam/i,International:/united nations|g20|brics|china|russia|summit|bilateral|imf|world bank/i};
const categorise=(t,r)=>{for(const[c,rx]of Object.entries(CATS))if(rx.test(t))return c;return r==='Tamil Nadu'?'Tamil Nadu':'India'};
const parser=new XMLParser({ignoreAttributes:false});
const seen=new Set(db.articles.map(a=>a.id)), seenT=new Set(db.articles.map(a=>norm(a.title_en)));
const fresh=[]; let okSources=0;
for(const s of sources){
 try{
  const r=await fetch(s.url,{headers:{'User-Agent':'TNPSC-Live-Bot/1.0 (educational)'},signal:AbortSignal.timeout(20000)});
  if(!r.ok) throw new Error('HTTP '+r.status);
  const x=parser.parse(await r.text()); let items=x?.rss?.channel?.item||x?.feed?.entry||[]; if(!Array.isArray(items))items=[items];
  okSources++; let n=0;
  for(const it of items.slice(0,25)){
   const url=typeof it.link==='string'?it.link:(it.link?.['@_href']||''); const title=strip(it.title?.['#text']||it.title); if(!url||!title)continue;
   const a={id:id(url),title_en:title,summary_raw:strip(it.description||it.summary).slice(0,600),source_name:s.name,source_url:url,source_tier:s.tier,region:s.region,publication_date:"",fetched_at:new Date().toISOString(),verification_status:'unreviewed'};
   const d=new Date(it.pubDate||it.published||it.updated); a.publication_date=isNaN(d)?a.fetched_at:d.toISOString();
   if(seen.has(a.id)||seenT.has(norm(title)))continue;
   seen.add(a.id);seenT.add(norm(title));a.category=categorise(title+' '+a.summary_raw,s.region);fresh.push(a);n++;
  }
  L(`OK ${s.name}: ${n} new`);
 }catch(e){L(`FAIL ${s.name}: ${e.message} (previous articles retained)`)}
}
const PROMPT=`You are a TNPSC (Group 1/2/2A/4) content specialist. From ONLY the headline and snippet given, write original bilingual (English + natural Tamil) exam notes. Do NOT invent facts, figures, dates or URLs; if unknown write "Not stated in source". If there is no direct Tamil Nadu connection, say so plainly in tn_en/tn_ta. Return ONLY JSON:
{"title_ta":"","summary_en":"3-4 lines","summary_ta":"","overview_en":"","overview_ta":"","background_en":"","background_ta":"","importance_en":"","importance_ta":"","tn_en":"","tn_ta":"","prelims_en":["..."],"prelims_ta":["..."],
"mains_en":[{"h":"Introduction","t":""},{"h":"Background","t":""},{"h":"Key Issues","t":""},{"h":"Government Initiatives","t":""},{"h":"Challenges","t":""},{"h":"Impact on Society","t":""},{"h":"Tamil Nadu Perspective","t":""},{"h":"Way Forward","t":""},{"h":"Conclusion","t":""}],"mains_ta":[same 9 items, Tamil],
"keywords":[{"en":"","ta":"","def_en":"","def_ta":""}],"questions":[{"marks":2,"q_en":"","q_ta":"","a_en":["points"],"a_ta":["points"]},{"marks":5},{"marks":10},{"marks":15}],
"category":"Tamil Nadu|India|International|Economy|Polity|Environment|Science & Technology|History & Culture|Government Schemes","importance":"high|medium|low","tnpsc_relevance":["Prelims","Mains"],
"quiz":{"q_en":"","q_ta":"","o_en":["4 options"],"o_ta":["4 options"],"answer":0,"explain_en":"","explain_ta":""}}`;
let enriched=0;
if(process.env.ANTHROPIC_API_KEY){
 for(const a of fresh.slice(0,MAX_NEW)){
  try{
   const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01','content-type':'application/json'},
    body:JSON.stringify({model:MODEL,max_tokens:6000,system:PROMPT,messages:[{role:'user',content:`Headline: ${a.title_en}\nSource: ${a.source_name}\nRegion hint: ${a.region}\nSnippet: ${a.summary_raw}`}]})});
   const j=await r.json(); const txt=j.content?.[0]?.text||''; const o=JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1));
   Object.assign(a,o,{verification_status:'ai_draft'}); enriched++;
  }catch(e){L(`Enrich fail ${a.id}: ${e.message}`)}
 }
}else L('ANTHROPIC_API_KEY not set: stored without bilingual analysis');
const all=[...fresh,...db.articles].sort((a,b)=>new Date(b.publication_date)-new Date(a.publication_date)).slice(0,MAX_KEEP);
db.articles=all; db.meta={...db.meta,lastAttempt:new Date().toISOString(),...(okSources?{lastSuccess:new Date().toISOString()}:{}),log:[...log,...(db.meta.log||[])].slice(0,60)};
fs.writeFileSync(OUT,JSON.stringify(db));L(`Done. new=${fresh.length} enriched=${enriched} total=${all.length}`);
