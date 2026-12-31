/* Desenho estático do grafo (SVG, posições fixas, sem aleatório) usado por AgentesTopologia.html. Cor só por var() dos tokens.
   O instante congelado: 31/12/2026, 15:00:03. Estados e anéis (R9 a R14):
   ligado = contorno cheio · pensa = 1 anel · ferr = 2 arcos · escreve = 3 ondas juntas · passou (espera uma ação sua: passagem, proposta, aprovação) = 2 ondas largas · falhou = X no miolo
   espera (na fila) = anel tracejado · marcada = arco que se completa · pausado = contorno tracejado · parado = contorno pontilhado, sem miolo */
var COR={ligado:'--live',pensa:'--accent',ferr:'--accent',escreve:'--accent',passou:'--accent',falhou:'--rec',espera:'--text-muted',marcada:'--text-muted',pausado:'--text-faint',parado:'--text-faint'};
var ATIVO={pensa:1,ferr:1,escreve:1,passou:1,falhou:1};
var RAIO={hub:15,auto:10.5,at:11.5,conv:4.8,tool:5,mais:11};
function pts(a){return a.map(function(p){return p[0].toFixed(1)+','+p[1].toFixed(1);}).join(' ');}
function forma(t,x,y,r,at){
  if(t==='hub'){var a=[];for(var i=0;i<6;i++){var g=Math.PI/6+i*Math.PI/3;a.push([x+r*Math.cos(g),y+r*Math.sin(g)]);}return '<polygon points="'+pts(a)+'" '+at+'/>';}
  if(t==='at'){var d=r*1.12;return '<polygon points="'+pts([[x,y-d],[x+d,y],[x,y+d],[x-d,y]])+'" '+at+'/>';}
  if(t==='tool'){var q=r*.85;return '<rect x="'+(x-q)+'" y="'+(y-q)+'" width="'+2*q+'" height="'+2*q+'" '+at+'/>';}
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+at+'/>';
}
function anel(x,y,r,c,w,o,ex){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="none" style="stroke:'+c+'" stroke-width="'+w+'" stroke-opacity="'+o+'" '+(ex||'')+'/>';}
function arco(x,y,r,g0,g1,c,w,o){var a=g0*Math.PI/180,b=g1*Math.PI/180;return '<path d="M'+(x+r*Math.cos(a)).toFixed(2)+' '+(y+r*Math.sin(a)).toFixed(2)+'A'+r+' '+r+' 0 '+(g1-g0>180?1:0)+' 1 '+(x+r*Math.cos(b)).toFixed(2)+' '+(y+r*Math.sin(b)).toFixed(2)+'" fill="none" style="stroke:'+c+'" stroke-width="'+w+'" stroke-opacity="'+o+'"/>';}
var _gid=0;
/* o nó sem rótulo. o.red: movimento reduzido (anéis parados, sem esmaecer). o.cor: força uma cor (folha sem cor). */
function noSvg(t,est,x,y,o){
  o=o||{};var c='var('+(o.cor||COR[est])+')',r=RAIO[t],s='',on=ATIVO[est],p=t==='conv',k=p?4:6,id='h'+(++_gid);
  if(t==='mais')return forma('conv',x,y,r,'style="fill:var(--bg-sunken);stroke:var(--text-muted)" stroke-width="1.2"')+'<text x="'+x+'" y="'+(y+3.6)+'" text-anchor="middle" font-size="10" font-family="Menlo,ui-monospace,monospace" style="fill:var(--title)">+8</text>';
  if(on){var R=r+(p?12:22);s+='<radialGradient id="'+id+'"><stop offset="'+(r/R*.7).toFixed(2)+'" style="stop-color:'+c+'" stop-opacity=".3"/><stop offset="1" style="stop-color:'+c+'" stop-opacity="0"/></radialGradient><circle cx="'+x+'" cy="'+y+'" r="'+R+'" fill="url(#'+id+')"/>';}
  if(est==='pensa')s+=anel(x,y,r+k,c,1.2,.65);
  if(est==='ferr'&&t!=='tool')s+=arco(x,y,r+k,-50,25,c,2,1)+arco(x,y,r+k,130,205,c,2,1);
  if(est==='escreve'){var d=p?3.2:4.2;[.85,.55,.28].forEach(function(a,i){s+=anel(x,y,r+4+i*d,c,1.1,o.red?.6:a);});}
  if(est==='passou'){var e=p?[6,12]:[8,18];s+=anel(x,y,r+e[0],c,1.6,o.red?.6:.75)+anel(x,y,r+e[1],c,1.6,o.red?.6:.32);}
  if(est==='espera')s+=anel(x,y,r+k,c,1.1,.85,'stroke-dasharray="2.5 3.5"');
  if(est==='marcada')s+=anel(x,y,r+k,c,1,.3)+arco(x,y,r+k,-90,-90+360*(o.q||.62),c,1.8,1);
  s+=forma(t,x,y,r,'style="fill:var(--bg)"');
  s+=forma(t,x,y,r,'fill="none" style="stroke:'+c+'" stroke-width="'+(on?1.7:1.3)+'"'+(est==='pausado'?' stroke-dasharray="4 3"':est==='parado'?' stroke-dasharray="1.5 3"':''));
  if(est==='falhou'){var z=p?1.8:3.4;s+='<path d="M'+(x-z)+' '+(y-z)+'l'+2*z+' '+2*z+'m0 '+(-2*z)+'l'+(-2*z)+' '+2*z+'" fill="none" style="stroke:'+c+'" stroke-width="1.8"/>';}
  else if(est!=='parado')s+=forma(t,x,y,p||t==='tool'?r*.5:r*.42,'style="fill:'+c+'" fill-opacity="'+(est==='pausado'?.45:1)+'"');
  return s;
}
/* marcador das listas do painel: a forma do nó em miniatura, na cor do estado */
function marca(t,est){var c='var('+COR[est]+')',r=t==='conv'?3:t==='hub'?5:4.6,vazio=est==='pausado'||est==='parado';
  return '<svg class="ic" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">'+forma(t==='tool'?'tool':t,6,6,r,vazio?'fill="none" style="stroke:'+c+'" stroke-width="1.2"':'style="fill:'+c+'"')+'</svg>';}
var esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
function rot(n,x,y){
  var on=ATIVO[n.e],c='var('+(on?COR[n.e]:'--text-muted')+')',b='style="paint-order:stroke;stroke:var(--bg);stroke-width:3px;stroke-linejoin:round;fill:',r=RAIO[n.t],lx,ly,an;
  var folga=n.e==='passou'?(n.t==='conv'?12:13):n.e==='escreve'?9:n.e==='ligado'||n.e==='pausado'||n.e==='parado'?4:7;
  if(n.sel)folga+=11;
  if(n.lado){lx=x+(n.lado==='d'?1:-1)*(r+folga+4);an=n.lado==='d'?'start':'end';ly=n.t==='tool'?y+3.5:y-2;}else{lx=x;an='middle';ly=y+r+folga+9;}
  if(n.t==='tool')return '<text class="rt" x="'+lx+'" y="'+ly+'" text-anchor="'+an+'" font-size="10" font-family="Menlo,ui-monospace,monospace" '+b+c+'">'+esc(n.n)+'</text>';
  return '<g class="rt" text-anchor="'+an+'"><text x="'+lx+'" y="'+ly+'" font-size="'+(n.t==='conv'?11:12)+'" font-weight="'+(n.t==='hub'?700:500)+'" '+b+'var(--title)">'+esc(n.n)+'</text><text x="'+lx+'" y="'+(ly+12)+'" font-size="10" font-family="Menlo,ui-monospace,monospace" '+b+c+'">'+esc(n.s)+'</text></g>';
}
var NOS={
  assistente:{t:'hub',n:'Assistente',e:'pensa',s:'pensando'},agendador:{t:'hub',n:'Agendador',e:'ligado',s:'2 rodando · 1 na fila'},voce:{t:'hub',n:'Você',e:'passou',s:'2 esperando você'},
  resumo:{t:'auto',n:'Resumo da semana',e:'ferr',s:'usando Read'},ata:{t:'auto',n:'Ata da reunião',e:'ligado',s:'ligado'},
  funil:{t:'auto',n:'Radar do funil',e:'espera',s:'na fila'},pesquisa:{t:'auto',n:'Pesquisa de concorrentes',e:'pausado',s:'pausado'},proposta:{t:'auto',n:'Rascunho de proposta',e:'escreve',s:'escrevendo'},
  followup:{t:'auto',n:'Follow-up por email',e:'falhou',s:'chamando'},
  triagem:{t:'auto',n:'Triagem do WhatsApp',e:'ligado',s:'ligado'},recados:{t:'at',n:'Recados',e:'passou',s:'passou para você'},suporte:{t:'at',n:'Suporte',e:'escreve',s:'respondendo'},
  bruna:{t:'conv',n:'Bruna',e:'passou',s:'passou para você'},caio:{t:'conv',n:'Caio',e:'marcada',s:'responde em instantes'},dora:{t:'conv',n:'Dora',e:'passou',s:'propôs uma resposta'},
  elias:{t:'conv',n:'Elias',e:'escreve',s:'respondendo'},flora:{t:'conv',n:'Flora',e:'ligado',s:'atendendo'},
  read:{t:'tool',n:'Read',e:'ferr',s:''},
  mais:{t:'mais',n:'+8',e:'ligado',s:''},
  /* quadro 18: os 9 agentes a mais */
  pauta:{t:'auto',n:'Pauta da reunião',e:'ligado',s:'ligado'},decisoes:{t:'auto',n:'Decisões do mês',e:'pausado',s:'pausado'},trimestre:{t:'auto',n:'Resumo do trimestre',e:'parado',s:'parado'},
  reativacao:{t:'auto',n:'Reativação de clientes',e:'ligado',s:'ligado'},previsao:{t:'auto',n:'Previsão do mês',e:'pausado',s:'pausado'},
  tremail:{t:'auto',n:'Triagem de email',e:'falhou',s:'chamando'},news:{t:'auto',n:'Newsletter do mês',e:'espera',s:'na fila'},faturas:{t:'auto',n:'Cobrança de faturas',e:'ligado',s:'ligado'},
  visitas:{t:'at',n:'Visitas',e:'ligado',s:'ligado'}
};
/* quadro 15: as outras nove conversas do Recados que aparecem no grafo */
['Otto','Paula','Rita','Sávio','Tânia','Ugo','Vera','Yara','Zeca'].forEach(function(n,i){NOS['c'+i]={t:'conv',n:n,e:i===4||i===7?'pausado':'ligado',s:i===4||i===7?'pausado até 16:10':'atendendo'};});
var LIG=[['agendador','resumo'],['agendador','ata'],['agendador','triagem'],['agendador','followup'],['agendador','funil'],['agendador','pesquisa'],['resumo','assistente'],['funil','assistente'],['triagem','voce'],['followup','voce'],['recados','voce'],['suporte','voce'],['assistente','voce'],
  ['recados','bruna',1],['recados','caio',1],['recados','dora',1],['suporte','elias',1],['suporte','flora',1],['resumo','read',1],['recados','mais',1],
  ['agendador','pauta'],['agendador','decisoes'],['agendador','reativacao'],['agendador','previsao'],['agendador','tremail'],['agendador','news'],['agendador','faturas'],['visitas','voce']];
for(var _i=0;_i<9;_i++)LIG.push(['recados','c'+_i,1]);
/* pulsos a meio caminho: de, para, posição, tracejada (ligação sem linha fixa, R16) */
var PULSOS=[['resumo','read',.6],['agendador','proposta',.62,1],['recados','voce',.36],['caio','recados',.3]];
/* As posições de cada cena (CENAS) ficam em cenas.js: fixas, arrumadas para rótulo não cair em cima de rótulo, nó ou ligação. */
function grafo(cena,o){
  o=o||{};var C=CENAS[cena],s='',dx=o.dx||0,dy=o.dy||0,P=function(k){return [C.p[k][0]+dx,C.p[k][1]+dy];};
  var ctl=function(a,b){return [(a[0]+b[0])/2-(b[1]-a[1])*.09,(a[1]+b[1])/2+(b[0]-a[0])*.09];};
  C.dom.forEach(function(d){var id='d'+(++_gid);s+='<radialGradient id="'+id+'"><stop offset="0" style="stop-color:var(--accent)" stop-opacity=".13"/><stop offset=".6" style="stop-color:var(--accent)" stop-opacity=".06"/><stop offset="1" style="stop-color:var(--accent)" stop-opacity="0"/></radialGradient><ellipse cx="'+(d[3]+dx)+'" cy="'+(d[4]+dy)+'" rx="'+d[5]+'" ry="'+d[6]+'" fill="url(#'+id+')"/>';});
  LIG.forEach(function(l){if(!C.p[l[0]]||!C.p[l[1]])return;var a=P(l[0]),b=P(l[1]),c=ctl(a,b),sel=o.sel&&(l[0]===o.sel||l[1]===o.sel);
    s+='<path d="M'+a+'Q'+c+' '+b+'" fill="none" style="stroke:var(--text-muted)" stroke-width="1" stroke-opacity="'+(sel?.6:l[2]?.42:.22)+'"/>';});
  PULSOS.forEach(function(u){if(!C.p[u[0]]||!C.p[u[1]])return;var a=P(u[0]),b=P(u[1]);
    /* a curva é a da ligação fixa, no sentido dela; o pulso anda no sentido do fato */
    var inv=LIG.some(function(l){return l[0]===u[1]&&l[1]===u[0];}),c=inv?ctl(b,a):ctl(a,b);
    s+='<path d="M'+a+'Q'+c+' '+b+'" fill="none" style="stroke:var(--accent)" stroke-width="1.4" stroke-opacity=".6"'+(u[3]?' stroke-dasharray="3 4"':'')+'/>';
    for(var i=8;i>=0;i--){var q=u[2]-i*.028;if(q<0)continue;var m=1-q,x=m*m*a[0]+2*m*q*c[0]+q*q*b[0],y=m*m*a[1]+2*m*q*c[1]+q*q*b[1];s+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+(i?1.9:3)+'" style="fill:var(--accent)" fill-opacity="'+(i?(.6*(1-i/9)).toFixed(2):1)+'"/>';}
  });
  C.dom.forEach(function(d){s+='<text class="rt" x="'+(d[1]+dx)+'" y="'+(d[2]+dy)+'" text-anchor="middle" font-size="11" font-weight="500" style="fill:var(--text-muted);paint-order:stroke;stroke:var(--bg);stroke-width:3px">'+d[0]+'</text>';});
  var ks=Object.keys(C.p),ov=o.ov||{};
  ks.forEach(function(k){var n=Object.assign({},NOS[k],ov[k]),p=P(k);s+=noSvg(n.t,n.e,p[0],p[1]);
    if(o.sel===k){var h=RAIO[n.t]+(n.e==='passou'?22:14),v=6;[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(q){s+='<path d="M'+(p[0]+q[0]*h)+' '+(p[1]+q[1]*(h-v))+'v'+q[1]*v+'h'+(-q[0]*v)+'" fill="none" style="stroke:var(--title)" stroke-width="1.6"/>';});}});
  ks.forEach(function(k){var d=C.p[k][2];if((d===0&&o.sel!==k)||NOS[k].t==='mais')return;var n=Object.assign({},NOS[k],ov[k]),p=P(k);n.lado=d||null;n.sel=o.sel===k;s+=rot(n,p[0],p[1]);});
  return '<svg class="gr" role="img" aria-label="Grafo dos agentes. A mesma lista está no painel." width="'+C.w+'" height="'+C.h+'" viewBox="0 0 '+C.w+' '+C.h+'">'+s+'</svg>';
}
