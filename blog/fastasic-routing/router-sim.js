// router_sim.exe: toy simulation of two congestion-pricing schemes on a
// 20x20 grid. Both route the same nets; only the price of a cell differs.
(() => {
const N = 20, ROUNDS = 30;
const CONFLICT = '#ff0000', BLOCK = '#808080';
const COLORS = ['#000080','#008000','#800080','#008080','#808000','#000000','#0060ff','#804000','#d000d0'];
const $ = id => document.getElementById(id);
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

// Blockages leave a narrow channel in the middle.
function makeBlock(){
  const b = new Uint8Array(N*N);
  for (let y=0;y<N;y++) for (let x=8;x<12;x++) if (y<7 || y>12) b[y*N+x]=1;
  return b;
}
function makeNets(){
  const nets=[];
  for (let i=0;i<9;i++){
    const ys = 1+Math.floor(rnd()*(N-2)), yt = 1+Math.floor(rnd()*(N-2));
    nets.push({s:[Math.floor(rnd()*4)+1, ys], t:[N-2-Math.floor(rnd()*4), yt], path:[], c:COLORS[i]});
  }
  return nets;
}

// A* on the grid with a given cost function.
function astar(net, block, costAt){
  const [sx,sy]=net.s,[tx,ty]=net.t, S=sy*N+sx, T=ty*N+tx;
  const g=new Float64Array(N*N).fill(Infinity), prev=new Int32Array(N*N).fill(-1);
  const open=[[0,S]]; g[S]=0;
  while(open.length){
    let bi=0; for(let i=1;i<open.length;i++) if(open[i][0]<open[bi][0]) bi=i;
    const [,u]=open.splice(bi,1)[0];
    if(u===T) break;
    const ux=u%N, uy=(u/N)|0;
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const vx=ux+dx, vy=uy+dy; if(vx<0||vy<0||vx>=N||vy>=N) continue;
      const v=vy*N+vx; if(block[v]) continue;
      const ng=g[u]+costAt(v);
      if(ng<g[v]){ g[v]=ng; prev[v]=u; open.push([ng+Math.abs(vx-tx)+Math.abs(vy-ty), v]); }
    }
  }
  const p=[]; for(let v=T; v!==-1; v=prev[v]) p.push(v); return p.reverse();
}

function makeSim(kind, nets, block){
  const sim = {kind, nets: nets.map(n=>({...n,path:[]})), block, round:0,
    use:new Int16Array(N*N), hist:new Float64Array(N*N), pen:new Float64Array(N*N),
    conflicts:[], done:false};
  sim.cost = v => {
    const over = Math.max(0, sim.use[v]);          // other nets already here
    if (kind==='fast'){
      const present = 0.5*Math.pow(1.5, sim.round);
      return (1+sim.hist[v])*(1+present*over);
    }
    // fixed penalty: each round a marker on v adds a constant amount
    return 1 + sim.pen[v] + 0.5*over;
  };
  const add = (p,d) => { for(const v of p) sim.use[v]+=d; };
  const countConf = () => { let c=0; for(let i=0;i<N*N;i++) if(sim.use[i]>1) c++; return c; };
  sim.step = () => {
    if (sim.done) return;
    if (sim.round===0){
      for (const n of sim.nets){ n.path=astar(n,block,sim.cost); add(n.path,1); }
    } else {
      // update prices on conflicting cells
      for (let i=0;i<N*N;i++) if (sim.use[i]>1){ sim.hist[i]+=1; sim.pen[i]+=2; }
      const victims = sim.nets.filter(n=>n.path.some(v=>sim.use[v]>1));
      if (kind==='or'){ // rip up all victims first, then reroute
        for (const n of victims) add(n.path,-1);
        for (const n of victims){ n.path=astar(n,block,sim.cost); add(n.path,1); }
      } else {          // late rip-up: remove each just before rerouting it
        for (const n of victims){ add(n.path,-1); n.path=astar(n,block,sim.cost); add(n.path,1); }
      }
    }
    sim.round++;
    const c = countConf();
    sim.conflicts.push(c);
    if (c===0 || sim.round>=ROUNDS) sim.done = true;
  };
  return sim;
}

function drawGrid(cv, sim){
  const ctx=cv.getContext('2d'), s=cv.width/N;
  const heat = sim.kind==='fast' ? sim.hist : sim.pen;
  ctx.clearRect(0,0,cv.width,cv.height);
  const maxc=Math.max(1, ...heat);
  for (let i=0;i<N*N;i++){
    const x=i%N, y=(i/N)|0;
    if (sim.block[i]) { ctx.fillStyle=BLOCK; ctx.fillRect(x*s,y*s,s,s); continue; }
    const h=heat[i]/maxc;
    if (h>0){ ctx.fillStyle=`rgba(255,204,0,${0.15+0.55*h})`; ctx.fillRect(x*s,y*s,s,s); }
  }
  ctx.strokeStyle='#00000014'; ctx.lineWidth=1;
  for(let i=0;i<=N;i++){ ctx.beginPath(); ctx.moveTo(i*s,0); ctx.lineTo(i*s,cv.height); ctx.moveTo(0,i*s); ctx.lineTo(cv.width,i*s); ctx.stroke(); }
  sim.nets.forEach((n,k)=>{
    ctx.strokeStyle=n.c; ctx.lineWidth=s*0.28; ctx.lineCap='square'; ctx.lineJoin='miter';
    const off=(k-4)*s*0.04;
    ctx.beginPath();
    n.path.forEach((v,j)=>{ const x=(v%N+.5)*s+off, y=(((v/N)|0)+.5)*s+off; j?ctx.lineTo(x,y):ctx.moveTo(x,y); });
    ctx.stroke();
    for (const p of [n.s,n.t]){ ctx.fillStyle=n.c; ctx.fillRect(p[0]*s+s*.2,p[1]*s+s*.2,s*.6,s*.6); }
  });
  ctx.strokeStyle=CONFLICT; ctx.lineWidth=2;
  for (let i=0;i<N*N;i++) if (sim.use[i]>1) ctx.strokeRect((i%N)*s+2,((i/N)|0)*s+2,s-4,s-4);
}

function drawChart(cv, a, b){
  // Match the backing store to the displayed size so text stays readable.
  const dpr=window.devicePixelRatio||1, W=cv.clientWidth, H=cv.clientHeight, L=34, B=24;
  cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);
  const ctx=cv.getContext('2d'); ctx.scale(dpr,dpr);
  const max=Math.max(...a.conflicts,...b.conflicts,1);
  ctx.fillStyle='#000'; ctx.font='11px Tahoma, Verdana, sans-serif'; ctx.strokeStyle='#000'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(L,8); ctx.lineTo(L,H-B); ctx.lineTo(W-8,H-B); ctx.stroke();
  ctx.textAlign='right';
  ctx.fillText(max, L-6, 16); ctx.fillText('0', L-6, H-B+4);
  ctx.fillText('round \u2192', W-8, H-7);
  const x = i => L + (i+1)*(W-L-16)/ROUNDS;
  ctx.textAlign='center';
  for (const r of [1,10,20]) ctx.fillText(r, x(r-1), H-7);
  for (const [sim,color,dash] of [[a,'#c00000',[5,4]],[b,'#000080',[]]]){
    ctx.strokeStyle=ctx.fillStyle=color; ctx.lineWidth=2; ctx.setLineDash(dash); ctx.beginPath();
    const y = v => H-B-v/max*(H-B-12);
    sim.conflicts.forEach((v,i)=>{ i?ctx.lineTo(x(i),y(v)):ctx.moveTo(x(i),y(v)); });
    ctx.stroke(); ctx.setLineDash([]);
    if (sim.conflicts.length){ const i=sim.conflicts.length-1; ctx.fillRect(x(i)-3,y(sim.conflicts[i])-3,6,6); }
  }
}

let A,B,timer=null;
function render(){
  for (const [s,id] of [[A,'A'],[B,'B']]){
    drawGrid($('cv'+id), s);
    $('r'+id).textContent=s.round;
    $('c'+id).textContent=s.conflicts.length ? s.conflicts[s.conflicts.length-1] : '\u2013';
  }
  drawChart($('chart1'),A,B);
}
function reset(){
  stop();
  const block=makeBlock(), nets=makeNets();
  A=makeSim('or',nets,block); B=makeSim('fast',nets,block);
  render();
}
function step(){ A.step(); B.step(); render(); if(A.done&&B.done) stop(); }
function stop(){ clearInterval(timer); timer=null; $('play').textContent='Route'; }
function play(){
  if (timer){ stop(); return; }
  if (A.done&&B.done) reset();
  $('play').textContent='Pause';
  timer=setInterval(step, 1100-$('speed').value*100);
}
$('play').onclick=play;
$('step').onclick=()=>{ stop(); step(); };
$('reset').onclick=()=>{ seed=Math.floor(Math.random()*1e9); reset(); };
$('speed').oninput=()=>{ if(timer){ stop(); play(); } };
window.addEventListener('resize', ()=>drawChart($('chart1'),A,B));
reset();

// Start by itself once the grids scroll into view (not for visitors who ask
// their system for reduced motion).
if (!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const seen=new IntersectionObserver(entries=>{
    if (!entries.some(e=>e.isIntersecting)) return;
    seen.disconnect();
    if (!timer && A.round===0) play();
  }, {threshold:0.4});
  seen.observe($('cvA'));
}
})();
