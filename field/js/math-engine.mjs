/* Exact finite-dimensional mathematics used by the HOPE state-birth sandbox. */
const abs = n => (n < 0n ? -n : n);
const gcd = (a, b) => { a=abs(a); b=abs(b); while(b) [a,b]=[b,a%b]; return a||1n; };

export class Rational {
  constructor(n=0n,d=1n){ n=BigInt(n); d=BigInt(d); if(!d) throw new RangeError("zero denominator"); if(d<0n){n=-n;d=-d;} const g=gcd(n,d); this.n=n/g; this.d=d/g; Object.freeze(this); }
  static from(v){
    if(v instanceof Rational) return v; if(typeof v==="bigint") return new Rational(v);
    if(typeof v==="number"){ if(!Number.isFinite(v)) throw new TypeError("non-finite rational"); return Rational.from(String(v)); }
    const s=String(v).trim();
    if(/^[+-]?\d+\/\d+$/.test(s)){const [n,d]=s.split("/");return new Rational(BigInt(n),BigInt(d));}
    if(/^[+-]?\d+$/.test(s)) return new Rational(BigInt(s));
    const m=s.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i); if(!m) throw new TypeError(`cannot parse rational: ${s}`);
    const sign=m[1]==="-"?-1n:1n, whole=m[2]||"0", frac=m[3]||""; const exp=Number(m[4]||0)-frac.length;
    let n=sign*BigInt((whole+frac)||"0"),d=1n; if(exp>=0)n*=10n**BigInt(exp);else d=10n**BigInt(-exp); return new Rational(n,d);
  }
  add(x){x=Rational.from(x);return new Rational(this.n*x.d+x.n*this.d,this.d*x.d);} sub(x){x=Rational.from(x);return new Rational(this.n*x.d-x.n*this.d,this.d*x.d);}
  mul(x){x=Rational.from(x);return new Rational(this.n*x.n,this.d*x.d);} div(x){x=Rational.from(x);if(!x.n)throw new RangeError("divide by zero");return new Rational(this.n*x.d,this.d*x.n);}
  neg(){return new Rational(-this.n,this.d);} eq(x){x=Rational.from(x);return this.n===x.n&&this.d===x.d;} isZero(){return this.n===0n;}
  toNumber(){return Number(this.n)/Number(this.d);} toString(){return this.d===1n?String(this.n):`${this.n}/${this.d}`;}
}
const qrow=r=>r.map(Rational.from), clone=m=>m.map(qrow), z=()=>new Rational(0n), o=()=>new Rational(1n);

export function rref(input){
  const a=clone(input); if(!a.length)return{matrix:[],pivots:[]}; const cols=a[0].length; if(a.some(r=>r.length!==cols))throw new TypeError("ragged matrix");
  const pivots=[]; let row=0;
  for(let col=0;col<cols&&row<a.length;col++){
    let p=row;while(p<a.length&&a[p][col].isZero())p++;if(p===a.length)continue;[a[row],a[p]]=[a[p],a[row]];
    const s=a[row][col];a[row]=a[row].map(x=>x.div(s));
    for(let i=0;i<a.length;i++){if(i===row||a[i][col].isZero())continue;const f=a[i][col];a[i]=a[i].map((x,j)=>x.sub(f.mul(a[row][j])));}
    pivots.push(col);row++;
  } return{matrix:a,pivots};
}
export function rank(rows,dim=null){if(!rows.length)return 0;if(dim!=null&&rows.some(r=>r.length!==dim))throw new TypeError("dimension mismatch");return rref(rows).pivots.length;}
export const dot=(a,b)=>{if(a.length!==b.length)throw new TypeError("dimension mismatch");return qrow(a).reduce((s,x,i)=>s.add(x.mul(Rational.from(b[i]))),z());};
export function inRowSpan(rows,q){q=qrow(q);if(rows.some(r=>r.length!==q.length))throw new TypeError("dimension mismatch");return rank(rows,q.length)===rank([...rows,q],q.length);}
function solveLinear(A,b){
  if(A.length!==b.length)throw new TypeError("dimension mismatch");const cols=A[0]?.length||0;const aug=A.map((r,i)=>[...qrow(r),Rational.from(b[i])]);const{matrix,pivots}=rref(aug);
  for(const r of matrix)if(r.slice(0,cols).every(x=>x.isZero())&&!r[cols].isZero())return null;const x=Array.from({length:cols},z);pivots.forEach((p,i)=>{if(p<cols)x[p]=matrix[i][cols];});return x;
}
export function decoderCoefficients(rows,q){q=qrow(q);if(!rows.length)return q.every(x=>x.isZero())?[]:null;const dim=q.length;if(rows.some(r=>r.length!==dim))throw new TypeError("dimension mismatch");return solveLinear(Array.from({length:dim},(_,j)=>rows.map(r=>Rational.from(r[j]))),q);}
export function nullspaceBasis(rows,dim){
  if(!rows.length)return Array.from({length:dim},(_,j)=>Array.from({length:dim},(_,i)=>i===j?o():z()));if(rows.some(r=>r.length!==dim))throw new TypeError("dimension mismatch");
  const{matrix,pivots}=rref(rows);const free=Array.from({length:dim},(_,i)=>i).filter(i=>!pivots.includes(i));return free.map(f=>{const v=Array.from({length:dim},z);v[f]=o();pivots.forEach((p,i)=>v[p]=matrix[i][f].neg());return v;});
}
export function blindWitness(rows,q){q=qrow(q);for(const v of nullspaceBasis(rows,q.length))if(!dot(q,v).isZero())return v;return null;}
function* combos(n,k,s=0,a=[]){if(!k){yield a.slice();return;}for(let i=s;i<=n-k;i++){a.push(i);yield*combos(n,k-1,i+1,a);a.pop();}}
export function minimumSensorSubset(M,D,q){for(let k=1;k<=D.length;k++)for(const subset of combos(D.length,k)){const rows=[...M,...subset.map(i=>D[i])];if(inRowSpan(rows,q))return{subset,decoder:decoderCoefficients(rows,q)};}return null;}
const strings=xs=>xs?.map(x=>x instanceof Rational?x.toString():Array.isArray(x)?strings(x):x);
export function analyzeStateBirth({M=[],D=[],q}){
  if(!Array.isArray(q)||!q.length)throw new TypeError("query must be non-empty");const dim=q.length;if([...M,...D].some(r=>r.length!==dim))throw new TypeError("dimension mismatch");
  if(inRowSpan(M,q))return{action:"DECODE",retainedRank:rank(M,dim),fullRank:rank([...M,...D],dim),minimumSensorSubset:[],decoder:strings(decoderCoefficients(M,q)),blindWitness:null};
  const b=minimumSensorSubset(M,D,q);if(b)return{action:"GROW",retainedRank:rank(M,dim),fullRank:rank([...M,...D],dim),minimumSensorSubset:b.subset,decoder:strings(b.decoder),blindWitness:null};
  const w=blindWitness([...M,...D],q);if(!w)throw new Error("duality invariant failed");return{action:"REFUSE",retainedRank:rank(M,dim),fullRank:rank([...M,...D],dim),minimumSensorSubset:null,decoder:null,blindWitness:strings(w),witnessQueryValue:dot(q,w).toString()};
}
export const PRESETS=Object.freeze({
  decode:{label:"Already visible",M:[[1,0,0],[0,1,0]],D:[],q:[1,1,0]},
  growOne:{label:"Birth one sensor",M:[[1,1,0]],D:[[0,0,1],[1,-1,0]],q:[0,0,1]},
  growTwo:{label:"Birth two sensors",M:[[1,0,0,0]],D:[[0,1,1,0],[0,1,0,1]],q:[0,0,1,-1]},
  refuse:{label:"Interface cannot know",M:[[1,1,0]],D:[[1,-1,0]],q:[0,0,1]}
});
export function runPreset(name){const preset=PRESETS[name];if(!preset)throw new RangeError(`unknown preset ${name}`);return{preset,result:analyzeStateBirth(preset)};}
