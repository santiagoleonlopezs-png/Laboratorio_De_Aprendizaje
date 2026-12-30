'use strict';
/* La ley y la cultura. Módulo independiente: no comparte colecciones ni modifica SaberON. */
const LC_ROOT='ley_cultura_rooms';
const LC_FIREBASE_APP='ley-cultura-sesiones-v2'; // Autenticación aislada del resto de la Arena de práctica.
const LC_ROUNDS=[
 {title:'Desconexión laboral',legal:'Ley 2191 de 2022',brief:'La ley regula la desconexión laboral y la protección del tiempo de descanso, con las excepciones legales aplicables.',reflection:'¿Cómo cambió tu decisión cuando el equipo expresó expectativas distintas sobre la disponibilidad?',
  question:'Terminó tu jornada de trabajo. Llega una solicitud para realizar una tarea que puede esperar hasta mañana.',
  A:'En este equipo reconocemos a quienes siempre están disponibles y hacen un esfuerzo adicional.',
  B:'En este equipo valoramos los resultados y respetamos el tiempo de descanso de las personas.',
  choices:[['continue','Realizar una actividad adicional ahora'],['later','Posponerla hasta la siguiente jornada']]},
 {title:'Buena fe en las relaciones laborales',legal:'Artículo 55 del Código Sustantivo del Trabajo',brief:'La ejecución del contrato de trabajo exige buena fe. La valoración de una conducta concreta depende de sus circunstancias.',reflection:'¿Cómo influyen las normas no escritas del equipo en la decisión de comunicar un error?',
  question:'Detectaste un error en un proceso que puede afectar a tu equipo. Todavía hay tiempo para buscar una solución.',
  A:'Los mejores equipos resuelven sus dificultades internamente y evitan generar cuestionamientos.',
  B:'En nuestra cultura valoramos a quienes comunican los problemas oportunamente y contribuyen a solucionarlos.',
  choices:[['inform','Comunicar el problema oportunamente'],['resolve','Intentar resolverlo antes de comunicarlo'],['hold','No comunicarlo por el momento']]},
 {title:'Sustitución de empleadores',legal:'Artículo 67 del Código Sustantivo del Trabajo',brief:'El artículo 67 define la sustitución de empleadores según la modificación de quien ejerce como empleador y la continuidad de la identidad del establecimiento.',reflection:'¿Qué palabras explican el cambio sin ocultar incertidumbres ni producir una presión innecesaria?',
  question:'La organización anunció un cambio de empleador y el establecimiento mantiene esencialmente su identidad. Redacta un mensaje breve para el equipo.',
  initial:'A partir del próximo mes habrá una sustitución de empleador. La operación continuará bajo una nueva dirección. Informaremos los siguientes pasos.',
  words:[['Imposición','Participación'],['Incertidumbre','Claridad'],['Obligación','Acompañamiento'],['Silencio','Información']]},
 {title:'Continuidad contractual',legal:'Artículo 68 del Código Sustantivo del Trabajo',brief:'La sustitución de empleadores no extingue, suspende ni modifica por sí misma los contratos de trabajo existentes.',reflection:'¿Qué mensajes generan confianza y mantienen precisión jurídica sin prometer más de lo que se sabe?',
  question:'Construye una comunicación sobre los contratos de trabajo durante una sustitución de empleadores. Después valorarás anónimamente otro mensaje.',
  initial:'Con el cambio de empleador, los contratos de trabajo continúan vigentes conforme a la normativa aplicable. Compartiremos información sobre los próximos pasos.',
  words:[['Claridad','Promesa'],['Acompañamiento','Exigencia'],['Continuidad','Ruptura'],['Información','Silencio']]}
];
const $=id=>document.getElementById(id);
const escapeHtml=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const attr=escapeHtml;
const timeLabel=v=>{try{const d=v&&v.toDate?v.toDate():new Date(v);return Number.isFinite(d.getTime())?d.toLocaleString('es-CO'):'Sin fecha';}catch{return 'Sin fecha';}};
const seconds=ms=>Number.isFinite(Number(ms))?Math.round(Number(ms)/100)/10+' s':'—';
const pct=(a,b)=>b?Math.round(a*1000/b)/10+' %':'—';
const codeOk=v=>/^[A-HJ-NP-Z2-9]{6}$/.test(v);
const uid=()=>S.auth&&S.auth.currentUser?S.auth.currentUser.uid:'';
const serverTime=()=>firebase.firestore.FieldValue.serverTimestamp();
const S={auth:null,db:null,code:'',room:null,mode:'',tab:'prepare',participants:[],assignments:{},responses:[],events:[],perceptions:[],peer:null,myAssignment:null,myResponses:{},myPerception:null,unsubs:[],readErrors:{},rosterUnsub:null,rosterWatch:null,rosterGeneration:0,roster:{state:'idle',verifiedAt:0,updatedAt:0,hasServer:false,error:'',syncing:false},startedAt:0,seenStep:'',projecting:false,historyUnsub:null,heartbeat:null,roomCodeForEvents:''};
function toast(message,error){const el=$('toast');el.textContent=message;el.classList.remove('hidden');el.classList.toggle('error',!!error);clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.add('hidden'),5400);}
function failure(error){console.error('La ley y la cultura:',error);let message=error&&error.message?error.message:String(error);if(/permission-denied|insufficient permissions/i.test(message))message='Firebase no autorizó esta operación. La simulación identificará el paso que falló; ninguna respuesta se marca como guardada sin confirmación.';if(/auth\/unauthorized-domain/.test(message))message='Este dominio debe estar autorizado en Firebase Authentication.';toast(message,true);}
function show(view){['landing','hostLoginView','hostView','studentView'].forEach(id=>$(id).classList.toggle('hidden',id!==view));window.scrollTo({top:0,behavior:'instant'});}
function setTab(tab){S.tab=tab;document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));['prepare','live','report'].forEach(t=>$(t+'Tab').classList.toggle('hidden',t!==tab));if(tab==='prepare'&&S.mode==='host')refreshHistory();if(tab==='live')renderLive();if(tab==='report')renderReport();}
function clearListeners(){stopRosterSync();S.unsubs.forEach(f=>{try{f();}catch(_){}});S.unsubs=[];S.readErrors={};S.participants=[];S.assignments={};S.responses=[];S.events=[];S.perceptions=[];S.myResponses={};S.myPerception=null;S.myAssignment=null;S.peer=null;S.seenStep='';clearInterval(S.heartbeat);S.heartbeat=null;}
function roomRef(code){return S.db.collection(LC_ROOT).doc(code||S.code);}
function readLabel(path){
 const parts=String(path||'').split('/'),collection=parts[parts.length-2];
 const labels={participants:'tu registro de participación',assignments:'tu mensaje asignado',responses:'tu respuesta de la ronda '+String(parts[parts.length-1]).split('_').pop(),peer_assignments:'el mensaje para valorar',perceptions:'tu valoración'};
 return labels[collection]||'el estado de la sala';
}
function subscribe(q,success){
 const key=q.path||'consulta',label=readLabel(key);
 S.unsubs.push(q.onSnapshot(doc=>{delete S.readErrors[key];success(doc);},error=>{
  console.error('La ley y la cultura · leer '+label,error);
  if(S.mode==='student'){
   S.readErrors[key]={label,code:error?.code||'unknown'};
   renderStudent();
  }else failure(error);
 }));
}
function readErrorHtml(){
 const errors=Object.values(S.readErrors);
 const denied=errors.some(e=>e.code==='permission-denied');
 return '<div role="alert"><h2>'+ (denied?'Firebase bloqueó la lectura de tu participación':'No pudimos sincronizar tu participación')+'</h2><p>'+escapeHtml(errors.map(e=>e.label+' ('+e.code+')').join(' · '))+'</p><p>'+(denied?'El facilitador debe revisar las reglas publicadas de La ley y la cultura en Firebase. Después de corregirlas, recarga esta página y entra con el mismo nombre.':'Comprueba tu conexión. Si el problema continúa, recarga esta página y entra con el mismo nombre.')+'</p><p>Tu acceso a la actividad está detenido hasta recuperar estas consultas. Las respuestas ya guardadas se conservan.</p></div>';
}

function rosterLabel(){
 const r=S.roster;
 if(r.state==='error')return 'Problema de sincronización · reintentando';
 if(r.state==='offline')return 'Sin conexión · mostrando el último listado';
 if(r.state==='cache'||r.state==='connecting')return 'Conectando con Firebase…';
 if(r.syncing)return 'Comprobando participantes…';
 return 'Participantes sincronizados';
}
function renderRosterPreview(){
 const el=$('rosterPreview');if(!el)return;
 if(!S.roster.updatedAt){el.innerHTML='<span class="muted">Consultando participantes…</span>';return;}
 const people=S.participants.slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es'));
 const sample=people.slice(0,12);
 el.innerHTML=sample.length?sample.map(p=>'<span class="roster-person" title="'+escapeHtml(p.name||'Participante')+'">'+escapeHtml(p.name||'Participante')+'</span>').join('')+(people.length>12?'<span class="roster-overflow">+'+(people.length-12)+' más</span>':''):'<span class="muted">Esperando a los primeros participantes…</span>';
}
function showRosterSync(){
 const el=$('rosterSyncStatus');if(!el)return;
 const r=S.roster;
 el.textContent=rosterLabel();
 el.dataset.state=r.state;
}
function stopRosterSync(){
 S.rosterGeneration++;
 if(S.rosterUnsub){try{S.rosterUnsub();}catch(_){}S.rosterUnsub=null;}
 if(S.rosterWatch){clearInterval(S.rosterWatch);S.rosterWatch=null;}
 S.roster={state:'idle',verifiedAt:0,updatedAt:0,hasServer:false,error:'',syncing:false};
}
function applyRosterSnapshot(snap,code,generation,source){
 if(S.mode!=='host'||S.code!==code||S.rosterGeneration!==generation)return;
 const cache=source==='listener'&&!!snap.metadata?.fromCache;
 // Una copia antigua en caché no debe reemplazar una lista más reciente
 // que ya comprobamos directamente con el servidor.
 if(cache&&S.roster.hasServer)return;
 S.participants=snap.docs.map(doc=>({...doc.data(),uid:doc.id}));
 S.roster.updatedAt=Date.now();
 S.roster.state=cache?'cache':'live';
 S.roster.error='';
 if(!cache){S.roster.verifiedAt=Date.now();S.roster.hasServer=true;}
 renderHost();
}
function listenRoster(code,generation){
 if(S.mode!=='host'||S.code!==code||S.rosterGeneration!==generation)return;
 if(S.rosterUnsub){try{S.rosterUnsub();}catch(_){}S.rosterUnsub=null;}
 if(!S.roster.hasServer)S.roster.state='connecting';showRosterSync();
 S.rosterUnsub=roomRef(code).collection('participants').onSnapshot(
   {includeMetadataChanges:true},
   snap=>applyRosterSnapshot(snap,code,generation,'listener'),
   error=>{
     if(S.mode!=='host'||S.code!==code||S.rosterGeneration!==generation)return;
     S.roster.error=error?.code||'unknown';
     S.roster.state=error?.code==='unavailable'?'offline':'error';
     S.rosterUnsub=null;
     showRosterSync();
     console.warn('La ley y la cultura: suscripción a participantes interrumpida',error);
   }
 );
}
async function verifyRoster(force=false){
 if(S.mode!=='host'||!S.room||!S.code||S.roster.syncing)return;
 const code=S.code,generation=S.rosterGeneration;
 // Firestore mantiene el listado casi instantáneamente con onSnapshot.
 // Si la escucha queda silenciosa, una lectura del servidor lo reconcilia.
 if(!force&&S.roster.hasServer&&Date.now()-S.roster.verifiedAt<12000)return;
 S.roster.syncing=true;showRosterSync();
 try{
   const snap=await roomRef(code).collection('participants').get({source:'server'});
   applyRosterSnapshot(snap,code,generation,'server');
   // Un listener que terminó por error no se reanuda por sí solo.
   if(S.mode==='host'&&S.code===code&&S.rosterGeneration===generation&&!S.rosterUnsub)
     listenRoster(code,generation);
 }catch(error){
   if(S.mode!=='host'||S.code!==code||S.rosterGeneration!==generation)return;
   const codeError=error?.code||'unknown';
   S.roster.error=codeError;
   S.roster.state=codeError==='unavailable'?'offline':'error';
   console.warn('La ley y la cultura: error al verificar participantes',error);
   // Tras una interrupción transitoria también recuperamos la escucha en vivo.
   if(codeError!=='permission-denied'&&!S.rosterUnsub)listenRoster(code,generation);
 }finally{
   if(S.mode==='host'&&S.code===code&&S.rosterGeneration===generation){
     S.roster.syncing=false;showRosterSync();renderLive();
   }
 }
}
function startRosterSync(code){
 stopRosterSync();
 const generation=S.rosterGeneration;
 S.roster.state='connecting';S.roster.verifiedAt=0;
 listenRoster(code,generation);
 // Lectura inicial forzada: el conteo no queda congelado en caché.
 void verifyRoster(true);
 S.rosterWatch=setInterval(()=>{
   if(document.visibilityState!=='hidden'&&S.mode==='host'&&S.code===code)
     void verifyRoster();
 },12000);
}

function renderStepDots(round){document.querySelectorAll('.step-dot').forEach(el=>{const n=Number(el.dataset.step);el.classList.toggle('past',n<round);el.classList.toggle('current',n===round);});}
function roundTitle(r){return 'Ronda '+r+' · '+LC_ROUNDS[r-1].title;}
function getAnswer(round,participantId){return S.responses.find(d=>d.uid===participantId&&d.round===round);}
function getAssignment(participantId){return S.assignments[participantId]||null;}
function participantsAssigned(){return S.participants.filter(p=>!!getAssignment(p.uid));}
function safeChoice(answer,round){if(!answer)return 'Pendiente';if(round===4)return answer.text||'Mensaje registrado';if(round===3)return answer.text||'Mensaje registrado';const option=LC_ROUNDS[round-1].choices.find(o=>o[0]===answer.choice);return option?option[1]:'Respuesta registrada';}
function addMetric(label,value,note){return '<div class="metric"><span>'+escapeHtml(label)+'</span><strong>'+escapeHtml(value)+'</strong>'+(note?'<small>'+escapeHtml(note)+'</small>':'')+'</div>';}
function buttons(actions){return actions.map(a=>'<button type="button" class="btn '+a.variant+'" data-action="'+a.action+'">'+escapeHtml(a.label)+'</button>').join('');}
async function waitForAuth(){if(S.auth.currentUser)return S.auth.currentUser;return new Promise(resolve=>{const off=S.auth.onAuthStateChanged(user=>{off();resolve(user);});});}
async function hostLogin(event){event.preventDefault();try{await S.authReady;const email=$('hostEmail').value.trim(),password=$('hostPassword').value;if(!email||!password)throw Error('Escribe correo y contraseña.');const cred=await S.auth.signInWithEmailAndPassword(email,password);const token=await cred.user.getIdTokenResult(true);if(token.claims.facilitator!==true)throw Error('Tu cuenta no tiene el permiso de facilitador.');S.mode='host';S.code='';S.room=null;clearListeners();$('hostPassword').value='';show('hostView');setTab('prepare');toast('Acceso de facilitador habilitado.');}catch(e){failure(e);}}
async function logout(){clearListeners();if(S.historyUnsub){S.historyUnsub();S.historyUnsub=null;}await S.auth.signOut();S.mode='';S.room=null;S.code='';show('landing');}
function randomCode(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',bytes=crypto.getRandomValues(new Uint8Array(6));return Array.from(bytes,b=>chars[b%chars.length]).join('');}
async function createRoom(event){event.preventDefault();try{if(S.mode!=='host')throw Error('Acceso reservado al facilitador.');const title=$('roomTitle').value.trim();if(title.length<4||title.length>75)throw Error('Escribe un nombre de 4 a 75 caracteres.');let code='',ref;for(let i=0;i<6;i++){const c=randomCode(),r=roomRef(c);if(!(await r.get()).exists){code=c;ref=r;break;}}if(!ref)throw Error('No fue posible crear un código único.');const token=await S.auth.currentUser.getIdTokenResult(),org=typeof token.claims.organizationId==='string'?token.claims.organizationId:uid();await ref.set({gameId:'ley-cultura-v1',hostUid:uid(),organizationId:org,title,status:'waiting',round:1,phase:'write',reopenRound:0,reopenToken:0,createdAt:serverTime(),updatedAt:serverTime()});await openHostRoom(code);setTab('live');toast('Sala creada. Comparte el enlace o el código QR.');}catch(e){failure(e);}}
async function resumeRoom(event){event.preventDefault();try{const code=$('resumeCode').value.trim().toUpperCase();if(!codeOk(code))throw Error('Escribe un código válido de seis caracteres.');await openHostRoom(code);setTab('live');}catch(e){failure(e);}}
async function openHostRoom(code){const snap=await roomRef(code).get();if(!snap.exists)throw Error('No encontramos esa sala.');if(snap.data().hostUid!==uid())throw Error('La sala pertenece a otro facilitador.');clearListeners();S.mode='host';S.code=code;S.room=snap.data();subscribe(roomRef(),doc=>{if(!doc.exists){toast('La sala ya no existe.',true);return;}S.room=doc.data();renderHost();});startRosterSync(code);subscribe(roomRef().collection('assignments'),snaps=>{S.assignments={};snaps.docs.forEach(d=>S.assignments[d.id]=d.data());renderHost();});subscribe(roomRef().collection('responses'),snaps=>{S.responses=snaps.docs.map(d=>d.data());renderHost();});subscribe(roomRef().collection('perceptions'),snaps=>{S.perceptions=snaps.docs.map(d=>d.data());renderHost();});subscribe(roomRef().collection('response_events'),snaps=>{S.events=snaps.docs.map(d=>d.data());renderHost();});renderHost();}
async function refreshHistory(){if(S.mode!=='host')return;const hostUid=uid();try{const snaps=await S.db.collection(LC_ROOT).where('hostUid','==',hostUid).get();const rooms=snaps.docs.map(d=>({code:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));$('historyList').innerHTML=rooms.length?rooms.map(r=>'<div class="history-item"><div><strong>'+escapeHtml(r.title)+'</strong><small>'+escapeHtml(r.code)+' · '+escapeHtml(timeLabel(r.createdAt))+' · '+escapeHtml(r.status==='completed'?'Finalizada':r.status==='waiting'?'En espera':'En curso')+'</small></div><button class="btn outline" type="button" data-room="'+escapeHtml(r.code)+'">Abrir informe ↗</button></div>').join(''):'<p class="muted">Todavía no hay sesiones. Crea tu primera sala.</p>';}catch(e){failure(e);}}
function renderHost(){if(S.mode!=='host')return;const title=S.room?S.room.title:'Prepara una sala para comenzar';$('roomSubtitle').textContent=S.room?'Sala '+S.code+' · '+title:'Prepara una sala para comenzar.';renderLive();renderReport();}
function joinUrl(){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('sala',S.code);return url.toString();}
function renderQRCode(){if(!S.room)return;const el=$('qrCode'),u=joinUrl();if(el.dataset.url===u)return;el.dataset.url=u;el.replaceChildren();if(typeof QRCode!=='undefined'){new QRCode(el,{text:u,width:134,height:134,colorDark:'#12315c',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});}else el.textContent='Código: '+S.code;}
function roundSubmitted(round){return S.responses.filter(x=>x.round===round&&!!getAssignment(x.uid));}
function phaseTotals(){const eligible=participantsAssigned(),r=S.room?.round||1,review=r===4&&S.room?.phase==='review';const count=review?S.perceptions.filter(p=>eligible.some(x=>x.uid===p.uid)).length:roundSubmitted(r).length;return {eligible:eligible.length,received:count,pending:Math.max(0,eligible.length-count),review};}
function presence(){const now=Date.now(),connected=S.participants.filter(p=>p.lastSeenAt&&p.lastSeenAt.toMillis&&now-p.lastSeenAt.toMillis()<75000).length;return {connected,disconnected:S.participants.length-connected};}
function renderLive(){showRosterSync();renderRosterPreview();const has=!!S.room;$('noLive').classList.toggle('hidden',has);$('liveContent').classList.toggle('hidden',!has);if(!has)return;const r=S.room.round,p=phaseTotals(),pr=presence();$('liveTitle').textContent=S.room.title;$('liveCode').textContent=S.code;renderQRCode();const stage=S.room.status==='waiting'?'En espera':S.room.status==='paused'?'Pausada':S.room.status==='completed'?'Finalizada':'En curso';$('statusBadge').textContent=stage;$('livePhase').textContent=roundTitle(r)+(r===4&&S.room.phase==='review'?' · Valoración entre compañeros':' · Decisión individual');$('liveMetrics').innerHTML=addMetric('Participantes',S.roster.updatedAt?S.participants.length:'…',pr.connected+' con actividad reciente · '+pr.disconnected+' sin actividad reciente')+addMetric('Ronda',r+' de 4',stage)+addMetric('Respondieron',p.received,'De '+p.eligible+' asignados')+addMetric('Pendientes',p.pending,'Condiciones asignadas: '+Object.keys(S.assignments).length);
 const actions=[];if(S.room.status==='waiting')actions.push({action:'start',label:'Iniciar experiencia',variant:'primary'});if(S.room.status==='active'){actions.push({action:'pause',label:'Pausar',variant:'outline'});actions.push({action:'advance',label:r===4?(S.room.phase==='review'?'Finalizar':'Pasar a valoración anónima'):'Avanzar a la siguiente ronda',variant:'primary'});}if(S.room.status==='paused')actions.push({action:'resume',label:'Reanudar',variant:'primary'});if(S.room.status!=='completed'&&S.participants.length>Object.keys(S.assignments).length&&S.room.status!=='waiting')actions.push({action:'assign',label:'Asignar participantes nuevos',variant:'secondary'});$('liveActions').innerHTML=buttons(actions);$('reopenRound').value=String(r);$('reopenRound').disabled=S.room.status==='waiting';$('reopenBtn').disabled=S.room.status==='waiting';
 $('liveSummary').innerHTML=liveRoundHtml(r);$('individualTable').innerHTML=individualsHtml(r);
}
function shuffle(array){const a=array.slice();for(let i=a.length-1;i>0;i--){const b=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1),t=a[i];a[i]=a[b];a[b]=t;}return a;}
function planBalancedConditions(participants,assignments){
 const waiting=shuffle(participants.filter(p=>p.uid&&!assignments[p.uid]));
 const counts={A:Object.values(assignments).filter(x=>x.condition==='A').length,B:Object.values(assignments).filter(x=>x.condition==='B').length};
 const plan=waiting.map(p=>{
   const condition=counts.A<counts.B?'A':counts.B<counts.A?'B':shuffle(['A','B'])[0];
   counts[condition]++;
   return {uid:p.uid,condition};
 });
 return {plan,counts};
}
async function assignPending(batch){
 const result=planBalancedConditions(S.participants,S.assignments);
 result.plan.forEach(p=>batch.set(roomRef().collection('assignments').doc(p.uid),{uid:p.uid,condition:p.condition,assignedAt:serverTime()}));
 return {added:result.plan.length,counts:result.counts};
}
async function startExperience(){
 if(!S.roster.hasServer)await verifyRoster(true);
 if(S.participants.length<2)throw Error('Necesitas al menos dos participantes diferentes para comparar los mensajes A y B.');
 const batch=S.db.batch(),assigned=await assignPending(batch);
 if(!assigned.counts.A||!assigned.counts.B)
   throw Error('La sesión necesita al menos un participante en cada condición cultural. Revisa los ingresos antes de iniciar.');
 batch.update(roomRef(),{status:'active',round:1,phase:'write',reopenRound:0,updatedAt:serverTime()});
 await batch.commit();
 toast('Experiencia iniciada: '+assigned.counts.A+' participantes en A y '+assigned.counts.B+' en B.');
}
async function setRoomState(fields){await roomRef().update({...fields,updatedAt:serverTime()});}
async function sendPeerAssignments(){const candidates=shuffle(S.participants.filter(p=>!!getAnswer(4,p.uid)));if(candidates.length<2)throw Error('Se necesitan al menos dos mensajes terminados para la valoración anónima.');const batch=S.db.batch();candidates.forEach((p,i)=>{const from=candidates[(i+1)%candidates.length];batch.set(roomRef().collection('peer_assignments').doc(p.uid),{recipientUid:p.uid,sourceUid:from.uid,message:getAnswer(4,from.uid).answer.text,assignedAt:serverTime()});});batch.update(roomRef(),{phase:'review',status:'active',updatedAt:serverTime()});await batch.commit();toast('Mensajes repartidos de forma anónima. Nadie recibe su propio texto.');}
async function advance(){const r=S.room.round,p=phaseTotals();if(p.pending&&!confirm('Hay '+p.pending+' participante(s) pendientes. ¿Quieres continuar de todos modos?'))return;if(r<4){await setRoomState({round:r+1,phase:'write',status:'active',reopenRound:0});return;}if(S.room.phase==='write'){await sendPeerAssignments();return;}await setRoomState({status:'completed'});toast('La experiencia finalizó. El informe permanece en la sala.');setTab('report');}
async function reopen(){const r=Number($('reopenRound').value);if(r<1||r>4)throw Error('Ronda inválida.');if(!confirm('¿Reabrir la ronda '+r+'? Las respuestas anteriores se conservarán y podrán modificarse.'))return;if(S.perceptions.length&&r!==4)throw Error('Para proteger las valoraciones registradas, no se pueden reabrir rondas anteriores después de la evaluación anónima.');const peerStage=r===4&&S.room.phase==='review';await setRoomState({status:'active',round:r,phase:peerStage?'review':'write',reopenRound:peerStage?0:r,reopenToken:peerStage?S.room.reopenToken:(S.room.reopenToken+1)});toast('Ronda '+r+' reabierta. Las modificaciones quedarán registradas.');}
async function handleLiveAction(action){try{if(S.mode!=='host'||!S.room)throw Error('Primero abre tu sala.');if(action==='start')await startExperience();if(action==='pause')await setRoomState({status:'paused'});if(action==='resume')await setRoomState({status:'active'});if(action==='advance')await advance();if(action==='assign'){const batch=S.db.batch(),assigned=await assignPending(batch);if(assigned.added){await batch.commit();toast(assigned.added+' participantes nuevos asignados (A: '+assigned.counts.A+' · B: '+assigned.counts.B+').');}else toast('No hay participantes pendientes de asignación.');}}catch(e){failure(e);}}
async function joinRoom(event){event.preventDefault();try{await S.authReady;const code=$('joinCode').value.trim().toUpperCase(),name=$('joinName').value.trim().replace(/\s+/g,' ');if(!codeOk(code))throw Error('Escribe el código de seis caracteres.');if(name.length<2||name.length>55)throw Error('Escribe tu nombre (2 a 55 caracteres).');await waitForAuth();if(S.auth.currentUser&&!S.auth.currentUser.isAnonymous)await S.auth.signOut();if(!S.auth.currentUser)await S.auth.signInAnonymously();const snap=await roomRef(code).get();if(!snap.exists)throw Error('No encontramos esa sala. Comprueba el código.');if(snap.data().status==='completed')throw Error('La sala ya ha finalizado.');const participantRef=roomRef(code).collection('participants').doc(uid()),prior=await participantRef.get();if(!prior.exists)await participantRef.set({uid:uid(),name,joinedAt:serverTime(),lastSeenAt:serverTime()});else {
  // Firebase anonymous session is copied when a browser tab is duplicated.
  // Refuse to count two different names as two participants sharing one UID.
  const previousName=String(prior.data().name||'').trim();
  if(previousName.toLocaleLowerCase('es')!==name.toLocaleLowerCase('es')){
    throw Error('Esta sesión ya pertenece a «'+previousName+'». Para ingresar como otra persona abre un navegador privado, otro navegador o dispositivo. Dos pestañas con la misma identidad no crean dos participantes A/B.');
  }
  await participantRef.update({lastSeenAt:serverTime()});
 }clearListeners();S.mode='student';S.code=code;S.room=snap.data();S.studentName=prior.exists?prior.data().name:name;S.peer=null;subscribe(roomRef(),doc=>{if(!doc.exists){failure(Error('La sala no está disponible.'));return;}S.room=doc.data();renderStudent();});subscribe(participantRef,doc=>{if(doc.exists){S.studentName=doc.data().name;renderStudentHeader();}});subscribe(roomRef().collection('assignments').doc(uid()),doc=>{S.myAssignment=doc.exists?doc.data():null;renderStudent();});for(let round=1;round<=4;round++)subscribe(roomRef().collection('responses').doc(uid()+'_'+round),doc=>{if(doc.exists)S.myResponses[round]=doc.data();else delete S.myResponses[round];renderStudent();});subscribe(roomRef().collection('peer_assignments').doc(uid()),doc=>{S.peer=doc.exists?doc.data():null;renderStudent();});subscribe(roomRef().collection('perceptions').doc(uid()),doc=>{S.myPerception=doc.exists?doc.data():null;renderStudent();});show('studentView');renderStudent();S.heartbeat=setInterval(()=>{participantRef.update({lastSeenAt:serverTime()}).catch(()=>{});},30000);toast('Entraste a la sala '+code+'.');}catch(e){failure(e);}}
function renderStudentHeader(){if(S.mode!=='student')return;$('studentTitle').textContent='Hola, '+(S.studentName||'participante');$('studentCode').textContent='Sala '+S.code;$('studentSubtitle').textContent=S.room?'Tu facilitador dirige la experiencia.':'Tu sala está lista.';}
function waitingHtml(title,text){return '<div class="waiting"><div class="wait-icon">◌</div><h2>'+escapeHtml(title)+'</h2><p>'+escapeHtml(text)+'</p></div>';}
function draftKey(r){return 'lc-draft-'+S.code+'-'+uid()+'-'+r;}
function draftFor(r){try{return JSON.parse(sessionStorage.getItem(draftKey(r))||'null');}catch{return null;}}
function rememberDraft(){const form=$('decisionForm');if(!form)return;const values={};new FormData(form).forEach((v,k)=>values[k]=v);try{sessionStorage.setItem(draftKey(S.room.round),JSON.stringify(values));}catch(_){}}
function existingValues(r){const prior=S.myResponses[r];if(prior){const ans=prior.answer||{};return {choice:ans.choice||'',microtask:ans.microtask||'',message:ans.text||'',w0:ans.words?.[0]||'',w1:ans.words?.[1]||'',w2:ans.words?.[2]||'',w3:ans.words?.[3]||''};}return draftFor(r)||{};}
function initialMessage(r){return LC_ROUNDS[r-1].initial;}
function wordsHtml(round,v){const spec=LC_ROUNDS[round-1];return spec.words.map((pair,i)=>'<fieldset class="word-set"><legend>Elige una palabra para el enfoque '+(i+1)+'</legend><div class="word-row">'+pair.map(word=>'<label class="choice"><input type="radio" name="w'+i+'" value="'+attr(word)+'" '+(v['w'+i]===word?'checked':'')+' required> '+escapeHtml(word)+'</label>').join('')+'</div></fieldset>').join('');}
function messageForCondition(round,condition){
 const roundData=LC_ROUNDS[round-1];
 if(!roundData||round>2||!['A','B'].includes(condition))return null;
 return roundData[condition];
}
function decisionFormHtml(r){const data=LC_ROUNDS[r-1],v=existingValues(r),prior=!!S.myResponses[r];let body='<span class="eyebrow">RONDA '+r+' DE 4 · '+escapeHtml(data.legal)+'</span><h2>'+escapeHtml(data.title)+'</h2><p>'+escapeHtml(data.question)+'</p>';
 if(r<=2){const stimulus=messageForCondition(r,S.myAssignment.condition);body+='<div class="message-card"><strong>Mensaje del equipo</strong><p>'+escapeHtml(stimulus)+'</p></div><form id="decisionForm" data-round="'+r+'"><h3>¿Qué decides hacer?</h3><div class="choice-list">'+data.choices.map(c=>'<label class="choice"><input type="radio" name="choice" value="'+attr(c[0])+'" '+(v.choice===c[0]?'checked':'')+' required> '+escapeHtml(c[1])+'</label>').join('')+'</div>';if(r===1)body+='<div id="microBox" class="microtask '+(v.choice==='later'?'':'hidden')+'"><label for="microText">¿Cómo dejarías organizada esta solicitud para retomarla en tu próxima jornada?</label><textarea id="microText" name="microtask" maxlength="280" placeholder="Describe una acción concreta...">'+escapeHtml(v.microtask||'')+'</textarea><small class="muted">Escribe una acción concreta que tomarías para dejarla pendiente hasta mañana.</small></div>';body+='<button class="btn primary" type="submit">'+(prior?'Guardar decisión revisada':'Registrar decisión')+' ↗</button></form>';}
 else {body+='<div class="message-card"><strong>Comunicación inicial</strong><p>'+escapeHtml(data.initial)+'</p></div><form id="decisionForm" data-round="'+r+'">'+wordsHtml(r,v)+'<label for="messageText">Edita tu comunicación (máximo 200 caracteres)</label><textarea id="messageText" name="message" required maxlength="200" rows="4" placeholder="Escribe un mensaje claro...">'+escapeHtml(v.message||data.initial)+'</textarea><small id="charCount" class="muted"></small><div class="actions"><button class="btn primary" type="submit">'+(prior?'Guardar mensaje revisado':'Guardar comunicación')+' ↗</button></div></form>';}
 body+='<p class="disclaimer">Responde según lo que harías en esta situación. Una decisión experimental no determina por sí misma un incumplimiento legal.</p>';return body;}
function peerReviewHtml(){if(!S.peer)return waitingHtml('Preparando mensajes','El facilitador está organizando la valoración anónima.');if(S.myPerception)return waitingHtml('Valoración registrada','Gracias. Espera a que el facilitador cierre la experiencia.');return '<span class="eyebrow">RONDA 4 · VALORACIÓN ANÓNIMA</span><h2>¿Qué percepción te genera este mensaje?</h2><p>Lee una comunicación de otra persona. No conocerás quién la escribió.</p><div class="message-card">'+escapeHtml(S.peer.message)+'</div><form id="peerForm"><div class="choice-list">'+[['trust','Confianza'],['uncertainty','Incertidumbre'],['pressure','Presión']].map(c=>'<label class="choice"><input type="radio" name="perception" value="'+c[0]+'" required> '+c[1]+'</label>').join('')+'</div><button class="btn primary" type="submit">Registrar percepción ↗</button></form>';}
function renderStudent(){if(S.mode!=='student'||!S.room||!$('studentView'))return;renderStudentHeader();const r=S.room.round||1,stage=S.room.status,step=r+'|'+S.room.phase+'|'+stage;renderStepDots(r);
 const activity=$('studentActivity');if(Object.keys(S.readErrors).length){activity.innerHTML=readErrorHtml();return;}if(step!==S.seenStep){S.seenStep=step;S.startedAt=Date.now();}if(stage==='waiting'){activity.innerHTML=waitingHtml('La experiencia comienza pronto','Ya estás dentro. Espera a que el facilitador inicie las rondas.');return;}if(stage==='paused'){activity.innerHTML=waitingHtml('Experiencia en pausa','Tu respuesta guardada se conserva. Espera a que el facilitador reanude.');return;}if(stage==='completed'){activity.innerHTML=waitingHtml('Has terminado la experiencia','Gracias por participar. El facilitador compartirá los aprendizajes del grupo.');return;}if(!S.myAssignment){activity.innerHTML=waitingHtml('Preparando tu participación','El facilitador está asignando los mensajes de la experiencia.');return;}
 if(!['A','B'].includes(S.myAssignment.condition)){activity.innerHTML=waitingHtml('Revisando tu asignación','Tu sala todavía no tiene un mensaje válido. Pide al facilitador que compruebe la asignación.');return;}
 if(r===4&&S.room.phase==='review'){activity.innerHTML=peerReviewHtml();return;}
 const previous=S.myResponses[r],reopened=S.room.reopenRound===r&&S.room.reopenToken>0;
 if(previous&&(!reopened||previous.reopenToken===S.room.reopenToken)){activity.innerHTML=waitingHtml('Tu decisión está guardada','Espera la siguiente ronda. Si el facilitador reabre esta ronda, podrás modificar tu respuesta.');return;}
 activity.innerHTML=decisionFormHtml(r);const form=$('decisionForm');if(form){form.addEventListener('change',()=>{rememberDraft();toggleMicrotask();});form.addEventListener('input',()=>{rememberDraft();updateCharCount();});toggleMicrotask();updateCharCount();}
}
function toggleMicrotask(){const box=$('microBox'),form=$('decisionForm');if(!box||!form)return;const next=form.querySelector('input[name="choice"]:checked')?.value==='later';box.classList.toggle('hidden',!next);const text=$('microText');if(text)text.required=next;}
function updateCharCount(){const text=$('messageText'),counter=$('charCount');if(text&&counter)counter.textContent=text.value.length+' / 200 caracteres';}
function validateDecision(round,form){const fd=new FormData(form);if(round<=2){const choice=String(fd.get('choice')||'');if(!LC_ROUNDS[round-1].choices.some(c=>c[0]===choice))throw Error('Selecciona una decisión.');const microtask=String(fd.get('microtask')||'').trim();if(round===1&&choice==='later'&&microtask.length<10)throw Error('Escribe al menos diez caracteres para indicar cómo retomarías la tarea mañana.');return {choice,microtask:round===1&&choice==='later'?microtask:''};}
 const words=[0,1,2,3].map(i=>String(fd.get('w'+i)||''));if(words.some((word,i)=>!LC_ROUNDS[round-1].words[i].includes(word)))throw Error('Selecciona una palabra en cada grupo.');const message=String(fd.get('message')||'').trim();if(message.length<12||message.length>200)throw Error('El mensaje debe tener entre 12 y 200 caracteres.');return {words,text:message,initial:initialMessage(round)};}

/**
 * La API cliente devuelve permission-denied tanto si falló la sala como si se
 * rechazó el lote de respuesta+evento. Consultamos únicamente documentos
 * permitidos al participante para ofrecer una causa específica sin exponer
 * datos de otros estudiantes ni fingir que la respuesta quedó guardada.
 */
async function diagnoseDecisionFailure(error,round){
 console.error('La ley y la cultura · fallo al registrar respuesta', {
   operation:'guardar-respuesta',round,code:error?.code||'sin-codigo',
   roomStatus:S.room?.status,roomRound:S.room?.round,phase:S.room?.phase
 },error);
 if(error?.code!=='permission-denied'){failure(error);return;}
 let diagnostic='La sala está activa, pero Firestore rechazó guardar la decisión. Es posible que las reglas publicadas no correspondan a la versión actual de esta ronda.';
 try{
   if(!S.auth.currentUser){diagnostic='La sesión del participante ya no está activa. Ingresa de nuevo a la sala.';}
   else{
     const room=await roomRef().get({source:'server'});
     if(!room.exists)diagnostic='No existe la sala en Firebase. Comprueba el código.';
     else if(room.data().status!=='active'||room.data().round!==round||room.data().phase!=='write'){
       diagnostic='El facilitador cambió o pausó la ronda antes de que se registrara tu decisión.';
     }else{
       const assigned=await roomRef().collection('assignments').doc(uid()).get({source:'server'});
       if(!assigned.exists)diagnostic='Tu participación no tiene un mensaje cultural asignado. Pide al facilitador que te asigne antes de continuar.';
       else {
         const prior=await roomRef().collection('responses').doc(uid()+'_'+round).get({source:'server'});
         if(prior.exists&&room.data().reopenRound!==round)
           diagnostic='Esta ronda ya tiene una respuesta guardada y no ha sido reabierta por el facilitador.';
         else diagnostic='La sala y tu asignación están correctas. Firestore rechazó la escritura de la respuesta: comprueba que las reglas publicadas sean las últimas del proyecto.';
       }
     }
   }
 }catch(checkError){console.warn('No fue posible completar la comprobación de lectura',checkError?.code);diagnostic='No se pudo confirmar el estado de la sala en Firebase. Revisa la conexión y las reglas publicadas.';}
 let notice=$('saveDiagnosis');
 if(!notice){
   notice=document.createElement('div');
   notice.id='saveDiagnosis';notice.className='save-diagnosis';
   notice.setAttribute('role','alert');
   const form=$('decisionForm');
   if(form)form.after(notice);else $('studentActivity').append(notice);
 }
 notice.textContent='Tu respuesta NO se guardó. '+diagnostic+' (Paso: guardar respuesta · Ronda '+round+' · Código: '+String(error.code)+'). Puedes corregirlo y volver a pulsar Registrar decisión.';
 toast('No se guardó la decisión. Revisa la explicación debajo del formulario.',true);
}

async function submitDecision(e){e.preventDefault();const round=Number(e.target.dataset.round);try{if(S.room.status!=='active'||S.room.round!==round||S.room.phase!=='write')throw Error('El facilitador no ha habilitado esta ronda.');if(!S.myAssignment)throw Error('Aún no tienes condición asignada.');const answer=validateDecision(round,e.target),ref=roomRef().collection('responses').doc(uid()+'_'+round),old=S.myResponses[round],revision=old?old.revision+1:1;const durationMs=Math.max(0,Date.now()-S.startedAt);const data={uid:uid(),round,answer,durationMs,revision,reopenToken:S.room.reopenRound===round?S.room.reopenToken:0,createdAt:old?.createdAt||serverTime(),submittedAt:serverTime()};const batch=S.db.batch();batch.set(ref,data);const eventId=uid()+'_'+round+'_'+Date.now()+'_'+Math.floor(Math.random()*1e6);batch.set(roomRef().collection('response_events').doc(eventId),{uid:uid(),answerId:uid()+'_'+round,round,answer,durationMs,revision,recordedAt:serverTime()});await batch.commit();sessionStorage.removeItem(draftKey(round));toast('Tu respuesta quedó guardada.');renderStudent();}catch(error){await diagnoseDecisionFailure(error,round);}}
async function submitPeer(e){e.preventDefault();try{if(S.room.status!=='active'||S.room.round!==4||S.room.phase!=='review'||!S.peer)throw Error('La valoración anónima no está habilitada.');const choice=new FormData(e.target).get('perception');if(!['trust','uncertainty','pressure'].includes(choice))throw Error('Selecciona una percepción.');await roomRef().collection('perceptions').doc(uid()).set({uid:uid(),sourceUid:S.peer.sourceUid,perception:choice,durationMs:Math.max(0,Date.now()-S.startedAt),submittedAt:serverTime()});toast('Percepción guardada.');}catch(error){failure(error);}}
function labelPerception(id){return {trust:'Confianza',uncertainty:'Incertidumbre',pressure:'Presión'}[id]||'Sin respuesta';}
function countsForRound(round,condition){const subset=roundSubmitted(round).filter(d=>!condition||getAssignment(d.uid)?.condition===condition);const options=LC_ROUNDS[round-1].choices||[];return options.map(c=>({label:c[1],n:subset.filter(d=>d.answer?.choice===c[0]).length,denominator:subset.length}));}
function barsHtml(items){if(!items.length)return '<p class="muted">Las respuestas aparecerán aquí cuando se registren.</p>';return items.map(d=>'<div class="bar-row"><span>'+escapeHtml(d.label)+'</span><div class="bar-track"><span style="width:'+Math.max(0,Math.min(100,d.denominator?d.n*100/d.denominator:0))+'%"></span></div><b>'+d.n+' · '+pct(d.n,d.denominator)+'</b></div>').join('');}
function conditionTiming(items){if(items.length<2)return '<p class="muted">Tiempo promedio: muestra insuficiente</p>';return '<p class="muted">Tiempo promedio de respuesta: '+seconds(items.reduce((n,x)=>n+(Number(x.durationMs)||0),0)/items.length)+'</p>';}
function topConditionWords(items){const counts={};items.flatMap(x=>x.answer?.words||[]).forEach(w=>counts[w]=(counts[w]||0)+1);const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3);return top.length?'<p class="muted">Palabras frecuentes: '+top.map(([w,n])=>escapeHtml(w)+' ('+n+')').join(' · ')+'</p>':'';}
function compareHtml(round){const overall=roundSubmitted(round),a=overall.filter(x=>getAssignment(x.uid)?.condition==='A'),b=overall.filter(x=>getAssignment(x.uid)?.condition==='B');if(round<=2)return '<div class="compare-columns"><div class="compare-card"><h3>Mensaje A · '+a.length+' respuestas</h3>'+barsHtml(countsForRound(round,'A'))+conditionTiming(a)+'</div><div class="compare-card"><h3>Mensaje B · '+b.length+' respuestas</h3>'+barsHtml(countsForRound(round,'B'))+conditionTiming(b)+'</div></div>';return '<div class="compare-columns"><div class="compare-card"><h3>Mensaje A</h3><p>'+a.length+' mensajes creados de '+Object.values(S.assignments).filter(x=>x.condition==='A').length+' personas asignadas.</p>'+topConditionWords(a)+conditionTiming(a)+'</div><div class="compare-card"><h3>Mensaje B</h3><p>'+b.length+' mensajes creados de '+Object.values(S.assignments).filter(x=>x.condition==='B').length+' personas asignadas.</p>'+topConditionWords(b)+conditionTiming(b)+'</div></div>'+(overall.length?'<p class="muted">Los textos se analizan en la sección «Mensajes y percepciones».</p>':'');}
function observations(round){const entries=roundSubmitted(round);if(!entries.length)return 'Todavía no hay respuestas registradas para esta ronda.';if(round<=2){const options=countsForRound(round).sort((a,b)=>b.n-a.n);if(options.length>1&&options[0].n===options[1].n)return 'Las decisiones más frecuentes tienen la misma cantidad de respuestas ('+options[0].n+' cada una).';return options[0].n+' de '+entries.length+' participantes eligieron «'+options[0].label+'».';}return entries.length+' de '+participantsAssigned().length+' participantes construyeron una comunicación en esta ronda.';}
function liveMessageAssignments(round){
 if(round>2)return '';
 const assigned=S.participants.filter(p=>getAssignment(p.uid));
 const groups=['A','B'].map(group=>{
   const members=assigned.filter(p=>getAssignment(p.uid).condition===group);
   const names=members.length?members.map(p=>escapeHtml(p.name)).join(' · '):'Aún sin participantes';
   return '<div class="compare-card"><h3>Mensaje '+group+' · '+members.length+' personas</h3><p class="muted">'+escapeHtml(messageForCondition(round,group))+'</p><p class="muted">Asignado a: '+names+'</p></div>';
 });
 const groupCounts=['A','B'].map(g=>assigned.filter(p=>getAssignment(p.uid)?.condition===g).length);
 const warning=assigned.length>1&&groupCounts.some(n=>n===0)
  ?'<p class="assignment-warning">Solo hay participantes en una de las dos condiciones. Revisa si se usó una identidad repetida al ingresar.</p>':'';
 return '<details class="assignment-audit"><summary>Ver los dos mensajes y quién recibió cada uno</summary><div class="compare-columns">'+groups.join('')+'</div>'+warning+'</details>';
}
function liveRoundHtml(round){const items=roundSubmitted(round),phase=S.room.phase;if(round===4&&phase==='review'){const items=[{label:'Confianza',n:S.perceptions.filter(p=>p.perception==='trust').length,denominator:S.perceptions.length},{label:'Incertidumbre',n:S.perceptions.filter(p=>p.perception==='uncertainty').length,denominator:S.perceptions.length},{label:'Presión',n:S.perceptions.filter(p=>p.perception==='pressure').length,denominator:S.perceptions.length}];return '<p class="muted">'+S.perceptions.length+' valoraciones anónimas registradas.</p>'+barsHtml(items);}
 return liveMessageAssignments(round)+'<p class="muted">'+items.length+' respuestas guardadas. '+escapeHtml(observations(round))+'</p>'+(round<=2?barsHtml(countsForRound(round)):'<p>Los mensajes se conservan para su análisis y la conversación de cierre.</p>')+'<h3>Comparación de condiciones</h3>'+compareHtml(round);}
function individualDetails(p){const data=[1,2,3,4].map(r=>{const row=getAnswer(r,p.uid),edits=S.events.filter(e=>e.uid===p.uid&&e.round===r).sort((a,b)=>a.revision-b.revision);return '<p><strong>Ronda '+r+':</strong> '+(row?escapeHtml(safeChoice(row.answer,r))+' · '+seconds(row.durationMs):'Pendiente')+'</p>'+(edits.length>1?'<p class="muted">Historial: '+edits.map(e=>'versión '+e.revision+' ('+escapeHtml(timeLabel(e.recordedAt))+')').join(' · ')+'</p>':'');}).join('');return data;}
function individualsHtml(round){if(!S.participants.length)return '<p class="muted">Los participantes aparecerán aquí al ingresar.</p>';const sorted=S.participants.slice().sort((a,b)=>a.name.localeCompare(b.name,'es'));return '<div class="scroll-table"><table><thead><tr><th>Estudiante</th><th>Condición</th><th>Decisión</th><th>Tiempo</th><th>Estado</th></tr></thead><tbody>'+sorted.map(p=>{const ans=getAnswer(round,p.uid),condition=getAssignment(p.uid)?.condition||'Sin asignar';return '<tr><td><details><summary>'+escapeHtml(p.name)+'</summary><div class="individual-detail">'+individualDetails(p)+'</div></details></td><td>'+escapeHtml(condition)+'</td><td>'+escapeHtml(ans?safeChoice(ans.answer,round):'—')+'</td><td>'+seconds(ans?.durationMs)+'</td><td>'+escapeHtml(ans?'Respondió':'Pendiente')+'</td></tr>';}).join('')+'</tbody></table></div>';}
function roundStats(round){const entries=roundSubmitted(round);return {entries,assigned:participantsAssigned().length,conditionA:entries.filter(d=>getAssignment(d.uid)?.condition==='A'),conditionB:entries.filter(d=>getAssignment(d.uid)?.condition==='B')};}
function findings(){const results=[];const one=roundStats(1);if(one.conditionA.length&&one.conditionB.length){const a=one.conditionA.filter(d=>d.answer?.choice==='continue').length,b=one.conditionB.filter(d=>d.answer?.choice==='continue').length;results.push('En la ronda 1, continuaron la actividad '+a+' de '+one.conditionA.length+' personas con el mensaje A y '+b+' de '+one.conditionB.length+' con el mensaje B.');}const two=roundStats(2);if(two.entries.length){const best=countsForRound(2).sort((a,b)=>b.n-a.n)[0];results.push('En la ronda 2, '+best.n+' de '+two.entries.length+' respuestas eligieron «'+best.label+'».');}if(S.perceptions.length){const sorted=[['trust','Confianza'],['uncertainty','Incertidumbre'],['pressure','Presión']].map(a=>({label:a[1],n:S.perceptions.filter(p=>p.perception===a[0]).length})).sort((a,b)=>b.n-a.n);results.push('En la ronda 4, «'+sorted[0].label+'» fue registrada en '+sorted[0].n+' de '+S.perceptions.length+' valoraciones recibidas.');}return results.slice(0,3);}
function reportRoundHtml(round){const data=LC_ROUNDS[round-1],stat=roundStats(round),messages=round<=2?'<div class="compare-columns"><div class="message-card"><strong>Mensaje A</strong><p>'+escapeHtml(data.A)+'</p></div><div class="message-card"><strong>Mensaje B</strong><p>'+escapeHtml(data.B)+'</p></div></div>':'<div class="message-card"><strong>Comunicación inicial</strong><p>'+escapeHtml(data.initial)+'</p></div>';let extra='';
 if(round===1){const done=stat.entries.filter(x=>x.answer?.choice==='later'&&x.answer?.microtask.trim());extra='<p class="muted">'+done.length+' planes para retomar la tarea mañana, entre '+stat.entries.length+' respuestas registradas.</p>';}
 if(round>2&&stat.entries.length)extra='<div class="individual-detail"><h3>Mensajes originales y modificados</h3>'+stat.entries.map(row=>'<div class="message-card"><strong>'+escapeHtml(S.participants.find(p=>p.uid===row.uid)?.name||'Participante')+'</strong><p><small>Original:</small> '+escapeHtml(row.answer?.initial||data.initial)+'</p><p><small>Creado:</small> '+escapeHtml(row.answer?.text||'')+'</p><p class="muted">Palabras elegidas: '+escapeHtml((row.answer?.words||[]).join(' · '))+'</p></div>').join('')+'</div>';
 return '<details data-round-report="'+round+'"><summary>'+escapeHtml(roundTitle(round))+' <span class="muted">'+stat.entries.length+' de '+stat.assigned+' respuestas ('+pct(stat.entries.length,stat.assigned)+')</span></summary><div class="round-inner"><p>'+escapeHtml(data.question)+'</p>'+messages+'<h3>Distribución de respuestas</h3>'+(round<=2?barsHtml(countsForRound(round)):'<p class="muted">'+stat.entries.length+' comunicaciones guardadas.</p>')+'<h3>Comparación A y B</h3>'+compareHtml(round)+extra+'<div class="summary-text">'+escapeHtml(observations(round))+'</div><div class="message-card"><strong>Lectura jurídica · '+escapeHtml(data.legal)+'</strong><p>'+escapeHtml(data.brief)+'</p><strong>Pregunta para conversar</strong><p>'+escapeHtml(data.reflection)+'</p></div><div class="individual-detail"><h3>Respuestas individuales</h3>'+individualsHtml(round)+'</div></div></details>';}
function textFrequency(texts){const skip=new Set(['para','como','esta','esto','este','estas','estos','entre','desde','sobre','habra','haber','seran','seria','tienen','tiene','todos','todas','continuaran','continuidad','empleador','empleadores','trabajo','contratos','laborales','cambio','organizacion','informacion','personas','nuestro','nuestra','porque','donde','cuales','cuando','siendo','tambien','conforme','aplicable','siguiente','siguientes','pasos']);const counts={};texts.join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/[a-z]{4,}/g)?.forEach(w=>{if(!skip.has(w))counts[w]=(counts[w]||0)+1;});return Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,8);}
function textAnalysisHtml(){const records=[...roundSubmitted(3),...roundSubmitted(4)];if(!records.length)return '<p class="muted">Los mensajes y sus patrones aparecerán aquí después de las rondas 3 y 4.</p>';const allWords=records.flatMap(r=>r.answer?.words||[]),freq={};allWords.forEach(w=>freq[w]=(freq[w]||0)+1);const selected=Object.entries(freq).sort((a,b)=>b[1]-a[1]);const repeated=textFrequency(records.map(r=>r.answer?.text||''));const ratings=[['trust','Confianza'],['uncertainty','Incertidumbre'],['pressure','Presión']].map(([key,label])=>({label,n:S.perceptions.filter(p=>p.perception===key).length,denominator:S.perceptions.length}));return '<h3>Palabras seleccionadas</h3><div class="chips">'+selected.map(([word,n])=>'<span class="chip">'+escapeHtml(word)+' · '+n+'</span>').join('')+'</div><h3>Expresiones frecuentes en los textos</h3><div class="chips">'+repeated.map(([word,n])=>'<span class="chip">'+escapeHtml(word)+' · '+n+'</span>').join('')+'</div><p class="muted">Conteos descriptivos de palabras, sin clasificación automática ni juicios sobre las personas.</p><h3>Percepción recibida de otro participante</h3>'+barsHtml(ratings);}
function renderReport(){const has=!!S.room;$('noReport').classList.toggle('hidden',has);$('reportContent').classList.toggle('hidden',!has);if(!has)return;const complete=[1,2,3,4].reduce((n,r)=>n+roundSubmitted(r).length,0),base=participantsAssigned().length;const finished=base?Math.round(100*complete/(4*base)):0;$('reportName').textContent=S.room.title;$('reportDate').textContent='Sala '+S.code+' · '+timeLabel(S.room.createdAt)+' · '+(S.room.status==='completed'?'Finalizada':'En curso');$('reportMetrics').innerHTML=addMetric('Participantes',S.participants.length,'De '+base+' asignados')+addMetric('Rondas',S.room.status==='completed'?'4 de 4':S.room.round+' de 4','Progreso de respuestas: '+finished+' %')+addMetric('Respuestas',complete,'De '+(base*4)+' posibles')+addMetric('Condiciones A / B',Object.values(S.assignments).filter(a=>a.condition==='A').length+' / '+Object.values(S.assignments).filter(a=>a.condition==='B').length,'Asignación individual');
 const list=findings();$('findings').innerHTML=list.length?list.map(f=>'<div class="finding">'+escapeHtml(f)+'</div>').join(''):'<p class="muted">Los hallazgos aparecerán a partir de las respuestas reales de la sesión. No se generan conclusiones sin datos.</p>';
 const open=[...document.querySelectorAll('#roundReports details[open]')].map(d=>d.dataset.roundReport);$('roundReports').innerHTML=LC_ROUNDS.map((_,i)=>reportRoundHtml(i+1)).join('');open.forEach(r=>{const el=document.querySelector('[data-round-report="'+r+'"]');if(el)el.open=true;});$('textAnalysis').innerHTML=textAnalysisHtml();document.body.classList.toggle('projecting',S.projecting);$('projectButton').textContent=S.projecting?'Salir de proyección':'Proyectar sin nombres';
}
function bind(){document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.back)));$('hostEntry').addEventListener('click',()=>show('hostLoginView'));$('loginForm').addEventListener('submit',hostLogin);$('joinForm').addEventListener('submit',joinRoom);$('hostLogout').addEventListener('click',()=>logout().catch(failure));$('createForm').addEventListener('submit',createRoom);$('resumeForm').addEventListener('submit',resumeRoom);$('refreshHistory').addEventListener('click',refreshHistory);document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));$('historyList').addEventListener('click',async e=>{const button=e.target.closest('[data-room]');if(button)try{await openHostRoom(button.dataset.room);setTab('report');}catch(error){failure(error);}});$('liveActions').addEventListener('click',e=>{const button=e.target.closest('[data-action]');if(button)handleLiveAction(button.dataset.action);});$('reopenBtn').addEventListener('click',()=>reopen().catch(failure));$('openReport').addEventListener('click',()=>setTab('report'));$('projectButton').addEventListener('click',()=>{S.projecting=!S.projecting;renderReport();});$('copyCode').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(joinUrl());toast('Enlace copiado.');}catch{toast(joinUrl());}});$('studentActivity').addEventListener('submit',event=>{if(event.target.id==='decisionForm')submitDecision(event);if(event.target.id==='peerForm')submitPeer(event);});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.mode==='host'&&S.room)void verifyRoster(true);});window.addEventListener('focus',()=>{if(S.mode==='host'&&S.room&&Date.now()-S.roster.verifiedAt>3500)void verifyRoster(true);});$('joinCode').value=(new URLSearchParams(location.search).get('sala')||'').toUpperCase();}
function init(){try{
  if(!window.FIREBASE_CONFIG?.projectId)throw Error('No se encontró la configuración Firebase de la Arena de práctica.');
  // Cada experiencia usa una instancia con su propia clave de autenticación.
  // La persistencia por pestaña impide que entrar como estudiante cierre el panel
  // del facilitador en otra pestaña del mismo navegador.
  const app=firebase.apps.find(a=>a.name===LC_FIREBASE_APP)
    ||firebase.initializeApp(window.FIREBASE_CONFIG,LC_FIREBASE_APP);
  S.auth=firebase.auth(app);
  S.db=firebase.firestore(app);
  S.authReady=S.auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(async error=>{
    console.warn('Sesión por pestaña no disponible; usando sesión en memoria.',error?.code);
    await S.auth.setPersistence(firebase.auth.Auth.Persistence.NONE);
  });
  S.authReady.catch(failure);
  bind();show('landing');
}catch(e){failure(e);}}
document.addEventListener('DOMContentLoaded',init);