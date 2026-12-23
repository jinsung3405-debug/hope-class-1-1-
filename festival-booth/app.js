// 명단은 로그인 뒤 서버에서 받는다. 이 파일에는 학생 정보나 암호를 넣지 않는다.
let ROSTER={},ready=false;
const PRIZES=[1,11,111];
const KEY='hope-booth-2026',$=i=>document.getElementById(i),MOODS=['재밌었어요','신기했어요','어려웠어요','또 올래요'];
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const blank=()=>({booth:'2026 무안희망중 해람제 1-1반',added:[],visits:{}});
const freeNo=d=>{const u=new Set(Object.values(d.visits).map(v=>v.no));let n=1;while(u.has(n))n++;return n};
// 매번 저장소에서 새로 읽어 다른 탭에서 남긴 기록을 덮어쓰지 않는다
function load(){const r=localStorage.getItem(KEY),d=r?{...blank(),...JSON.parse(r)}:blank();
 // k: 기록 고유번호. 두 기기가 같은 순간에 남긴 기록도 구분한다
 Object.values(d.visits).forEach(v=>v.k=v.k||'t'+v.t);return d}
function change(fn){const d=load();if(fn(d)===false)return false;localStorage.setItem(KEY,JSON.stringify(d));S=d;return true}
let S,cls='1-1',view='list',cur=null,okTimer,msgTimer;
const people=c=>[...ROSTER[c].map(([n,name])=>({id:c+'-'+n,c,n,name})),...S.added.filter(a=>a.c===c)];
const all=()=>Object.keys(ROSTER).flatMap(people);
const p2=n=>String(n).padStart(2,'0');
const hm=t=>{const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes())};
const full=t=>{const d=new Date(t);return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${hm(t)}`};
const label=s=>s.n==null?'추가':s.n+'번';
function say(t){$('msg').textContent=t;$('msg').hidden=false;clearTimeout(msgTimer);msgTimer=setTimeout(()=>$('msg').hidden=true,3500)}
function safe(fn){try{return change(fn)}catch(e){say('저장하지 못했어요. 선생님께 알려 주세요.');return false}}

function title(){if($('booth').textContent!==S.booth)for(const h of['booth','boothO'])$(h).replaceChildren(...S.booth.split(' ').flatMap((w,i)=>{const e=el('span','wd');e.append(...[...w].map(c=>el('i','',c)));return i?[' ',e]:[e]}));}
function render(){
 if(!ready)return;
 const A=all(),V=S.visits;
 title();$('cnt').textContent=A.filter(s=>V[s.id]).length;$('tot').textContent=A.length;
 $('byg').textContent=['1','2','3'].map(g=>{const G=A.filter(s=>s.c[0]===g);return `${g}학년 ${G.filter(s=>V[s.id]).length}/${G.length}`}).join('   ');
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
 for(const v of['list','book','admin'])$('v-'+v).hidden=v!==view;
 if(view==='list'){
  $('classes').replaceChildren(...['1','2','3'].map(g=>{const d=el('div');d.append(el('div','grade',g+'학년'));const r=el('div','row');
   Object.keys(ROSTER).filter(c=>c[0]===g).forEach(c=>{const P=people(c),b=el('button','cls',c);b.append(el('small','',P.filter(s=>V[s.id]).length+'/'+P.length));b.setAttribute('aria-pressed',c===cls);b.onclick=()=>{cls=c;render()};r.append(b)});d.append(r);return d}));
  $('clsT').textContent=cls.replace('-','학년 ')+'반';
  $('names').replaceChildren(...people(cls).map(s=>{const v=V[s.id],li=el('li'),b=el('button','st'+(v?' done':'')),x=el('span','box'),t=el('span');
   x.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10l5 5 9-11" fill="none" stroke="currentColor" stroke-width="3.5"/></svg>';
   t.append(el('span','n',v?hm(v.t)+' 방문':label(s)),el('strong','',s.name));b.append(x,t);
   b.setAttribute('aria-label',`${label(s)} ${s.name}${v?', 방문 완료':''}`);b.onclick=()=>open(s);li.append(b);return li}));
 }
 if(view==='book'){
  const L=A.filter(s=>V[s.id]&&(V[s.id].m||V[s.id].s||V[s.id].e)).sort((a,b)=>V[b.id].t-V[a.id].t);
  $('bookE').hidden=!!L.length;
  $('book').replaceChildren(...L.map(s=>{const v=V[s.id],n=el('article','note'),w=PRIZES.includes(v.no);
   if(v.no)n.append(el('span','no'+(w?' win':''),v.no+'번째 방문'+(w?', 젤리 당첨':'')));
   if(v.s)n.append(drawing(v.s,s.name+' 학생의 서명'));
   if(v.m)n.append(el('p','',v.m));
   const f=el('footer');f.append(el('b','',`${s.c} ${s.name}`),el('span','',(v.e?v.e+', ':'')+hm(v.t)));n.append(f);return n}));
 }
 const pend=Object.values(V).filter(v=>v.p).length;
 $('wait').hidden=!pend;$('wait').textContent=`구글시트로 보내는 중인 기록 ${pend}건 (이 기기에는 저장됨)`;
 if(view==='admin'){
  $('prz').replaceChildren(...PRIZES.map(n=>{const s=A.find(s=>V[s.id]?.no===n);return el('li','',`${n}번째: ${s?`${s.c} ${label(s)} ${s.name} (${hm(V[s.id].t)})`:'아직 없음'}`)}));
  $('netS').textContent=netErr?`연결이 원활하지 않습니다. ${netErr} 기록은 이 기기에 보관했다가 자동으로 다시 보냅니다.`:`연결되어 있습니다.${lastSync?' 마지막 확인 '+hm(lastSync):''}`;
  const q=$('q').value.trim();
  const L=A.filter(s=>V[s.id]&&(s.c+' '+s.name).includes(q)).sort((a,b)=>V[b.id].t-V[a.id].t);
  $('vis').replaceChildren(...(L.length?L.map(s=>{const li=el('li','',`${hm(V[s.id].t)}  ${s.c} ${label(s)} ${s.name}`),b=el('button','btn bad','취소');b.setAttribute('aria-label',s.name+' 방문 취소');
   b.onclick=()=>{if(confirm(`${s.c} ${label(s)} ${s.name} 학생의 방문 기록과 방명록을 지울까요?`))remove(s.id,()=>say('방문을 취소했어요.'))};li.append(b);return li}):[el('li','',q?'검색 결과가 없어요.':'아직 방문한 학생이 없어요.')]));
  $('added').replaceChildren(...S.added.map(s=>{const li=el('li','',`${s.c} ${s.name}`),b=el('button','btn bad','빼기');
   b.onclick=()=>{if(confirm(`${s.name} 학생을 명단에서 뺄까요? 방문 기록도 함께 지워집니다.`))remove(s.id,()=>{safe(d=>{d.added=d.added.filter(a=>a.id!==s.id)});render()})};li.append(b);return li}));
 }
}

// 구글시트 연동: 요청을 한 줄로 세워 늦게 온 옛 응답이 새 기록을 덮지 않게 한다
let netErr='',lastSync=0,chain=Promise.resolve();
const clean=v=>({t:v.t,k:String(v.k||'t'+v.t).slice(0,40),e:String(v.e||'').slice(0,20),m:String(v.m||'').slice(0,60),s:/^[0-9a-z.]{0,16000}$/.test(v.s||'')?v.s||'':'',...(Number.isInteger(v.no)&&v.no>0?{no:v.no}:{})});
const ERR={sheet:'앱스스크립트가 응답하지 않습니다. 배포 주소와 액세스 권한(모든 사용자)을 확인해 주세요.',token:'SHEET_TOKEN과 앱스스크립트의 TOKEN이 다릅니다.',config:'Vercel 환경변수를 확인해 주세요.',teacher:'선생님 확인 시간이 지났습니다. 선생님 메뉴에 다시 들어가 주세요.',auth:'기기가 잠겼습니다.',password:'비밀번호가 맞지 않아요.'};
async function api(path,method='GET',body){
 let r,j;
 try{r=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(25000)});j=await r.json()}
 catch(e){throw Object.assign(Error('인터넷 연결을 확인해 주세요.'),{code:'net'})}
 if(!j.ok){if(j.error==='auth')lock();throw Object.assign(Error(ERR[j.error]||'잠시 후 다시 해 주세요.'),{code:j.error})}
 return j}
function call(op,extra={}){const job=chain.then(()=>run(op,extra));chain=job.catch(()=>{});return job}
async function run(op,extra){
 if(!ready)return;const d0=load();
 const who=new Map([...Object.keys(ROSTER).flatMap(c=>ROSTER[c].map(([n,name])=>[c+'-'+n,{c,n,name}])),...d0.added.map(a=>[a.id,a])]);
 const sent=op==='sync'?Object.entries(d0.visits).filter(([id,v])=>v.p&&who.has(id)).sort((a,b)=>a[1].t-b[1].t).slice(0,40):[];
 const have=Object.entries(d0.visits).filter(([,v])=>!v.p).map(([id,v])=>id+':'+v.k);
 let j;try{j=await api('sheet','POST',{op,...extra,have,records:sent.map(([id,v])=>{const w=who.get(id);return{id,c:w.c,n:w.n,name:w.name,t:v.t,k:v.k,e:v.e,m:v.m,s:v.s,no:v.no}})})}
 catch(e){netErr=e.message;render();throw e}
 netErr='';lastSync=Date.now();const wins=[];
 change(d=>{const next={};
  for(const r of j.visits){const id=String(r.id),o=d.visits[id];if(!Number.isFinite(r.t))continue;
   if(!who.has(id)&&!d.added.some(a=>a.id===id)){if(!ROSTER[r.c])continue;d.added.push({id,c:r.c,n:null,name:String(r.name||'')})}
   next[id]=clean(o&&o.k===r.k?{...o,no:r.no}:r);
   if(o&&o.p&&!o.no&&o.k===r.k&&PRIZES.includes(r.no))wins.push([id,r.no])}
  if(op!=='reset')for(const[id,v]of Object.entries(d.visits))if(v.p&&!next[id]&&id!==extra.id)next[id]=v;
  d.visits=next;d.ok=true});
 render();
 if(!$('sign').open)for(const[id,no]of wins){const s=all().find(s=>s.id===id);if(s)say(`${s.c} ${s.name} 학생이 ${no}번째 방문자예요. 젤리를 전해 주세요!`)}
}
const sync=()=>call('sync').then(()=>{if(Object.values(S.visits).some(v=>v.p))setTimeout(tick,1000)});
let ticking=false;async function tick(){if(ticking||document.hidden||!ready)return;ticking=true;try{await sync()}catch(e){}ticking=false}
setInterval(tick,15000);addEventListener('online',tick);document.addEventListener('visibilitychange',tick);
async function remove(id,then){
 try{await call('cancel',{id})}catch(e){say('취소하지 못했어요. '+e.message);return}
 then();render()}

// 서명판
const cv=$('cv'),cx=cv.getContext('2d');let last=null;
const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
// 서명은 점 하나를 4글자(36진수 x, y)로 저장한다. 최대 3000점이라 전교생이 그려도 저장 한도(약 5MB) 안에 든다
let ink='',pts=0;const MAXP=3000,b36=n=>n.toString(36).padStart(2,'0'),clamp=(n,m)=>Math.max(0,Math.min(m,Math.round(n)));
function clearPad(){cx.clearRect(0,0,cv.width,cv.height);ink='';pts=0;last=null}
function dot(p){if(pts>=MAXP)return;p=[clamp(p[0],539),clamp(p[1],209)];if(last&&Math.hypot(p[0]-last[0],p[1]-last[1])<4)return;
 cx.lineWidth=5;cx.lineCap=cx.lineJoin='round';cx.strokeStyle='#2f2f2d';cx.beginPath();cx.moveTo(...(last||p));cx.lineTo(...p);cx.stroke();
 if(!last&&ink)ink+='.';ink+=b36(p[0])+b36(p[1]);pts++;last=p}
function drawing(s,name){const N='http://www.w3.org/2000/svg',g=document.createElementNS(N,'svg'),h=document.createElementNS(N,'path');
 g.setAttribute('viewBox','0 0 540 210');g.setAttribute('role','img');g.setAttribute('aria-label',name);
 h.setAttribute('d',s.split('.').map(k=>{const a=(k.match(/.{4}/g)||[]).map(q=>parseInt(q.slice(0,2),36)+' '+parseInt(q.slice(2),36));return a.length?'M'+a[0]+'L'+(a.length>1?a.slice(1):a).join('L'):''}).join(''));
 for(const[k,v]of Object.entries({fill:'none',stroke:'currentColor','stroke-width':5,'stroke-linecap':'round','stroke-linejoin':'round'}))h.setAttribute(k,v);g.append(h);return g}
cv.onpointerdown=e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);last=null;dot(pos(e))};
cv.onpointermove=e=>{if(last)dot(pos(e))};
cv.onpointerup=cv.onpointercancel=()=>last=null;
$('clr').onclick=clearPad;

$('moods').append(...MOODS.map(m=>{const l=el('label'),i=el('input');i.type='radio';i.name='mood';i.value=m;l.append(i,el('span','',m));return l}));
function open(s){
 S=load();const v=S.visits[s.id];
 if(v){render();say(`${s.name} 학생은 ${hm(v.t)}에 이미 다녀갔어요. 한 사람당 한 번만 참여할 수 있어요.`);return}
 cur=s;$('signF').reset();clearPad();$('signE').textContent='';
 $('whoC').textContent=`${s.c.replace('-','학년 ')}반 ${label(s)}`;$('who').textContent=s.name+' 학생, 어서 와요!';$('sign').showModal();$('sign').scrollTop=0;
}
let busy=false;
function setBusy(b){busy=b;$('go').disabled=$('no').disabled=b;$('go').textContent=b?'저장하는 중…':'방문 도장 찍기'}
$('no').onclick=()=>$('sign').close();
$('sign').oncancel=e=>{if(busy)e.preventDefault()};
$('signF').onsubmit=async e=>{
 e.preventDefault();if(!cur||busy)return;const s=cur;let ok;
 const rec={t:Date.now(),k:'k'+Date.now().toString(36)+Math.random().toString(36).slice(2,12),e:new FormData($('signF')).get('mood')||'',m:$('txt').value.trim(),s:ink};
 try{ok=change(d=>{if(d.visits[s.id])return false;d.visits[s.id]={...rec,p:1}})}
 catch(x){$('signE').textContent='기록을 저장하지 못했어요. 선생님께 알려 주세요.';return}
 if(ok){setBusy(true);try{await call('sync')}catch(x){
  // 시트에 한 번도 연결된 적 없는 기기는 스스로 순번을 매겨 선물 안내를 하고, 연결되면 그 순번으로 올린다
  safe(d=>{const v=d.visits[s.id];if(d.ok||!v||v.no)return false;v.no=freeNo(d)})}setBusy(false);S=load();ok=S.visits[s.id]?.k===rec.k}
 cur=null;$('sign').close();if(!ready)return;
 if(!ok){S=load();render();say(s.name+' 학생은 이미 다녀갔어요.');return}
 render();done(s,S.visits[s.id].no);
};
function done(s,no){const win=PRIZES.includes(no);
 $('okDlg').classList.toggle('win',win);$('okS').hidden=win;$('okJ').toggleAttribute('hidden',!win);
 $('okT').textContent=win?`축하해요! ${no}번째 방문자예요`:s.name+' 학생, 고마워요!';
 $('okP').textContent=win?`${s.name} 학생, 이 화면을 선생님께 보여 주고 젤리를 받아 가세요.`:no?no+'번째 방문자로 기록했어요.':'이 기기에 저장했어요. 인터넷이 연결되면 순번이 정해져요.';
 $('okB').textContent=win?'젤리 받았어요':'다음 친구에게 넘기기';
 $('okDlg').showModal();$('okB').focus();clearTimeout(okTimer);if(!win)okTimer=setTimeout(()=>$('okDlg').close(),5000)}
$('okB').onclick=()=>$('okDlg').close();$('okDlg').onclose=()=>clearTimeout(okTimer);
$('okV').onclick=()=>{$('okDlg').close();view='book';render();scrollTo(0,0)};

document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
 if(b.dataset.v==='admin'&&view!=='admin'){$('pinG').reset();$('pinE').textContent='';$('pinD').showModal();return}
 view=b.dataset.v;S=load();render()});
$('pinX').onclick=()=>$('pinD').close();
$('pinG').onsubmit=async e=>{e.preventDefault();const g=$('pinGo');g.disabled=true;$('pinE').textContent='';
 try{await api('login','POST',{password:$('pinI').value});$('pinD').close();view='admin';S=load();$('q').value='';$('nameI').value=S.booth;render()}
 catch(x){$('pinE').textContent=x.message;$('pinI').select()}g.disabled=false};
$('q').oninput=render;

const stampName=()=>{const d=new Date();return `${d.getFullYear()}${p2(d.getMonth()+1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}`};
function save(name,text,type){const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
$('csv').onclick=()=>{S=load();
 const q=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
 const rows=[['순번','선물','학년','반','번호','이름','방문','방문 시각','소감','한마디'],...all().map(s=>{const v=S.visits[s.id],[g,c]=s.c.split('-');return[v?.no,PRIZES.includes(v?.no)?'젤리':'',g,c,s.n??'추가',s.name,v?'O':'',v?full(v.t):'',v?.e,v?.m]})];
 save(`부스방문기록_${stampName()}.csv`,'\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv;charset=utf-8')};
$('bak').onclick=()=>{S=load();save(`부스백업_${stampName()}.json`,JSON.stringify({app:KEY,added:S.added,visits:S.visits}),'application/json')};
$('res').onclick=()=>$('file').click();
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;let b;
 try{b=JSON.parse(await f.text());if(b.app!==KEY||!b.visits||!Array.isArray(b.added))throw 0}catch(x){say('이 부스의 백업 파일이 아니에요.');return}
 let n=0;if(safe(d=>{
  for(const a of b.added)if(ROSTER[a.c]&&!d.added.some(x=>x.id===a.id))d.added.push({id:String(a.id),c:a.c,n:null,name:String(a.name)});
  const ids=new Set([...Object.keys(ROSTER).flatMap(c=>ROSTER[c].map(r=>c+'-'+r[0])),...d.added.map(a=>a.id)]);
  for(const[id,v]of Object.entries(b.visits)){if(!ids.has(id)||!Number.isFinite(v?.t))continue;const o=d.visits[id];if(!o)n++;if(o)continue;
   const x=clean(v);if(!x.no||Object.values(d.visits).some(y=>y.no===x.no))x.no=freeNo(d);x.p=1;d.visits[id]=x}
 })){render();say(`백업을 합쳤어요. 새 방문 기록 ${n}명.`);tick()}};
$('addF').onsubmit=e=>{e.preventDefault();const name=$('addN').value.trim(),c=$('addC').value;if(!name)return;
 if(people(c).some(s=>s.name===name)&&!confirm(`${c}에 ${name} 학생이 이미 있어요. 그래도 추가할까요?`))return;
 if(safe(d=>{d.added.push({id:c+'-x'+Date.now(),c,n:null,name})})){$('addN').value='';render();say(`${c}에 ${name} 학생을 추가했어요.`)}};
$('nameF').onsubmit=e=>{e.preventDefault();const v=$('nameI').value.trim();if(v&&safe(d=>{d.booth=v})){render();say('부스 이름을 바꿨어요.')}};
$('rstF').onsubmit=e=>{e.preventDefault();if($('rstI').value.trim()!=='초기화'){say('‘초기화’라고 정확히 적어 주세요.');return} if(!confirm('모든 기기와 구글시트의 방문 기록을 비울까요?'))return;
 call('reset').then(()=>{$('rstI').value='';render();say('방문 기록을 모두 지웠어요.')},x=>say('초기화하지 못했어요. '+x.message))};
$('netB').onclick=async()=>{$('netB').disabled=true;try{await sync();say('구글시트와 연결되어 있어요.')}catch(x){say(x.message)}$('netB').disabled=false};
addEventListener('storage',e=>{if(e.key===KEY||e.key===null){S=load();render()}});

// 기기 잠금: 로그인하기 전에는 명단을 받지도, 그리지도 않는다
function show(on){for(const i of['nav','count'])$(i).hidden=!on;$('lock').hidden=on;if(!on)for(const i of['v-list','v-book','v-admin'])$(i).hidden=true}
function lock(){ready=false;ROSTER={};for(const i of['names','classes','book','vis','added','prz'])$(i).replaceChildren();
 for(const i of['sign','pinD','okDlg'])if($(i).open)$(i).close();show(false);$('lockI').focus()}
async function start(){const j=await api('roster');ROSTER=j.roster;cls=ROSTER[cls]?cls:Object.keys(ROSTER)[0];
 $('addC').replaceChildren(...Object.keys(ROSTER).map(c=>new Option(c,c)));view='list';ready=true;S=load();show(true);render();tick()}
$('lockF').onsubmit=async e=>{e.preventDefault();$('lockE').textContent='';$('lockB').disabled=true;
 try{await api('login','POST',{password:$('lockI').value});$('lockI').value='';await start()}catch(x){$('lockE').textContent=x.message}$('lockB').disabled=false};
$('out').onclick=async()=>{const n=Object.values(S.visits).filter(v=>v.p).length;
 if(!confirm(n?`아직 구글시트로 보내지 못한 기록이 ${n}건 있습니다. 그래도 잠글까요?`:'이 기기를 잠글까요?'))return;
 try{await api('login','DELETE');if(!n)localStorage.removeItem(KEY);lock()}catch(x){say(x.message)}};
S=load();title();
start().catch(x=>{lock();if(x.code!=='auth')$('lockE').textContent=x.message});
