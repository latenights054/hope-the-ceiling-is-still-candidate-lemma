const COLORS={WITNESS:"#fbbf24",STATE_SPLIT:"#38bdf8",SAFE_PROJECTION:"#34d399",OPERATOR_INSTALL:"#c4b5fd",SOURCE_UPDATE:"#94a3b8",SELECTIVE_REENTRY:"#22d3ee",REFUSE:"#fb7185",NULL:"#64748b"};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export function replayEvents(events,count=events.length){
  const state={operators:{},cases:{},eventsApplied:0,last:null};
  for(const ev of events.slice(0,count)){
    const p=ev.payload||{},id=p.case_id;state.eventsApplied++;state.last=ev;
    if(ev.type==="OPERATOR_INSTALL")state.operators[p.operator_id||`operator-${ev.seq}`]=p;
    if(ev.type==="SOURCE_UPDATE"&&id)state.cases[id]={...(state.cases[id]||{}),...p,activeSensors:[]};
    if(ev.type==="WITNESS"&&id)state.cases[id]={...(state.cases[id]||{}),witness:p};
    if(ev.type==="STATE_SPLIT"&&id)state.cases[id]={...(state.cases[id]||{}),activeSensors:p.sensor_indices||p.minimum_sensor_subset||[],stateSplit:p};
    if(ev.type==="SAFE_PROJECTION"&&id)state.cases[id]={...(state.cases[id]||{}),projection:p};
    if(ev.type==="SELECTIVE_REENTRY"&&id)state.cases[id]={...(state.cases[id]||{}),reentry:p};
    if((ev.type==="REFUSE"||ev.type==="NULL")&&id)state.cases[id]={...(state.cases[id]||{}),decision:ev.type,refusal:p};
  } return state;
}

export class RuntimeReplay{
  constructor({canvas,events,range,play,status,ledger,onStep=null}){
    this.canvas=canvas;this.ctx=canvas?.getContext("2d");this.events=events||[];this.range=range;this.playButton=play;this.status=status;this.ledger=ledger;this.onStep=onStep;this.index=0;this.timer=null;this.dpr=1;
    if(range){range.min=0;range.max=this.events.length;range.step=1;range.value=0;range.addEventListener("input",()=>this.set(Number(range.value)));}
    play?.addEventListener("click",()=>this.toggle());this._resize=()=>this.resize();addEventListener("resize",this._resize,{passive:true});this.resize();this.set(0);
  }
  set(i){this.index=Math.max(0,Math.min(this.events.length,Math.round(i)));if(this.range)this.range.value=this.index;const state=replayEvents(this.events,this.index);this.render(state);this.onStep?.(state,this.events[this.index-1]||null);}
  toggle(){if(this.timer)this.stop();else this.start();}
  start(){if(this.index>=this.events.length)this.set(0);this.playButton?.setAttribute("aria-pressed","true");if(this.playButton)this.playButton.textContent="Pause current";this.timer=setInterval(()=>{if(this.index>=this.events.length){this.stop();return;}this.set(this.index+1);},620);}
  stop(){clearInterval(this.timer);this.timer=null;this.playButton?.setAttribute("aria-pressed","false");if(this.playButton)this.playButton.textContent="Replay current";}
  resize(){if(!this.canvas)return;const r=this.canvas.getBoundingClientRect();this.dpr=Math.min(devicePixelRatio||1,2);this.canvas.width=Math.max(1,Math.round(r.width*this.dpr));this.canvas.height=Math.max(1,Math.round(r.height*this.dpr));this.render(replayEvents(this.events,this.index));}
  render(state){
    const ev=this.events[this.index-1];if(this.status){this.status.innerHTML=ev?`<strong>${esc(ev.type)}</strong><span>event ${this.index}/${this.events.length} · ${esc((ev.event_sha256||"").slice(0,12))}</span>`:`<strong>Unplayed</strong><span>the event chain is waiting</span>`;}
    if(this.ledger){const rows=this.events.slice(Math.max(0,this.index-5),this.index).reverse();this.ledger.innerHTML=rows.map(e=>`<li><b style="--event:${COLORS[e.type]||"#94a3b8"}">${esc(e.type)}</b><span>${esc(summary(e))}</span><code>${esc((e.event_sha256||"").slice(0,9))}</code></li>`).join("")||"<li class=quiet>No event has crossed yet.</li>";}
    if(!this.ctx)return;const c=this.ctx,r=this.canvas.getBoundingClientRect();c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,r.width,r.height);const mid=r.height*.55,pad=30,w=Math.max(1,r.width-pad*2),step=this.events.length>1?w/(this.events.length-1):0;
    const grad=c.createLinearGradient(0,0,r.width,0);grad.addColorStop(0,"rgba(56,189,248,.05)");grad.addColorStop(.5,"rgba(34,211,238,.5)");grad.addColorStop(1,"rgba(196,181,253,.12)");c.strokeStyle=grad;c.lineWidth=2;c.beginPath();c.moveTo(pad,mid);for(let i=0;i<this.events.length;i++){const x=pad+i*step,y=mid+Math.sin(i*.9)*12;c.lineTo(x,y);}c.stroke();
    this.events.forEach((e,i)=>{const x=pad+i*step,y=mid+Math.sin(i*.9)*12,active=i<this.index,current=i===this.index-1;c.globalAlpha=active?1:.18;c.fillStyle=COLORS[e.type]||"#94a3b8";c.beginPath();c.arc(x,y,current?8:4,0,Math.PI*2);c.fill();if(current){c.strokeStyle="#fff";c.lineWidth=1.5;c.stroke();c.fillStyle="#e2e8f0";c.font="12px ui-monospace, monospace";c.fillText(e.type,x+10,y-12);}});c.globalAlpha=1;
  }
  destroy(){this.stop();removeEventListener("resize",this._resize);}
}

function summary(e){const p=e.payload||{};if(p.case_id)return`${p.case_id}${p.action?` · ${p.action}`:""}`;if(p.operator_id)return p.operator_id;if(p.reason)return p.reason;return`sequence ${e.seq}`;}

