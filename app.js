'use strict';
{
/* ---------- Textos: nada vem pronto. O texto e o título são colocados na mão a cada uso. ---------- */
const $=id=>document.getElementById(id);
// Se o celular guardou uma página antiga e baixou este script novo, as duas não combinam e os botões
// param de responder. Nesse caso recarrega a página uma vez, buscando a versão nova.
const V='17';
if(document.querySelector('meta[name=tp-v]')?.content!==V){
  let again=false;try{again=sessionStorage.getItem('tp-rl')===V;sessionStorage.setItem('tp-rl',V)}catch(e){}
  if(!again){location.replace(location.pathname+'?r='+Date.now());throw new Error('recarregando')}
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('tp-'+k);return v==null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem('tp-'+k,v)}catch(e){}}};
const stage=$('stage'),txt=$('txt'),tabs=$('tabs'),play=$('play'),cnt=$('count'),toastEl=$('toast');

// Apaga os textos que versões antigas guardavam no navegador.
try{localStorage.removeItem('tp-scripts');localStorage.removeItem('tp-cur')}catch(e){}
// Os textos ficam guardados no aparelho: o celular recarrega a página sozinho quando você sai do app
// ou demora, e o texto não pode sumir por isso. Somem só quando você exclui, ou após 24 h sem uso.
const TXT_KEY='tp-textos',TXT_TTL=24*3600*1000;
let S=[];
try{
  const o=JSON.parse(localStorage.getItem(TXT_KEY)||'null');
  if(o&&Array.isArray(o.S)&&Date.now()-o.t<TXT_TTL)S=o.S;
  if(!S.length){const old=JSON.parse(sessionStorage.getItem('tp-scripts')||'[]');if(Array.isArray(old))S=old}
}catch(e){S=[]}
const saveScripts=()=>{
  const j=JSON.stringify({t:Date.now(),S});
  try{localStorage.setItem(TXT_KEY,j)}catch(e){}
  try{sessionStorage.setItem('tp-scripts',JSON.stringify(S))}catch(e){}
};
if(S.length)saveScripts(); // usar o app renova o prazo
let cur=0;
let toastT=0;
// Registro de diagnóstico: o que o app fez, passo a passo, para mostrar no botão "Diagnóstico".
let LOG=[];try{LOG=JSON.parse(sessionStorage.getItem('tp-log')||'[]')}catch(e){}
function dlog(m){
  const d=new Date();
  LOG.push(d.toTimeString().slice(0,8)+' '+m);if(LOG.length>80)LOG=LOG.slice(-80);
  try{sessionStorage.setItem('tp-log',JSON.stringify(LOG))}catch(e){}
}
const trk=s=>s?s.getTracks().map(t=>t.kind[0]+':'+t.readyState+(t.muted?'/mudo':'')).join(' '):'sem câmera';
function toast(msg,ms=3500){dlog('AVISO: '+msg);toastEl.textContent=msg;toastEl.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>toastEl.classList.remove('on'),ms)}

/* ---------- Palavras: cada palavra do texto vira um alvo para o acompanhamento por voz ---------- */
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'');
let W=[],wi=0,shownWi=-1; // W: palavras do texto; wi: próxima palavra a ser falada
const wrap=s=>s.split(/(\s+)/).map(t=>/\S/.test(t)&&norm(t)?`<span class="w">${esc(t)}</span>`:esc(t)).join('');
function markWords(){
  if(shownWi===wi)return;
  for(let i=0;i<W.length;i++){W[i].el.classList.toggle('done',i<wi);W[i].el.classList.toggle('now',i===wi)}
  shownWi=wi;
}
function setWord(i){wi=Math.max(0,Math.min(i,W.length));markWords()}

/* ---------- Renderização ---------- */
function renderTabs(){
  tabs.innerHTML=S.map((s,i)=>`<button class="tab" data-i="${i}" aria-pressed="${i===cur}">${esc(s.t)}${s.d?`<small>${esc(s.d)}</small>`:''}</button>`).join('');
}
function renderText(){
  if(!S.length){
    txt.innerHTML=`<div class="empty"><p>Coloque o título e o texto do vídeo para começar.</p><button class="b go" type="button" data-act="new">＋ Colar texto do vídeo</button></div>`;
    W=[];wi=0;shownWi=-1;setPos(0);syncButtons?.();return;
  }
  txt.innerHTML=S[cur].p.map(([k,v])=>k==='hook'
    ?`<p class="hook"><span class="cue">Gancho: firme, olhando para a lente</span>${wrap(v)}</p>`
    :`<p>${wrap(v)}</p>`).join('');
  W=[...txt.querySelectorAll('.w')].map(el=>({el,n:norm(el.textContent)}));
  wi=0;shownWi=-1;markWords();
  setPos(0);
}
function select(i){
  if(busy())return toast('Conclua a gravação antes de trocar de roteiro');
  cur=S.length?Math.min(Math.max(0,i),S.length-1):0;renderTabs();renderText();syncButtons();
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
}

/* ---------- Rolagem: posição em ponto flutuante aplicada por transform ---------- */
let pos=0,scrolling=false,last=0;
const padTop=()=>parseFloat(getComputedStyle(txt).paddingTop)||0;
// Para quando a última linha chega à linha de leitura, no topo.
const maxPos=()=>{
  const l=txt.lastElementChild;if(!l)return 0;
  const cs=getComputedStyle(txt),lh=parseFloat(cs.fontSize)*1.35;
  return Math.max(0,l.offsetTop+l.offsetHeight-lh-parseFloat(cs.paddingTop)-txt.offsetTop);
};
function setPos(p){pos=Math.min(Math.max(0,p),maxPos());txt.style.transform=`translate3d(0,${-pos}px,0)`}
// Posição que coloca a linha da palavra i na linha de leitura.
const wordPos=i=>{const w=W[Math.min(i,W.length-1)];return w?w.el.offsetTop-txt.offsetTop-padTop()-4:pos};
const wordAtPos=p=>{for(let i=0;i<W.length;i++)if(wordPos(i)>=p-6)return i;return W.length};
const speed=()=>+$('spd').value*14; // px por segundo
const voiceMode=()=>$('mode').value==='voz';
function tick(t){
  if(!scrolling)return;
  const dt=last?Math.min(.1,(t-last)/1000):0;last=t;
  if(engine==='speech'){
    // Segue a fala: a linha da próxima palavra a ser dita vai suavemente para a linha de leitura.
    const tg=Math.min(wordPos(wi),maxPos());
    if(Math.abs(tg-pos)>.5)setPos(pos+(tg-pos)*Math.min(1,dt*5));
    speechWatch(dt);
  }else if(engine==='vad'){
    // Plano B: o texto anda enquanto há voz e para no silêncio.
    const tk=talking();
    if(tk)setPos(pos+speed()*dt);
    if(tk!==talkingNow){talkingNow=tk;syncButtons()}
  }else{
    setPos(pos+speed()*dt);
    if(pos>=maxPos()){pauseScroll();if(!recording())stopAll();return} // gravando: o texto para no fim e a gravação segue até Concluir
  }
  requestAnimationFrame(tick);
}
function resumeScroll(){if(scrolling)return;scrolling=true;last=0;requestAnimationFrame(tick);syncButtons()}
function pauseScroll(){scrolling=false;syncButtons()}

/* ---------- Acompanhamento por voz ----------
   1º: reconhecimento de fala do navegador (pt-BR) casa o que você diz com as palavras do texto.
   2º (se o reconhecimento não existir ou falhar): o texto anda enquanto há voz no microfone. */
let talkingNow=false;
let engine='auto',recog=null,srBroken=false,srHeardAt=0,voicedS=0;
let ac=null,an=null,anSrc=null,anBuf=null,noise=.004,lastVoice=0,micExtra=null;
const getSR=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
function lev1(a,b){ // distância de edição até 1
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0;while(i<a.length&&a[i]===b[i])i++;
  return a.slice(i+1)===b.slice(i+1)||a.slice(i)===b.slice(i+1)||a.slice(i+1)===b.slice(i);
}
function same(a,b){
  if(!a||!b)return false;if(a===b)return true;
  if(a.length>=4&&b.length>=4&&(a.startsWith(b)||b.startsWith(a)))return true;
  return a.length>=5&&b.length>=5&&lev1(a,b);
}
// Recebe o que foi ouvido e avança wi até a palavra que casa com o fim da fala.
function hear(text){
  const heard=text.split(/\s+/).map(norm).filter(Boolean);
  if(!heard.length||!W.length)return;
  const tail=heard.slice(-6);
  let best=-1,bestScore=0;
  const from=Math.max(0,wi-2),to=Math.min(W.length-1,wi+40);
  for(let j=from;j<=to;j++){
    if(!same(tail[tail.length-1],W[j].n))continue;
    let s=0,k=tail.length-1,p=j;
    while(k>=0&&p>=0&&p>j-12){
      if(same(tail[k],W[p].n)){s+=W[p].n.length>=4?1.5:1;k--;p--}
      else if(p>0&&same(tail[k],W[p-1].n))p--; // palavra do texto pulada
      else k--;                                 // palavra falada fora do texto
    }
    const score=s-Math.max(0,j-wi)*.04;
    if(score>bestScore){bestScore=score;best=j}
  }
  if(best<0)return;
  const jump=best-wi;
  // Saltos curtos bastam uma palavra; saltos longos precisam de uma sequência que confirme.
  if(jump<=3?bestScore>=1:bestScore>=2.5)setWord(Math.max(wi,best+1));
}
function setupMeter(track){
  if(!ac||!track)return;
  try{
    anSrc?.disconnect();
    anSrc=ac.createMediaStreamSource(new MediaStream([track]));
    an=ac.createAnalyser();an.fftSize=1024;anBuf=new Float32Array(an.fftSize);
    anSrc.connect(an);noise=.004;lastVoice=0;
  }catch(e){an=null}
}
function level(){
  if(!an)return 0;
  an.getFloatTimeDomainData(anBuf);
  let s=0;for(let i=0;i<anBuf.length;i++)s+=anBuf[i]*anBuf[i];
  return Math.sqrt(s/anBuf.length);
}
function talking(){
  const l=level(),now=performance.now();
  if(l<noise)noise=l;else noise+=(l-noise)*.002; // piso de ruído se ajusta ao ambiente
  if(l>Math.max(.012,noise*2.5))lastVoice=now;
  return now-lastVoice<450;
}
// Se o reconhecimento não devolve nada enquanto há voz, troca para o plano B.
function speechWatch(dt){
  if(!an)return;
  if(talking())voicedS+=dt;
  if(voicedS>6&&performance.now()-srHeardAt>6000)toVad('O reconhecimento de voz não respondeu. Agora o texto anda enquanto você fala e para quando você para.');
}
function srStart(){
  const SR=getSR();
  if(!SR||srBroken)return false;
  let r;
  try{r=new SR();r.lang='pt-BR';r.continuous=true;r.interimResults=true;r.maxAlternatives=1}catch(e){return false}
  r.onresult=e=>{
    if(recog!==r)return;
    srHeardAt=performance.now();voicedS=0;
    if(!scrolling)return;
    let t='';for(let i=Math.max(0,e.results.length-3);i<e.results.length;i++)t+=' '+e.results[i][0].transcript;
    hear(t);
  };
  r.onerror=e=>{
    if(recog!==r)return;
    if(['not-allowed','service-not-allowed','audio-capture','language-not-supported','network'].includes(e.error)){
      srBroken=true;toVad(e.error==='network'?'O reconhecimento de voz precisa de internet. Agora o texto anda enquanto você fala.':'O navegador não liberou o reconhecimento de voz. Agora o texto anda enquanto você fala.');
    }
  };
  r.onend=()=>{ // o navegador encerra depois de silêncios: religa enquanto a sessão durar
    if(recog!==r)return;
    setTimeout(()=>{if(recog===r&&session){try{r.start()}catch(e){}}},150);
  };
  recog=r;srHeardAt=performance.now();voicedS=0;
  try{r.start()}catch(e){recog=null;return false}
  return true;
}
function srStop(){const r=recog;recog=null;if(r){try{r.abort()}catch(e){try{r.stop()}catch(e2){}}}}
function toVad(msg){
  if(engine!=='speech')return;
  srStop();
  engine=an?'vad':'auto';
  if(engine==='auto')msg='Sem acesso ao microfone para acompanhar a voz. O texto vai rolar sozinho.';
  toast(msg,7000);syncButtons();
}
// Prepara o medidor de voz (no gesto do usuário, exigência do iPhone para o áudio).
// Gravando no celular: liga o medidor de voz 1 s depois do início da gravação, sem pedir microfone de
// novo. Se o medidor não funcionar ou mexer na câmera/microfone, é desligado e o texto rola sozinho.
let meterT=0;
function lateMeter(){
  clearTimeout(meterT);
  meterT=setTimeout(()=>{
    if(!session||engine!=='vad'||!recording())return;
    const tr=stream?.getAudioTracks().find(t=>t.readyState==='live');
    try{ac=new (window.AudioContext||window.webkitAudioContext)();ac.resume?.()}catch(e){ac=null}
    if(ac&&tr)setupMeter(tr);
    dlog('medidor de voz: '+(an?'ligado, áudio '+ac.state:'não ligou'));
    if(!an)return vadFail();
    const bad=()=>{if(session&&engine==='vad'){dlog('medidor mexeu na captura');vadFail()}};
    stream.getTracks().forEach(t=>t.addEventListener('mute',bad,{once:true}));
    meterT=setTimeout(()=>{if(session&&engine==='vad'&&ac&&ac.state!=='running'){dlog('áudio do medidor '+ac.state);vadFail()}},2000);
  },1000);
}
function vadFail(){
  if(engine!=='vad')return;
  engine='auto';
  try{anSrc?.disconnect()}catch(e){}anSrc=null;an=null;
  try{ac?.close?.()}catch(e){}ac=null;
  toast('Neste aparelho não deu para acompanhar a voz durante a gravação. O texto vai rolar sozinho, na velocidade escolhida.',7000);
  syncButtons();
}
function audioUnlock(){
  try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume?.()}catch(e){ac=null}
}
async function prepareVoice(){
  let tr=stream?.getAudioTracks().find(t=>t.readyState==='live');
  if(!tr){
    try{micExtra=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});tr=micExtra.getAudioTracks()[0]}
    catch(e){tr=null}
  }
  if(tr){
    setupMeter(tr);
    tr.addEventListener('mute',()=>{if(engine==='speech'){srBroken=true;toVad('O reconhecimento de voz disputou o microfone com a gravação. Desliguei o reconhecimento: agora o texto anda enquanto você fala.')}});
  }
}
// No celular, o reconhecimento de fala do navegador toma o microfone e derruba a câmera/gravação.
// Por isso, gravando no celular, o texto segue a voz pelo som do microfone da própria gravação.
const speechAllowed=()=>!(isPhone&&camWanted());
function beginFollow(){
  if(!voiceMode()){engine='auto';return}
  if(speechAllowed()&&srStart())engine='speech';
  else if(an||!speechAllowed())engine='vad'; // no celular o medidor liga depois que a gravação começa
  else{engine='auto';toast('Sem acesso ao microfone para acompanhar a voz. O texto vai rolar sozinho.',6000)}
}
function endFollow(){
  srStop();engine='auto';talkingNow=false;clearTimeout(meterT);
  if(!speechAllowed()){try{ac?.close?.()}catch(e){}ac=null}
  try{anSrc?.disconnect()}catch(e){}anSrc=null;an=null;
  if(micExtra){stopTracks(micExtra);micExtra=null}
  try{ac?.suspend?.()}catch(e){}
}

/* ---------- Câmera e gravação ---------- */
const cam=$('cam'),camwrap=$('camwrap'),camb=$('camb'),camwarn=$('camwarn');
let stream=null,rec=null,chunks=[],countT=0,wakeLock=null,lastFrame=0,frameWatch=0;
const camWanted=()=>store.get('cam','1')==='1';
const recording=()=>!!rec&&rec.state!=='inactive';
let session=false; // true do início da contagem até concluir
const busy=()=>session||recording()||!!countT;

// Pede a câmera no formato escolhido. Celulares leem largura/altura com o sensor "deitado" e giram a
// imagem conforme o aparelho, então neles o pedido vai invertido. Depois conferimos o que chegou e só
// pedimos de novo se ainda veio trocado.
const isPhone=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent));
const AUDIO={echoCancellation:true,noiseSuppression:true,autoGainControl:true};
function constraints(portrait){
  const long=1920,short=1080;
  const w=portrait?short:long,h=portrait?long:short;
  return {video:{facingMode:'user',width:{ideal:w},height:{ideal:h},frameRate:{ideal:30,max:30}},audio:AUDIO};
}
const wantPortrait=()=>$('fmt').value==='v';
async function attach(s){
  cam.srcObject=s;camwrap.hidden=false;
  try{await cam.play()}catch(e){}
  for(let i=0;i<30&&!cam.videoWidth;i++)await new Promise(r=>setTimeout(r,50));
  return {w:cam.videoWidth,h:cam.videoHeight};
}
const stopTracks=s=>{try{s.getTracks().forEach(t=>t.stop())}catch(e){}};
async function getStream(){
  const want=wantPortrait();
  let ask=isPhone?!want:want;
  let s=await navigator.mediaDevices.getUserMedia(constraints(ask));
  let d=await attach(s);
  if(d.w&&d.h&&d.w!==d.h&&(d.h>d.w)!==want){
    try{
      const s2=await (stopTracks(s),navigator.mediaDevices.getUserMedia(constraints(!ask)));
      s=s2;d=await attach(s);
    }catch(e){s=await navigator.mediaDevices.getUserMedia(constraints(ask));d=await attach(s)}
  }
  if(d.w&&d.h&&d.w!==d.h&&(d.h>d.w)!==want)toast(want?'Esta câmera só entrega imagem horizontal; o vídeo sairá na horizontal.':'Esta câmera só entrega imagem vertical; o vídeo sairá na vertical.',6000);
  return s;
}
function hookEnded(s,t){
  t.addEventListener('ended',()=>{
    if(stream!==s)return; // faixa de uma câmera antiga
    dlog(t.kind+' encerrado pelo navegador');
    if(recording()){toast('A câmera ou o microfone foi desligado. Salvei o que foi gravado.',6000);finishRec()}
    else if(t.kind==='video')camOff();
  });
}
let camOpening=null,camErr='';
function camOn(){
  if(stream){
    const v=stream.getVideoTracks()[0];
    if(v&&v.readyState==='live')return Promise.resolve(true);
    if(recording())return Promise.resolve(true);
    stopTracks(stream);stream=null;cam.srcObject=null; // câmera morta ou congelada: abre de novo
  }
  if(camOpening)return camOpening; // nunca abre a câmera duas vezes ao mesmo tempo
  camOpening=(async()=>{
    if(!navigator.mediaDevices?.getUserMedia){toast('Este navegador não libera a câmera aqui. Abra pelo endereço https.',6000);return false}
    let s;dlog('abrindo câmera');camErr='';syncButtons();
    try{s=await getStream()}
    catch(e){
      cam.srcObject=null;camwrap.hidden=true;dlog('falha câmera: '+e.name+' '+e.message);
      camErr=e.name==='NotAllowedError'?'Câmera bloqueada pelo navegador. Toque aqui para tentar de novo. Se não abrir, libere câmera e microfone para este site nos ajustes do navegador.':'A câmera não abriu ('+(e.name||'erro')+'). Toque aqui para tentar de novo.';
      toast(e.name==='NotAllowedError'?'Permissão da câmera negada. Libere câmera e microfone nas configurações do navegador.':'Não consegui abrir a câmera: '+(e.message||e.name),6000);
      return false;
    }
    stream=s;dlog('câmera aberta '+cam.videoWidth+'x'+cam.videoHeight+' '+trk(s));
    s.getTracks().forEach(t=>{hookEnded(s,t);t.addEventListener('mute',()=>dlog(t.kind+' ficou mudo'));t.addEventListener('unmute',()=>dlog(t.kind+' voltou'))});
    watchFrames();
    return true;
  })().finally(()=>{camOpening=null;syncButtons()});
  syncButtons();
  return camOpening;
}
function camOff(){
  if(recording())return;
  if(stream)stopTracks(stream);
  stream=null;cam.srcObject=null;camwrap.hidden=true;cancelAnimationFrame(frameWatch);syncButtons();
}
// Vigia de quadros: avisa se a câmera parar de mandar imagem (o sintoma "trava e fica só o áudio").
function watchFrames(){
  lastFrame=performance.now();
  const mine=stream;
  if('requestVideoFrameCallback' in HTMLVideoElement.prototype){
    const f=()=>{lastFrame=performance.now();if(stream===mine)cam.requestVideoFrameCallback(f)};
    cam.requestVideoFrameCallback(f);
  }else{
    let lt=-1;const f=()=>{if(stream!==mine)return;if(cam.currentTime!==lt){lt=cam.currentTime;lastFrame=performance.now()}frameWatch=requestAnimationFrame(f)};f();
  }
}
setInterval(()=>{camwarn.hidden=!(stream&&!document.hidden&&!$('res').open&&performance.now()-lastFrame>2000)},1000);

function pickType(){
  if(!window.MediaRecorder)return null;
  const list=['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  return list.find(t=>{try{return MediaRecorder.isTypeSupported(t)}catch(e){return false}})||'';
}
function startRec(){
  const type=pickType();
  if(type===null){toast('Este navegador não grava vídeo. Use Chrome ou Safari atualizados.',6000);return false}
  if(recording())return true;
  chunks=[];
  const tries=[{...(type?{mimeType:type}:{}),videoBitsPerSecond:6e6,audioBitsPerSecond:128e3},type?{mimeType:type.split(';')[0]}:null,{}].filter(Boolean);
  let r=null,err=null;
  for(const o of tries){
    try{r=new MediaRecorder(stream,o);r.start(1000);break} // pedaços de 1 s: não acumula tudo num buffer só
    catch(e){err=e;r=null}
  }
  if(!r){toast('Não consegui iniciar a gravação: '+(err?.message||err?.name||'erro desconhecido'),7000);return false}
  rec=r;dlog('gravando '+(r.mimeType||'tipo padrão')+' '+trk(stream));
  r.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  r.onstop=()=>showResult(r);
  r.onerror=e=>{toast('Erro na gravação: '+(e.error?.message||'desconhecido'),6000)};
  return true;
}

/* Cronômetro da sessão: conta a partir do fim da contagem, gravando ou só rolando o texto. */
let clockT0=0,clockTimer=0;
function clockStart(isRec){
  clockT0=Date.now();
  $('rec').hidden=false;$('rec').classList.toggle('paused',!isRec);
  clearInterval(clockTimer);clockTimer=setInterval(clockDraw,200);clockDraw();
}
function clockDraw(){
  const s=Math.max(0,Math.floor((Date.now()-clockT0)/1000));
  $('rect').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
function clockStop(){clearInterval(clockTimer);clockTimer=0;$('rec').hidden=true}

let stopGuard=0;
function finishRec(){
  if(!recording())return;
  const r=rec;
  try{r.requestData()}catch(e){}
  try{r.stop()}catch(e){}
  // Se o navegador não avisar que terminou, monta o vídeo assim mesmo.
  clearTimeout(stopGuard);stopGuard=setTimeout(()=>{if(rec===r)showResult(r)},3000);
}
let resUrl='',takeSaved=false,delOnClose=false;
// Depois de baixar o vídeo, fechar a tela apaga o texto dele da tela principal.
function markSaved(){takeSaved=true;$('rclose').textContent='Fechar e apagar o texto';dlog('vídeo baixado')}
function showResult(r){
  if(rec!==r)return; // já tratado
  clearTimeout(stopGuard);
  const full=r.mimeType||chunks[0]?.type||'video/mp4';
  const type=full.split(';')[0]||'video/mp4';
  const blob=new Blob(chunks,{type});dlog('gravação encerrada: '+chunks.length+' pedaços, '+(blob.size/1048576).toFixed(2)+' MB');chunks=[];rec=null;
  stopAll();
  camOff(); // solta câmera e microfone antes de tocar o vídeo; reabrem ao fechar esta tela
  if(!blob.size){toast('Nada foi gravado. Tente de novo.',5000);return}
  const ext=type.includes('mp4')?'mp4':'webm';
  const name=`${(S[cur]?.t||'video').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').toLowerCase()||'video'}-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')}.${ext}`;
  if(resUrl)URL.revokeObjectURL(resUrl);
  resUrl=URL.createObjectURL(blob);
  const v=$('resv');
  v.src=resUrl+'#t=0.001'; // mostra o primeiro quadro em vez de tela preta
  v.load();
  $('rdl').href=resUrl;$('rdl').download=name;
  $('resinfo').textContent=`${(blob.size/1048576).toFixed(1)} MB · ${ext.toUpperCase()}`;
  let file=null;try{file=new File([blob],name,{type})}catch(e){}
  const canShare=!!(file&&navigator.canShare&&navigator.canShare({files:[file]}));
  $('rshare').hidden=!canShare;
  takeSaved=false;delOnClose=false;$('rclose').textContent='Descartar';
  $('rshare').onclick=()=>navigator.share({files:[file],title:name}).then(markSaved).catch(()=>{});
  const dlg=$('res');
  if(dlg.showModal){if(!dlg.open)dlg.showModal()}else dlg.setAttribute('open','');
}
$('res').addEventListener('close',()=>{
  const v=$('resv');v.pause();v.removeAttribute('src');v.load();
  if(resUrl){URL.revokeObjectURL(resUrl);resUrl=''}
  if(delOnClose&&S.length){
    dlog('texto apagado após baixar: '+S[cur].t);
    S.splice(cur,1);saveScripts();cur=Math.min(cur,Math.max(0,S.length-1));renderTabs();renderText();
  }
  delOnClose=false;
  // Pronto para a próxima tomada: texto no começo e câmera ligada.
  setPos(0);setWord(0);
  if(!stream&&camWanted())camOn();
  syncButtons();
});
async function requestWake(){try{wakeLock=await navigator.wakeLock?.request('screen')}catch(e){wakeLock=null}}
function releaseWake(){try{wakeLock?.release()}catch(e){}wakeLock=null}
// Ao sair do app, o celular congela ou desliga a câmera. Ao voltar, religa do zero para o botão
// Gravar nunca ficar preso numa câmera morta.
function refreshCam(){
  if(busy()||starting||$('res').open||!camWanted())return;
  const v=stream?.getVideoTracks()[0];
  if(stream&&v&&v.readyState==='live'){cam.play().catch(()=>{});return} // câmera viva: não mexe
  camOff();camOn();
}
window.addEventListener('pageshow',e=>{if(e.persisted){dlog('página restaurada');refreshCam()}});
document.addEventListener('visibilitychange',()=>{
  dlog(document.hidden?'saiu do app':'voltou ao app '+trk(stream));
  if(!document.hidden)refreshCam();
  if(document.visibilityState==='visible'&&busy())requestWake();
  if(document.hidden&&recording())toast('Mantenha o teleprompter na tela durante a gravação.',5000);
});
window.addEventListener('error',e=>toast((dlog('ERRO '+(e.filename||'').split('/').pop()+':'+e.lineno),'')+'Erro no app: '+(e.message||'desconhecido'),8000));
window.addEventListener('unhandledrejection',e=>toast('Erro no app: '+(e.reason?.message||e.reason||'desconhecido'),8000));

/* ---------- Fluxo principal ---------- */
let starting=false;
const withTimeout=(p,ms,msg)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error(msg)),ms))]);
async function start(){
  if(busy()||starting||$('res').open)return; // um toque duplo não dispara duas contagens
  dlog('toque em Gravar: textos='+S.length+' câmera='+(camWanted()?trk(stream):'desligada')+' modo='+$('mode').value);
  if(!S.length){openEditor(-1);return}
  if(voiceMode()&&speechAllowed())audioUnlock();
  starting=true;syncButtons();
  const withCam=camWanted();
  let ok=true;
  try{
    if(withCam)ok=await withTimeout(camOn(),15000,'A câmera não respondeu. Feche a aba, abra de novo e permita câmera e microfone.');
  }catch(e){ok=false;toast(e.message||'Não consegui abrir a câmera.',7000)}
  // O acompanhamento por voz é opcional: se falhar, a gravação começa assim mesmo.
  if(ok&&voiceMode()&&speechAllowed()){try{await withTimeout(prepareVoice(),6000,'')}catch(e){}}
  starting=false;
  if(!ok){syncButtons();return}
  // Cada tomada começa do início do texto.
  setPos(0);setWord(0);
  session=true;document.body.classList.add('playing');requestWake();
  beginFollow(); // o reconhecimento já começa a ouvir durante a contagem
  let n=3;cnt.style.display='grid';cnt.textContent=n;
  const id=setInterval(()=>{
    n--;if(n>0){cnt.textContent=n;return}
    clearInterval(id);if(countT===id)countT=0;cnt.style.display='none';
    if(!session)return;
    let isRec=false;
    if(withCam){
      if(!stream){stopAll();toast('O navegador desligou a câmera antes de gravar. Toque em Gravar de novo.',6000);camOn();return}
      if(!startRec()){stopAll();return}
      isRec=true;
    }
    if(isRec&&engine==='vad'&&!an)lateMeter();
    clockStart(isRec);
    resumeScroll();
  },1000);
  countT=id;
  syncButtons();
}
function stopAll(){
  if(countT){clearInterval(countT);countT=0;cnt.style.display='none'}
  if(recording()){finishRec();pauseScroll();$('lstop').textContent='Salvando…';return} // showResult chama stopAll de novo
  session=false;pauseScroll();endFollow();releaseWake();clockStop();
  document.body.classList.remove('playing');
  syncButtons();
}
function togglePlay(){busy()?stopAll():start()}
function toggleScroll(){if(countT||!session)return;scrolling?pauseScroll():resumeScroll()}
function syncButtons(){
  document.body.classList.toggle('camon',!!stream);
  // Aviso visível sempre que a câmera não está na tela, com o motivo e um toque para resolver.
  const cs=$('camstate');
  cs.hidden=!!stream||busy();
  cs.textContent=!camWanted()?'A câmera está desligada. Toque aqui para ligar.':camOpening?'Abrindo câmera… se o navegador perguntar, toque em Permitir.':camErr||'A câmera não está ligada. Toque aqui para ligar.';
  document.body.classList.toggle('voz',voiceMode());
  const rc=recording()||(countT&&camWanted());
  play.textContent=starting?'Abrindo câmera…':busy()?'■ Concluir':(camWanted()?'● Gravar':'▶ Começar');
  $('editb').hidden=!S.length;
  $('newb').textContent=S.length?'＋ Colar texto novo':'＋ Colar texto do vídeo';
  camb.setAttribute('aria-pressed',camWanted());
  camb.textContent=camWanted()?'Câmera ligada':'Câmera desligada';
  camb.disabled=starting||busy();
  $('fmt').disabled=!camWanted()||busy()||starting;
  $('mode').disabled=busy()||starting;
  $('lpause').textContent=scrolling?'❚❚ Pausar texto':'▶ Continuar texto';
  $('lstop').textContent=rc?'■ Concluir gravação':'■ Parar';
  const vs=$('vstat');
  vs.hidden=!(session&&voiceMode());
  vs.textContent=engine==='speech'?'🎙 Seguindo sua fala':engine==='vad'?(talkingNow?'🎙 Ouvindo você':'🎙 Esperando você falar'):'Rolagem automática';
  vs.classList.toggle('off',!scrolling);
}

/* ---------- Toque, arraste e roda do mouse no texto ---------- */
let drag=null;
stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={y:e.clientY,p:pos,moved:false,wasScrolling:scrolling};stage.setPointerCapture(e.pointerId)});
stage.addEventListener('pointermove',e=>{
  if(!drag)return;const dy=e.clientY-drag.y;
  if(Math.abs(dy)>8&&!drag.moved){drag.moved=true;if(scrolling)pauseScroll()}
  if(drag.moved)setPos(drag.p-dy);
});
// Depois de arrastar, a voz continua a partir do ponto onde o texto ficou.
const resync=()=>setWord(wordAtPos(pos));
stage.addEventListener('pointerup',()=>{
  if(!drag)return;const d=drag;drag=null;
  if(!d.moved){if(busy())toggleScroll()}
  else{resync();if(d.wasScrolling)resumeScroll()}
});
stage.addEventListener('pointercancel',()=>{const d=drag;drag=null;if(d&&d.moved){resync();if(d.wasScrolling)resumeScroll()}});
stage.addEventListener('wheel',e=>{e.preventDefault();setPos(pos+e.deltaY);resync()},{passive:false});

/* ---------- Editor de roteiros ---------- */
const ed=$('ed');let edIdx=-1;
function openEditor(i){
  edIdx=i;const s=i>=0?S[i]:{t:'',d:'',p:[]};
  $('edh').textContent=i>=0?'Editar texto':'Novo texto';
  $('edt').value=s.t;$('edd').value=s.d||'';
  $('edx').value=s.p.map(x=>x[1]).join('\n\n');
  $('edk').checked=i<0||s.p[0]?.[0]==='hook';
  $('eddel').hidden=i<0;
  ed.showModal();
}
ed.addEventListener('close',()=>{
  const v=ed.returnValue;
  if(v==='save'){
    const paras=$('edx').value.split(/\n\s*\n/).map(x=>x.replace(/\s*\n\s*/g,' ').trim()).filter(Boolean);
    if(!paras.length)return;
    const p=paras.map((x,j)=>[j===0&&$('edk').checked?'hook':'',x]);
    const t=$('edt').value.trim(),d=$('edd').value.trim();
    if(!t)return;
    if(edIdx>=0)Object.assign(S[edIdx],{t,d,p});
    else{S.push({id:'r'+Date.now().toString(36),t,d,p});edIdx=S.length-1}
    saveScripts();cur=edIdx;select(cur);
  }else if(v==='del'&&edIdx>=0){
    if(!confirm(`Excluir o texto "${S[edIdx].t}"?`))return;
    S.splice(edIdx,1);saveScripts();select(Math.min(edIdx,S.length-1));
  }
});

/* ---------- Ligações ---------- */
tabs.addEventListener('click',e=>{
  const b=e.target.closest('.tab');if(!b)return;
  select(+b.dataset.i);
});
play.addEventListener('click',togglePlay);
$('newb').addEventListener('click',()=>{if(!busy())openEditor(-1)});
$('editb').addEventListener('click',()=>{if(!busy()&&S.length)openEditor(cur)});
txt.addEventListener('click',e=>{if(e.target.closest('[data-act=new]')&&!busy())openEditor(-1)});
$('lpause').addEventListener('click',toggleScroll);
$('lstop').addEventListener('click',stopAll);
$('back').addEventListener('click',()=>{if(!busy()){pauseScroll();setPos(0);setWord(0)}});
camb.addEventListener('click',()=>{
  const on=!camWanted();store.set('cam',on?'1':'0');
  if(on)camOn();else camOff();
  syncButtons();setHint();
});
$('fmt').addEventListener('change',e=>{store.set('fmt',e.target.value);if(stream&&!busy()){camOff();camOn()}});
$('mode').addEventListener('change',e=>{store.set('mode',e.target.value);syncButtons();setHint()});
$('mir').addEventListener('click',e=>{const on=document.body.classList.toggle('mirror');e.currentTarget.setAttribute('aria-pressed',on);store.set('mir',on?'1':'0')});
$('fs').addEventListener('click',()=>{try{const d=document;if(d.fullscreenElement)d.exitFullscreen();else d.documentElement.requestFullscreen?.()?.catch?.(()=>toast('Tela cheia indisponível neste navegador'))}catch(e){}});
$('spd').addEventListener('input',e=>{$('spdo').textContent=e.target.value;store.set('spd',e.target.value)});
$('fnt').addEventListener('input',e=>setFont(e.target.value));
$('rclose').addEventListener('click',()=>{delOnClose=takeSaved;$('res').close()});
$('rdl').addEventListener('click',markSaved);
$('camstate').addEventListener('click',()=>{dlog('toque no aviso da câmera');store.set('cam','1');camOn();syncButtons();setHint()});
$('diagb').addEventListener('click',()=>{
  $('diagx').value='Teleprompter v'+V+'\n'+navigator.userAgent+'\ntela '+innerWidth+'x'+innerHeight+' · agora: '+trk(stream)+'\n\n'+LOG.join('\n');
  $('diag').showModal();
});
$('diagc').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText($('diagx').value);toast('Copiado. Cole na conversa.')}catch(e){$('diagx').select();toast('Selecione o texto e copie.')}
});
$('rnext').addEventListener('click',()=>{$('res').close();start()});
function setFont(v){
  const r=pos/Math.max(1,maxPos());
  txt.style.fontSize=v+'px';document.documentElement.style.setProperty('--fs',v+'px');
  $('fnto').textContent=v;store.set('fnt',v);setPos(r*maxPos());
}
function setHint(){
  $('hint').textContent=voiceMode()
    ?(speechAllowed()?'O texto anda conforme você fala. Toque no texto para pausar; arraste para pular um trecho.':'O texto anda enquanto você fala e para quando você para. A velocidade ajusta o ritmo.')
    :'Toque no texto para pausar ou continuar. Arraste para ajustar. Teclado: espaço inicia e pausa, setas mudam a velocidade.';
}
function bumpSpeed(d){const s=$('spd');s.value=Math.min(10,Math.max(1,+s.value+d));s.dispatchEvent(new Event('input'))}
document.addEventListener('keydown',e=>{
  if(e.target.closest?.('input,textarea,select,dialog'))return;
  if(e.code==='Space'){e.preventDefault();busy()?toggleScroll():start()}
  else if(e.key==='Escape'&&busy()){stopAll()}
  else if(e.key==='ArrowUp'||e.key==='ArrowRight'){e.preventDefault();bumpSpeed(1)}
  else if(e.key==='ArrowDown'||e.key==='ArrowLeft'){e.preventDefault();bumpSpeed(-1)}
  else if(e.key==='PageDown'){setPos(pos+stage.clientHeight*.4);resync()}
  else if(e.key==='PageUp'){setPos(pos-stage.clientHeight*.4);resync()}
});
window.addEventListener('resize',()=>setPos(pos));

/* ---------- Início ---------- */
$('spd').value=store.get('spd',4);$('spdo').textContent=$('spd').value;
$('fmt').value=store.get('fmt','v');
$('mode').value=store.get('mode','voz');
if(store.get('mir','0')==='1'){document.body.classList.add('mirror');$('mir').setAttribute('aria-pressed','true')}
cur=0;
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
// O app sempre abre com a câmera ligada: desligar vale só até fechar ou recarregar a página.
store.set('cam','1');
dlog('--- app aberto v'+V+' ---');
renderTabs();renderText();
$('fnt').value=store.get('fnt',innerWidth<600?36:52);setFont($('fnt').value);
setHint();syncButtons();
// Liga a câmera já na abertura, para enquadrar antes de gravar. Se o navegador exigir um toque antes,
// liga no primeiro toque na tela.
if(camWanted()){
  camOn();
  const first=()=>{if(camWanted()&&!stream&&!busy())camOn()};
  document.addEventListener('pointerdown',first,{once:true,capture:true});
}
}
