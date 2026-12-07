const e=require('./lib/engine.js'), c=require('./lib/coach.js');
(async()=>{
const tests=[
 ['start e4','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',{from:'e2',to:'e4'}],
 ['hang queen','r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',{from:'f3',to:'e5'}],
 ['Qh5 blunder-ish','rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3',{from:'d1',to:'h5'}],
 ['Ng5 vs fried liver','r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',{from:'f3',to:'g5'}],
 ['queen en prise','rnb1kbnr/pppp1ppp/8/4p3/4P1q1/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',{from:'a2',to:'a3'}],
];
for(const [n,fen,mv] of tests){
  const t=Date.now(); const sc=await e.analyseMovesAsync({fen},{maxDepth:4,timeMs:600});
  const r=await c.coachReport(fen,mv,sc,{rng:()=>0.1});
  console.log(`\n[${n}] ${Date.now()-t}ms best=${c.sanOf(fen,sc[0].move)}(${sc[0].score}) ->`, r&&`${r.verdict}: ${r.headline} ${r.detail}`);
}
console.log('\nzeno text:', c.zenoMoveText('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',{from:'g8',to:'f6'}));
console.log('zeno text book:', c.zenoMoveText('rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2',{from:'e7',to:'e6'},'Queen’s Gambit Declined'));
console.log('fork:', c.moveReasons('r3k3/8/8/8/3N4/8/8/4K3 w - - 0 1',{from:'d4',to:'c6'}));
console.log('fork2:', c.moveReasons('r3k3/8/8/8/8/8/3N4/4K3 w - - 0 1',{from:'d2',to:'b3'}));
console.log('hint', c.hintText('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',{from:'g1',to:'f3'},1), c.hintText('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',{from:'g1',to:'f3'},2));
})();
