(()=>{
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
/* [시작, 끝, 장소, 할 일, 지도 검색어] */
const stops=[
['11:00','11:20','홍익대학교 정문','모여서 인사하고 출발해요','홍익대학교 정문','미술과 디자인으로 이름난 대학 앞이에요. 홍대 문화가 자라난 곳에서 하루를 시작해요.'],
['11:20','13:30','유가네 닭갈비 홍대2호점','점심 먹고 춤과 영상 계획 세우기','유가네닭갈비 홍대2호점','한 철판을 나눠 먹으며 금방 친해져요. 볶음밥까지 먹고 오늘 출 춤을 함께 정해요.'],
['13:30','13:55','아더에러','옷과 공간으로 보는 브랜딩','아더에러 홍대','옷가게가 작품처럼 꾸며져 있어요. 브랜드가 자기만의 느낌을 만드는 방법을 배워요.'],
['13:55','14:15','블루엘리펀트','나에게 어울리는 안경 찾기','블루엘리펀트 홍대 플래그십','안경 하나로 인상이 달라져요. 무대 스타일링을 직접 해 볼 수 있어요.'],
['14:15','14:45','젠틀몬스터','전시장 같은 매장 둘러보기','젠틀몬스터 홍대 플래그십스토어','안경보다 큰 조형물이 먼저 보여요. 사람을 놀라게 하는 공간 연출을 만나요.'],
['14:45','16:05','제비다방, 안무가와의 만남','3시부터 4시까지 신영준 안무가와 진로 이야기(섭외 중)','제비다방','낮에는 카페, 밤에는 공연장이에요. 예술가들이 모이는 곳에서 안무가의 이야기를 들어요.'],
['16:05','17:05','레드로드 버스킹','공연 보고 우리도 춤추기','홍대 레드로드 버스킹','무대와 관객 사이가 가장 가까운 곳이에요. 거리에서 춤추는 용기를 얻어요.'],
['17:05','17:50','1984','책 구경하고 가벼운 저녁. 5시 50분에 지하철로 출발해요','1984 동교로 194','출판사가 만든 책방 겸 카페예요. 생각이 책과 물건이 되는 과정을 볼 수 있어요.'],
['19:00','22:15','대학로 유니플렉스 2관','7시 30분 뮤지컬 〈빨래〉 관람, 10시 15분쯤 끝나요','대학로 유니플렉스','노래, 춤, 조명, 무대가 하나로 모여요. 무대 위와 뒤의 직업을 한 번에 만나요.']];
const poses=[
['#fff','M100 92L96 178M100 98L56 72L34 30M100 98L146 74L172 34M96 178L60 226L70 286M96 178L142 214L138 286','104 50'],
['#1c1110','M100 100L104 184M100 106L52 118L28 82M100 106L142 136L112 158M104 184L74 232L36 284M104 184L140 226L144 286','92 56'],
['#ffd23c','M108 98L88 178M108 104L62 92L78 50M108 104L156 118L186 88M88 178L52 220L56 286M88 178L132 206L176 232','118 56'],
['#fff','M96 96L106 180M96 102L62 142L98 164M96 102L138 72L122 28M106 180L72 224L44 284M106 180L144 228L136 286','88 52'],
['#1c1110','M98 94L98 180M98 100L48 100L18 66M98 100L150 100L184 134M98 180L58 212L34 284M98 180L138 212L166 284','98 50']];
$('dancers').innerHTML=poses.map(([c,d,h])=>`<svg viewBox="0 0 200 300" style="color:${c}"><ellipse cx="102" cy="293" rx="88" ry="9"/><path d="${d}"/><circle class="h" cx="${h.split(' ')[0]}" cy="${h.split(' ')[1]}" r="25"/></svg>`).join('');

/* 명단: 코드에는 이름이 없습니다. 입장 코드가 맞으면 /api/crew 가 보내 줍니다. */
const blank={leaders:'인솔교사 2명',members:[1,2,3,4,5].map(n=>({name:'학생 '+n,room:'',club:''}))};
const showCrew=crew=>{
  $('team').innerHTML=crew.members.map(m=>`<div><b>${esc(m.name)}</b><small>${esc(m.room)}</small><small>${esc(m.club)}</small></div>`).join('');
  $('lead').textContent=crew.leaders;
};
const store={get(){try{return localStorage.getItem('camp-code')||''}catch{return ''}},set(v){try{v?localStorage.setItem('camp-code',v):localStorage.removeItem('camp-code')}catch{}}};
const openCrew=async(code,quiet)=>{
  const say=m=>{if(!quiet)$('msg').textContent=m};
  try{
    const res=await fetch('/api/crew',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});
    if(res.status===401){store.set('');return say('코드가 맞지 않아요.')}
    if(!res.ok)return say('명단이 아직 준비되지 않았어요.');
    showCrew(await res.json());store.set(code);$('gate').hidden=true;$('hide').hidden=false;$('msg').textContent='';
  }catch{say('인터넷 연결을 확인해 주세요.')}
};
$('gate').addEventListener('submit',e=>{e.preventDefault();const c=$('code').value.trim();if(c)openCrew(c)});
$('hide').addEventListener('click',()=>{store.set('');showCrew(blank);$('code').value='';$('gate').hidden=false;$('hide').hidden=true});
showCrew(blank);
if(store.get())openCrew(store.get(),true);

$('stops').innerHTML=stops.map((s,i)=>`<li id="s${i}"><time>${s[0]}</time><div><h3>${i+1}. ${s[2]}</h3><p>${s[3]} · <a href="https://map.naver.com/p/search/${encodeURIComponent(s[4])}">지도</a></p><p class="why"><b>왜 가나요?</b> ${s[5]}</p></div></li>`).join('');
const at=t=>new Date(`2027-01-06T${t}:00+09:00`).getTime(),day=t=>Math.floor((t+324e5)/864e5);
const tick=()=>{const n=Date.now(),c=stops.findIndex(s=>n>=at(s[0])&&n<at(s[1])),d=day(at('11:00'))-day(n);
 stops.forEach((s,i)=>$('s'+i).classList.toggle('on',i===c));
 const t=c>=0?'지금: '+stops[c][2]:n>=at('17:50')&&n<at('19:00')?'지금: 대학로로 이동 중':d>0?`${d}일 남았어요`:n<at('11:00')?'오늘 11시, 홍익대 정문':'오늘 일정이 끝났어요';
 if($('now').textContent!==t)$('now').textContent=t};
tick();setInterval(tick,20000);
const label=['홍대 정문','유가네','아더에러','블루엘리펀트','젠틀몬스터','제비다방','버스킹','1984','홍대입구역'],side=[1,-1,1,-1,0,1,1,-1,1];
const draw=()=>{const el=$('map'),w=el.clientWidth;if(!w)return;const[x0,y0,x1,y1]=MAP.box,k=w/(x1-x0),h=(y1-y0)*k,X=x=>((x-x0)*k).toFixed(1),Y=y=>((y1-y)*k).toFixed(1);
 const line=a=>{let d='';for(let i=0;i<a.length;i+=2)d+=(i?'L':'M')+X(a[i])+' '+Y(a[i+1]);return d};
 const p=(d,c,s)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round"/>`;
 el.style.height=h+'px';el.setAttribute('viewBox',`0 0 ${w} ${h}`);
 el.innerHTML=p(MAP.roads[0].map(line).join(''),'var(--bg)',3)+p(MAP.roads[1].map(line).join(''),'var(--bg)',9)+p(MAP.legs.map(l=>line(l[1])).join(''),'var(--red)',5)
 +MAP.pts.map((q,i)=>{const s=side[i],x=+X(q[0]),y=+Y(q[1]);return `<circle cx="${x}" cy="${y}" r="13" fill="${i===8?'#1c1110':'#d92b1f'}" stroke="#fff" stroke-width="2"/><text class="no" x="${x}" y="${y+5}">${i===8?'역':i+1}</text><text x="${x+s*18}" y="${y+(s?5:30)}" text-anchor="${s>0?'start':s?'end':'middle'}">${label[i]}</text>`}).join('')};
const go=e=>{const m=location.hash==='#mentor';$('p-course').hidden=m;$('p-mentor').hidden=!m;
 document.querySelectorAll('nav a').forEach(a=>(a.hash==='#mentor')===m?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 if(e){const y=document.querySelector('header').offsetHeight;if(scrollY>y)scrollTo(0,y)}};
addEventListener('hashchange',go);go();
const mapRO=new ResizeObserver(draw);mapRO.observe($('map'));
})();
