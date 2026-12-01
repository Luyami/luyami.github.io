"use strict";
const el = id => document.getElementById(id);
const N = new Intl.NumberFormat("pt-BR"), F = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1});
const money = v => v == null ? "—" : "US$ " + v.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const pct = v => v == null ? "—" : F.format(v) + "%";
const nfmt = v => v == null ? "—" : N.format(v);
const orange="#d7552d", purple="#7866a7", ink="#302934";
const prices=["Até US$ 5","US$ 5–10","US$ 10–20","US$ 20–40","US$ 40–60","Acima de US$ 60"];
const shortPrices=["≤5","5–10","10–20","20–40","40–60",">60"];
const monthNames=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const tr={Action:"Ação",Adventure:"Aventura",Casual:"Casual",Indie:"Indie",RPG:"RPG",Simulation:"Simulação",Strategy:"Estratégia",Sports:"Esportes",Racing:"Corrida","Early Access":"Acesso antecipado",Education:"Educação","Massively Multiplayer":"Multijogador massivo",Utilities:"Utilitários",Design:"Design","Free To Play":"Gratuito (gênero)"};
const genreName = g => tr[g] || g;
let db, games, lo, hi, initial, rows=[], context=[], axisBase={}, selectedGame=null, selectedNode=null, calYear=2024;
const state={from:2015,to:2025,genre:-1,price:-1,ranges:{}};
let contextYears=[2015,2025], order=["price","approval","reviews","hours","year"], pickedDate=null;
const dims={price:{name:"Preço",unit:"US$",log:true,format:money},approval:{name:"Aprovação",unit:"%",format:pct},reviews:{name:"Avaliações",unit:"contagem",log:true,format:nfmt},hours:{name:"Tempo médio",unit:"horas",log:true,format:v=>F.format(v)+" h"},year:{name:"Lançamento",unit:"ano",format:String}};
const title = (s,t) => s.append("title").text(t);
function opts(node, options, current){
  node.replaceChildren(...options.map(([v,t])=>new Option(t,v,false,String(v)===String(current))));
}
function showTip(event,txt){
  const t=el("tip"); t.textContent=txt; t.hidden=false;
  const b=event.currentTarget?.getBoundingClientRect?.() || {left:0,bottom:0};
  const x=event.clientX || b.left+5, y=event.clientY || b.bottom;
  t.style.left=Math.max(4,Math.min(innerWidth-t.offsetWidth-8,x+14))+"px";
  t.style.top=Math.max(4,Math.min(innerHeight-t.offsetHeight-8,y+14))+"px";
}
function hideTip(){el("tip").hidden=true}
function interact(sel, description, action){
  const desc=(d,i)=>typeof description==="function"?description(d,i):description;
  sel.attr("aria-label",(d,i)=>desc(d,i)).on("pointermove.tip",(e,d)=>showTip(e,desc(d))).on("pointerleave.tip",hideTip);
  if(action)sel.classed("interactive",true).attr("tabindex",0).attr("role","button").on("click.action",(e,d)=>{hideTip();action(d,e)})
    .on("keydown.action",(e,d)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();action(d,e)}})
    .on("focus.tip",(e,d)=>showTip(e,desc(d))).on("blur.tip",hideTip);
  return sel;
}
function chart(id,h,minWidth=0){
  const host=el(id);host.replaceChildren();
  const w=Math.max(minWidth,host.clientWidth||400);
  const svg=d3.select(host).append("svg").attr("viewBox",[0,0,w,h]).attr("role","group").attr("aria-label",chartNames[id]||id);
  if(minWidth)svg.style("min-width",minWidth+"px");
  return {svg,w,h};
}
const chartNames={trend:"Série anual de lançamentos por grupo indie",bars:"Ranking de gêneros",boxes:"Distribuição da aprovação por faixa de preço",publish:"Aprovação por gênero indie e porte da editora",calendar:"Calendário diário de lançamentos",competition:"Avaliações por quantidade de estreias no dia",parallel:"Coordenadas paralelas por jogo",network:"Rede de coocorrência"};
function label(svg,x,y,txt,anchor="start",cl="label"){
  return svg.append("text").attr("x",x).attr("y",y).attr("class",cl).attr("text-anchor",anchor).text(txt);
}
function groupAt(svg,x,y,cls){return svg.append("g").attr("transform","translate("+x+","+y+")").attr("class",cls)}
function blank(svg,w,h,t="Nenhum jogo neste recorte."){
  label(svg,w/2,h/2,t,"middle");
}
function numTick(n){
  if(Math.abs(n)>=1000000)return F.format(n/1000000)+" mi";
  if(Math.abs(n)>=1000)return F.format(n/1000)+" mil";
  return Math.abs(n)>0&&Math.abs(n)<.1?n.toLocaleString("pt-BR",{maximumSignificantDigits:2}):F.format(n);
}
function quant(values){
  const v=values.slice().sort(d3.ascending);
  return {n:v.length,min:v[0],q1:d3.quantileSorted(v,.25),med:d3.quantileSorted(v,.5),q3:d3.quantileSorted(v,.75),max:v.at(-1),mean:d3.mean(v)};
}
function inRanges(g){
  return Object.entries(state.ranges).every(([k,[a,b]])=>g[k]!=null && g[k]>=a && g[k]<=b);
}
function matches(g,years=true,axes=true){
  return (!years || g.year>=state.from && g.year<=state.to) && (state.genre<0||g.genres.includes(state.genre)) &&
    (state.price<0||g.band===state.price) && (!axes||inRanges(g));
}
function yearChange(a,b,changeContext=true){
  state.from=Math.min(a,b);state.to=Math.max(a,b);if(changeContext)contextYears=[state.from,state.to];render();
}
function toggleGenre(g){state.genre=state.genre===g?-1:g;render()}
function togglePrice(b){state.price=state.price===b?-1:b;render()}
function pickGame(id){
  selectedGame=id;el("matches").replaceChildren();el("search").value="";
  drawParallel();detail();
}
function detail(){
  const d=el("detail");d.replaceChildren();const g=rows.find(r=>r.id===selectedGame);if(!g)return;
  const link=document.createElement("a");link.textContent=g.name+" ↗";link.href="https://store.steampowered.com/app/"+g.id+"/";link.target="_blank";link.rel="noopener";
  d.append(link,document.createTextNode(" · "+g.year+" · "+money(g.price)+" · "+pct(g.approval)+" positivas · "+nfmt(g.reviews)+" avaliações · "+(g.hours?F.format(g.hours)+" h de jogo":"sem tempo observado")));
}
function searchGames(){
  const out=el("matches");out.replaceChildren();const q=el("search").value.trim().toLocaleLowerCase();if(!q)return;
  const found=rows.filter(g=>g.name.toLocaleLowerCase().includes(q)).sort((a,b)=>b.reviews-a.reviews).slice(0,7);
  if(!found.length){const b=document.createElement("button");b.type="button";b.disabled=true;b.textContent="Nenhum título neste recorte";out.append(b)}
  found.forEach(g=>{const b=document.createElement("button");b.type="button";b.textContent=g.name+" · "+g.year;b.onclick=()=>pickGame(g.id);out.append(b)});
}
function terrain(){
  const svg=d3.select("#terrain").append("svg").attr("viewBox","0 0 600 310").attr("role","img").attr("aria-label","Relevo de lançamentos mensais, de 2015 a 2025. Altura e brilho crescem com o número de jogos.");
  const def=svg.append("defs");
  function gradient(id,colors){const g=def.append("linearGradient").attr("id",id).attr("x1","0%").attr("x2","0%").attr("y1","0%").attr("y2","100%");colors.forEach(([o,c])=>g.append("stop").attr("offset",o).attr("stop-color",c))}
  gradient("sky",[[0,"#272336"],[.7,"#342737"],[1,"#211e2b"]]);gradient("sun",[[0,"#ffba83"],[.65,"#fa8766"],[1,"#a46285"]]);
  svg.append("rect").attr("width",600).attr("height",310).attr("fill","url(#sky)");
  const rand=d3.randomLcg(.62);
  for(let i=0;i<120;i++){const x=12+rand()*576,y=rand()*194,r=rand();svg.append("rect").attr("x",x).attr("y",y).attr("width",r>.94?3:1.3).attr("height",r>.94?3:1.3).attr("fill",r>.9?"#e8c6ca":"#90849d").attr("opacity",.3+rand()*.63)}
  def.append("clipPath").attr("id","disc").append("circle").attr("cx",469).attr("cy",79).attr("r",46);
  const sun=svg.append("g").attr("clip-path","url(#disc)");sun.append("rect").attr("x",420).attr("y",28).attr("width",100).attr("height",105).attr("fill","url(#sun)");
  for(let y=74;y<129;y+=7)sun.append("rect").attr("x",419).attr("y",y).attr("width",100).attr("height",1+(y-74)/11).attr("fill","#302637");
  function xy(i,j){return [305+(i-j)*20,108+(i+j)*7.35]}
  function poly(p,fill,stroke,width=.7){return svg.append("polygon").attr("points",p.map(v=>v.join(",")).join(" ")).attr("fill",fill).attr("stroke",stroke||"none").attr("stroke-width",width)}
  for(let i=-4;i<20;i++){for(const [a,b] of [[xy(i,-5),xy(i,18)],[xy(-5,i),xy(18,i)]])svg.append("path").attr("d","M"+a+"L"+b).attr("stroke","#b295b5").attr("opacity",.17).attr("stroke-width",.7)}
  const src=db.mensal.filter(([y])=>y>=2015&&y<=2025),max=d3.max(src,d=>d[2]);
  const tone=d3.scaleLinear().domain([0,max*.42,max*.75,max]).range(["#655e9b","#9a83c6","#df9dba","#ffac79"]);
  const H=d3.scaleLinear().domain([0,max]).range([0,111]);
  const items=src.map(([y,m,n])=>({i:y-2015,j:m-1,y,m,n})).sort((a,b)=>(a.i+a.j)-(b.i+b.j));
  for(const a of items){const [x,y]=xy(a.i,a.j),h=H(a.n),s=18.6,t=6.8,c=tone(a.n);
    const top=[[x,y-h-t],[x+s,y-h],[x,y-h+t],[x-s,y-h]];
    poly([[x-s,y-h],[x,y-h+t],[x,y+t],[x-s,y]],d3.color(c).darker(1.2),"#302737");
    poly([[x,y-h+t],[x+s,y-h],[x+s,y],[x,y+t]],d3.color(c).darker(1.85),"#302737");
    for(let f=11;f<h;f+=12)svg.append("path").attr("d","M"+(x-s+2)+","+(y-f+1)+"l"+(s-2)+","+(t-1)).attr("stroke",c).attr("opacity",.38).attr("stroke-width",1.2);
    poly(top,c,"#3d334b").on("pointerenter",()=>{el("terrain-read").textContent=monthNames[a.m-1]+"/"+a.y+" · "+nfmt(a.n)+" jogos"}).on("pointerleave",()=>el("terrain-read").textContent="Cada torre representa um mês");
  }
  svg.append("text").attr("x",18).attr("y",23).attr("fill","#dbd0df").attr("font-family","Consolas, monospace").attr("font-size",10).attr("letter-spacing",1.4).text("LANÇAMENTOS MENSAIS");
  for(const [x,y,t] of [[57,207,"2015"],[283,285,"2025"],[524,199,"JAN"]])svg.append("text").attr("x",x).attr("y",y).attr("fill","#e5d3dc").attr("font-family","Consolas, monospace").attr("font-size",10).text(t);
  el("terrain-read").textContent="Cada torre representa um mês";
}
function drawTrend(){
  const {svg,w,h}=chart("trend",245),m={l:43,r:16,t:12,b:40},bottom=h-m.b;
  const [a,b]=contextYears, years=d3.range(a,b+1),data=new Map(years.map(y=>[y,{year:y,indie:0,other:0}]));
  if(state.genre<0&&state.price<0&&!Object.keys(state.ranges).length){
    for(const [year,i,n] of db.anual)if(data.has(year))data.get(year)[i?"indie":"other"]=n;
  }else for(const g of context){if(data.has(g.year))data.get(g.year)[g.indie?"indie":"other"]++}
  const vals=[...data.values()], x=d3.scaleLinear().domain(a===b?[a-.5,b+.5]:[a,b]).range([m.l,w-m.r]);
  const peak=d3.greatest(vals.filter(v=>v.year>=state.from&&v.year<=state.to),v=>v.indie+v.other);
  el("trend-reading").textContent=peak&&peak.indie+peak.other>0?"Pico do recorte em "+peak.year+" · "+nfmt(peak.indie+peak.other)+" lançamentos, "+pct(100*peak.indie/(peak.indie+peak.other))+" indie.":"";
  const y=d3.scaleLinear().domain([0,d3.max(vals,d=>d.indie+d.other)||1]).nice().range([bottom,m.t]);
  groupAt(svg,m.l,0,"grid").call(d3.axisLeft(y).ticks(4).tickSize(-(w-m.l-m.r)));
  groupAt(svg,m.l,0,"axis").call(d3.axisLeft(y).ticks(4).tickFormat(numTick).tickSize(0).tickPadding(6)).call(g=>g.select(".domain").remove());
  const ticks=years.filter((v,i)=>i%Math.max(1,Math.ceil(years.length/(w/66)))===0||i===years.length-1);
  if(ticks.length>2&&ticks.at(-1)-ticks.at(-2)<.65*Math.ceil(years.length/(w/66)))ticks.splice(-2,1);
  groupAt(svg,0,bottom,"axis").call(d3.axisBottom(x).tickValues(ticks).tickFormat(d3.format("d")).tickSizeOuter(0));
  for(const s of d3.stack().keys(["other","indie"])(vals)){
    const color=s.key==="indie"?orange:purple;
    svg.append("path").attr("fill",color).attr("opacity",.83).attr("d",d3.area().x(d=>x(d.data.year)).y0(d=>y(d[0])).y1(d=>y(d[1]))(s));
    svg.append("path").attr("fill","none").attr("stroke",color).attr("stroke-width",2).attr("d",d3.line().x(d=>x(d.data.year)).y(d=>y(d[1]))(s));
    if(a===b)svg.append("circle").attr("cx",x(a)).attr("cy",y(s[0][1])).attr("r",4).attr("fill",color);
  }
  const br=d3.brushX().extent([[m.l,m.t],[w-m.r,bottom]]).on("end",e=>{
    if(!e.sourceEvent)return;
    if(!e.selection){yearChange(a,b,false);return}
    const [u,v]=e.selection.map(z=>Math.min(b,Math.max(a,Math.round(x.invert(z)))));yearChange(u,v,false);
  });
  const bg=svg.append("g").attr("class","brush").call(br);
  if(state.from!==a||state.to!==b)bg.call(br.move,[Math.max(m.l,x(state.from)-2),Math.min(w-m.r,x(state.to)+2)]);
  bg.on("pointermove.tip",e=>{if(e.buttons)return;const yr=Math.max(a,Math.min(b,Math.round(x.invert(d3.pointer(e,svg.node())[0]))));const d=data.get(yr);
    showTip(e,yr+" · "+nfmt(d.indie+d.other)+" jogos\nIndie "+nfmt(d.indie)+" · Demais "+nfmt(d.other))}).on("pointerleave.tip",hideTip);
}
function drawBars(){
  const growth=el("rank-mode").value==="growth",count=new Map();
  for(const g of rows)for(const i of g.genres){if(!count.has(i))count.set(i,{i,n:0,first:0,last:0});const o=count.get(i);o.n++;if(g.year===state.from)o.first++;if(g.year===state.to)o.last++}
  const arr=[...count.values()];arr.forEach(d=>d.v=growth?d.last-d.first:d.n);arr.sort((a,b)=>b.v-a.v||b.n-a.n);
  const data=arr.slice(0,8),{svg,w,h}=chart("bars",250),l=Math.min(137,w*.32),r=52;
  el("bar-note").textContent=growth?"Oito maiores saldos em número de jogos, de "+state.from+" a "+state.to+". Clique para filtrar pelo gênero.":"Até oito gêneros com mais jogos no recorte. Clique em uma barra para filtrar.";
  if(!data.length){blank(svg,w,h);return}
  const x=d3.scaleLinear().domain([Math.min(0,d3.min(data,d=>d.v)),Math.max(1,d3.max(data,d=>d.v))]).range([l,w-r]);
  const y=d3.scaleBand().domain(data.map(d=>d.i)).range([12,h-8]).padding(.28);
  data.forEach(d=>{const g=svg.append("g").datum(d),yy=y(d.i),name=genreName(db.generos[d.i]);
    g.append("rect").attr("x",0).attr("y",yy-3).attr("width",w).attr("height",y.bandwidth()+6).attr("fill","transparent");
    g.append("rect").attr("x",Math.min(x(0),x(d.v))).attr("width",Math.max(1,Math.abs(x(d.v)-x(0)))).attr("y",yy).attr("height",y.bandwidth()).attr("fill",db.generos[d.i]==="Indie"?orange:purple);
    label(g,l-7,yy+y.bandwidth()/2+4,name.length>18?name.slice(0,16)+"…":name,"end");
    label(g,Math.max(x(0),x(d.v))+6,yy+y.bandwidth()/2+4,(growth&&d.v>0?"+":"")+nfmt(d.v),"start","numeral");
    interact(g,name+" · "+nfmt(d.n)+" jogos"+(growth?"\n"+state.from+": "+nfmt(d.first)+" → "+state.to+": "+nfmt(d.last):""),()=>toggleGenre(d.i));
  });
}
function drawBoxes(){
  const {svg,w,h}=chart("boxes",278),l=39,r=7,bot=h-59,top=14,x=d3.scaleBand().domain(d3.range(6)).range([l,w-r]).padding(.2);
  const y=d3.scaleLinear().domain([0,100]).range([bot,top]);
  groupAt(svg,l,0,"grid").call(d3.axisLeft(y).tickValues([0,25,50,75,100]).tickSize(-(w-l-r)));
  groupAt(svg,l,0,"axis").call(d3.axisLeft(y).tickValues([0,25,50,75,100]).tickFormat(v=>v+"%").tickSize(0).tickPadding(4)).select(".domain").remove();
  const groups=d3.group(rows,g=>g.band);
  label(svg,(l+w-r)/2,h-4,"Preço observado (US$)","middle","axis-title");
  for(let i=0;i<6;i++){
    const s=quant((groups.get(i)||[]).map(g=>g.approval)),cx=x(i)+x.bandwidth()/2,bw=x.bandwidth()*.75;
    label(svg,cx,bot+17,shortPrices[i],"middle","numeral");label(svg,cx,bot+33,"n="+nfmt(s.n),"middle","label").style("font-size",w<450?"9px":"10px");
    if(!s.n)continue;
    const g=svg.append("g");g.append("rect").attr("x",x(i)-2).attr("width",x.bandwidth()+4).attr("y",top).attr("height",bot-top).attr("fill","transparent");
    g.append("path").attr("d",`M${cx},${y(s.min)}V${y(s.max)}M${cx-bw/4},${y(s.min)}h${bw/2}M${cx-bw/4},${y(s.max)}h${bw/2}`).attr("stroke","#89776f").attr("fill","none");
    g.append("rect").attr("x",cx-bw/2).attr("width",bw).attr("y",y(s.q3)).attr("height",Math.max(1,y(s.q1)-y(s.q3))).attr("fill","#eda285").attr("stroke",orange);
    g.append("path").attr("d",`M${cx-bw/2},${y(s.med)}h${bw}`).attr("stroke",ink).attr("stroke-width",2.4);
    label(g,cx,y(s.med)-6,pct(s.med),"middle","numeral").style("font-size",w<450?"10px":"12px").attr("paint-order","stroke").attr("stroke","#f5c3ab").attr("stroke-width",2.5);
    interact(g,prices[i]+" · "+nfmt(s.n)+" jogos\nMediana "+pct(s.med)+" · Média "+pct(s.mean)+"\nQuartis "+pct(s.q1)+" e "+pct(s.q3)+"\nExtremos "+pct(s.min)+" e "+pct(s.max),()=>togglePrice(i));
  }
}
function drawPublish(){
  const {svg,w,h}=chart("publish",265),names=["Indie · 1–19","Indie · 20+","Demais · 1–19","Demais · 20+"],left=Math.min(119,w*.36),right=12;
  const x=d3.scaleLinear().domain([0,100]).range([left,w-right]),groups=d3.group(rows.filter(g=>g.pub!=null),g=>(g.indie?0:2)+(g.pub>=20?1:0));
  groupAt(svg,0,h-36,"axis").call(d3.axisBottom(x).tickValues([0,25,50,75,100]).tickFormat(v=>v+"%").tickSizeOuter(0));
  for(let i=0;i<4;i++){
    const s=quant((groups.get(i)||[]).map(g=>g.approval)),yy=33+i*52;
    label(svg,left-8,yy,names[i],"end");label(svg,left-8,yy+14,"n="+nfmt(s.n),"end","numeral").style("font-size","10px");
    if(!s.n)continue;
    const g=svg.append("g");g.append("line").attr("x1",x(s.q1)).attr("x2",x(s.q3)).attr("y1",yy).attr("y2",yy).attr("stroke",i<2?orange:purple).attr("stroke-width",7);
    g.append("circle").attr("cx",x(s.mean)).attr("cy",yy).attr("r",5).attr("fill",ink).attr("stroke","#fff7e8");
    label(g,x(s.mean),yy-10,pct(s.mean),"middle","numeral");interact(g,names[i]+" títulos no catálogo da editora\nMédia "+pct(s.mean)+" · Mediana "+pct(s.med)+"\nQuartis "+pct(s.q1)+" e "+pct(s.q3)+" · "+nfmt(s.n)+" jogos");
  }
  const unknown=rows.filter(g=>g.pub==null).length;
  el("pub-note").textContent="1–19 e 20+ indicam o tamanho do catálogo da editora na fonte. Jogos sem editora identificada neste recorte: "+nfmt(unknown)+".";
}

