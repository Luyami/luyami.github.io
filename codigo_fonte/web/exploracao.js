function drawCalendar(){
  const years=d3.range(state.from,state.to+1);
  if(!years.includes(calYear))calYear=Math.max(state.from,Math.min(state.to,calYear));
  opts(el("cal-year"),years.map(y=>[y,y]),calYear);
  const valid=rows.filter(g=>g.year===calYear&&g.date.length===10);
  const daily=d3.group(valid,g=>g.date);
  const {svg,w,h}=chart("calendar",181,660);
  const first=new Date(Date.UTC(calYear,0,1)),last=new Date(Date.UTC(calYear+1,0,1)),origin=d3.utcMonday.floor(first);
  const dates=d3.utcDay.range(first,last),xoff=42,cell=Math.min((w-xoff-14)/54,18),yoff=33;
  const xday=d=>xoff+d3.utcMonday.count(origin,d)*cell,yday=d=>yoff+((d.getUTCDay()+6)%7)*cell;
  const format=d3.utcFormat("%Y-%m-%d"),max=d3.max([...daily.values()],v=>v.length)||0;
  const colors=["#e2dccc","#e8c4a9","#e8a17c","#dc7b56","#bd532f","#8c341f"];
  function color(n){return !n?colors[0]:colors[1+Math.min(4,Math.floor((n-1)*5/Math.max(max,1)))]}
  for(let m=0;m<12;m++){const d=new Date(Date.UTC(calYear,m,1));label(svg,xday(d)+1,21,monthNames[m],"start","numeral")}
  ["seg","ter","qua","qui","sex","sáb","dom"].forEach((t,i)=>label(svg,34,yoff+i*cell+cell*.72,t,"end","label").style("font-size","10px"));
  const fmtdate=d=>d.toLocaleDateString("pt-BR",{day:"2-digit",month:"long",year:"numeric",timeZone:"UTC"});
  function describe(d){
    const g=daily.get(format(d))||[],med=d3.median(g,r=>r.reviews);
    return fmtdate(d)+" · "+nfmt(g.length)+" lançamento"+(g.length===1?"":"s")+(g.length?" · "+nfmt(med)+" avaliações por jogo (mediana)":"");
  }
  const cutoff=db.auditoria.fonte.data_fonte;
  svg.selectAll(".day").data(dates).join("rect").attr("class","day").attr("x",xday).attr("y",yday)
    .attr("width",cell-1.5).attr("height",cell-1.5).attr("fill",d=>format(d)>cutoff?"transparent":color((daily.get(format(d))||[]).length))
    .attr("stroke",d=>format(d)===pickedDate?ink:"none").attr("stroke-width",2)
    .on("pointermove",(e,d)=>showTip(e,format(d)>cutoff?"Após a data da edição":describe(d))).on("pointerleave",hideTip)
    .on("click",(e,d)=>{if(format(d)>cutoff)return;pickedDate=format(d);drawCalendar()});
  let text=nfmt(valid.length)+" lançamentos em "+calYear+" · "+nfmt(daily.size)+" dias com estreia.";
  if(pickedDate&&+pickedDate.slice(0,4)===calYear)text=describe(new Date(pickedDate+"T00:00:00Z"));
  el("cal-info").textContent=text;
  const legend=el("cal-scale");legend.replaceChildren(document.createTextNode("0"));
  colors.forEach(c=>{const i=document.createElement("i");i.style.background=c;legend.append(i)});
  legend.append(document.createTextNode(max+" jogos/dia"));
  drawCompetition(daily);
}
function drawCompetition(daily){
  const data=[[],[],[],[]],names=["1 estreia","2–4","5–9","10 ou mais"];
  for(const g of daily.values())data[g.length===1?0:g.length<5?1:g.length<10?2:3].push(...g.map(r=>r.reviews));
  const med=data.map(d=>d3.median(d)), {svg,w,h}=chart("competition",157),left=77,right=70;
  const x=d3.scaleLinear().domain([0,d3.max(med)||1]).range([left,w-right]);
  names.forEach((name,i)=>{const y=22+i*34;label(svg,left-9,y+4,name,"end");
    if(!data[i].length){label(svg,left,y+4,"sem jogos");return}
    const g=svg.append("g");g.append("rect").attr("x",left).attr("width",Math.max(1,x(med[i])-left)).attr("y",y-6).attr("height",12).attr("fill",i%2===0?"#8573ac":"#a18cbe");
    label(g,x(med[i])+6,y+4,nfmt(med[i]),"start","numeral");interact(g,name+" no dia · "+nfmt(data[i].length)+" jogos\nMediana "+nfmt(med[i])+" avaliações");
  });
}
function sampleHash(id){let h=Math.imul(id^(id>>>16),0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);return (h^(h>>>16))>>>0}
function drawParallel(){
  const {svg,w,h}=chart("parallel",308,590),left=49,right=46,top=50,bottom=h-27;
  const xs=d3.scalePoint().domain(order).range([left,w-right]),scales={};
  for(const k of order){
    let [min,max]=axisBase[k] || [1,2];if(min===max){if(dims[k].log){min/=1.1;max*=1.1}else{min-=1;max+=1}}
    scales[k]=(dims[k].log?d3.scaleLog():d3.scaleLinear()).domain([min,max]).range([bottom,top]).clamp(true);
  }
  const complete=rows.filter(g=>g.hours>0);
  // A ordenação por hash do AppID torna a amostra estável sob redesenhos.
  const sample=complete.slice().sort((a,b)=>a.hash-b.hash||a.id-b.id).slice(0,140);
  const selected=rows.find(g=>g.id===selectedGame);
  if(selected&&selected.hours>0&&!sample.includes(selected))sample.push(selected);
  const line=d3.line().x(([k])=>xs(k)).y(([k,v])=>scales[k](v));
  function path(g){return line(order.map(k=>[k,g[k]]))}
  const paths=svg.append("g").selectAll("path").data(sample).join("path").attr("d",path).attr("fill","none")
    .attr("stroke",g=>g.indie?orange:purple).attr("stroke-width",1.4).attr("opacity",selected?.hours>0?.13:.3);
  paths.on("pointerenter",function(e,g){d3.select(this).attr("opacity",1).attr("stroke-width",3);showTip(e,g.name+" · "+pct(g.approval)+" positivas")})
    .on("pointerleave",function(){d3.select(this).attr("opacity",selected?.hours>0?.13:.3).attr("stroke-width",1.4);hideTip()})
    .on("click",(e,g)=>pickGame(g.id));
  if(selected&&selected.hours>0)svg.append("path").attr("d",path(selected)).attr("fill","none").attr("stroke",ink).attr("stroke-width",3).style("pointer-events","none");
  for(const k of order){
    const xx=xs(k),s=scales[k];label(svg,xx,15,dims[k].name,"middle","axis-title");label(svg,xx,31,dims[k].unit,"middle","label");
    let ticks=s.ticks(4);if(dims[k].log){ticks=ticks.filter(n=>{const lg=Math.log10(n);return Math.abs(lg-Math.round(lg))<.00001});if(ticks.length<2)ticks=s.ticks(3).filter((_,i)=>i%2===0)}
    if(k==="year")ticks=ticks.filter(Number.isInteger);
    groupAt(svg,xx,0,"axis").call(d3.axisLeft(s).tickValues(ticks).tickFormat(k==="year"?String:numTick).tickSize(3));
    const br=d3.brushY().extent([[-10,top],[10,bottom]]).on("end",e=>{
      if(!e.sourceEvent)return;
      if(e.selection){const [high,low]=e.selection.map(s.invert);state.ranges[k]=[low,high]}
      else delete state.ranges[k];
      selectedGame=null;render();
    });
    const bg=groupAt(svg,xx,0,"brush").call(br);
    if(state.ranges[k])bg.call(br.move,[s(state.ranges[k][1]),s(state.ranges[k][0])]);
  }
  el("pc-info").textContent=nfmt(sample.length)+" linhas de "+nfmt(complete.length)+" jogos com os cinco atributos. "+nfmt(rows.length-complete.length)+" sem tempo observado.";
}
function networkData(){
  const mix=el("net-mode").value==="genres", tagCount=new Map(), genCount=new Map();
  const add=(m,k)=>m.set(k,(m.get(k)||0)+1);
  for(const r of rows){for(const t of r.tags)add(tagCount,t);for(const g of r.genres)add(genCount,g)}
  const sorted=(m,k)=>[...m].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,k);
  const ts=sorted(tagCount,mix?10:16),gs=mix?sorted(genCount,6):[];
  const nodes=[...gs.map(([i,n])=>({id:"g"+i,name:genreName(db.generos[i]),kind:"Gênero",n})),...ts.map(([i,n])=>({id:"t"+i,name:db.tags[i],kind:"Tag",n}))];
  const tSet=new Set(ts.map(d=>d[0])),gSet=new Set(gs.map(d=>d[0])),pairs=new Map();
  for(const r of rows){
    const tags=r.tags.filter(t=>tSet.has(t));
    if(mix){for(const g of r.genres){if(gSet.has(g))for(const t of tags)add(pairs,"g"+g+"|t"+t)}}
    else {for(let a=0;a<tags.length;a++)for(let b=a+1;b<tags.length;b++)add(pairs,"t"+Math.min(tags[a],tags[b])+"|t"+Math.max(tags[a],tags[b]))}
  }
  const index=new Map(nodes.map(d=>[d.id,d]));
  const candidates=[...pairs].map(([key,n])=>{const [a,b]=key.split("|");return {key,source:a,target:b,n,j:n/(index.get(a).n+index.get(b).n-n)}});
  candidates.sort((a,b)=>b.j-a.j||b.n-a.n||a.key.localeCompare(b.key));
  const keep=new Map();for(const node of nodes){for(const edge of candidates.filter(e=>e.source===node.id||e.target===node.id).slice(0,2))keep.set(edge.key,edge)}
  return {nodes,edges:[...keep.values()],mix};
}
let networkSimulation=null;
function drawNetwork(){
  networkSimulation?.stop();
  networkSimulation=null;
  const {svg,w,h}=chart("network",345),{nodes,edges,mix}=networkData();
  el("net-note").textContent=(mix?"Seis gêneros e dez tags mais frequentes.":"As 16 tags mais frequentes.")+" Área do círculo proporcional ao número de jogos. Cada nó propõe até duas ligações com maior índice de Jaccard (interseção ÷ união). A espessura da ligação representa a contagem de jogos em comum.";
  el("net-detail").replaceChildren();if(!nodes.length){blank(svg,w,h,"Sem rótulos para este recorte.");return}
  if(!nodes.some(n=>n.id===selectedNode))selectedNode=nodes[0].id;
  const radius=d3.scaleSqrt().domain([0,d3.max(nodes,d=>d.n)]).range([0,17]);
  const stroke=d3.scaleSqrt().domain([0,d3.max(edges,e=>e.n)||1]).range([.5,5]);
  const sim=d3.forceSimulation(nodes).randomSource(d3.randomLcg(.33)).force("link",d3.forceLink(edges).id(d=>d.id).distance(e=>Math.max(42,106-e.j*80)))
    .force("charge",d3.forceManyBody().strength(-280)).force("x",d3.forceX(d=>mix?(d.kind==="Gênero"?w*.33:w*.67):w*.5).strength(.1))
    .force("y",d3.forceY(h*.5).strength(.1)).force("collide",d3.forceCollide(d=>Math.max(17,radius(d.n)+12))).stop();
  for(let i=0;i<190;i++)sim.tick();
  const ex=d3.extent(nodes,d=>d.x),ey=d3.extent(nodes,d=>d.y);
  const sx=d3.scaleLinear().domain(ex).range([59,w-59]),sy=d3.scaleLinear().domain(ey).range([27,h-35]);
  nodes.forEach(d=>{d.x=d.homeX=sx(d.x);d.y=d.homeY=sy(d.y);d.vx=d.vy=0});
  // O desenho inicial define o comprimento de repouso de cada mola.
  sim.force("link").distance(e=>Math.hypot(e.target.x-e.source.x,e.target.y-e.source.y))
    .strength(e=>.26+.36*e.j);
  sim.force("charge",null)
    .force("x",d3.forceX(d=>d.homeX).strength(.045))
    .force("y",d3.forceY(d=>d.homeY).strength(.045))
    .velocityDecay(.19).alphaDecay(.033);
  networkSimulation=sim;
  const link=svg.append("g").selectAll("line").data(edges).join("line").attr("stroke","#9a809c").attr("stroke-width",e=>stroke(e.n));
  const sel=svg.selectAll(".node").data(nodes).join("g").attr("class","node").attr("tabindex",0).attr("role","button").attr("aria-label",d=>d.kind+" "+d.name+" · "+nfmt(d.n)+" jogos").style("cursor","grab");
  sel.append("circle").attr("r",d=>radius(d.n)).attr("fill",d=>d.kind==="Gênero"?"#cd6945":"#8974ba").attr("stroke","#f5f0e5").attr("stroke-width",1.5);
  sel.append("text").attr("text-anchor","middle").attr("dy",d=>radius(d.n)+12).style("font-size","11px").attr("paint-order","stroke").attr("stroke","#f3efe5").attr("stroke-width",3).text(d=>d.name);
  function paint(){link.attr("x1",d=>d.source.x).attr("y1",d=>d.source.y).attr("x2",d=>d.target.x).attr("y2",d=>d.target.y);sel.attr("transform",d=>"translate("+d.x+","+d.y+")")}
  const connections=d=>edges.filter(e=>e.source.id===d.id||e.target.id===d.id).sort((a,b)=>b.n-a.n);
  function focus(id){
    selectedNode=id;const d=nodes.find(n=>n.id===id),related=connections(d),neighbors=new Set([d.id,...related.flatMap(e=>[e.source.id,e.target.id])]);
    link.attr("opacity",e=>related.includes(e)?.82:.2).attr("stroke",e=>related.includes(e)?"#775075":"#93869b");
    sel.select("circle").attr("stroke",n=>n.id===id?ink:"#f5f0e5").attr("stroke-width",n=>n.id===id?2.8:1.5);
    sel.attr("opacity",n=>neighbors.has(n.id)?1:.69);
    const aside=el("net-detail");aside.replaceChildren();
    const hd=document.createElement("h4");hd.textContent=d.name;const p=document.createElement("p");p.textContent=d.kind+" em "+nfmt(d.n)+" jogos · "+pct(100*d.n/rows.length)+" do recorte";
    const list=document.createElement("ul");related.forEach(e=>{const other=e.source.id===id?e.target:e.source,li=document.createElement("li"),v=document.createElement("span");v.className="count";v.textContent=nfmt(e.n);li.append(document.createTextNode(other.name),v);list.append(li)});
    const cap=document.createElement("p");cap.textContent=related.length?"Jogos em comum nas ligações exibidas":"Sem ligação neste recorte.";aside.append(hd,p,cap,list);
    if(related.length>6){const extra=document.createElement("details"),summary=document.createElement("summary"),more=document.createElement("ul");summary.textContent="Ver mais "+(related.length-6)+" ligações";while(list.children.length>6)more.append(list.children[6]);extra.append(summary,more);aside.append(extra)}
  }
  sel.on("click",(e,d)=>focus(d.id)).on("keydown",(e,d)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();focus(d.id)}})
      .on("pointermove",(e,d)=>{if(d.fx==null)showTip(e,d.kind+" · "+d.name+"\n"+nfmt(d.n)+" jogos")}).on("pointerleave",hideTip)
      .call(d3.drag().clickDistance(3)
        .on("start",function(e,d){
          hideTip();focus(d.id);d.fx=d.x;d.fy=d.y;
          d3.select(this).style("cursor","grabbing").raise();
        })
        .on("drag",(e,d)=>{
          if(networkSimulation!==sim)return;
          d.fx=d.x=Math.max(48,Math.min(w-48,e.x));d.fy=d.y=Math.max(22,Math.min(h-32,e.y));
          if(!sim.alphaTarget())sim.alpha(.7).alphaTarget(.55).restart();
          paint();
        })
        .on("end",function(e,d){
          d.fx=d.fy=null;d3.select(this).style("cursor","grab");
          if(!e.active&&networkSimulation===sim)sim.alphaTarget(0);
        }));
    sim.on("tick",()=>{
      for(const d of nodes){
        d.x=Math.max(48,Math.min(w-48,d.x));d.y=Math.max(22,Math.min(h-32,d.y));
      }
      paint();
    });
  paint();focus(selectedNode);
}
function render(){
  hideTip();el("matches").replaceChildren();el("search").value="";
  context=games.filter(g=>matches(g,false));rows=context.filter(g=>g.year>=state.from&&g.year<=state.to);
  if(!rows.some(g=>g.id===selectedGame))selectedGame=null;
  el("from").value=state.from;el("to").value=state.to;el("genre").value=state.genre;el("price").value=state.price;
  const vals=rows.length?{i:100*d3.mean(rows,g=>+g.indie),a:d3.median(rows,g=>g.approval),p:d3.median(rows,g=>g.price)}:{};
  el("stat-n").textContent=nfmt(rows.length);el("stat-i").textContent=pct(vals.i);el("stat-a").textContent=pct(vals.a);el("stat-p").textContent=money(vals.p);
  el("stat-years").textContent="· "+(state.from===state.to?state.from:state.from+"–"+state.to);
  el("status").textContent=nfmt(rows.length)+" jogos no período de "+state.from+" a "+state.to;
  const chip=el("active");chip.replaceChildren();Object.entries(state.ranges).forEach(([k,[a,b]])=>{const btn=document.createElement("button");
    const fmt=k==="year"?v=>String(Math.round(v)):k==="reviews"?v=>F.format(v):dims[k].format;
    btn.textContent=dims[k].name+" "+fmt(a)+"–"+fmt(b)+" ×";btn.title="Remover filtro";btn.onclick=()=>{delete state.ranges[k];render()};chip.append(btn)});
  // Escalas estáveis durante a escovação para que a faixa continue visível.
  const base=games.filter(g=>matches(g,true,false)&&g.hours>0);
  for(const k of order){const ext=d3.extent(base,g=>g[k]);axisBase[k]=ext[0]!=null?ext:
      k==="year"?[state.from,state.to]:k==="approval"?[0,100]:[1,10]}
  drawTrend();drawBars();drawBoxes();drawPublish();drawCalendar();drawParallel();detail();drawNetwork();
}
function audit(){
  const f=db.auditoria.fonte;
  el("method-source").textContent="O CSV bruto tem "+nfmt(f.linhas_csv)+" linhas com 40 campos e 39 nomes no cabeçalho. O JSON da mesma edição inclui todos esses AppIDs e mais "+nfmt(f.appids_so_json)+". Usamos os campos nomeados do JSON para recuperar o alinhamento e preservar o catálogo mais amplo.";
  const c=db.auditoria.contagem,parts=[["Registros lidos","lidos"],["Sem identificação","sem_identificacao"],["AppID repetido","appid_repetido"],["Data inválida ou futura","data_invalida_ou_futura"],["Sem gênero","sem_genero"],["Preço ou avaliações inválidos","medida_essencial_invalida"],["Preço igual a zero","gratuito"],["Menos de 50 avaliações","menos_de_50"],["Jogos retidos no CSV","retidos"]];
  parts.forEach(([name,key],i)=>{const row=document.createElement("div"),b=document.createElement("b");row.className="audit-row";b.textContent=(i!==0&&key!=="retidos"&&c[key]?"−":"")+nfmt(c[key]||0);row.append(document.createTextNode(name),b);el("audit-list").append(row)});
}
async function init(){
  const raw=Uint8Array.from(atob(el("dataset").textContent.trim()),c=>c.charCodeAt(0));
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"));
  db=JSON.parse(await new Response(stream).text());const indie=db.generos.indexOf("Indie");
  games=db.titulos.map(([id,name])=>({id,name,genres:[],tags:[],pub:null,hours:null,hash:sampleHash(id)}));
  const campo={data:"date",preco:"price",positivas:"pos",negativas:"neg",minutos:"minutes",portfolio:"pub",faixa:"band"};
  for(const [k,grupos] of Object.entries(db.grupos)){
    for(const [valor,indices] of grupos)for(const i of indices){
      const g=games[i];
      if(k==="genero")g.genres.push(valor);
      else if(k==="tag")g.tags.push(valor);
      else g[campo[k]]=k==="data"?valor:Number(valor);
    }
  }
  for(const g of games){
    g.year=+g.date.slice(0,4);g.reviews=g.pos+g.neg;g.approval=100*g.pos/g.reviews;
    g.hours=g.minutes>0?g.minutes/60:null;g.indie=g.genres.includes(indie);
  }
  delete db.titulos;delete db.grupos;
  [lo,hi]=d3.extent(games,g=>g.year);initial=[Math.max(lo,2015),Math.min(hi,2025)];[state.from,state.to]=initial;contextYears=initial.slice();
  const years=d3.range(lo,hi+1).map(y=>[y,y]);opts(el("from"),years,state.from);opts(el("to"),years,state.to);
  opts(el("genre"),[[-1,"Todos os gêneros"],...db.generos.map((g,i)=>[i,genreName(g)]).sort((a,b)=>a[1].localeCompare(b[1],"pt"))],-1);
  opts(el("price"),[[-1,"Todos os preços"],...prices.map((p,i)=>[i,p])],-1);
  el("from").onchange=e=>yearChange(+e.target.value,Math.max(+e.target.value,state.to));
  el("to").onchange=e=>yearChange(Math.min(state.from,+e.target.value),+e.target.value);
  el("genre").onchange=e=>{state.genre=+e.target.value;render()};el("price").onchange=e=>{state.price=+e.target.value;render()};
  el("reset").onclick=()=>{Object.assign(state,{from:lo,to:hi,genre:-1,price:-1,ranges:{}});contextYears=[lo,hi];selectedGame=null;selectedNode=null;pickedDate=null;calYear=2024;render()};
  el("cal-year").onchange=e=>{calYear=+e.target.value;pickedDate=null;drawCalendar()};
  el("rank-mode").onchange=drawBars;el("net-mode").onchange=()=>{selectedNode=null;drawNetwork()};
  el("reorder").onclick=()=>{order.push(order.shift());drawParallel()};
  el("search").oninput=searchGames;el("search").onkeydown=e=>{if(e.key==="Escape")el("matches").replaceChildren();if(e.key==="Enter"){el("matches").querySelector("button:not(:disabled)")?.click()}};
  document.addEventListener("click",e=>{if(!e.target.closest(".search-wrap"))el("matches").replaceChildren()});
  el("loading").hidden=true;el("analysis").hidden=false;terrain();audit();render();
  let timer;let lastW=innerWidth;addEventListener("resize",()=>{if(innerWidth===lastW)return;lastW=innerWidth;clearTimeout(timer);timer=setTimeout(render,140)});
  addEventListener("scroll",hideTip,{passive:true});document.fonts.ready.then(()=>{if(el("analysis").hidden===false)render()});
}
init().catch(err=>{el("loading").hidden=false;el("loading").textContent="Falha ao abrir os dados. Use uma versão recente do Chrome, Edge, Firefox ou Safari. "+err.message;console.error(err)});

