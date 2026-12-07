const t=require('./lib/trainer.js'), {COURSES}=require('./lib/repertoire.js');
let seed=3; const rng=()=>{seed=(seed*1664525+1013904223)%4294967296; return seed/4294967296;};
let games=0, fails=0;
for(const c of COURSES){
  const done=new Set();
  // simulate learner playing the book (first child at learner turns), Zeno random; run until all variations covered or 40 games
  for(let g=0; g<40 && done.size<c.variations.length; g++){
    const s=t.newSession(c); let guard=0;
    while(!t.isFinished(s) && guard++<80){
      if(t.isLearnersTurn(s)){
        const ch=t.children(s); const pick=ch[Math.floor(rng()*ch.length)].san; // learner picks any book move
        const r=t.tryMove(s,pick); if(!r.ok){fails++; console.log('learner book move rejected',c.id,pick);break;}
      } else { const p=t.zenoPick(s,done,rng); t.applyMove(s,p.san); }
    }
    const v=t.finishedVariation(s); if(v) done.add(v.id); games++;
  }
  if(done.size<c.variations.length) console.log('NOT all variations reachable in',c.id,[...done].length,'/',c.variations.length);
}
console.log('simulated',games,'sessions; failures',fails);
// wrong move flow
const s=t.newSession(COURSES[0]); const a=t.tryMove(s,'a3'); console.log(a.hint, '|', t.tryMove(s,'a3').hint);
// focused session
const f=t.newSession(COURSES[0],'qg-slav'); while(!t.isFinished(f)){ if(t.isLearnersTurn(f)) t.tryMove(f,t.children(f)[0].san); else t.applyMove(f,t.zenoPick(f,new Set(),rng).san);} console.log('focus ->',t.finishedVariation(f).name, f.game.history().length,'plies');
// alternatives shown
const s2=t.newSession(COURSES[0]); t.applyMove(s2,'d4'); const ap=t.applyMove(s2,'d5'); const ap2=t.applyMove(s2,'c4'); const z=t.applyMove(s2,'e6'); console.log('zeno alt replies:', z.alternatives.map(x=>x.san+'('+x.label+')').join(', '), '| note:', z.note);
