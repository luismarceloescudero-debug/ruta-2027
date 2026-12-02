// Guardian de datos de Ruta 2027: decide DONDE se guardan lugares y viajes (Claude, Worker o este navegador).
// No toca S, document, window, localStorage ni fetch: todo entra por parametros. Se edita ACA y se corre `node tools/armar.js`,
// que copia este archivo entre los marcadores ALMACEN de index.html (la app sigue siendo un solo archivo).
// Las "puertas" tienen la misma forma: suscribir(cb(docs,definitivo),err), guardar(doc), borrar(doc).
//   nube  = una coleccion estilo Firestore (la de Claude o la que arma fueraDeClaude con el Worker)
//   local = un storage tipo localStorage
function puertaNube(col){
  return {
    suscribir:(cb,err)=>col.onSnapshot(s=>cb(s.docs.map(d=>d.data()),!s.metadata.fromCache),err),
    guardar:async item=>{await col.doc(item.id).set(item);},
    borrar:async item=>{await col.doc(item.id).delete();}};
}
function puertaLocal(storage,clave){
  let docs=null;
  const leer=()=>{if(docs)return docs;try{const j=JSON.parse(storage.getItem(clave)||"[]");docs=Array.isArray(j)?j:[];}catch{docs=[];}return docs;};
  // Si el navegador no deja guardar (lleno, modo privado), vuelve a la lista de antes y avisa: nunca finge el guardado.
  const persistir=antes=>{
    try{storage.setItem(clave,JSON.stringify([...docs.filter(d=>d.kind==="place"),...docs.filter(d=>d.kind==="trip")]));}
    catch{docs=antes;throw {code:"quota_exceeded"};}
    return docs.slice();};
  return {
    suscribir:cb=>{docs=null;cb(leer().slice(),true);return()=>{};},
    guardar:async item=>{const antes=leer().slice(),i=antes.findIndex(x=>x.id===item.id);docs=antes.slice();if(i>=0)docs[i]=item;else docs.push(item);return persistir(antes);},
    borrar:async item=>{const antes=leer().slice();docs=antes.filter(x=>x.id!==item.id);return persistir(antes);}};
}
const AVISOS_GUARDADO={quota_exceeded:"Se llenó el espacio de la app. Borrá algunos lugares para seguir agregando.",tope_escrituras:"Llegaste al tope de guardados de hoy. Probá mañana.",no_habilitado:"Tu código todavía no está habilitado para guardar en la nube. Pasale tu ID (Cuentas › Tus dispositivos) a quien administra la app."};
// claude / worker: {hay:()=>bool} dice si ese entorno esta disponible (se pregunta cada vez: la sesion carga despues).
// local: {storage, clave}.
function crearAlmacen({claude,worker,local}){
  const pLocal=puertaLocal(local.storage,local.clave);
  let activa=pLocal;
  return {
    modo:()=>claude.hay()?"claude":worker.hay()?"worker":"local",
    // db: la base que dio el entorno (o null); uid: su usuario. Con las dos hay nube; si no, queda local. Devuelve si hay nube.
    abrir(db,uid){activa=db&&uid?puertaNube(db.collection("data/users/"+uid)):pLocal;return activa!==pLocal;},
    nube:()=>activa!==pLocal,
    cargar:(cb,err)=>activa.suscribir(cb,err),
    // En la nube devuelve undefined (los datos llegan por cargar); en local devuelve la lista nueva para mostrar.
    guardar:item=>activa.guardar(item),
    borrar:item=>activa.borrar(item),
    avisoDeError:e=>(e&&Object.prototype.hasOwnProperty.call(AVISOS_GUARDADO,e.code)&&AVISOS_GUARDADO[e.code])||"No se pudo guardar el cambio. Revisá tu conexión y probá de nuevo."};
}
if(typeof module!=="undefined")module.exports={crearAlmacen,puertaNube,puertaLocal};
