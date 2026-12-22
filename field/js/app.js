import {TopologyView} from "./topology-engine.mjs";
import {RuntimeReplay} from "./runtime-replay.mjs";
import {PRESETS,analyzeStateBirth} from "./math-engine.mjs";
import {bindLenses} from "./roles.mjs";
import {bindCommandPalette} from "./command-palette.mjs";
import {HopeAudio} from "./audio.mjs";
import {initScaleField} from "./scale-field.mjs";

const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const domId=s=>String(s).replace(/[^a-z0-9_-]+/gi,"-");
const prettyMotif=s=>String(s||"").replace(/_/g," ").replace(/^freshness$/i,"fresh?");
async function loadJSON(url){const r=await fetch(url);if(!r.ok)throw new Error(`${url}: ${r.status}`);return r.json();}

function inline(t){return esc(t).replace(/\\\*\\\*([^*]+)\\\*\\\*/g,"<strong>$1</strong>").replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\\\*([^*]+)\\\*/g,"<em>$1</em>").replace(/`([^`]+)`/g,"<code>$1</code>");}
function poemHTML(text){const lines=String(text||"").split(/\r?\n/),out=[];let code=[],math=[],mode=null,para=[];const flush=()=>{if(para.length){out.push(`<p>${inline(para.join(" "))}</p>`);para=[];}};
  for(const raw of lines){const line=raw.trim();if(line.startsWith("```")){flush();if(mode==="code"){out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);code=[];mode=null;}else mode="code";continue;}if(mode==="code"){code.push(raw);continue;}if(line==="\\["){flush();mode="math";continue;}if(mode==="math"&&line==="\\]"){out.push(`<pre class="math">${esc(math.join(" ").replace(/\\\\/g,""))}</pre>`);math=[];mode=null;continue;}if(mode==="math"){math.push(line);continue;}if(!line){flush();continue;}if(/^\\?---$/.test(line)){flush();out.push("<hr>");continue;}para.push(raw.replace(/^\\/,""));}flush();return out.join("");}
function normalize(d){const runtime=d.runtime||{};return{sections:d.sections||d.poem?.sections||[],graph:d.graph||{nodes:[],edges:[]},theorems:d.theorems?.theorems||d.theorems||[],motifs:d.motifs?.motifs||d.motifs||[],events:runtime.events||[]};}

const sectionBody=s=>String(s.raw||"").replace(/^\\##[^\r\n]*(?:\r?\n)+/,"");
function renderPoem(sections){const reader=$("#poem-reader"),nav=$("#section-list")||$("#section-nav");if(!reader||!sections?.length)return;if(!$(".poem-section",reader))reader.innerHTML=sections.map(s=>`<article class="poem-section" id="section-${s.number}" data-section="${s.number}" data-motifs="${esc((s.motifs||[]).join(" "))}"><header><span>${String(s.number).padStart(2,"0")}</span><h2>${esc(s.title)}</h2></header><div class="poem-copy">${poemHTML(sectionBody(s))}</div></article>`).join("");if(nav&&!$("[data-section-link]",nav))nav.innerHTML=sections.map(s=>`<li><a href="#section-${s.number}" data-section-link="${s.number}"><span>${String(s.number).padStart(2,"0")}</span>${esc(s.title)}</a></li>`).join("");}
function renderTheorems(ts){const el=$("#theorem-cards");if(!el||!ts?.length)return;if(!$(".theorem-card:not(.theorem-placeholder)",el))el.innerHTML=ts.map((t,i)=>`<article class="theorem-card" id="theorem-${domId(t.id||i)}"><header><span>${esc(t.id||`T${i+1}`)}</span><b>${esc(t.status||"CANDIDATE")}</b></header><h3>${esc(t.name||t.title)}</h3><p>${esc(t.statement||t.summary||"")}</p>${t.boundary?`<details><summary>Boundary</summary><p>${esc(t.boundary)}</p></details>`:""}</article>`).join("");}
function trackSections(sections,topology,audio){
  const articles=$$(".poem-section"),links=$$("[data-section-link]"),progress=$("#reader-progress"),motifLabel=$("#active-motif");let active=-1,raf=0;
  const setActive=n=>{if(!Number.isFinite(n)||n===active)return;active=n;links.forEach(a=>{const on=Number(a.dataset.sectionLink)===n;a.classList.toggle("active",on);a.classList.toggle("is-active",on);if(on)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current");});if(progress)progress.textContent=`section ${n} / ${Math.max(...sections.map(s=>Number(s.number)))}`;const s=sections.find(x=>Number(x.number)===n),m=s?.motifs?.[0];if(m){topology?.setMotif(m);audio?.tone(m,.014);if(motifLabel)motifLabel.textContent=`${prettyMotif(m)} awake`;}else if(motifLabel)motifLabel.textContent="all motifs awake";document.dispatchEvent(new CustomEvent("hope:section",{detail:{section:n,motif:m}}));};
  const update=()=>{raf=0;const anchor=Math.min(150,innerHeight*.22);let chosen=articles[0];for(const a of articles){const r=a.getBoundingClientRect();if(r.top<=anchor&&r.bottom>0)chosen=a;else if(r.top>anchor)break;}if(chosen)setActive(Number(chosen.dataset.section));};
  const queue=()=>{if(!raf)raf=requestAnimationFrame(update);};const hash=()=>{const m=location.hash.match(/^#section-(\d+)$/);if(m)setActive(Number(m[1]));requestAnimationFrame(queue);};
  addEventListener("scroll",queue,{passive:true});addEventListener("resize",queue,{passive:true});addEventListener("hashchange",hash);links.forEach(a=>a.addEventListener("click",()=>setActive(Number(a.dataset.sectionLink))));hash();queue();
  return()=>{removeEventListener("scroll",queue);removeEventListener("resize",queue);removeEventListener("hashchange",hash);cancelAnimationFrame(raf);};
}

const parseMatrix=t=>{const s=t.trim();return s?s.split(/\n|;/).filter(Boolean).map(r=>r.trim().split(/[ ,]+/).filter(Boolean)):[];};
function renderMatrix(el,rows,name){if(!el)return;el.innerHTML=`<b>${name}</b>${rows.length?`<span class="matrix-bracket">${rows.map(r=>`<i>${r.map(esc).join("&ensp;")}</i>`).join("")}</span>`:"<span class=quiet>empty</span>"}`;}
function setupSandbox(){const form=$("#statebirth-form"),select=$("#sandbox-preset"),out=$("#sandbox-result");if(!form||!select||!out)return;select.innerHTML=Object.entries(PRESETS).map(([id,p])=>`<option value="${id}">${esc(p.label)}</option>`).join("");if(!$("[data-custom-matrix]",form)){const d=document.createElement("details");d.dataset.customMatrix="";d.innerHTML=`<summary>Edit the interface</summary><label>Retained M<textarea name=M rows=3></textarea></label><label>Permitted D<textarea name=D rows=3></textarea></label><label>Query q<input name=q></label>`;form.appendChild(d);}const fill=()=>{const p=PRESETS[select.value]||PRESETS.decode;form.elements.M.value=p.M.map(r=>r.join(" ")).join("\n");form.elements.D.value=p.D.map(r=>r.join(" ")).join("\n");form.elements.q.value=p.q.join(" ");renderMatrix($("#matrix-retained"),p.M,"M");renderMatrix($("#matrix-permitted"),p.D,"D");renderMatrix($("#matrix-query"),[p.q],"q");};const run=e=>{e?.preventDefault();try{const input={M:parseMatrix(form.elements.M.value),D:parseMatrix(form.elements.D.value),q:form.elements.q.value.trim().split(/[ ,]+/).filter(Boolean)},r=analyzeStateBirth(input);out.dataset.action=r.action;out.innerHTML=`<div class="action-orb">${r.action}</div><dl><div><dt>retained rank</dt><dd>${r.retainedRank}</dd></div><div><dt>full rank</dt><dd>${r.fullRank}</dd></div>${r.minimumSensorSubset?`<div><dt>minimum birth</dt><dd>${r.minimumSensorSubset.length?r.minimumSensorSubset.map(i=>`D${i}`).join(" + "):"none"}</dd></div>`:""}${r.blindWitness?`<div><dt>blind direction</dt><dd><code>[${r.blindWitness.join(", ")}]</code></dd></div>`:""}</dl>`;document.dispatchEvent(new CustomEvent("hope:statebirth",{detail:{input,result:r}}));}catch(err){out.innerHTML=`<p class=error>${esc(err.message)}</p>`;}};select.addEventListener("change",()=>{fill();run();});form.addEventListener("submit",run);fill();run();}

export async function initHopeExperience(){
  const live=$("#live-status");
  try{
    live&&(live.textContent="Hydrating the riverbed…");
    const data=normalize(await loadJSON("./data/site-data.json"));renderPoem(data.sections);renderTheorems(data.theorems);
    const audio=new HopeAudio($("#audio-toggle")||$("#sound-toggle"));
    const graphCanvas=$("#topology-canvas")||$("#world-canvas");
    const topology=graphCanvas?new TopologyView(graphCanvas,data.graph,{detail:$("#graph-detail")||$("#node-inspector"),status:$("#motif-status"),onSelect:n=>audio.tone(n._kind,.018)}):null;
    $$('[data-motif]').forEach(b=>b.addEventListener("click",()=>{const m=b.dataset.motif,off=topology?.motif===m;topology?.setMotif(off?null:m);$$('[data-motif]').forEach(x=>{x.classList.toggle("active",!off&&x===b);x.classList.toggle("is-active",!off&&x===b);});audio.tone(m);}));
    bindLenses($$('[data-lens]'),topology,{status:$("#lens-status"),initial:"all"});setupSandbox();
    const replay=new RuntimeReplay({canvas:$("#runtime-canvas"),events:data.events,range:$("#runtime-range"),play:$("#runtime-play"),status:$("#runtime-status"),ledger:$("#event-ledger")});
    const scale=await initScaleField();
    const untrack=trackSections(data.sections,topology,audio);
    const dialog=$("#command-palette"),open=$("#command-open"),input=$("#command-input");
    const showCommand=()=>{if(dialog&&!dialog.open)dialog.showModal();requestAnimationFrame(()=>input?.focus());};open?.addEventListener("click",showCommand);
    addEventListener("keydown",e=>{const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||"");if((e.key==="/"&&!typing&&!e.ctrlKey&&!e.metaKey)||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k")){e.preventDefault();showCommand();}});
    bindCommandPalette({input,results:$("#command-results"),topology,sections:data.sections,theorems:data.theorems,events:data.events,scaleObjects:scale?.model?.cards||[],
      onSection:n=>{dialog?.close();document.querySelector(`#section-${n}`)?.scrollIntoView({behavior:"smooth"});},
      onTheorem:id=>{dialog?.close();document.querySelector(`#theorem-${domId(id)}`)?.scrollIntoView({behavior:"smooth",block:"center"});},
      onEvent:seq=>{dialog?.close();replay.set(Number(seq));document.querySelector("#runtime-canvas")?.scrollIntoView({behavior:"smooth",block:"center"});},
      onScale:id=>{dialog?.close();scale?.map?.select(id);document.querySelector("#deep-field")?.scrollIntoView({behavior:"smooth",block:"start"});}
    });
    live&&(live.textContent=`Live · ${data.sections.length} sections · ${data.graph.nodes?.length||0} nodes · ${data.events.length} events`);
    return window.HOPE_APP={data,topology,replay,scale,audio,destroy(){untrack();topology?.destroy();replay.destroy();scale?.destroy?.();}};
  }catch(err){console.error(err);live&&(live.textContent=`The river hit a wall: ${err.message}`);throw err;}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>initHopeExperience());else initHopeExperience();

