'use strict';
{
/* ---------- Roteiros (padrão + os que você salvar ficam no navegador) ---------- */
const DEFAULTS=[
 {id:'pib',t:'1. PIB',d:'ter 08/12',p:[
  ['hook','Você sabia que o seu time já tem a desculpa perfeita para 2027? Saiu do IBGE semana passada: o PIB caiu 0,4%.'],
  ['','E essa notícia vai virar a explicação para todo mês ruim do ano que vem.'],
  ['','Mas faz um teste. Pega os últimos seis meses e olha só as três primeiras semanas de cada um.'],
  ['','Se a venda só aparece no fim do mês, mês bom, mês ruim, mês bom, o problema não é a economia. É uma etapa do seu processo que está travando.'],
  ['','Quem mede cada etapa sabe onde cortar e onde acelerar, mesmo num ano fraco. Quem não mede vai culpar o PIB.'],
  ['','Me conta aqui: o seu mês ruim começa em qual etapa? Prospecção, reunião, proposta ou fechamento?']]},
 {id:'comercial',t:'2. Comercial',d:'qui 10/12',p:[
  ['hook','Se eu soubesse disso antes, não teria perdido tanto tempo culpando vendedor.'],
  ['','Hoje, quando eu entro no comercial de uma empresa, o dono sempre quer que eu comece pelo time. Eu começo por três coisas que ninguém me mostra.'],
  ['','Primeira: as últimas dez propostas perdidas e o motivo de cada uma. Se o motivo é sempre preço, ninguém investigou de verdade.'],
  ['','Segunda: quanto tempo o lead espera pela primeira resposta. Lead que espera esfria.'],
  ['','Terceira: quem do time sabe explicar, do começo ao fim, como a venda acontece. Se só o dono sabe, o processo não existe.'],
  ['','Dá para fazer esse diagnóstico sozinho na segunda-feira. Me conta: qual dessas três a sua empresa não conseguiria me mostrar hoje?']]},
 {id:'vendedor',t:'3. Vendedor',d:'sex 11/12',p:[
  ['hook','Se o seu melhor vendedor pedir demissão amanhã, quanto da sua receita sai junto com ele?'],
  ['','Janeiro é o mês em que vendedor troca de empresa. E o dono costuma descobrir essa dependência no dia do aviso prévio.'],
  ['','Faz um teste em cada conta grande. Tem dois contatos do lado do cliente e dois do seu lado? O histórico está no CRM? A próxima ação está registrada?'],
  ['','Se alguma resposta for não, a carteira está na cabeça do vendedor. E ela vai embora com ele.'],
  ['','Isso não é desconfiança. É processo. É o que faz a receita ficar quando alguém sai.'],
  ['','Manda esse vídeo para o seu sócio antes do recesso.']]}
];

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('tp-'+k);return v==null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem('tp-'+k,v)}catch(e){}}};
const stage=$('stage'),txt=$('txt'),tabs=$('tabs'),play=$('play'),cnt=$('count'),toastEl=$('toast');

let S;
try{S=JSON.parse(store.get('scripts','null'))}catch(e){S=null}
if(!Array.isArray(S)||!S.length)S=structuredClone(DEFAULTS);
const saveScripts=()=>store.set('scripts',JSON.stringify(S));

let cur=0;
let toastT=0;
function toast(msg,ms=3500){toastEl.textContent=msg;toastEl.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>toastEl.classList.remove('on'),ms)}

/* ---------- Renderização ---------- */
function renderTabs(){
  tabs.innerHTML=S.map((s,i)=>`<button class="tab" data-i="${i}" aria-pressed="${i===cur}">${esc(s.t)}${s.d?`<small>${esc(s.d)}</small>`:''}</button>`).join('')
   +`<button class="tab add" data-act="edit">✎ Editar</button><button class="tab add" data-act="new">＋ Novo</button>`;
}
function renderText(){
  txt.innerHTML=S[cur].p.map(([k,v])=>k==='hook'
    ?`<p class="hook"><span class="cue">Gancho: firme, olhando para a lente</span>${esc(v)}</p>`
    :`<p>${esc(v)}</p>`).join('');
  setPos(0);
}
function select(i){
  if(busy())return toast('Conclua a gravação antes de trocar de roteiro');
  cur=i;store.set('cur',S[i].id);renderTabs();renderText();
  if(location.hash!=='#'+S[i].id)history.replaceState(null,'','#'+S[i].id);
}

/* ---------- Rolagem: posição em ponto flutuante aplicada por transform ----------
   Sem scrollTop inteiro (que trava em velocidades baixas) e sem briga com a rolagem nativa. */
let pos=0,scrolling=false,last=0;
const maxPos=()=>Math.max(0,txt.offsetHeight-stage.clientHeight*.45);
function setPos(p){pos=Math.min(Math.max(0,p),maxPos());txt.style.transform=`translate3d(0,${-pos}px,0)`}
const speed=()=>+$('spd').value*14; // px por segundo
function tick(t){
  if(!scrolling)return;
  const dt=last?Math.min(.1,(t-last)/1000):0;last=t; // limita saltos se a aba ficar em segundo plano
  setPos(pos+speed()*dt);
  if(pos>=maxPos()){pauseScroll();if(!recording())stopAll();return}
  requestAnimationFrame(tick);
}
function resumeScroll(){if(scrolling)return;scrolling=true;last=0;requestAnimationFrame(tick);syncButtons()}
function pauseScroll(){scrolling=false;syncButtons()}

/* ---------- Câmera e gravação ---------- */
const cam=$('cam'),camwrap=$('camwrap'),camb=$('camb'),camwarn=$('camwarn');
let stream=null,rec=null,chunks=[],recT0=0,recPausedMs=0,recTimer=0,countT=0,wakeLock=null,lastFrame=0,frameWatch=0;
const camWanted=()=>store.get('cam','1')==='1';
const recording=()=>!!rec&&rec.state!=='inactive';
let session=false; // true do início da contagem até concluir
const busy=()=>session||recording()||!!countT;

// Pede a câmera no formato escolhido. Celulares interpretam largura/altura com o sensor "deitado",
// então conferimos o que chegou e, se veio trocado, pedimos de novo com as medidas invertidas.
function constraints(portrait){
  const long=1920,short=1080;
  const w=portrait?short:long,h=portrait?long:short;
  return {
    video:{facingMode:'user',width:{ideal:w},height:{ideal:h},aspectRatio:{ideal:w/h},frameRate:{ideal:30,max:30},resizeMode:'crop-and-scale'},
    audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}
  };
}
const wantPortrait=()=>$('fmt').value==='v';
async function dims(s){
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.srcObject=s;
  try{await v.play()}catch(e){}
  for(let i=0;i<40&&!v.videoWidth;i++)await new Promise(r=>setTimeout(r,50));
  const d={w:v.videoWidth,h:v.videoHeight};v.pause();v.srcObject=null;return d;
}
async function getStream(){
  const want=wantPortrait();
  let s=await navigator.mediaDevices.getUserMedia(constraints(want));
  let d=await dims(s);
  if(d.w&&d.h&&(d.h>d.w)!==want){
    s.getTracks().forEach(t=>t.stop());
    s=await navigator.mediaDevices.getUserMedia(constraints(!want)); // medidas invertidas
    d=await dims(s);
  }
  if(d.w&&d.h&&(d.h>d.w)!==want)toast(want?'Esta câmera não grava na vertical; o vídeo sairá na horizontal.':'Esta câmera não grava na horizontal; o vídeo sairá na vertical.',6000);
  return s;
}
async function camOn(){
  if(stream)return true;
  if(!navigator.mediaDevices?.getUserMedia){toast('Este navegador não libera a câmera aqui. Abra pelo endereço https ou localhost.',6000);return false}
  try{stream=await getStream()}
  catch(e){
    stream=null;
    toast(e.name==='NotAllowedError'?'Permissão da câmera negada. Libere nas configurações do navegador.':'Não consegui abrir a câmera: '+(e.message||e.name),6000);
    return false;
  }
  cam.srcObject=stream;camwrap.hidden=false;
  try{await cam.play()}catch(e){}
  stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(recording()){toast('A câmera ou o microfone foi desligado. Salvei o que foi gravado.',6000);finishRec()}camOff()}));
  watchFrames();
  syncButtons();
  return true;
}
function camOff(){
  if(recording())return;
  if(stream)stream.getTracks().forEach(t=>t.stop());
  stream=null;cam.srcObject=null;camwrap.hidden=true;cancelAnimationFrame(frameWatch);syncButtons();
}
// Vigia de quadros: avisa se a câmera parar de mandar imagem (o sintoma "trava e fica só o áudio").
function watchFrames(){
  lastFrame=performance.now();
  if('requestVideoFrameCallback' in HTMLVideoElement.prototype){
    const f=()=>{lastFrame=performance.now();if(stream)cam.requestVideoFrameCallback(f)};
    cam.requestVideoFrameCallback(f);
  }else{
    let lt=-1;const f=()=>{if(!stream)return;if(cam.currentTime!==lt){lt=cam.currentTime;lastFrame=performance.now()}frameWatch=requestAnimationFrame(f)};f();
  }
}
setInterval(()=>{camwarn.hidden=!(stream&&!document.hidden&&performance.now()-lastFrame>2000)},1000);

function pickType(){
  if(!window.MediaRecorder)return null;
  const list=['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  return list.find(t=>MediaRecorder.isTypeSupported(t))||'';
}
function startRec(){
  const type=pickType();
  if(type===null){toast('Este navegador não grava vídeo. Use Chrome ou Safari atualizados.',6000);return false}
  chunks=[];
  try{rec=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),videoBitsPerSecond:8e6,audioBitsPerSecond:128e3})}
  catch(e){rec=new MediaRecorder(stream)}
  rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  rec.onstop=showResult;
  rec.onerror=e=>{toast('Erro na gravação: '+(e.error?.message||'desconhecido'),6000)};
  rec.start(1000); // entrega pedaços a cada 1 s: não acumula tudo num buffer só
  recT0=performance.now();recPausedMs=0;
  $('rec').hidden=false;$('rec').classList.remove('paused');
  recTimer=setInterval(updRecTime,250);updRecTime();
  return true;
}
function updRecTime(){
  if(!rec)return;
  const ms=(rec.state==='paused'?recPausedAt:performance.now())-recT0-recPausedMs;
  const s=Math.max(0,Math.floor(ms/1000));$('rect').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
let recPausedAt=0;
function finishRec(){
  if(!recording())return;
  try{rec.requestData()}catch(e){}
  rec.stop();
}
function showResult(){
  clearInterval(recTimer);$('rec').hidden=true;
  const type=(rec&&rec.mimeType)||chunks[0]?.type||'video/webm';
  const blob=new Blob(chunks,{type});chunks=[];rec=null;
  releaseWake();stopAll();
  if(!blob.size)return toast('Nada foi gravado.');
  const ext=type.includes('mp4')?'mp4':'webm';
  const name=`${(S[cur].t||'video').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').toLowerCase()}-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')}.${ext}`;
  const url=URL.createObjectURL(blob);
  const v=$('resv');v.src=url;
  $('rdl').href=url;$('rdl').download=name;
  $('resinfo').textContent=`${(blob.size/1048576).toFixed(1)} MB · ${ext.toUpperCase()}`;
  const file=new File([blob],name,{type});
  const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
  $('rshare').hidden=!canShare;
  $('rshare').onclick=()=>navigator.share({files:[file],title:name}).catch(()=>{});
  $('res').showModal();
  $('res').addEventListener('close',()=>{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url)},{once:true});
}
async function requestWake(){try{wakeLock=await navigator.wakeLock?.request('screen')}catch(e){wakeLock=null}}
function releaseWake(){try{wakeLock?.release()}catch(e){}wakeLock=null}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'&&busy())requestWake();
  if(document.hidden&&recording())toast('Mantenha o teleprompter na tela durante a gravação.',5000);
});

/* ---------- Fluxo principal ---------- */
async function start(){
  if(busy())return;
  const withCam=camWanted();
  if(withCam&&!(await camOn()))return;
  session=true;document.body.classList.add('playing');requestWake();
  let n=3;cnt.style.display='grid';cnt.textContent=n;
  countT=setInterval(()=>{
    n--;if(n>0){cnt.textContent=n;return}
    clearInterval(countT);countT=0;cnt.style.display='none';
    if(withCam&&stream&&!startRec()){stopAll();return}
    resumeScroll();
  },1000);
  syncButtons();
}
function stopAll(){
  if(countT){clearInterval(countT);countT=0;cnt.style.display='none'}
  if(recording()){finishRec();return} // showResult chama stopAll de novo
  session=false;pauseScroll();releaseWake();
  document.body.classList.remove('playing');
  syncButtons();
}
function togglePlay(){busy()?stopAll():start()}
function toggleScroll(){if(countT)return;scrolling?pauseScroll():resumeScroll()}
function syncButtons(){
  const rc=recording()||(countT&&camWanted());
  play.textContent=busy()?'■ Concluir':(camWanted()?'● Gravar':'▶ Rolar texto');
  camb.setAttribute('aria-pressed',camWanted());
  camb.textContent=camWanted()?'Câmera ligada':'Câmera desligada';
  $('fmt').disabled=!camWanted()||busy();
  $('lpause').textContent=scrolling?'❚❚ Pausar texto':'▶ Continuar texto';
  $('lstop').textContent=rc?'■ Concluir gravação':'■ Parar';
}

/* ---------- Toque, arraste e roda do mouse no texto ---------- */
let drag=null;
stage.addEventListener('pointerdown',e=>{drag={y:e.clientY,p:pos,moved:false,wasScrolling:scrolling};stage.setPointerCapture(e.pointerId)});
stage.addEventListener('pointermove',e=>{
  if(!drag)return;const dy=e.clientY-drag.y;
  if(Math.abs(dy)>8&&!drag.moved){drag.moved=true;if(scrolling)pauseScroll()}
  if(drag.moved)setPos(drag.p-dy);
});
stage.addEventListener('pointerup',()=>{
  if(!drag)return;const d=drag;drag=null;
  if(!d.moved){if(busy())toggleScroll()}
  else if(d.wasScrolling)resumeScroll();
});
stage.addEventListener('pointercancel',()=>{drag=null});
stage.addEventListener('wheel',e=>{e.preventDefault();setPos(pos+e.deltaY)},{passive:false});

/* ---------- Editor de roteiros ---------- */
const ed=$('ed');let edIdx=-1;
function openEditor(i){
  edIdx=i;const s=i>=0?S[i]:{t:'',d:'',p:[]};
  $('edh').textContent=i>=0?'Editar roteiro':'Novo roteiro';
  $('edt').value=s.t;$('edd').value=s.d||'';
  $('edx').value=s.p.map(x=>x[1]).join('\n\n');
  $('edk').checked=i<0||s.p[0]?.[0]==='hook';
  $('eddel').hidden=i<0||S.length<2;
  ed.showModal();
}
ed.addEventListener('close',()=>{
  const v=ed.returnValue;
  if(v==='save'){
    const paras=$('edx').value.split(/\n\s*\n/).map(x=>x.replace(/\s*\n\s*/g,' ').trim()).filter(Boolean);
    if(!paras.length)return;
    const p=paras.map((x,j)=>[j===0&&$('edk').checked?'hook':'',x]);
    const t=$('edt').value.trim()||'Roteiro',d=$('edd').value.trim();
    if(edIdx>=0)Object.assign(S[edIdx],{t,d,p});
    else{S.push({id:'r'+Date.now().toString(36),t,d,p});edIdx=S.length-1}
    saveScripts();cur=edIdx;select(cur);
  }else if(v==='del'&&edIdx>=0&&S.length>1){
    if(!confirm(`Excluir o roteiro "${S[edIdx].t}"?`))return;
    S.splice(edIdx,1);saveScripts();select(Math.min(edIdx,S.length-1));
  }
});

/* ---------- Ligações ---------- */
tabs.addEventListener('click',e=>{
  const b=e.target.closest('.tab');if(!b)return;
  if(b.dataset.act==='new'){if(!busy())openEditor(-1);return}
  if(b.dataset.act==='edit'){if(!busy())openEditor(cur);return}
  select(+b.dataset.i);
});
play.addEventListener('click',togglePlay);
$('lpause').addEventListener('click',toggleScroll);
$('lstop').addEventListener('click',stopAll);
$('back').addEventListener('click',()=>{if(!busy()){pauseScroll();setPos(0)}});
camb.addEventListener('click',()=>{
  const on=!camWanted();store.set('cam',on?'1':'0');
  if(on)camOn();else camOff();
  syncButtons();
});
$('fmt').addEventListener('change',e=>{store.set('fmt',e.target.value);if(stream){camOff();camOn()}});
$('mir').addEventListener('click',e=>{const on=document.body.classList.toggle('mirror');e.currentTarget.setAttribute('aria-pressed',on);store.set('mir',on?'1':'0')});
$('fs').addEventListener('click',()=>{try{const d=document;if(d.fullscreenElement)d.exitFullscreen();else d.documentElement.requestFullscreen?.()?.catch?.(()=>toast('Tela cheia indisponível neste navegador'))}catch(e){}});
$('spd').addEventListener('input',e=>{$('spdo').textContent=e.target.value;store.set('spd',e.target.value)});
$('fnt').addEventListener('input',e=>setFont(e.target.value));
$('rclose').addEventListener('click',()=>$('res').close());
function setFont(v){const r=pos/Math.max(1,maxPos());txt.style.fontSize=v+'px';$('fnto').textContent=v;store.set('fnt',v);setPos(r*maxPos())}
function bumpSpeed(d){const s=$('spd');s.value=Math.min(10,Math.max(1,+s.value+d));s.dispatchEvent(new Event('input'))}
document.addEventListener('keydown',e=>{
  if(e.target.closest?.('input,textarea,select,dialog'))return;
  if(e.code==='Space'){e.preventDefault();busy()?toggleScroll():start()}
  else if(e.key==='Escape'&&busy()){stopAll()}
  else if(e.key==='ArrowUp'||e.key==='ArrowRight'){e.preventDefault();bumpSpeed(1)}
  else if(e.key==='ArrowDown'||e.key==='ArrowLeft'){e.preventDefault();bumpSpeed(-1)}
  else if(e.key==='PageDown'){setPos(pos+stage.clientHeight*.4)}
  else if(e.key==='PageUp'){setPos(pos-stage.clientHeight*.4)}
});
window.addEventListener('hashchange',()=>{const i=S.findIndex(s=>'#'+s.id===location.hash);if(i>=0&&i!==cur)select(i)});
window.addEventListener('resize',()=>setPos(pos));

/* ---------- Início ---------- */
$('spd').value=store.get('spd',4);$('spdo').textContent=$('spd').value;
$('fmt').value=store.get('fmt','v');
if(store.get('mir','0')==='1'){document.body.classList.add('mirror');$('mir').setAttribute('aria-pressed','true')}
const h=S.findIndex(s=>'#'+s.id===location.hash),sv=S.findIndex(s=>s.id===store.get('cur',''));
cur=h>=0?h:(sv>=0?sv:0);
renderTabs();renderText();
$('fnt').value=store.get('fnt',innerWidth<600?36:52);setFont($('fnt').value);
syncButtons();
}
