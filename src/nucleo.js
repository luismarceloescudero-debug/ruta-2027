// Nucleo de cuentas de Ruta 2027: funciones y constantes PURAS (reciben todo por parametros).
// No tocan S, document, window, localStorage ni fetch. Se edita ACA y se corre `node tools/armar.js`,
// que copia este archivo entre los marcadores NUCLEO de index.html (la app sigue siendo un solo archivo).
const FINDES=[
 ["2027-01-01","2027-01-03","Año Nuevo"],["2027-02-06","2027-02-09","Carnaval"],["2027-03-24","2027-03-28","Semana Santa"],
 ["2027-04-02","2027-04-04","Malvinas"],["2027-06-19","2027-06-21","Belgrano y Güemes"],["2027-07-09","2027-07-11","9 de Julio"],
 ["2027-08-14","2027-08-16","San Martín"],["2027-10-09","2027-10-11","Diversidad Cultural"],["2027-11-20","2027-11-22","Soberanía (a confirmar)"]];
const parse=s=>{const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d);};
const nights=(a,b)=>a&&b?Math.round((parse(b)-parse(a))/864e5):0;
const PRM_DEF={nafta:2150,consumoRuta:7,consumoCiudad:10,tanque:50,frontera:90000,usd:1570,clp:1.65,brl:285,uyu:39,comAR:45000,comCL:60000,comOT:70000,aloj0:60000,aloj1:110000,aloj2:190000,micro:85,avionFijo:120000,avionKm:80};
// Parametros de un plan. Un plan viejo con un solo `consumo` lo usa para ruta y ciudad hasta que se carguen los dos; un valor roto no pisa el de partida.
function prmDe(plan){
  const o={...PRM_DEF,...((plan&&plan.prm)||{})},c=plan&&plan.prm?+plan.prm.consumo:NaN;
  if(isFinite(c)&&c>0){if(!(plan.prm.consumoRuta>0))o.consumoRuta=c;if(!(plan.prm.consumoCiudad>0))o.consumoCiudad=c;}
  delete o.consumo;delete o.peaje;
  return o;
}
function hav(a,b){const R=6371,r=x=>x*Math.PI/180,dl=r(b[0]-a[0]),dn=r(b[1]-a[1]);const h=Math.sin(dl/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
const PASOS=[["Cristo Redentor",-32.82,-70.07,1],["Pehuenche",-35.98,-70.39,1],["Pino Hachado",-38.66,-70.89,1],["Mamuil Malal",-39.58,-71.47,1],["Cardenal Samoré",-40.71,-71.94,1],["Agua Negra",-30.19,-69.82,1],["Jama",-23.24,-67.03,0],["Integración Austral",-52.15,-69.51,0]];
function ruta(o,d,cruzaCL){
  if(!cruzaCL)return {km:hav(o,d)*1.25,paso:""};
  let best=null;PASOS.forEach(([n,la,lo,inv])=>{const km=(hav(o,[la,lo])+hav([la,lo],d))*1.25;if(!best||km<best.km)best={km,paso:n,inv};});return best;
}
function aARS(v,cur,r){return cur==="USD"?v*r.usd:cur==="CLP"?v*r.clp:cur==="BRL"?v*r.brl:cur==="UYU"?v*r.uyu:v;}
// Lee el monto de un texto: manda el que lleva marca de moneda ($, USD, ...); sin marca, el mayor que no sea cantidad de noches, personas, horas ni dias.
// «2 noches a $90.000» da 90.000 y «abre 9 a 18, $15.000» da 15.000 (antes tomaba el primer numero).
function leerMonto(s){
  s=String(s==null||typeof s==="object"?"":s);let marcado=null,suelto=null,m;
  const re=/(US\$|USD|u\$s|R\$|CLP|UYU|ARS|BRL|\$)?\s*(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,\d+)?/gi;
  while((m=re.exec(s))){
    const v=+m[2].replace(/[.\s]/g,"");
    if(m[1]){if(marcado===null)marcado=v;continue;}
    const despues=s.slice(m.index+m[0].length,m.index+m[0].length+12);
    if(/^\s*(noches?|personas?|pers\b|d[ií]as?|hs?\b|horas?|a\s+\d|am\b|pm\b|:)/i.test(despues))continue;
    if(suelto===null||v>suelto)suelto=v;
  }
  return marcado!==null?marcado:suelto;
}
const PRECIO_PERSONA=/(por|x|p\/|cada)\s*persona|\/\s*persona|c\/u\b|por\s+pax/i;
function precioNoche(p,r,pers){
  const s=String(p.precio||"");if(!s||p.tipo!=="alojamiento")return null;
  let v=leerMonto(s);if(!v)return null;
  const cur=/USD|US\$|u\$s/i.test(s)?"USD":/CLP/i.test(s)||p.region==="Chile"?"CLP":/R\$|BRL/i.test(s)||p.region==="Brasil"?"BRL":/UYU/i.test(s)?"UYU":"ARS";
  v=aARS(v,cur,r);
  // «$X (2 personas, N noches)»: el monto es de TODA la estadia (N>=2, sin «la/por/x noche», monto antes que las noches); por noche es X/N.
  const nn=s.match(/(\d+)\s*noches/i);
  if(nn&&+nn[1]>=2&&!/(por|la|x|\/|cada)\s*noche\b/i.test(s)){const q=s.search(/\$|USD|US\$|u\$s|CLP|R\$|UYU|\d/i);if(q>=0&&q<nn.index)v/=+nn[1];}
  // «para 4» es lo que cuesta la unidad (cabaña, habitacion) y entran 4: 2 personas pagan una unidad, no la mitad.
  const cap=+((s.match(/para\s*(\d+)/i)||[])[1]||0);
  if(PRECIO_PERSONA.test(s))v*=pers;else v*=Math.max(1,Math.ceil(pers/(cap>0?cap:2)));
  // «fin de semana» no es una tarifa semanal.
  if(/(por|la|x|\/)\s*semana|semanal/i.test(s)&&!/fin\s*(de\s*)?semana|finde/i.test(s))v/=7;
  return v>=8000&&v<=3000000?v:null;
}
// Moneda: del texto de la IA o del plan a la del plan. Solo pasa por pesos (aARS), una vez.
function aMoneda(v,de,a,r){const ars=aARS(+v||0,de||a,r);return a==="USD"?ars/r.usd:a==="CLP"?ars/r.clp:a==="BRL"?ars/r.brl:a==="UYU"?ars/r.uyu:ars;}
const PRM_FECHA="2026-11-12";
// ARS por km de auto (nafta y peajes): ajusteViaje lo usa para el desvio de ruta
const COSTO_KM=r=>r.consumoRuta/100*r.nafta;
// Litros de nafta: ida y vuelta en ruta + 40 km por dia de destino en ciudad (el perfil del auto es editable).
const litrosViaje=(km,n,r)=>(2*km*r.consumoRuta+40*Math.max(0,n-1)*r.consumoCiudad)/100;
const cent=x=>Math.round(x*100);
// ---- Trazabilidad (F4): cada numero dice de donde sale, de que fecha es y que tan firme es ----
const DIA_MS=864e5;
const fechaMs=f=>typeof f==="number"?f:/^\d{4}-\d{2}-\d{2}/.test(String(f||""))?Date.parse(String(f).slice(0,10)+"T12:00:00"):0;
// verde = cotizacion recibida u oficial/web de hoy; amarillo = menos de 30 dias, ajustado por IPC o leido por IA; rojo = supuesto fijo, viejo o sin fecha
function semaforo(origen,fecha,hoy,ajustado){
  const t=fechaMs(fecha),dias=t?(hoy-t)/DIA_MS:Infinity;
  if(origen==="cotizacion")return "verde";
  if(origen==="oficial"||origen==="web")return dias<=1.5?"verde":dias<30?"amarillo":"rojo";
  if(origen==="guardado")return !t?"rojo":ajustado||dias<30?"amarillo":"rojo";
  if(origen==="ia")return t&&dias<30?"amarillo":"rojo";
  if(origen==="manual")return !t?"rojo":dias<=90?"verde":dias<=365?"amarillo":"rojo"; // lo cargo el dueño: firme mientras sea reciente
  return "rojo";
}
// Peajes cargados por el dueño, por destino (clave = nombre normalizado). Solo propiedades propias y con valor positivo.
const peajeDe=(plan,k)=>{const m=plan&&plan.peajes;return m&&typeof m==="object"&&Object.prototype.hasOwnProperty.call(m,k)&&+m[k].valor>0?m[k]:null;};
// ---- Rangos (F5): cada fila tiene una incertidumbre segun que rubro es y de donde sale el dato ----
const INCERT={nafta:{supuesto:.2,oficial:.05,web:.1},peajes:{manual:.1},"cruce de frontera":{supuesto:.2},micro:{supuesto:.25},avion:{supuesto:.35},
  alojamiento:{cotizacion:.05,web:.15,guardado:.25,ia:.25,supuesto:.4},"noches de paso":{supuesto:.4},comida:{supuesto:.25},actividades:{guardado:.2,web:.15,supuesto:.3}};
function incertFila(f){let p=(INCERT[f.rubro]||{})[f.origen];if(p==null)p=.3;if(f.origen==="guardado"&&f.sem==="rojo")p=Math.max(p,.4);return p;}
// Pone minimo y maximo (en pesos) a cada fila y devuelve el rango del total (suma de los extremos: la cuenta mas conservadora).
function rangoDeFilas(filas){let mn=0,pr=0,mx=0;for(const f of filas){const v=f.centavos/100,p=incertFila(f);f.min=v*(1-p);f.max=v*(1+p);mn+=f.min;pr+=v;mx+=f.max;}return {min:mn,prob:pr,max:mx};}
// Conservador: «entra» solo si entra el MAXIMO; «tal vez» si entra el probable; «se pasa» si ni el probable entra.
function veredictoDe(r,tope){if(!r||tope==null||!isFinite(tope))return null;return r.max<=tope?"entra":r.prob<=tope?"tal_vez":"se_pasa";}
const topeDe=(plan,montoARS)=>plan.modo==="aprox"?montoARS*1.15:montoARS;
const peorSem=a=>a.includes("rojo")?"rojo":a.includes("amarillo")?"amarillo":a.length?"verde":"rojo";
// Precio de hoy = precio de entonces x IPC(ultimo mes) / IPC(mes del precio). Sin indice de ese mes no se ajusta (null): nunca se inventa.
function ipcFactor(ref,mes){
  if(!ref||!Array.isArray(ref.ipc)||!ref.ipc.length||!/^\d{4}-\d{2}$/.test(mes||""))return null;
  const ult=ref.ipc[ref.ipc.length-1];
  if(mes>=ult.mes)return 1;
  const x=ref.ipc.find(m=>m.mes===mes);
  return x&&x.indice>0&&ult.indice>0?ult.indice/x.indice:null;
}
// La fecha del precio es la de cuando se cargo o edito el PRECIO (no la de crear el lugar). Un precio viejo sin fecha sigue sin fecha.
function conPrecioFecha(prev,precio,hoy){
  prev=prev||{};const p=String(precio||"").trim(),o={...prev,precio:p};
  if(!p||String(prev.precio||"").trim()!==p)o.precioFecha=p?hoy:undefined;
  if(o.precioFecha===undefined)delete o.precioFecha;
  return o;
}
// Un alojamiento guardado: su precio por noche (todo el grupo), ajustado por inflacion si la referencia tiene el indice de ese mes.
function precioGuardado(p,r,pers,ref){
  const v0=precioNoche(p,r,pers);if(!v0)return null;
  const fp=/^\d{4}-\d{2}-\d{2}$/.test(String(p.precioFecha||""))?p.precioFecha:"";
  const fac=fp?ipcFactor(ref,fp.slice(0,7)):null,aj=fac!=null&&fac!==1;
  return {p,v:aj?v0*fac:v0,orig:v0,aj,fp,ts:fp?fechaMs(fp):(+p.createdAt||0)};
}
// plan = {transporte, pers, noches}; dest = {km|null, pais, cruza, nochesDest, nochesPaso, precioNoche|null (ARS por noche, todo el grupo), acts (ARS), origenAloj, fechaAloj}
function costoViaje(plan,d,r){
  const pers=Math.max(1,+plan.pers||1),rooms=Math.max(1,Math.ceil(pers/2)),n=Math.max(0,+plan.noches||0),D=n+1,tr=plan.transporte;
  const f=[],fila=(grupo,rubro,cant,unidad,precio,origen,fecha)=>{if(cant>0&&precio>0)f.push({grupo,rubro,cant,unidad,precio,origen:origen||"supuesto",fecha:fecha===""?"":(fecha||PRM_FECHA),centavos:cent(cant*precio)});};
  const sinTraslado=typeof d.km!=="number"||!(d.km>=0);let litros=0; // null >= 0 es verdadero en JS: sin km no hay traslado, no un viaje de 0 km
  if(!sinTraslado){
    if(tr==="auto"){litros=litrosViaje(d.km,n,r);fila("traslado","nafta",litros,"litro",r.nafta);}
    else if(tr==="micro")fila("traslado","micro",2*d.km*pers,"km y persona",r.micro);
    else fila("traslado","avion",pers,"persona",r.avionFijo+d.km*r.avionKm);
  }
  // Peajes: solo el valor que cargo el dueño para este destino (ida y vuelta). Sin dato no hay fila: nunca un 0 inventado.
  const pj=d.peajes&&+d.peajes.valor>0?d.peajes:null;
  if(pj)fila("traslado","peajes",1,"ida y vuelta",+pj.valor,"manual",pj.fecha||"");
  if(d.cruza)fila("frontera","cruce de frontera",1,"viaje",r.frontera);
  fila("alojamiento","alojamiento",Math.max(0,+d.nochesDest||0),"noche (todo el grupo)",d.precioNoche,d.origenAloj,d.fechaAloj);
  fila("alojamiento","noches de paso",2*(+d.nochesPaso||0)*rooms,"noche (habitación)",r.aloj0);
  fila("comida","comida",pers*D,"persona y día",d.pais==="Argentina"?r.comAR:d.pais==="Chile"?r.comCL:r.comOT);
  fila("actividades","actividades",1,"grupo",d.acts,"guardado",d.fechaActs);
  const por={};f.forEach(x=>{por[x.grupo]=(por[x.grupo]||0)+x.centavos;});
  Object.keys(por).forEach(k=>{por[k]/=100;});
  const centavos=f.reduce((a,x)=>a+x.centavos,0);
  const autonomiaKm=r.tanque>0&&r.consumoRuta>0?r.tanque/r.consumoRuta*100:0;
  return {filas:f,centavos,total:centavos/100,por,sinTraslado,litros,tanques:r.tanque>0?litros/r.tanque:0,autonomiaKm,sinPeajes:!pj&&tr==="auto"};
}
const PASOS_URL="https://www.argentina.gob.ar/jefatura/comision-nacional-de-fronteras/alertas-de-pasos-internacionales";
function pasosEnRuta(pts){
  const out=new Set();
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];const km=hav(a,b),n=Math.max(1,Math.ceil(km/10));
    for(let j=0;j<=n;j++){const q=[a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n];PASOS.forEach(([nm,la,lo])=>{if(hav(q,[la,lo])<35)out.add(nm);});}}
  return [...out];
}
function mesesDe(desde,hasta){const m=new Set();if(!desde)return m;const e=parse(hasta||desde);for(let d=parse(desde);d<=e;d.setDate(d.getDate()+1))m.add(d.getMonth()+1);return m;}
function alertas(o){
  // o: {lat,lng,pais,nombre,desde,hasta,pasos:[],horasIda}
  const A=[],M=mesesDe(o.desde,o.hasta),en=(...ms)=>ms.some(m=>M.has(m));
  const la=+o.lat,lo=+o.lng,ok=isFinite(la)&&isFinite(lo),pa=o.pais||"Argentina",nm=o.nombre||"el destino";
  (o.pasos||[]).forEach(ps=>{
    if(en(6,7,8,9))A.push(["alto",`Paso ${ps}: en invierno cierra seguido por nieve o viento blanco`,"Puede quedar cerrado varios días. Llevá cadenas y un plan B sin cruzar.",PASOS_URL,"Ver estado oficial de los pasos"]);
    else if(en(5,10))A.push(["medio",`Paso ${ps}: puede haber nevadas tempranas o tardías`,"Revisá el estado el día antes de salir.",PASOS_URL,"Ver estado oficial de los pasos"]);
    else A.push(["info",`Cruce por el paso ${ps}`,"Llevá documentos, seguro internacional y papeles del auto. En fines de semana largos hay demoras en aduana.",PASOS_URL,"Ver estado oficial de los pasos"]);
  });
  if(ok&&pa==="Argentina"){
    if(lo<-69.2&&la>-37.5&&la<-22&&en(5,6,7,8,9,10))A.push(["alto",`Alta montaña cerca de ${nm}`,"Nevadas y hielo en ruta; pueden pedir cadenas. Manejá de día.",""]);
    if(la<-37.5&&en(6,7,8,9))A.push(["alto","Invierno patagónico","Nieve y hielo en rutas, días cortos. Cadenas y neumáticos en buen estado.",""]);
    if(la<-37.5&&en(9,10,11,12))A.push(["medio","Viento fuerte en la Patagonia","Ráfagas en ruta abierta, sobre todo de tarde.",""]);
    if(la>-28.5&&lo>-67.5&&lo<-64&&en(1,2,3))A.push(["alto","Temporada de lluvias en el Noroeste","Crecidas y aludes cortan rutas (Quebrada, Valles). Mirá Vialidad antes de salir.",""]);
    if(la>-36&&la<-22&&lo>-69.2&&en(12,1,2))A.push(["medio","Calor fuerte","35 a 40 °C en las horas centrales. Manejá temprano y llevá agua.",""]);
    if(lo>-60&&la<-36&&la>-41&&en(1,2))A.push(["medio","Temporada alta en la costa","Precios altos y poca disponibilidad: reservá con tiempo.",""]);
  }
  if(ok&&pa==="Chile"&&la<-38&&en(4,5,6,7,8,9))A.push(["medio","Lluvias en el sur de Chile","Es la temporada más lluviosa: planes bajo techo de respaldo.",""]);
  if(ok&&pa==="Brasil"){if(la>-16&&en(4,5,6,7))A.push(["medio","Temporada de lluvias en el Nordeste","Más días nublados; precios más bajos.",""]);if(la<-16&&en(12,1,2,3))A.push(["medio","Verano en Brasil","Calor húmedo y tormentas de tarde; temporada alta.",""]);}
  const finde=FINDES.find(([a,b])=>o.desde&&a<=(o.hasta||o.desde)&&b>=o.desde);
  if(finde)A.push(["medio",`Fin de semana largo de ${finde[2]}`,"Los precios suben y lo mejor se agota. Reservá cuanto antes.",""]);
  else if(en(1))A.push(["info","Enero, temporada alta de verano","Patagonia, sierras y costa con precios altos.",""]);
  else if(en(7))A.push(["info","Julio, vacaciones de invierno","Las fechas cambian por provincia; si coinciden, suben los precios.",""]);
  if(+o.horasIda>8)A.push(["medio",`${(+o.horasIda).toLocaleString("es-AR",{maximumFractionDigits:1})} h al volante a la ida`,"Parar cada 2 horas y no manejar de noche en ruta de montaña.",""]);
  if(o.desde){const dias=Math.round((parse(o.desde)-new Date())/864e5);if(dias>=0&&dias<=10)A.push(["info","Tu viaje es en pocos días","Mirá el pronóstico extendido antes de salir.",`https://www.google.com/search?q=${enc("pronóstico extendido "+(o.q||nm))}`,"Ver pronóstico"]);}
  const ord={alto:0,medio:1,info:2};return A.sort((a,b)=>ord[a[0]]-ord[b[0]]);
}
function alertasRuta(o,desde,hasta){
  const r=o.ruta||{},ida=(r.ida||[]).filter(okPt),vu=(r.vuelta||[]).filter(okPt);if(!ida.length)return [];
  const base=[...ida,...vu].find(x=>x.tipo==="base")||ida[ida.length-1];
  const pts=[...ida,...vu].map(x=>[+x.lat,+x.lng]);
  const pasos=pasosEnRuta(pts);
  const enChile=/chile/i.test((o.destino||"")+" "+base.lugar);
  const pais=enChile?"Chile":/brasil|brazil/i.test((o.destino||"")+" "+base.lugar)?"Brasil":"Argentina";
  const hi=ida.slice(1).reduce((s,x)=>s+(+x.horas||0),0);
  const origCL=/chile/i.test(ida[0].lugar);
  if(!pasos.length&&pais==="Chile"&&!origCL){const rt=ruta([+ida[0].lat,+ida[0].lng],[+base.lat,+base.lng],true);if(rt&&rt.paso)pasos.push(rt.paso);}
  return alertas({lat:base.lat,lng:base.lng,pais,nombre:base.lugar.split(",")[0],q:lugarQ(base.lugar),desde,hasta,pasos,horasIda:hi});
}
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
const totFilas=(cs,def)=>Array.isArray(cs)&&cs.length?cs.reduce((a,c)=>a+Math.sign(+c.monto||0)*Math.round(Math.abs(+c.monto||0)),0):def;
const okPt=x=>x&&x.lugar&&isFinite(+x.lat)&&isFinite(+x.lng)&&Math.abs(+x.lat)<=90&&Math.abs(+x.lng)<=180&&!(+x.lat===0&&+x.lng===0);
const enc=s=>encodeURIComponent(s||"");
// Localidad completa (con provincia) + país: sin eso, los buscadores eligen una ciudad homónima (Santa Rosa → California)
const PAIS_RE=/\b(argentina|chile|uruguay|paraguay|bolivia|brasil|brazil|peru)\b/;
const lugarQ=t=>{const s=String(t||"").split(",").map(x=>x.trim()).filter(Boolean).join(", ");return !s||PAIS_RE.test(norm(s))?s:s+", Argentina";};
function viaChile(o,d){
  if(!(d[0]<-36&&o[0]>d[0]+1.5))return null;
  let sal=null,ent=null;
  PASOS.forEach(p=>{
    if(!sal||hav(o,[p[1],p[2]])<hav(o,[sal[1],sal[2]]))sal=p;
    if(!ent||hav([p[1],p[2]],d)<hav([ent[1],ent[2]],d))ent=p;
  });
  if(!sal||!ent||sal[0]===ent[0]||ent[1]>sal[1]-1)return null;
  return {sal,ent};
}
function pasosChile(o,d){
  if(!viaChile(o,d))return {sal:[],ent:[]};
  const A=PASOS.filter(p=>p[3]===1),ll=p=>[p[1],p[2]];
  const sal=A.filter(p=>p[1]>d[0]+0.5&&p[1]<=o[0]+1).sort((a,b)=>hav(o,ll(a))-hav(o,ll(b))).slice(0,3).map(p=>p[0]);
  const ent=A.filter(p=>p[1]<o[0]-0.5&&hav(ll(p),d)<hav(o,d)).sort((a,b)=>hav(ll(a),d)-hav(ll(b),d)).slice(0,3).map(p=>p[0]);
  return {sal,ent};
}
function varianteChile(o,d,sal,ent){
  const s=PASOS.find(p=>p[0]===sal),e=PASOS.find(p=>p[0]===ent);
  if(!s||!e||sal===ent||e[1]>s[1]-0.3)return null;
  return {id:"chile",nombre:"Por Chile",coords:[o,[s[1],s[2]],[e[1],e[2]],d],sal,ent,key:"chile|"+sal+"|"+ent};
}
function variantesRuta(pts){
  const o=pts[0],d=pts[pts.length-1],out=[{id:"principal",nombre:"Ruta principal",coords:pts}];
  if(pts.length>2)out.push({id:"directa",nombre:"Directa",coords:[o,d]});
  const vc=viaChile(o,d);
  if(vc)out.push({id:"chile",nombre:"Por Chile",coords:[o,[vc.sal[1],vc.sal[2]],[vc.ent[1],vc.ent[2]],d],sal:vc.sal[0],ent:vc.ent[0],key:"chile|"+vc.sal[0]+"|"+vc.ent[0]});
  return out;
}
const kmTramo=(a,b)=>hav([+a.lat,+a.lng],[+b.lat,+b.lng])*1.25;
function puntoEnFrac(geom,frac){
  if(!Array.isArray(geom)||!geom.length)return null;
  let tot=0;for(let i=1;i<geom.length;i++)tot+=hav(geom[i-1],geom[i]);
  const f=Math.min(1,Math.max(0,+frac||0));
  if(!tot||f<=0)return [geom[0][0],geom[0][1]];
  if(f>=1)return [geom[geom.length-1][0],geom[geom.length-1][1]];
  let t=f*tot;
  for(let i=1;i<geom.length;i++){const d=hav(geom[i-1],geom[i]);if(t<=d&&d>0){const u=t/d;return [geom[i-1][0]+(geom[i][0]-geom[i-1][0])*u,geom[i-1][1]+(geom[i][1]-geom[i-1][1])*u];}t-=d;}
  return [geom[geom.length-1][0],geom[geom.length-1][1]];
}
const nochesEnRuta=(horas,hmax)=>{const n=horas>hmax&&hmax>0?Math.ceil(horas/hmax)-1:0;return Array.from({length:n},(_,k)=>(k+1)/(n+1));};
const nochesLinea=t=>{const m=/(\d+)\s*noches/i.exec(t||"")||/noches? de paso\s*\((\d+)\)/i.exec(t||"")||/\bx\s*(\d+)\b/i.exec(t||"");return Math.max(1,+(m&&m[1])||1);};
const esPasoAl=a=>/paso/i.test(a.rol||"")||/noche[s]? de paso/i.test(a.nombre||"");
const idxBase=al=>{let i=al.findIndex(a=>/base/i.test(a.rol||""));if(i<0)i=al.findIndex(a=>!esPasoAl(a));return i<0?0:i;};
// Horas de un tramo: las de la IA si son creíbles (15 a 130 km/h de promedio); si no, a 75 km/h
// Km de un tramo: los de la IA si son creíbles (entre la línea recta y 3 veces ella); si no, línea recta ×1,25
const kmCreible=(a,b,k)=>{const e=kmTramo(a,b),rc=e/1.25;return +k>0&&+k>=rc*0.95&&+k<=rc*3+5?+k:e;};
const hTramo=(km,h)=>+h>0&&km/+h<=130&&km/+h>=15?+h:km/75;
function ajusteViaje(o,vIda,vVuelta,P,r,real){
  const rt=o.ruta||{},ida=(rt.ida||[]).filter(okPt),vue=(rt.vuelta||[]).filter(okPt);
  if(ida.length<2||(!vIda||vIda.id==="principal")&&(!vVuelta||vVuelta.id==="principal"))return null;
  const auto=P.transporte==="auto",hmax=auto?Math.min(12,Math.max(4,+P.horas||7)):12,rooms=Math.max(1,Math.ceil((+P.personas||1)/2)),cv=x=>o.moneda==="USD"?x/r.usd:x;
  const pr=real&&real.principal;
  const sentido=(v,base,inv,ref)=>{
    const id=(v&&v.id)||"principal",A=base[0],B=base[base.length-1],c=(v&&v.coords)||[];
    if(id==="principal"){
      // El sentido que sigue por la ruta principal conserva lo de la IA (sus paradas, sus ciudades de noche y sus km/horas)
      // Tramo sin km o sin horas de la IA: se completa como en las otras rutas (línea recta ×1,25 y 75 km/h), tramo por tramo
      const seg=(arr)=>arr.slice(1).map((p,i)=>{const km=kmCreible(arr[i],p,p.km);const h=hTramo(km,p.horas);return {km,horas:h,kmIA:+p.km>0&&km===+p.km,hIA:+p.horas>0&&h===+p.horas};});
      const segs=inv&&base!==vue?seg(ida).reverse():seg(base);
      const paradas=base.map((p,i)=>{const q={lugar:p.lugar,lat:+p.lat,lng:+p.lng,tipo:i===0?"salida":i===base.length-1?(inv?"llegada":"base"):(p.tipo||"paso")};if(i){if(segs[i-1].kmIA)q.km=segs[i-1].km;if(segs[i-1].hIA)q.horas=segs[i-1].horas;}return q;});
      const km=segs.reduce((x,y)=>x+y.km,0),horas=segs.reduce((x,y)=>x+y.horas,0);
      return {id,paradas,km:Math.round(km),horas:Math.round(horas*10)/10,noches:paradas.filter(q=>q.tipo==="paso").length,dKm:0,kmBase:Math.round(km),horasBase:Math.round(horas*10)/10,real:true};
    }
    const p1=inv?[c[2],v&&v.ent]:[c[1],v&&v.sal],p2=inv?[c[1],v&&v.sal]:[c[2],v&&v.ent];
    const pts=id==="chile"&&c.length>=4?[{...A,tipo:"salida"},{lugar:"Paso "+p1[1],lat:p1[0][0],lng:p1[0][1],tipo:"frontera"},{lugar:"Paso "+p2[1],lat:p2[0][0],lng:p2[0][1],tipo:"frontera"},{...B,tipo:inv?"llegada":"base"}]:[{...A,tipo:"salida"},{...B,tipo:inv?"llegada":"base"}];
    // km y horas de la IA para la principal + (variante − principal) medido igual para ambas (OSRM si hay, si no línea recta x1,25 a 75 km/h)
    let kmB=0,hB=0,eB=0;ref.forEach((p,i)=>{if(!i)return;const e=kmTramo(ref[i-1],p),k=kmCreible(ref[i-1],p,p.km);eB+=e;kmB+=k;hB+=hTramo(k,p.horas);});
    const m=id!=="principal"&&pr&&(real[v&&v.key]||real[id])||null;
    const legsOk=m&&m.legs&&m.legs.length===pts.length-1;
    const tr=legsOk?(inv?m.legs.slice().reverse():m.legs).map(l=>l.km):pts.slice(1).map((p,i)=>kmTramo(pts[i],p));
    const eV=tr.reduce((x,y)=>x+y,0);
    const dK=id==="principal"?0:m?m.km-pr.km:eV-eB,dH=id==="principal"?0:m?m.h-pr.h:(eV-eB)/75;
    // Nunca menos que la línea recta por sus propios puntos ni más rápido que 130 km/h de promedio
    const km=Math.max(1,eV/1.25,kmB+dK),horas=Math.max(0.1,km/130,hB+dH);
    const mg=id==="principal"?pr:m;
    let geom=mg&&mg.geom&&mg.geom.length>1?mg.geom:c.length>1?c:[[+ida[0].lat,+ida[0].lng],[+ida[ida.length-1].lat,+ida[ida.length-1].lng]];
    if(inv)geom=geom.slice().reverse();
    // posición (0..1) de cada parada y de cada noche sobre el recorrido
    let acc=0;const fr=pts.map((p,i)=>{if(i)acc+=tr[i-1];return eV?acc/eV:i/(pts.length-1);});
    // Una noche no puede caer encima de un paso de frontera: se corre 40 km hacia el lado en que estaba
    const gap=Math.min(0.2,40/km),frs=pts.map((p,i)=>p.tipo==="frontera"?fr[i]:null).filter(x=>x!==null);
    const noches=nochesEnRuta(horas,hmax).map(f=>{frs.forEach(b=>{if(Math.abs(f-b)<gap)f=f<b?b-gap:b+gap;});return Math.min(0.98,Math.max(0.02,f));}),it=pts.map((p,i)=>({...p,frac:fr[i]}));
    noches.forEach(f=>{const q=puntoEnFrac(geom,f)||[+A.lat,+A.lng];it.push({lugar:"Noche de paso",lat:q[0],lng:q[1],tipo:"paso",frac:f});});
    it.sort((a,b)=>a.frac-b.frac);
    const paradas=it.map((p,i)=>{const s={lugar:p.lugar,lat:+p.lat,lng:+p.lng,tipo:p.tipo};if(p.tipo==="paso"){s.frac=Math.round(p.frac*1000)/1000;s.kmAcum=Math.round(km*p.frac);}if(i){const d=p.frac-it[i-1].frac;s.km=Math.round(km*d);s.horas=Math.round(horas*d*10)/10;if(s.km>0&&!(s.horas>0))s.horas=0.1;}return s;});
    return {id,paradas,km:Math.round(km),horas:Math.round(horas*10)/10,noches:noches.length,dKm:km-kmB,kmBase:Math.round(kmB),horasBase:Math.round(hB*10)/10,real:id==="principal"||!!m};
  };
  const sI=sentido(vIda,ida,false,ida),sV=sentido(vVuelta,vue.length>=2?vue:ida.slice().reverse(),true,vue.length>=2?vue:ida);
  const iaCh=ida.concat(vue).some(p=>/chile/i.test(p.lugar||""));
  const esPaso=c=>/noche[s]? de paso/i.test(c.concepto||""),iaPaso=(o.costos||[]).filter(esPaso).reduce((x,c)=>x+(+c.monto||0),0);
  const nLin=(o.costos||[]).filter(esPaso).reduce((x,c)=>x+nochesLinea(c.concepto),0);
  const nPasoIA=(o.alojamientos||[]).filter(esPasoAl).reduce((x,a)=>x+(+a.noches||0),0);
  const pPaso=iaPaso&&nLin?iaPaso/Math.max(nLin,nPasoIA):cv(r.aloj0*rooms);
  const costos=(o.costos||[]).filter(c=>!esPaso(c)).map(c=>({concepto:c.concepto,monto:+c.monto||0}));
  [["ida",sI],["vuelta",sV]].forEach(([n,s])=>s.paradas.filter(p=>p.tipo==="paso").forEach(p=>costos.push({concepto:`Noche de paso (${n}) en ${p.lugar}`,monto:pPaso,ajuste:true})));
  const dKm=Math.round(sI.dKm+sV.dKm);
  if(auto&&dKm)costos.push({concepto:`Combustible (${dKm>0?"+":"−"}${Math.abs(dKm)} km)`,monto:cv(dKm*COSTO_KM(r)),ajuste:true});
  if(!iaCh&&(sI.id==="chile"||sV.id==="chile"))costos.push({concepto:"Cruce de frontera (seguro y trámites)",monto:cv(r.frontera),ajuste:true});
  // Fechas fijas: cada noche de paso de más se resta a las de la base (y cada una de menos se suma)
  const al=o.alojamientos||[],ab=al[idxBase(al)],filasPaso=al.filter(esPasoAl),nIA=filasPaso.length?filasPaso.reduce((x,a)=>x+(+a.noches||0),0):ida.filter(p=>p.tipo==="paso").length+(vue.length>=2?vue:ida).filter(p=>p.tipo==="paso").length;
  let nochesBase=null,noEntra=false;
  if(ab&&+ab.noches>0){
    const N=+ab.noches,M=N-(sI.noches+sV.noches-nIA),lin=(o.costos||[]).find(c=>/aloj/i.test(c.concepto||"")&&!/noche[s]? de paso/i.test(c.concepto||""));
    const pn=+ab.precio_noche||(lin?(+lin.monto||0)/N:0)||cv(r.aloj0*rooms);
    nochesBase={antes:N,ahora:M};noEntra=M<1;
    if(M!==N)costos.push({concepto:`Noches en ${ab.localidad||ab.nombre||"la base"}: ${N} → ${Math.max(M,0)} ${M<N?"(se usan en el camino)":"(el camino es más corto)"}`,monto:(Math.max(M,0)-N)*pn,ajuste:true});
  }
  const fin=s=>({paradas:s.paradas,km:s.km,horas:s.horas,noches:s.noches,kmBase:s.kmBase,horasBase:s.horasBase});
  return {ida:fin(sI),vuelta:fin(sV),costos,total:costos.reduce((s,c)=>s+c.monto,0),real:sI.real&&sV.real,nochesBase,noEntra,hmax,pPaso};
}
// Detalle de servicios de la IA: solo objetos y tipos esperados
function sanearDetalle(d){if(!d||typeof d!=="object"||Array.isArray(d))return null;const T=v=>typeof v==="string"?v:"",A=v=>(Array.isArray(v)?v:typeof v==="string"&&v.trim()?[v]:[]).filter(x=>typeof x==="string"&&x.trim());
  return {puntos:(Array.isArray(d.puntos)?d.puntos:[]).filter(x=>x&&typeof x==="object"&&!Array.isArray(x)),servicios:(Array.isArray(d.servicios)?d.servicios:[]).filter(x=>x&&typeof x==="object"&&!Array.isArray(x)).map(x=>({tramo:T(x.tramo),horas:Number.isFinite(+x.horas)?+x.horas:0,combustible:A(x.combustible),paradores:A(x.paradores),gomerias:A(x.gomerias),aviso:T(x.aviso)})),consejos:T(d.consejos)};}
// ---- F9a: consultas de disponibilidad y cotizaciones (spec cuentas-reales, seccion 8). Nada se envia solo: aca solo se arma el mensaje y se decide si corresponde. ----
const CONSULTA_TOPE_DIA=10,CONSULTA_RECORDATORIO_DIAS=5,CONSULTA_SIN_RESPUESTA_DIAS=7;
const MESES_TXT=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const isoOk=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||""))&&!isNaN(Date.parse(s));
// "del 1 al 15 de enero de 2027"; si cruza de mes o de año, lleva las dos fechas completas.
function rangoFechasTxt(d,h){
  if(!isoOk(d)||!isoOk(h))return "";
  const [a,m,x]=d.split("-").map(Number),[a2,m2,x2]=h.split("-").map(Number);
  if(a===a2&&m===m2)return `del ${x} al ${x2} de ${MESES_TXT[m-1]} de ${a}`;
  return `del ${x} de ${MESES_TXT[m-1]} de ${a} al ${x2} de ${MESES_TXT[m2-1]} de ${a2}`;
}
const limpiaLinea=s=>String(s==null?"":s).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g," ").replace(/\s{2,}/g," ").trim();
const MAIL_RE=/^[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
// Arma el asunto, el texto fijo y los enlaces mailto:/wa.me desde el contacto GUARDADO del lugar (nunca se deduce uno). null si faltan fechas o personas.
function armarConsulta(lugar,plan,firma){
  const rango=rangoFechasTxt(plan&&plan.desde,plan&&plan.hasta),pers=Math.floor(+(plan&&(plan.personas||plan.pers)));
  if(!rango||!(pers>=1))return null;
  const [a,m,x]=plan.desde.split("-"),[,m2,x2]=plan.hasta.split("-");
  const corto=m===m2?`${+x}–${+x2}/${m}/${a}`:`${x}/${m}–${x2}/${m2}/${a}`;
  const asunto=`Consulta disponibilidad ${corto}, ${pers} ${pers===1?"persona":"personas"}`;
  const nombre=limpiaLinea(lugar&&lugar.nombre).slice(0,80),pila=limpiaLinea(firma).split(" ")[0]||"";
  const texto=`Hola, ¿cómo están? Quería consultar disponibilidad en ${nombre||"su alojamiento"} ${rango} (o parte de esas fechas) para ${pers} ${pers===1?"persona":"personas"}. ¿Me podrían pasar la tarifa por noche, si incluye desayuno, el anticipo que piden y la política de cancelación? Muchas gracias.${pila?"\n"+pila:""}`;
  const c=(lugar&&lugar.contacto)||{},mailOk=MAIL_RE.test(String(c.mail||"").trim()),tel=String(c.wa||"").replace(/[\s().-]/g,"").replace(/^\+/,""),waOk=/^\d{8,15}$/.test(tel);
  return {asunto,texto,
    mail:mailOk?`mailto:${encodeURI(String(c.mail).trim())}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`:"",
    wa:waOk?`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`:""};
}
const contactoValido=(mail,wa)=>{const c={},m=String(mail||"").trim(),t=String(wa||"").replace(/[\s().-]/g,"").replace(/^\+/,"");if(MAIL_RE.test(m))c.mail=m;if(/^\d{8,15}$/.test(t))c.wa=t;return c;};
// Anota una consulta tocada: UNA entrada por lugar y dia (mail, Gmail y WhatsApp del mismo lugar son una); si el lugar ya tenia una previa, la nueva es "recordatorio" (con eso puedeConsultar la bloquea para siempre).
function anotarConsulta(cs,lugar,canal,hoy){
  const l=Array.isArray(cs)?cs:[];
  if(!lugar||!lugar.id||l.some(e=>e&&e.lugar===lugar.id&&e.fecha===hoy))return l;
  return [...l,{lugar:lugar.id,fecha:hoy,canal,estado:consultasDe(l,lugar).length?"recordatorio":"enviada"}];
}
const diasEntre=(d,h)=>(Date.parse(h)-Date.parse(d))/DIA_MS;
const consultasDe=(cs,lugar)=>(Array.isArray(cs)?cs:[]).filter(e=>e&&typeof e==="object"&&lugar&&e.lugar===lugar.id);
// Decide si corresponde mandar: tope por dia, una consulta por negocio y un solo recordatorio a los 5 dias.
function puedeConsultar(cs,lugar,canal,hoy){
  const c=(lugar&&lugar.contacto)||{},tiene=canal==="wa"?/^\d{8,15}$/.test(String(c.wa||"").replace(/[\s().-]/g,"").replace(/^\+/,"")):MAIL_RE.test(String(c.mail||"").trim());
  if(!tiene)return {ok:false,motivo:"sin_contacto"};
  const lista=Array.isArray(cs)?cs:[];
  if(lista.filter(e=>e&&e.fecha===hoy).length>=CONSULTA_TOPE_DIA)return {ok:false,motivo:"tope_diario"};
  const previas=consultasDe(lista,lugar);
  if(!previas.length)return {ok:true,motivo:""};
  if(previas.some(e=>e.estado==="respondida"||e.estado==="recordatorio"))return {ok:false,motivo:"ya_consultado"};
  const ult=previas.map(e=>String(e.fecha||"")).filter(isoOk).sort().pop();
  return ult&&diasEntre(ult,hoy)>=CONSULTA_RECORDATORIO_DIAS?{ok:true,motivo:""}:{ok:false,motivo:"ya_consultado"};
}
// Pasaron 7 dias de la consulta y no hay respuesta anotada: ahi entran los respaldos de la spec (tarifa publicada con enlace y fecha, etc.).
function sinRespuesta(cs,lugar,hoy){
  const previas=consultasDe(cs,lugar);
  if(!previas.length||previas.some(e=>e.estado==="respondida"))return false;
  const prim=previas.map(e=>String(e.fecha||"")).filter(isoOk).sort()[0];
  return !!prim&&isoOk(hoy)&&diasEntre(prim,hoy)>=CONSULTA_SIN_RESPUESTA_DIAS;
}
// Lo que el dueño anota de la respuesta del negocio (por noche, todo el grupo). null si falta algo o no tiene sentido.
function cotizacionValida(c){
  if(!c||typeof c!=="object"||Array.isArray(c))return null;
  const v=+c.v;
  if(!(v>0)||!isFinite(v)||!["ARS","USD","CLP","BRL","UYU"].includes(c.cur)||!isoOk(c.fecha))return null;
  const desde=isoOk(c.desde)?c.desde:"",hasta=isoOk(c.hasta)?c.hasta:"";
  if(desde&&hasta&&desde>hasta)return null;
  return {tipo:"cotizacion",v,cur:c.cur,desde,hasta,fecha:c.fecha,canal:String(c.canal||"").slice(0,20)};
}
// Un alojamiento con cotizacion que cubre las fechas del viaje: pesos por noche del grupo, tal cual lo dijo el negocio. Manda sobre el precio publicado y el guardado.
function precioCotizado(p,r,pers,fechas){
  if(!p||p.tipo!=="alojamiento")return null;
  const c=cotizacionValida(p.cotizacion);if(!c)return null;
  if(fechas&&isoOk(fechas.desde)&&isoOk(fechas.hasta)&&c.desde&&c.hasta&&(fechas.desde<c.desde||fechas.hasta>c.hasta))return null;
  return {p,v:aARS(c.v,c.cur,r),orig:aARS(c.v,c.cur,r),aj:false,fp:c.fecha,ts:fechaMs(c.fecha),cot:true};
}
// Version visible: el CI estampa "<sha7>@<fecha UTC ISO>" en index.html (const BUILD). Sin estampar queda "__BUILD__".
function leerBuild(html){const m=/const BUILD="([^"]*)"/.exec(String(html==null?"":html));return m?m[1]:"";}
function versionTxt(b){
  const s=String(b==null?"":b),i=s.indexOf("@");
  if(!s||s==="__BUILD__"||i<1)return "versión de desarrollo (sin publicar)";
  const d=new Date(s.slice(i+1));
  if(isNaN(d.getTime()))return s.slice(0,i);
  const f=d.toLocaleString("es-AR",{timeZone:"America/Argentina/Buenos_Aires",day:"numeric",month:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
  return s.slice(0,i)+" · "+f.replace(",","")+" (hora de Argentina)";
}
/* M4b: GPX del viaje y tramos de Google Maps (puras) */
const xmlEsc=s=>String(s==null?"":s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const coordOk=(v,m)=>{if(typeof v==="string"){if(!v.trim())return false;}else if(typeof v!=="number")return false;const n=+v;return isFinite(n)&&Math.abs(n)<=m;};
const ptRuta=p=>!!(p&&p.lugar&&coordOk(p.lat,90)&&coordOk(p.lng,180)&&!(+p.lat===0&&+p.lng===0));
const c6=v=>(+v).toFixed(6);
const gpxViaje=v=>{const r=(v&&v.ruta)||{},pts=a=>(Array.isArray(a)?a:[]).filter(ptRuta),ll=p=>`lat="${c6(p.lat)}" lon="${c6(p.lng)}"`,wp=p=>`<wpt ${ll(p)}><name>${xmlEsc(p.lugar)}</name></wpt>`,rt=(n,a)=>a.length?`<rte><name>${xmlEsc(n)}</name>${a.map(p=>`<rtept ${ll(p)}><name>${xmlEsc(p.lugar)}</name></rtept>`).join("")}</rte>`:"",ida=pts(r.ida),vta=pts(r.vuelta),vis=new Set(ida.map(ll)),extra=vta.filter(p=>!vis.has(ll(p))&&vis.add(ll(p))),nom=(v&&v.nombre)||"Viaje";return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Ruta 2027" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${xmlEsc(nom)}</name></metadata>${[...ida,...extra].map(wp).join("")}${rt(nom+" (ida)",ida)}${rt(nom+" (vuelta)",vta)}</gpx>\n`;};
const urlTramo=ps=>{const a=(Array.isArray(ps)?ps:[]).filter(ptRuta).map(p=>(+c6(p.lat))+","+(+c6(p.lng))),out=[];for(let i=0;i<a.length-1;i+=4){const t=a.slice(i,i+5),w=t.slice(1,-1);out.push("https://www.google.com/maps/dir/?api=1&origin="+encodeURIComponent(t[0])+"&destination="+encodeURIComponent(t[t.length-1])+(w.length?"&waypoints="+encodeURIComponent(w.join("|")):"")+"&travelmode=driving&dir_action=navigate");}return out;};
const nombreArchivoGpx=n=>String(n==null?"":n).normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^\w\s-]/g,"").trim().replace(/\s+/g,"-").toLowerCase()||"viaje";
// M4c: estaciones de servicio de un extracto unico de OpenStreetMap (datos/estaciones-patagonia.json, ODbL). Puras: sin S, DOM ni red.
const ESTACIONES_ATRIB="Estaciones según OpenStreetMap (© colaboradores, licencia ODbL): pueden estar cerradas o desactualizadas; revisá antes de confiar.";
const estLlOk=p=>Array.isArray(p)&&coordOk(p[0],90)&&coordOk(p[1],180)&&!(+p[0]===0&&+p[1]===0);
function estKmAcum(geom){const g=(Array.isArray(geom)?geom:[]).filter(estLlOk).map(p=>[+p[0],+p[1]]),c=[0];for(let i=1;i<g.length;i++)c.push(c[i-1]+hav(g[i-1],g[i]));return {g,c};}
function estacionesCerca(geom,estaciones,kmMax){
  const {g,c}=estKmAcum(geom),lim=kmMax==null?2:+kmMax;
  if(g.length<2||!Array.isArray(estaciones)||!(lim>=0))return [];
  const out=[];
  for(const e of estaciones){
    if(!estLlOk(e))continue;
    const la=+e[0],lo=+e[1],k=Math.cos(la*Math.PI/180)*111.195;let mejor=null;
    for(let i=1;i<g.length;i++){
      const ax=(g[i-1][1]-lo)*k,ay=(g[i-1][0]-la)*111.195,bx=(g[i][1]-lo)*k,by=(g[i][0]-la)*111.195,dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;
      const t=L>0?Math.min(1,Math.max(0,-(ax*dx+ay*dy)/L)):0,d=Math.hypot(ax+dx*t,ay+dy*t);
      if(!mejor||d<mejor.d)mejor={d,km:c[i-1]+t*(c[i]-c[i-1])};
    }
    if(mejor&&mejor.d<=lim)out.push({lat:la,lng:lo,nombre:String(e[2]==null?"":e[2]),km:Math.round(mejor.km*10)/10,dist:Math.round(mejor.d*100)/100});
  }
  return out.sort((a,b)=>a.km-b.km);
}
function huecosSinEstacion(geom,cercanas,maxKm){
  const {g,c}=estKmAcum(geom),tot=c[c.length-1]||0,lim=isFinite(+maxKm)&&maxKm!==null&&+maxKm>0?+maxKm:250;
  if(g.length<2||!(tot>0))return [];
  const marcas=[0,...(Array.isArray(cercanas)?cercanas:[]).map(x=>+(x&&x.km)).filter(v=>isFinite(v)&&v>0&&v<tot).sort((a,b)=>a-b),tot],out=[];
  for(let i=1;i<marcas.length;i++){
    const a=marcas[i-1],b=marcas[i];
    if(b-a>lim)out.push({kmDesde:Math.round(a*10)/10,kmHasta:Math.round(b*10)/10,km:Math.round((b-a)*10)/10,desde:puntoEnFrac(g,a/tot),hasta:puntoEnFrac(g,b/tot)});
  }
  return out;
}
// M4a: lo que dibuja el mapa de la ruta (Leaflet). Puro: sin S, DOM ni red. Devuelve datos, nunca HTML.
const MAPA_ATRIB="© colaboradores de OpenStreetMap (openstreetmap.org/copyright)";
const MAPA_COL={ida:"#FFC857",vuelta:"#5EEAD4"};
function capasMapa(d){
  d=d&&typeof d==="object"?d:{};
  const pts=a=>(Array.isArray(a)?a:[]).filter(estLlOk).map(p=>[+p[0],+p[1]]);
  const ida=pts(d.ida),vuelta=pts(d.vuelta),lineas=[];
  if(ida.length>=2)lineas.push({id:"ida",nombre:"Ida",color:MAPA_COL.ida,dash:"",pts:ida});
  if(vuelta.length>=2)lineas.push({id:"vuelta",nombre:"Vuelta",color:MAPA_COL.vuelta,dash:"8 10",pts:vuelta});
  const ll=x=>x&&estLlOk([x.lat,x.lng]);
  const vp=new Set(),paradas=(Array.isArray(d.paradas)?d.paradas:[]).filter(x=>x&&x.lugar&&ll(x)).map(x=>({lugar:String(x.lugar),tipo:String(x.tipo||""),lat:+x.lat,lng:+x.lng,horas:+x.horas||0})).filter(x=>{const k=x.lugar+"|"+x.lat+"|"+x.lng;if(vp.has(k))return false;vp.add(k);return true;});
  const alojs=(Array.isArray(d.alojs)?d.alojs:[]).filter(ll).map(x=>({nombre:String(x.nombre||"Alojamiento"),rol:String(x.rol||""),noches:+x.noches||0,precio:+x.precio||0,lat:+x.lat,lng:+x.lng}));
  const estaciones=[];let huecos=[],resumen="";
  const ex=Array.isArray(d.estaciones)?d.estaciones:null;
  if(ex&&ex.length&&ida.length>=2){
    const vistas=new Set();
    for(const l of lineas)for(const e of estacionesCerca(l.pts,ex,2)){const k=e.lat+","+e.lng;if(!vistas.has(k)){vistas.add(k);estaciones.push(e);}}
    huecos=lineas.flatMap(l=>huecosSinEstacion(l.pts,estacionesCerca(l.pts,ex,2),250).map(h=>({...h,linea:l.id})));
    resumen=`${estaciones.length} ${estaciones.length===1?"estación":"estaciones"} a menos de 2 km de la ruta`+(huecos.length?`; ${huecos.length===1?"un tramo":huecos.length+" tramos"} de más de 250 km sin estación (en rojo en el mapa).`:"; ningún tramo de más de 250 km sin estación.");
  }
  return {lineas,paradas,alojs,estaciones,huecos,resumenEstaciones:resumen,atribucion:MAPA_ATRIB};
}
if(typeof module!=="undefined")module.exports={capasMapa,MAPA_ATRIB,MAPA_COL,estacionesCerca,huecosSinEstacion,ESTACIONES_ATRIB,estLlOk,estKmAcum,xmlEsc,coordOk,ptRuta,c6,gpxViaje,urlTramo,nombreArchivoGpx,leerBuild,versionTxt,CONSULTA_TOPE_DIA,MAIL_RE,MESES_TXT,consultasDe,diasEntre,isoOk,limpiaLinea,rangoFechasTxt,armarConsulta,puedeConsultar,contactoValido,anotarConsulta,sinRespuesta,cotizacionValida,precioCotizado,FINDES,parse,nights,PRM_DEF,prmDe,hav,PASOS,ruta,aARS,leerMonto,PRECIO_PERSONA,precioNoche,aMoneda,PRM_FECHA,COSTO_KM,litrosViaje,cent,DIA_MS,fechaMs,semaforo,peajeDe,INCERT,incertFila,rangoDeFilas,veredictoDe,topeDe,peorSem,ipcFactor,conPrecioFecha,precioGuardado,costoViaje,PASOS_URL,pasosEnRuta,mesesDe,alertas,alertasRuta,norm,totFilas,okPt,enc,PAIS_RE,lugarQ,viaChile,pasosChile,varianteChile,variantesRuta,kmTramo,puntoEnFrac,nochesEnRuta,nochesLinea,esPasoAl,idxBase,kmCreible,hTramo,ajusteViaje,sanearDetalle};
