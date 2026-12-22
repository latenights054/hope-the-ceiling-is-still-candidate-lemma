export const LENSES=Object.freeze({
  all:{label:"Whole field",verb:"holds",description:"Every source-bound layer remains available."},
  smartass:{label:"Verifier",verb:"tests",description:"Scope, proof, counterexample, Court."},
  dumbass:{label:"Explorer",verb:"tries again",description:"Question, candidate, alternate representation."},
  notebook:{label:"Notebook",verb:"retains altitude",description:"Source, wound, dependency, reentry."}
});

export function bindLenses(buttons,topology,{status=null,initial="all"}={}){
  const all=[...buttons];
  const set=lens=>{if(!LENSES[lens])return;document.body.dataset.lens=lens;topology?.setLens(lens);all.forEach(b=>{const on=b.dataset.lens===lens;b.classList.toggle("active",on);b.classList.toggle("is-active",on);b.setAttribute("aria-pressed",String(on));});if(status)status.textContent=`${LENSES[lens].label}: ${LENSES[lens].description}`;document.dispatchEvent(new CustomEvent("hope:lens",{detail:{lens,...LENSES[lens]}}));};
  all.forEach(b=>b.addEventListener("click",()=>set(b.dataset.lens)));set(initial);return set;
}

