const abs = n => n < 0n ? -n : n;
const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a || 1n; };

export class Fraction {
  constructor(n = 0n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (!d) throw new Error("zero denominator");
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d); this.n = n / g; this.d = d / g;
  }
  static from(x) {
    if (x instanceof Fraction) return x;
    if (typeof x === "bigint") return new Fraction(x);
    const s = String(x).trim();
    if (s.includes("/")) { const [n,d] = s.split("/"); return new Fraction(BigInt(n), BigInt(d)); }
    return new Fraction(BigInt(s || "0"));
  }
  add(o){ o=Fraction.from(o); return new Fraction(this.n*o.d+o.n*this.d,this.d*o.d); }
  sub(o){ o=Fraction.from(o); return new Fraction(this.n*o.d-o.n*this.d,this.d*o.d); }
  mul(o){ o=Fraction.from(o); return new Fraction(this.n*o.n,this.d*o.d); }
  div(o){ o=Fraction.from(o); return new Fraction(this.n*o.d,this.d*o.n); }
  neg(){ return new Fraction(-this.n,this.d); }
  isZero(){ return this.n===0n; }
  toString(){ return this.d===1n ? `${this.n}` : `${this.n}/${this.d}`; }
}

const cloneMatrix = A => A.map(row => row.map(Fraction.from));

export function rref(input) {
  const A = cloneMatrix(input);
  if (!A.length) return { matrix:A, pivots:[] };
  const rows=A.length, cols=A[0].length; let r=0; const pivots=[];
  for (let c=0;c<cols && r<rows;c++) {
    let p=r; while (p<rows && A[p][c].isZero()) p++;
    if (p===rows) continue;
    [A[r],A[p]]=[A[p],A[r]];
    const pivot=A[r][c]; A[r]=A[r].map(v=>v.div(pivot));
    for (let i=0;i<rows;i++) if (i!==r && !A[i][c].isZero()) {
      const factor=A[i][c]; A[i]=A[i].map((v,j)=>v.sub(factor.mul(A[r][j])));
    }
    pivots.push(c); r++;
  }
  return { matrix:A, pivots };
}

export const rank = A => A.length ? rref(A).pivots.length : 0;
export const inRowSpan = (q, A) => rank(A) === rank([...A, q]);

function combinations(n, k, start=0, prefix=[], out=[]) {
  if (!k) { out.push(prefix.slice()); return out; }
  for (let i=start;i<=n-k;i++) { prefix.push(i); combinations(n,k-1,i+1,prefix,out); prefix.pop(); }
  return out;
}

function dot(a,b){ return a.reduce((s,v,i)=>s.add(Fraction.from(v).mul(Fraction.from(b[i]))),new Fraction()); }

export function nullspaceBasis(input, columns) {
  const {matrix,pivots}=rref(input);
  const pivotSet=new Set(pivots), free=[];
  for(let c=0;c<columns;c++) if(!pivotSet.has(c)) free.push(c);
  return free.map(f=>{
    const v=Array.from({length:columns},()=>new Fraction()); v[f]=new Fraction(1n);
    pivots.forEach((p,row)=>{ v[p]=matrix[row][f].neg(); });
    return v;
  });
}

export function decodeGrowRefuse(M,D,q){
  M=cloneMatrix(M); D=cloneMatrix(D); q=q.map(Fraction.from);
  const width=q.length;
  if(M.some(r=>r.length!==width)||D.some(r=>r.length!==width)) throw new Error("all rows must match q width");
  if(inRowSpan(q,M)) return {action:"DECODE", sensors:[], witness:null, rank:rank(M)};
  for(let k=1;k<=D.length;k++) for(const ids of combinations(D.length,k)) {
    const A=[...M,...ids.map(i=>D[i])];
    if(inRowSpan(q,A)) return {action:"GROW", sensors:ids, witness:null, rank:rank(A)};
  }
  const A=[...M,...D], basis=nullspaceBasis(A,width);
  const witness=basis.find(v=>!dot(q,v).isZero());
  if(!witness) throw new Error("duality invariant failed: refusal witness missing");
  return {action:"REFUSE", sensors:null, witness:witness.map(x=>x.toString()), rank:rank(A)};
}

function parseMatrix(text){
  const rows=text.trim().split(/[;\n]+/).map(x=>x.trim()).filter(Boolean);
  return rows.map(row=>row.replace(/[\[\]]/g,"").split(/[ ,]+/).filter(Boolean));
}
function parseVector(text){
  const rows=parseMatrix(text); if(rows.length!==1) throw new Error("q must contain one row"); return rows[0];
}

const PRESETS={
  decode:{M:"1 0 0; 0 1 0",D:"",q:"1 1 0"},
  grow_one:{M:"1 1 0",D:"0 0 1; 1 -1 0",q:"0 0 1"},
  grow_two:{M:"1 0 0 0",D:"0 1 1 0; 0 1 0 1",q:"0 0 1 -1"},
  refuse:{M:"1 1 0",D:"1 -1 0",q:"0 0 1"},
};

function eventBadge(event){
  return `<li data-event="${event.seq}"><b>${String(event.seq).padStart(2,"0")}</b><span>${event.type}</span><code>${event.event_sha256.slice(0,8)}</code></li>`;
}

export function mountRuntimeLab(root, runtimeData){
  root.innerHTML=`
    <div class="runtime-head"><div><span class="eyebrow">exact linear kernel</span><h3>DECODE / GROW / REFUSE</h3></div><div class="runtime-proof">${runtimeData.court.status} · ${runtimeData.court.checks.passed}/${runtimeData.court.checks.checks}</div></div>
    <div class="preset-row">${Object.keys(PRESETS).map((k,i)=>`<button class="preset ${i===1?'active':''}" data-preset="${k}">${k.replace('_',' ')}</button>`).join('')}</div>
    <div class="matrix-grid">
      <label><span>retained readings M</span><textarea id="matrixM" spellcheck="false"></textarea></label>
      <label><span>permitted sensors D</span><textarea id="matrixD" spellcheck="false"></textarea></label>
      <label><span>requested query q</span><textarea id="vectorQ" spellcheck="false"></textarea></label>
    </div>
    <button class="execute" id="executeRuntime">run exact state birth</button>
    <div class="runtime-result" id="runtimeResult" aria-live="polite"></div>
    <div class="event-replay">
      <div class="event-replay-head"><span>event chain</span><button id="replayEvents">replay</button></div>
      <input id="eventSlider" type="range" min="0" max="${runtimeData.events.length}" value="${runtimeData.events.length}" />
      <ol id="eventList">${runtimeData.events.map(eventBadge).join('')}</ol>
    </div>`;

  const m=root.querySelector('#matrixM'), d=root.querySelector('#matrixD'), q=root.querySelector('#vectorQ');
  const result=root.querySelector('#runtimeResult');
  const selectPreset=name=>{
    const p=PRESETS[name]; m.value=p.M; d.value=p.D; q.value=p.q;
    root.querySelectorAll('.preset').forEach(b=>b.classList.toggle('active',b.dataset.preset===name));
  };
  root.querySelectorAll('.preset').forEach(b=>b.addEventListener('click',()=>selectPreset(b.dataset.preset)));
  root.querySelector('#executeRuntime').addEventListener('click',()=>{
    try{
      const answer=decodeGrowRefuse(parseMatrix(m.value),parseMatrix(d.value),parseVector(q.value));
      const extra=answer.action==='GROW' ? `minimum sensors <b>${answer.sensors.map(i=>`D${i}`).join(', ')}</b>` : answer.action==='REFUSE' ? `blind witness <b>[${answer.witness.join(', ')}]</b>` : 'existing state is sufficient';
      result.className=`runtime-result show ${answer.action.toLowerCase()}`;
      result.innerHTML=`<strong>${answer.action}</strong><span>${extra}</span><small>exact rank ${answer.rank}</small>`;
      root.dispatchEvent(new CustomEvent('hope-runtime-action',{bubbles:true,detail:answer}));
    }catch(error){ result.className='runtime-result show error'; result.innerHTML=`<strong>INPUT ERROR</strong><span>${error.message}</span>`; }
  });
  const slider=root.querySelector('#eventSlider'), list=root.querySelector('#eventList');
  const setEventStep=n=>{
    slider.value=n; [...list.children].forEach((li,i)=>li.classList.toggle('future',i>=n));
  };
  slider.addEventListener('input',()=>setEventStep(Number(slider.value)));
  root.querySelector('#replayEvents').addEventListener('click',()=>{
    let n=0; setEventStep(0); const timer=setInterval(()=>{ n++; setEventStep(n); if(n>=runtimeData.events.length) clearInterval(timer); },180);
  });
  selectPreset('grow_one');
}
