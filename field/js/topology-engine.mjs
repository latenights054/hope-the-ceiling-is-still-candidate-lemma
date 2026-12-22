const PALETTE={section:"#7dd3fc",claim:"#f8fafc",operator:"#fbbf24",theorem:"#34d399",counterexample:"#fb7185",formula:"#c4b5fd",source:"#64748b",runtime:"#22d3ee",default:"#94a3b8"};
const h32=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};
const kindOf=n=>String(n.kind||n.type||n.node_type||n.schema||"default").toLowerCase().split(/[.:/]/).find(x=>PALETTE[x])||"default";
const labelOf=n=>n.label||n.title||n.name||n.text||n.canonical_label||n.id;
const motifSet=n=>new Set([...(n.motifs||[]),...(n.tags||[])].map(x=>String(x).toLowerCase()));
const pretty=s=>String(s||"").replace(/_/g," ").replace(/^freshness$/i,"fresh?");

export function deterministicLayout(nodes){
  const groups=new Map();nodes.forEach(n=>{const k=kindOf(n);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(n);});
  const order=[...groups.keys()].sort();const out=[];
  order.forEach((k,gi)=>{const a=groups.get(k).sort((a,b)=>a.id.localeCompare(b.id));const base=140+gi*78;
    a.forEach((n,i)=>{const seed=h32(n.id),angle=(i/a.length)*Math.PI*2+(seed%997)/997*.12,r=base+((seed>>>10)%47)-23;out.push({...n,x:Math.cos(angle)*r,y:Math.sin(angle)*r,_kind:k});});
  });return out;
}

export class TopologyView{
  constructor(canvas,graph,{detail=null,status=null,onSelect=null}={}){
    if(!canvas)throw new Error("TopologyView requires canvas");this.canvas=canvas;this.ctx=canvas.getContext("2d");this.detail=detail;this.status=status;this.onSelect=onSelect;
    const supplied=(graph.nodes||[]).some(n=>Number.isFinite(n.x)&&Number.isFinite(n.y));
    const normalized=supplied&&(graph.nodes||[]).every(n=>!Number.isFinite(n.x)||Math.abs(n.x)<=2)&& (graph.nodes||[]).every(n=>!Number.isFinite(n.y)||Math.abs(n.y)<=2);
    this.nodes=supplied?(graph.nodes||[]).map(n=>({...n,x:normalized?(n.x-.5)*1500:n.x,y:normalized?(n.y-.5)*1050:n.y,_kind:kindOf(n)})):deterministicLayout(graph.nodes||[]);
    this.nodeMap=new Map(this.nodes.map((n,i)=>[n.id,{...n,_i:i}]));this.nodes=[...this.nodeMap.values()];
    this.edges=(graph.edges||[]).map(e=>({source:typeof e.source==="object"?e.source.id:e.source,target:typeof e.target==="object"?e.target.id:e.target,relation:e.relation||e.type||"related"})).filter(e=>this.nodeMap.has(e.source)&&this.nodeMap.has(e.target));
    this.camera={x:0,y:0,scale:.72};this.lens="notebook";this.motif=null;this.selected=null;this.hover=null;this.drag=null;this.dpr=1;this._raf=0;this._dirty=true;
    canvas.removeAttribute("aria-hidden");canvas.tabIndex=0;canvas.setAttribute("role","application");canvas.setAttribute("aria-label","Interactive HOPE mathematical topology. Arrow keys move between nodes; Enter announces selection.");
    this.live=document.createElement("div");this.live.className="sr-only";this.live.setAttribute("aria-live","polite");canvas.insertAdjacentElement("afterend",this.live);
    this.bind();this.resize();this.draw();
  }
  bind(){
    this._resize=()=>this.resize();addEventListener("resize",this._resize,{passive:true});
    this.canvas.addEventListener("pointerdown",e=>{this.canvas.setPointerCapture(e.pointerId);this.drag={sx:e.clientX,sy:e.clientY,cx:this.camera.x,cy:this.camera.y,moved:false};});
    this.canvas.addEventListener("pointermove",e=>{if(this.drag){const dx=e.clientX-this.drag.sx,dy=e.clientY-this.drag.sy;this.drag.moved||=Math.hypot(dx,dy)>3;this.camera.x=this.drag.cx+dx;this.camera.y=this.drag.cy+dy;this.invalidate();return;}this.hover=this.hit(e);this.invalidate();});
    this.canvas.addEventListener("pointerup",e=>{const moved=this.drag?.moved;this.drag=null;if(!moved){const n=this.hit(e);if(n)this.select(n.id);}this.invalidate();});
    this.canvas.addEventListener("pointerleave",()=>{this.hover=null;this.invalidate();});
    this.canvas.addEventListener("wheel",e=>{e.preventDefault();const p=this.pointer(e),before=this.screenToWorld(p.x,p.y);const factor=Math.exp(-e.deltaY*.0012);this.camera.scale=Math.max(.12,Math.min(4,this.camera.scale*factor));const after=this.worldToScreen(before.x,before.y);this.camera.x+=p.x-after.x;this.camera.y+=p.y-after.y;this.invalidate();},{passive:false});
    this.canvas.addEventListener("keydown",e=>this.key(e));
  }
  resize(){const r=this.canvas.getBoundingClientRect();this.dpr=Math.min(devicePixelRatio||1,2);this.canvas.width=Math.max(1,Math.round(r.width*this.dpr));this.canvas.height=Math.max(1,Math.round(r.height*this.dpr));this.invalidate();}
  pointer(e){const r=this.canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
  worldToScreen(x,y){const r=this.canvas.getBoundingClientRect();return{x:r.width/2+this.camera.x+x*this.camera.scale,y:r.height/2+this.camera.y+y*this.camera.scale};}
  screenToWorld(x,y){const r=this.canvas.getBoundingClientRect();return{x:(x-r.width/2-this.camera.x)/this.camera.scale,y:(y-r.height/2-this.camera.y)/this.camera.scale};}
  visible(n){if(this.lens==="smartass")return ["theorem","counterexample","formula","operator"].includes(n._kind)||/court|proof|refut/i.test(labelOf(n));if(this.lens==="dumbass")return n._kind==="claim"||/question|hope|null|candidate/i.test(labelOf(n));return true;}
  active(n){if(!this.motif)return true;const m=this.motif.toLowerCase();return motifSet(n).has(m)||labelOf(n).toLowerCase().includes(m)||String(n.section_title||"").toLowerCase().includes(m);}
  hit(e){const p=this.pointer(e);let best=null,bd=Infinity;for(const n of this.nodes){if(!this.visible(n))continue;const s=this.worldToScreen(n.x,n.y),d=(s.x-p.x)**2+(s.y-p.y)**2;if(d<bd&&d<196){best=n;bd=d;}}return best;}
  key(e){const candidates=this.nodes.filter(n=>this.visible(n)&&this.active(n));if(!candidates.length)return;let i=Math.max(0,candidates.findIndex(n=>n.id===this.selected));if(["ArrowRight","ArrowDown","n"].includes(e.key))i=(i+1)%candidates.length;else if(["ArrowLeft","ArrowUp","p"].includes(e.key))i=(i-1+candidates.length)%candidates.length;else if(e.key==="Enter"&&this.selected){this.announce(this.nodeMap.get(this.selected));return;}else return;e.preventDefault();this.select(candidates[i].id,true);}
  select(id,center=false){const n=this.nodeMap.get(id);if(!n)return;this.selected=id;if(center){const p=this.worldToScreen(n.x,n.y),r=this.canvas.getBoundingClientRect();this.camera.x+=r.width/2-p.x;this.camera.y+=r.height/2-p.y;}this.announce(n);this.onSelect?.(n);if(this.detail)this.detail.innerHTML=`<strong>${escapeHtml(labelOf(n))}</strong><span>${escapeHtml(n._kind)} · ${escapeHtml(n.status||n.authority||"source-bound")}</span>`;this.invalidate();}
  announce(n){this.live.textContent=`Selected ${labelOf(n)}. Type ${n._kind}.`;}
  setMotif(m){this.motif=m||null;if(this.status)this.status.textContent=this.motif?`Motif awake: ${pretty(this.motif)}`:"All motifs drifting";this.invalidate();}
  setLens(l){this.lens=l||"notebook";this.invalidate();}
  search(q){q=String(q||"").trim().toLowerCase();if(!q)return[];return this.nodes.filter(n=>labelOf(n).toLowerCase().includes(q)||[...motifSet(n)].some(m=>m.includes(q))).slice(0,30);}
  focusNode(id){this.select(id,true);}
  invalidate(){this._dirty=true;if(!this._raf)this._raf=requestAnimationFrame(()=>this.draw());}
  draw(){this._raf=0;if(!this._dirty)return;this._dirty=false;const c=this.ctx,r=this.canvas.getBoundingClientRect();c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,r.width,r.height);c.fillStyle="rgba(2,6,23,.18)";c.fillRect(0,0,r.width,r.height);
    c.lineWidth=.65;for(const e of this.edges){const a=this.nodeMap.get(e.source),b=this.nodeMap.get(e.target);if(!this.visible(a)||!this.visible(b))continue;const on=this.active(a)&&this.active(b);if(this.motif&&!on)continue;const p=this.worldToScreen(a.x,a.y),q=this.worldToScreen(b.x,b.y);c.strokeStyle=on?"rgba(125,211,252,.24)":"rgba(148,163,184,.07)";c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();}
    for(const n of this.nodes){if(!this.visible(n))continue;const p=this.worldToScreen(n.x,n.y),on=this.active(n),sel=n.id===this.selected,hov=n===this.hover;if(this.motif&&!on)c.globalAlpha=.07;else c.globalAlpha=1;const rad=sel?8:hov?6:Math.max(1.7,3.2*this.camera.scale);c.fillStyle=PALETTE[n._kind]||PALETTE.default;c.beginPath();c.arc(p.x,p.y,rad,0,Math.PI*2);c.fill();if(sel||hov){c.strokeStyle=sel?"#fff":"#67e8f9";c.lineWidth=1.5;c.stroke();c.fillStyle="#e2e8f0";c.font="13px ui-monospace, monospace";c.fillText(labelOf(n).slice(0,52),p.x+10,p.y-8);}}c.globalAlpha=1;
  }
  destroy(){removeEventListener("resize",this._resize);cancelAnimationFrame(this._raf);this.live.remove();}
}
const escapeHtml=s=>String(s).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));

