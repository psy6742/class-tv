/** js/race42.js — 교실 화면 v2.0 내장 순서 정하기 (난장판 달리기 V42)
 *  원본: 사용자 제공 Race42.html (V42) — HTML/CSS/JS/자산을 class-tv 안으로 직접 심었다.
 *  · 왼쪽 세로 메뉴바(레일)는 그대로 두고, 레일 오른쪽(.scr-race42)에서만 실행
 *  · 학생 명단은 class-tv 학생 명단(오늘 결석 제외)에서 자동으로 채운다 (원본 설정은 바뀌지 않음)
 *  · 경기 시간 10·15·20·30·45·60초 (기본 30초) — 시뮬레이션 시간을 비례 가속
 */
export function initRace42(host = {}) {
  const root = document.getElementById('scr-race42');
  let rw = 1448, rh = 900;
  let syncing = false;
  let active = false;
  try { rw = root.clientWidth || 1448; rh = root.clientHeight || 900; } catch (e) { /* 무시 */ }

if(!document.createElement('canvas').getContext('webgl2'))alert('3D 실행을 위해 Chrome 또는 Edge에서 그래픽 가속을 켜 주세요.')
const T=THREE,ren=new T.WebGLRenderer({canvas:world,antialias:false,alpha:true}),scene=new T.Scene,cam=new T.OrthographicCamera(-800,800,450,-450,1,6000),ctx=labels.getContext('2d'),PI=Math.PI,{sin,cos,abs,min,max,sqrt}=Math,rand=Math.random,pick=a=>a[Math.floor(rand()*a.length)],cl=(x,a=0,b=1)=>max(a,min(b,x)),smooth=x=>cl(x)**2*(3-2*cl(x)),mix=(a,b,t)=>a+(b-a)*t
let W=1600,H=900,pixelBudget=1500000,slowFrames=0,qualityCooldown=0
function resize(){W=1600;H=W*rh/rw;let d=min(1.4,devicePixelRatio,1800/rw,sqrt(1920000/(rw*rh)));ren.setPixelRatio(min(d,sqrt(pixelBudget/(rw*rh))));ren.setSize(rw,rh,false);labels.width=rw*d;labels.height=rh*d;ctx.setTransform(labels.width/W,0,0,labels.height/H,0,0);cam.left=0;cam.right=W;cam.top=0;cam.bottom=-H;cam.updateProjectionMatrix()}
function fitArt(){
 const w=rw,h=rh,stack=w/h<=1.2
 raceStats.style.transform='translateY('+(w<=h?h*.012+w*.07:0)+'px) scale('+(w<=h?w/790:Math.min(w/1560,h/780))+')'
 const sx=w/(stack?992:1816),sy=h*(stack?.43:1)/866
 artboard.style.transform=hero.style.transform='scale('+sx+','+sy+')'
 reg.style.transform=stack?'translate('+w*.012+'px,'+h*.435+'px) scale('+w*.976/798+','+h*.555/748+')':'translate('+993*sx+'px,'+82*sy+'px) scale('+sx+','+sy+')'
}
function onRootResize(){rw=root.clientWidth||1448;rh=root.clientHeight||900;resize();fitArt()}
window.addEventListener('resize',()=>{if(active)onRootResize()});onRootResize()
cam.position.set(0,1650,2505);cam.rotation.x=-Math.atan2(1650,2505)
const turfColor=new T.Color(0x94df64);scene.add(new T.HemisphereLight(0xfffaff,0xffdedc,1.85));let sun=new T.DirectionalLight(0xfff8dd,2.05);sun.position.set(-400,700,380);scene.add(sun)
const pool={},obj=new T.Object3D,col=new T.Color
for(let [key,geo] of Object.entries({s:new T.SphereGeometry(1,10,7),b:new T.BoxGeometry(2,2,2),t:new T.TorusGeometry(1,.105,6,24),f:new T.DodecahedronGeometry(1),c:new T.CylinderGeometry(1,1,2,14),d:new T.CircleGeometry(1,20),p:new T.ConeGeometry(1,2,9)})){
 let m=pool[key]=new T.InstancedMesh(geo,key=='d'?new T.MeshBasicMaterial({transparent:true,opacity:.23,depthWrite:false}):new T.MeshStandardMaterial({roughness:.78,flatShading:key=='f'}),key=='s'?4800:1800);m.frustumCulled=false;scene.add(m);m.count=0}
let X=0,Z=0,S=1,Y=0,skew=0
function at(x,y,s=1,h=0){X=x;Z=y/.55;S=s;Y=h}
const headTurn=new T.Matrix4,headMatrix=new T.Matrix4,headRotation=new T.Euler
let localHead=false
function shape(k,c,x,y,z,a,b=a,d=a,r=0,rx=0,ry=0){let m=pool[k],i=m.count++;obj.position.set(X+x*S,Y+y*S,Z+z*S);obj.scale.set(a*S,b*S,d*S);obj.rotation.set(rx,ry,r,'ZXY');obj.updateMatrix();if(localHead)obj.matrix.premultiply(headMatrix);if(skew){let e=obj.matrix.elements;e[12]+=skew*(e[14]-Z);e[0]+=skew*e[2];e[4]+=skew*e[6];e[8]+=skew*e[10]}m.setMatrixAt(i,obj.matrix);m.setColorAt(i,col.set(c))}
const ball=(...v)=>shape('s',...v),box=(...v)=>shape('b',...v),ring=(c,x,y,z,r)=>shape('t',c,x,y,z,r,r,r),shadow=(x,z,w,h)=>shape('d',0x421531,x,.6,z,w,h,1,0,-PI/2)
function line(c,x,y,u,v,z,w){shape('c',c,(x+u)/2,(y+v)/2,z,w,Math.hypot(u-x,v-y)/2,w,-Math.atan2(u-x,v-y))}
const colors=[0xff394c,0x1685ff,0xffbe00,0x05b978,0xa255ed,0xf452a3,0xff711b,0x00b8cb],ink=0x301d32,wh=0xfff8de
let moles=[],course=[],spills=[],flights=[],bars=[],A=[],rank=[],plans=[],particles=[],t=0,mode=0,stop=false,muted=false,audio,lastNote=0,priority=0,finish=60,done=0
function tone(f,end,len,type='sine',vol=.1,delay=0){if(!audio||muted)return;let a=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,a);o.frequency.exponentialRampToValueAtTime(end,a+len);g.gain.setValueAtTime(vol,a);g.gain.exponentialRampToValueAtTime(.0001,a+len);o.connect(g).connect(audio.destination);o.start(a);o.stop(a+len)}
function fx(k){if(k=='bike'||k=='goal') [880,1320,1760].forEach((f,i)=>tone(f,f,.5,'sine',.13,i*.1))
else if(k=='gas'){for(let i=0;i<16;i++)tone(130-i*4,49,.18,'sawtooth',.17,i*.055)}
else if(k=='storm'){for(let i=0;i<22;i++)tone(50+rand()*190,24,.65,'sawtooth',.06,i*.026)}
else if(k=='bird'||k=='drink')for(let i=0;i<4;i++)tone(k=='bird'?180:370,k=='bird'?50:870,.15,'triangle',.16,i*.13)
else if(k=='hook')tone(1800,90,.8,'triangle',.2)
else if(k=='jump')tone(150,1320,.65,'sine',.25)
else tone(780,87,.45,'triangle',.17)}
function tell(txt,p=1){if(t<lastNote&&priority>p)return;priority=p;lastNote=t+(p>1?2:1.2);news.hidden=false;news.textContent=txt}
const kits='ef354d 198bff ffa600 00b487 9057ee ec4bb0 08c6cf 71b829 ff6943 4452d6 e5bf00 088668 af3584 47bbff a0d035 e04620 6149a6 188496 e9799a 347747 fb8a23 2364a8 b57de4 14c59f c52c60 9e5339 52aeb8 f6dc63 605499 d34b86'.split(' ').map(v=>parseInt(v,16))
function list(){return [...rows.children].map((e,slot)=>({slot,n:e.children[1].value.trim(),g:e.children[3].classList.contains('on')}))}
const shortcuts=[5,10,20,30].map((n,i)=>[n,document.getElementById(['five','ten','twenty','thirty'][i])])
const less=document.getElementById('minusOne')
function refresh(){
 const countRows=rows.children.length
 for(const [n,b] of shortcuts)b.setAttribute('aria-pressed',String(n===countRows))
 less.disabled=countRows<=1
 document.getElementById('autoNumber').disabled=!countRows
 ;[...rows.children].forEach((e,i)=>{e.firstChild.textContent=i+1;e.firstChild.style.background='#'+kits[i].toString(16).padStart(6,'0')});num.textContent=list().filter(a=>a.n).length+'명 입력 · '+countRows+'칸';add.disabled=rows.children.length>=30}
function row(n='',g=rows.children.length%2){if(rows.children.length>=30)return;let e=document.createElement('div');e.className='row';e.innerHTML='<i></i><input maxlength=10 placeholder="이름 입력"><button>남</button><button>여</button><button title="삭제">✕</button>';rows.append(e);let [,a,b,c,d]=e.children;a.value=n.slice(0,10);a.oninput=refresh;function set(v){b.className=v?'':'on';c.className=v?'on':''}set(g);b.onclick=()=>set(false);c.onclick=()=>set(true);d.onclick=()=>{const nm=a.value.trim();if(rows.children.length===1){a.value='';refresh();return}e.remove();refresh();if(!syncing&&nm&&host.onRosterDelete)host.onRosterDelete(nm)};a.onkeydown=x=>{if(x.key=='Enter'){if(e.nextSibling)e.nextSibling.children[1].focus();else add.click()}};refresh()}
for(let i=0;i<5;i++)row()
function setSize(n){
 if(n<1||n>30)return
 const removed=[...rows.children].slice(n)
 if(removed.some(e=>{const a=e.children[1];return a.value.trim()&&a.value!==a.dataset.autoNumber})&&!confirm('줄어드는 칸에 적은 이름도 지워집니다. '+n+'칸으로 줄일까요?'))return
 removed.forEach(e=>e.remove())
 while(rows.children.length<n)row()
 refresh()
}
for(const [n,b] of shortcuts)b.onclick=()=>setSize(n)
less.onclick=()=>setSize(rows.children.length-1)
document.getElementById('autoNumber').onclick=()=>{
 const fields=[...rows.children].map(e=>e.children[1])
 if(fields.some(a=>a.value.trim()&&a.value!==a.dataset.autoNumber)&&!confirm('현재 이름을 1번부터 '+fields.length+'번까지 번호로 바꿀까요?'))return
 fields.forEach((a,i)=>a.value=a.dataset.autoNumber=(i+1)+'번')
 refresh();rows.scrollTop=0
}
add.onclick=()=>{if(rows.children.length<30){row();rows.lastElementChild.children[1].focus()}}
batch.onclick=()=>{names.value=list().filter(a=>a.n).map(a=>a.n+' '+(a.g?'여':'남')).join('\n');bulk.showModal()}
apply.onclick=()=>{let a=names.value.split(/[,\n]/).map(n=>n.trim()).filter(Boolean);if(!a.length||a.length>30)return alert('1~30명을 입력해 주세요.');rows.replaceChildren();a.forEach((n,i)=>row(n.replace(/\s+[남여]$/,''),/\s+[남여]$/.test(n)?n.endsWith('여'):i%2));bulk.close();if(host.onRosterBulk)host.onRosterBulk(list().filter(x=>x.n).map(x=>x.n))}
const tunes=[bg.src,"assets/race42/tune2.mp3","assets/race42/tune3.mp3"]
const tuneButtons=['songOne','songTwo','songThree'].map(id=>document.getElementById(id))
let tuneIndex=0,musicGain
const selectorBtn=document.getElementById('pickMusic'),pickerBox=document.getElementById('picker')
function menuMusic(open){
 selectorBtn.setAttribute('aria-expanded',String(open))
 selectorBtn.textContent=open?'노래선택 ▲':'노래선택 ▼'
}
selectorBtn.onclick=()=>menuMusic(selectorBtn.getAttribute('aria-expanded')!=='true')
addEventListener('pointerdown',e=>{if(!pickerBox.contains(e.target))menuMusic(false)})
addEventListener('focusin',e=>{if(!pickerBox.contains(e.target))menuMusic(false)})
addEventListener('keydown',e=>{if(e.key==='Escape'&&selectorBtn.getAttribute('aria-expanded')==='true'){menuMusic(false);selectorBtn.focus()}})
const intro=document.getElementById('readyLoop')
intro.volume=.56
function returnMusic(){
 bg.pause()
 intro.currentTime=0
 playMusic()
}
function playMusic(){
 if(!active)return
 if(mode===0){
  if(!muted&&intro.paused)intro.play().catch(()=>{})
  return
 }
 if(mode===1&&t<0)return
 if(stop||muted)return
 if(audio?.state==='suspended')audio.resume()
 if(bg.paused)bg.play().catch(()=>{})
}
function fadeMusic(to,time=.36){
 if(musicGain)musicGain.setTargetAtTime(to,audio.currentTime,time)
 playMusic()
}
bg.volume=.76
playMusic()
for(const event of ['click','keydown','pointerup'])addEventListener(event,()=>{if(mode===0)playMusic()},true)
tuneButtons.forEach((button,index)=>button.onclick=()=>{
 if(index!==tuneIndex){
  tuneIndex=index
  tuneButtons.forEach((el,j)=>el.setAttribute('aria-pressed',String(index===j)))
  bg.src=tunes[index]
 }
 menuMusic(false)
 selectorBtn.focus()
 bg.muted=muted
 playMusic()
})
sound.onclick=()=>{intro.muted=bg.muted=muted=!muted;sound.dataset.muted=muted;sound.textContent=muted?'♫ 소리 꺼짐':'♫ 소리 켜짐';playMusic()}
pause.onclick=()=>{stop=!stop;pause.dataset.paused=stop;pause.textContent=stop?'▶ 계속하기':'Ⅱ 일시정지';if(stop){racePauseAt=performance.now();bg.pause();audio.suspend()}else{if(racePauseAt){racePausedAcc+=performance.now()-racePauseAt;racePauseAt=0}last=performance.now();audio.resume();playMusic()}}
let resumeAfter=false
resetRace.onclick=()=>{resumeAfter=!stop;if(!stop)pause.click();ask.showModal()}
cancelExit.onclick=()=>ask.close()
ask.onclose=()=>{if(resumeAfter&&stop&&mode==1)pause.click()}
exitRace.onclick=()=>{resumeAfter=false;ask.close();stop=false;mode=0;returnMusic();race.hidden=pause.hidden=resetRace.hidden=true;lobby.hidden=false;last=performance.now()}
document.onvisibilitychange=()=>{if(document.hidden&&mode==1&&!stop)pause.click()}
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const locks=[0x291d30,0x884222,0x233d61,0xffc455,0x612b55,0xb84b23,0x45376a,0x17454a,0x754631,0x655562,0x26213c,0xf07f77,0xb4afcf]
function runner(o,index){let i=o.slot??index;return {...o,i:index,c:kits[i],hair:locks[i%locks.length],style:i%10,face:(i*7+Math.floor(i/10))%9,kit:(i*3+Math.floor(i/10))%10,trim:[0xffefab,0x202949,0xffffff,0xffcf2e,0x152c45,0xffb8dc,0xb3fbff][i%7],skin:pick([0xffcf96,0xffdfb5,0xf6b27b]),x:0,z:.5,v:.8+rand()*.4,phase:rand()*6,uses:0,act:'',next:0,goal:0,offset:rand()*10,flash:0}}
let gustIndex=0, gust,viewLeft,panV,zoom,slots
const gameInput=document.getElementById('gameName'),sheetCanvas=document.getElementById('sheet')
let gameTitle='난장판 달리기'
gameInput.oninput=()=>document.querySelector('#hero b').textContent=gameInput.value.trim()
function startSignal(number){
 if(muted||!audio)return
 const hz=audio.sampleRate,buf=audio.createBuffer(1,Math.ceil(hz*(number?.31:1.08)),hz),out=buf.getChannelData(0)
 let bass=0,rumble=0,seed=93
 for(let j=0;j<out.length;j++){
 let u=j/hz
 if(number){
 let phase=2*PI*[0,1046.5,880,783.99][number]*u
 out[j]=.49*min(1,u*250)*Math.exp(-max(0,u-.135)*33)*(sin(phase)+.23*sin(phase*2)+.09*sin(phase*3))
 }else{
 seed=(Math.imul(seed,1664525)+1013904223)>>>0
 let r=seed/2147483648-1
 bass+=.36*(r-bass);rumble+=.057*(bass-rumble)
 let crack=(r-bass)*2.5*Math.exp(-u*67)+(bass-rumble)*2.2*Math.exp(-u*16)
 let boom=sin(2*PI*(78*u+4.6*(1-Math.exp(-u*55))))*.94*Math.exp(-u*16)
 let echo=0
 for(let delay of [.078,.139,.221,.353])if(u>delay)echo+=out[j-Math.floor(delay*hz)]*.133
 out[j]=.86*Math.tanh(crack+boom+rumble*1.7*Math.exp(-u*4.9)+echo)
 }
 }
 const src=audio.createBufferSource();src.buffer=buf;src.connect(audio.destination);src.start()
}
function lineUp(){
 const rows=Math.ceil(A.length/6)
 let idx=0
 for(let j=0;j<rows;j++){
 const n=Math.ceil((A.length-idx)/(rows-j))
 for(let q=0;q<n;q++){
 const a=A[idx++]
 a.z=(q+.5+(rand()-.5)*.26+(j%2?.13:-.13)*(n>1?1:0))/n
 a.x=-.49-j*.51-rand()*.145
 a.vz=0;a.v=0;a.stride=1;a.lateral=0
 }
 }
}
let nextRally=0
function varyPace(dt){
 if(A.length<2)return
 if(t>=nextRally){
 nextRally=t+2.4+rand()*1.65
 const pack=rank.filter(a=>!a.goal)
 const chase=pack.slice(Math.floor(pack.length*.64)).reverse().filter(a=>t>a.restUntil)
 if(chase.length){
 const leader=pack[0]
 for(const a of [rand()<.68?chase[0]:pick(chase)]){
 const gap=leader.x-a.x
 a.rally=cl(2.65+gap*.51+rand()*.74,2.9,5.4)
 a.rallyPower=cl(.88+gap*.13+rand()*.25,1,1.73)
 a.restUntil=t+8
 }
 }
 }
 for(const a of A){
 if(a.goal)continue
 if(t>=a.shiftAt){
 a.shiftAt=t+1.4+rand()*2.3
 a.gear=(rand()-.5)*.91
 }
 a.pace+=cl(a.gear-a.pace,-dt*1.1,dt*1.1)
 if(a.rally>0){
 a.rally-=dt*(free(a)?1:.26)
 if(a===rank[0])a.rally=min(a.rally,.46)
 }
 a.front=cl(a.front+dt*(a===rank[0]?1:-.62),0,3)
 }
}
function begin(){
 let r=list().filter(a=>a.n);if(!r.length){hint.textContent='이름을 먼저 입력해 주세요!';return}
 if(new Set(r.map(a=>a.n)).size<r.length)return alert('같은 이름에 번호나 별명을 더해 주세요.')
 audio??=new AudioContext();audio.resume();boostMusic();bg.volume=.76;bg.muted=muted;menuMusic(false);intro.pause();bg.pause();bg.currentTime=0;if(musicGain)musicGain.setValueAtTime(.9,audio.currentTime)
 gameTitle=gameInput.value.trim()||'난장판 달리기'
 const titleNode=document.querySelector('#hud b span')
 titleNode.dataset.user=gameTitle!=='난장판 달리기';titleNode.textContent=gameTitle;titleNode.style.fontSize=Math.min(27,175/gameTitle.length)+'px'
 if(gameTitle.length>9)titleNode.style.fontSize='18px'
 A=shuffle(r).map(runner)
 lineUp()
 nextRally=1.35+rand()
 for(const a of A)Object.assign(a,{pace:0,gear:0,shiftAt:0,front:0,rally:0,rallyPower:0,restUntil:0})
 gustIndex=0;gust=null;viewLeft=-2.65-.17*(Math.ceil(A.length/6)-1);panV=0;zoom=1;slots=[]
 rank=A.slice();plans=[];particles=[];lastNote=-5;done=0;t=-3;stop=false;mode=1;pause.dataset.paused=false;pause.textContent='Ⅱ 일시정지';lobby.hidden=result.hidden=news.hidden=true;race.hidden=pause.hidden=resetRace.hidden=false;last=performance.now()
 raceStartReal=last;racePausedAcc=0;racePauseAt=0;raceDeadline=max(2.5,raceSeconds-1.5);podiumDelay=cl((raceSeconds-raceDeadline)*1000,400,2300);for(const a of A)a.wall=0;T_est=0
 let events=shuffle(['bike','drink','oil','cake'].flatMap((k,i)=>Array([12,10,6,4,2][i]).fill(k)))
 moles=[13,19,25,32,46].map(d=>({when:d+rand()*.9,hit:new Set}))
 looseBirds=[];course=[];spills=[];flights=[];bars=[5.42,10.42].map(x=>({x,down:Array(6).fill(null)}))
 function place(k,x,z){let e={k,x,z,pressed:-10};course.push(e);return e}
 ;[6.65,20.3,31.7,48.3].forEach((x,i)=>place('dig',x,[.42,.68,.32,.56][i]))
 let count=min(events.length,max(5,A.length*6))
 for(let i=0;i<count;i++){
 let k=events[i],x=3+48*i/count
 if(abs(x-5.42)<.68||abs(x-10.42)<.68)x+=.79
 place(k,x,k=='bike'?(abs(x-12.15)<1.05?1.034:abs(x-41.95)<1.05?-.034:rand()<.5?-.034:1.034):.135+rand()*.73)
 }
 for(let [i,x] of [3.95,8.5,13.6,18.8,23.1,29.1,34.8,40.4,46.3,52.7].entries())place('jump',x,.18+(i%3)*.30+rand()*.07)
 for(let [i,x] of [7.5,16.2,24.9,36.6,44.2,50.7].entries())place('banana',x,i%2?1.03:-.03)
 place('bird',12.15,-.046);place('bird',41.95,1.046)
 place('gas',26.2,.54);arrangeCrowd()
 ;[15.2,30.8,37.7,45.5,52.5].forEach(x=>place('hook',x,.24+rand()*.52))
 ;[39.6,43.7].forEach(d=>plans.push({k:'storm',d}));[12,22,35,50].forEach(d=>plans.push({k:'trip',d}));startSignal(3)
}
start.onclick=again.onclick=begin;goHome.onclick=()=>{mode=0;returnMusic();result.hidden=true;lobby.hidden=false}
function podium(){menuMusic(false);
 mode=2;fadeMusic(.32,.48);race.hidden=pause.hidden=resetRace.hidden=true;result.hidden=false;drawSheet();document.getElementById('pictureArea').scrollTop=0
 ;[523,659,784,1046].forEach((f,i)=>tone(f,f,1,'triangle',.17,i*.14))
}
function drawSheet(){
 const n=rank.length,cols=rw/rh<1?1:Math.ceil(n/10),rows=Math.ceil(n/cols)
 const col=cols===1?630:cols===2?570:482,w=col*cols+54,h=279+rows*40+25,g=sheetCanvas.getContext('2d')
 sheetCanvas.width=w*2;sheetCanvas.height=h*2;g.scale(2,2);g.lineJoin='round'
 const plum='#32112b',cream='#fff2d4',gold='#ffdb3d',m=w/2
 function poly(p,f,b=0,c=plum){g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fillStyle=f;g.fill();if(b){g.strokeStyle=c;g.lineWidth=b;g.stroke()}}
 function panel(x,y,a,d,r,f,b){poly([x+r,y,x+a-r,y,x+a,y+r,x+a,y+d-r,x+a-r,y+d,x+r,y+d,x,y+d-r,x,y+r],f,b)}
 function type(v,x,y,size,color,limit,align='center',slant=false){
 g.save();g.translate(x,y);if(slant)g.transform(1,0,-.11,1,0,0)
 g.fillStyle=g.strokeStyle=color;g.textAlign=align;g.textBaseline='middle';g.font='900 '+size+'px "Malgun Gothic","Noto Sans CJK KR",sans-serif'
 g.lineWidth=size*.032;g.strokeText(v,0,0,limit);g.fillText(v,0,0,limit);g.restore()}
 panel(5,10,w-10,h-12,32,plum,3);panel(5,4,w-10,h-12,32,cream,5)
 panel(16,15,w-32,119,25,plum,0)
 for(let side of [-1,1]){
 let x=side<0?51:w-122
 for(let j=0;j<6;j++){g.fillStyle=gold;g.fillRect(x+12*j,38+12*(j%2),12,12)}
 g.save();g.translate(side<0?51:w-51,99);g.scale(-side,1)
 poly([0,15,27,0,8,0,65,-14,37,-2,53,-2],gold);g.restore()}
 type('최종 순위  ·  '+n+'명',m,43,30,gold,w-296,'center',true)
 type(gameTitle,m,94,51,'#fff7db',w-247,'center',true)
 const winners=[1,0,2].filter(i=>i<n),bw=Math.min((w-72)/winners.length,275)
 winners.forEach((i,j)=>{
 const x=m+bw*(j-winners.length/2),y=i?168:149,cx=x+bw/2
 let grad=g.createLinearGradient(x,y,x+bw,263)
 const tones=[['#ffc019','#fff484','#ffbc12'],['#afbac9','#f5f6ff','#a9b5cb'],['#df8452','#ffddae','#e89362']][i]
 tones.forEach((v,k)=>grad.addColorStop(k/2,v))
 panel(x, y+7,bw,263-y,16,plum,3);panel(x,y,bw,263-y,16,grad,3)
 for(let side of [-1,1])for(let j=0;j<5;j++){
 g.save();g.translate(cx+side*(bw*.38+9*Math.sin(j*.72)),y+24+j*12);g.rotate(side*(.35-j*.35))
 g.fillStyle=['#9b550c','#64657c','#974229'][i];g.beginPath();g.ellipse(0,0,3.3,7,0,0,Math.PI*2);g.fill();g.restore()}
 if(!i)poly([cx-21,140,cx-8,146,cx,134,cx+8,146,cx+21,140,cx+15,155,cx-15,155],gold,3)
 type((i+1)+'위',cx,y+23,26,plum,90,'center',true)
 type(rank[i].n,cx,(y+263)/2+19,i?32:40,plum,bw*.69)
 })
 rank.forEach((a,i)=>{
 let x=30+col*Math.floor(i/rows),y=279+(i%rows)*40
 panel(x,y,col-7,40,7,i%2?'#fff8e8':'#fff1ce',2)
 panel(x+15,y+6,85,28,8,plum,0)
 type((i+1)+'위',x+57,y+20,21,cream,72,'center',true)
 g.fillStyle='#'+a.c.toString(16).padStart(6,'0');g.beginPath();g.roundRect(x+115,y+7,14,26,6);g.fill()
 type(a.n,x+145,y+20,26,plum,col-315,'left')
 type((a.wall||0).toFixed(3)+'초',x+col-29,y+20,24,plum,137,'right',true)
 })
 sheetCanvas.setAttribute('aria-label',gameTitle+' 최종 순위 '+rank.map((a,i)=>(i+1)+'위 '+a.n+' '+(a.wall||0).toFixed(3)+'초').join(', '))
}
addEventListener('resize',()=>{if(mode===2)drawSheet()})
save.onclick=()=>{
 const link=document.createElement('a')
 link.download=gameTitle.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')+'_순위표.png'
 link.href=sheetCanvas.toDataURL('image/png');document.body.append(link);link.click();link.remove()
}
csvSave.onclick=()=>{let l=document.createElement('a');l.href=URL.createObjectURL(new Blob(['﻿선택 순서,이름,기록(초)\n'+rank.map((a,i)=>[i+1,'"'+a.n.replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"',(a.wall||0).toFixed(3)].join(',')).join('\n')],{type:'text/csv'}));l.download='난장판_달리기.csv';l.click()}
const titles={dig:'삽을 주웠다!',bike:'자전거 발견!',jump:'트램펄린 점프!',drink:'한 모금에 두 배속!',bird:'다친 새를 돌봐요',banana:'바나나 땄다!',oil:'기름병 발견!',cake:'케이크 한 입!',gas:'고구마 한 입!',trip:'앗, 발이 걸렸다!',hook:'갈고리 발사!'}
const durations={wind:1.12,dig:.82,pit:1.36,bike:3.2,jump:2.36,drink:2.8,bird:4.6,oil:1.75,banana:2.6,cake:4.45,gas:3.2,trip:1.04,hook:2.45,storm:1.88,fall:1.36,hop:.93}
let looseBirds=[]
const logSets=[27.42,33.42]
function logCenter(set,z){return logSets[set]+logOffset(cl(Math.floor(z*6),0,5),set)}
function prepareLog(a,speed,idx){
 for(let i=0;i<2;i++){
 const dx=logCenter(i,a.z)-a.x
 if(dx<.17||dx>.46*cl(speed,.65,1.9)||a.triedLog===i)continue
 a.triedLog=i
 if(rand()>=(idx<3?.31:.14)){action(a,'hop');a.jumpV=cl(speed,.65,1.9)}
 break
 }
}
function hitLog(a,old){
 if(a.goal||a.act==='pit'||a.act==='wind'||a.act==='dig'||a.act==='fall'&&a.logCrash)return false
 const unit=min(1.12,1.165-.017*A.length,H/950),r=min(18,H*.592/33)
 const toe=unit*11/183
 for(let i=0;i<2;i++){
 if(max(old,a.x)<logSets[i]-.4||min(old,a.x)>logSets[i]+.4)continue
 const dir=a.x<old?-1:1
 const lastZ=a.prevZ??a.z
 for(let j=0;j<6;j++){
 const cx=logSets[i]+logOffset(j,i)
 let z=(j+.5)/6
 const halfZ=1/12-r*.68/(H*.592)+6*unit/(H*.592)
 if(z<min(lastZ,a.z)-halfZ||z>max(lastZ,a.z)+halfZ)continue
 let reach=r/183+toe
 if(min(old,a.x)>cx+reach||max(old,a.x)<cx-reach)continue
 let q=cl((cx-old)/(a.x-old||.000001))
 if(abs(mix(lastZ,a.z,q)-z)>halfZ)continue
 const edge=max(0,abs(mix(old,a.x,q)-cx)*183-11*unit)
 const top=r+sqrt(max(0,r*r-edge*edge))
 if(height(a)*unit>=top)continue
 const v=cl(abs((a.x-old)*75),.8,2.6)
 tumble(a,'통나무에 걸려 꽈당!',dir)
 a.logCrash=true;a.dur=1.62;a.rollDir=dir
 a.rollDist=cl(.46+.14*v,.56,.87);a.rollH=29+v*8
 a.arc=0;a.stride=.45
 burst(a,0xb56d32,6)
 return true
 }
 }
 return false
}
function dropHeight(a){
 if(!a.drop)return 0
 const u=cl((t-a.drop.at)/a.drop.duration)
 return max(0,a.drop.h*(1-u*u)+32*u*(1-u))
}
function detachRide(a){
 if(a.act==='bird'&&t-a.since>1.65){
 const h=height(a)
 looseBirds.push({x:a.x,z:a.z,h,at:t,v:cl(a.v,1.55,3.6)})
 return h+14
 }
 if(a.act==='bike'&&t-a.since>.48)particles.push({bike:true,x:a.x,z:a.z,at:t,c:a.c})
 return height(a)
}
function oily(a){return a.act==='fall'&&a.oilSlip}
function canCatch(a){return a&&!a.goal&&(!a.act||oily(a)||['drink','cake','bike','gas','hop','jump'].includes(a.act)||a.act==='bird'&&t-a.since>1.65)}
function landHook(owner){
 const b=owner.target
 owner.casting=false
 if(!canCatch(b)){owner.act='';owner.land=t;return}
 const slipped=oily(b),flying=b.act==='bird',bike=b.act==='bike'
 const h=detachRide(b)
 action(b,'hook')
 owner.since=b.since=t-.54
 b.owner=false;b.casting=false;b.target=owner
 owner.from=owner.x;owner.z0=owner.z
 owner.mid=b.mid=mix(owner.x,b.x,slipped?.14:.5);owner.mz=b.mz=mix(owner.z0,b.z0,slipped?.14:.5)
 if(slipped){b.dragSlide=t-.23;b.fallDir=-1;tell(b.n+'　미끄러진 채로 끌려간다!',3)}
 if(h>1)b.drop={h,at:t,duration:cl(sqrt(h/315),.28,.85)}
 if(flying||bike)tell(b.n+(flying?'　새에서 떨어졌다!':'　자전거에서 떨어졌다!'),3)
 tone(820,180,.24,'triangle',.17)
}
function drawEscapes(){
 for(const b of looseBirds){
 const u=t-b.at
 if(u<0||u>3.2)continue
 const x=px(b.x+b.v*u+.45*u*u)
 if(x>1760)continue
 at(x,py(x,b.z),sz,sz*(b.h+65*u+54*u*u))
 bird(sin(u*18+b.at*17))
 }
}

function action(a,k){
 if(a.act==='bird'&&k!=='hook'&&t-a.since>1.65)detachRide(a)
 if(a.act==='bike'&&k!=='hook'&&t-a.since>.48)detachRide(a)
 a.casting=false;a.logCrash=false;a.drop=null;a.oilSlip=false;a.dragSlide=null;a.peelAim=null

 if(a.act=='jump'&&a.pad?.rider===a&&t<a.pad.pressed)a.pad.pressed=-10
 if(a.item)a.item.claim=null;a.opened=a.thrown=false;a.act=k;a.since=t;a.dur=durations[k];a.flash=t+a.dur;a.from=a.x;a.z0=a.z;a.item=null;a.trigger=false}
function free(a){return !!a&&!a.goal&&!a.act&&!a.item}
function choose(arr){let q=arr.map(a=>[a,a.uses+rand()*1.25]).sort((a,b)=>a[1]-b[1]);return q[0]?.[0]}
function near(a){return A.filter(b=>b!=a&&free(b)).sort((b,c)=>dist(a,b)-dist(a,c))[0]}
function dist(a,b){return abs(a.x-b.x)+abs(a.z-b.z)*4}
function plan(e){
 let {k}=e
 if(t<e.d-(k=='storm'||k=='trip'?0:2.35)||e.end)return
 let all=rank.filter(b=>free(b)&&height(b)<2),a=choose(all)
 if(k=='storm'){let group=shuffle(all).slice(0,4);if(!group.length||group.length<min(4,A.length)&&t<e.d+.56)return;for(let b of group)action(b,k);e.end=true;return}
 if(k=='trip'){if(all.length<2){e.end=true;return}a=all.map(b=>[b,dist(b,near(b))]).sort((b,c)=>b[1]-c[1])[0][0];let b=near(a);if(dist(a,b)>1.35){if(t>e.d+1)e.end=true;return}action(a,k);a.target=b;e.end=true;return}
 }
function reserve(){
 for(let e of course){
 if(e.taken||e.k=='jump'||e.claim||e.x-rank[0].x>2.85||e.x<rank.at(-1).x-.2)continue
 if(e.k=='hook'){
 let a=rank.at(-1)
 if(A.length<2||a.goal||!free(a))continue
 let d=e.x-a.x
 if(d>.08||d<-.36)continue
 let b=rank.find(v=>v!==a&&v.x>a.x&&v.act==='bird'&&canCatch(v))||pick(rank.slice(0,3).filter(v=>v!==a&&canCatch(v)))
 if(!b)continue
 action(a,'hook');a.target=b;a.owner=true;a.casting=true;a.uses++;e.taken=true;fx('hook');tell(a.n+' → '+b.n+'　갈고리!',2);continue
 }
 let choices=[]
 for(let a of A){
 let d=e.x-a.x,dz=abs(e.z-a.z)
 if(!free(a)||d>2.85||d<.28||dz>d*.32)continue
 let i=rank.indexOf(a),needed={gas:4,bird:8,bike:5}[e.k]||0
 if(i<min(A.length-1,needed)&&d>1.15)continue
 if(A.length>=8&&!['dig','oil','cake','banana'].includes(e.k)&&i<A.length*.29&&a.x>rank[Math.floor(A.length*.5)].x+1.18)continue
 if(e.k=='oil'&&i>A.length*.68&&d>1.4)continue
 if(e.k=='banana'&&i>A.length*.55&&d>1.4)continue
 if(e.k!='gas'&&i==A.length-1&&course.some(o=>o.k=='hook'&&!o.taken&&o.x>a.x&&o.x<a.x+4.7))continue
 choices.push([a,(e.k=="dig"?i*.31:0)+a.uses*.42+dz*4+rand()*.5])
 }
 let a=choices.sort((a,b)=>a[1]-b[1])[0]?.[0]
 if(a){a.item=e;e.claim=a;e.origin=a.x;e.z0=a.z}
 }
}
function grab(a){
 let e=a.item,k=e.k;e.taken=true;a.uses++;action(a,k);a.before=rank.indexOf(a)
 tell(a.n+'　'+titles[k],k=='gas'||k=='bird'?2:1)
 if(k=='bike'||k=='drink'||k=='bird'||k=='cake')fx(k=='cake'?'drink':k)
 if(k=='banana')tone(520,1040,.18)
}
// A shared clock keeps the shoe soles and the moving deck together.
function springTop(d){
 if(d<0)return 56
 if(d<.18)return 56-32*Math.sin(PI*.5*d/.18)
 if(d<.32)return 24+60*((d-.18)/.14)**2
 let b=d-.32
 return 56+28*Math.exp(-6.4*b)*cos(24*b)
}
function springHeight(a,u){
 if(u<.32){
 let f=cl(u/.32)
 return f*56+4*f*(1-f)*39
 }
 if(u<.64)return springTop(u-.32)
 let f=cl((u-.64)/1.72)
 return (1-f)*(84+4*190*f)
}
function height(a){
 if(a.act==='hook')return dropHeight(a)
 if(a.act==='fall'&&a.logCrash){let q=cl((t-a.since)/.49);return 4*a.rollH*q*(1-q)}

 let u=t-a.since
 if(a.act=='jump')return springHeight(a,u)
 let v={bird:[1.65,2.95,120],gas:[1.18,2.02,93],hop:[0,.93,67]}[a.act]
 return max(a.arc||0,v?sin(PI*cl((u-v[0])/v[1]))*v[2]:0)
}
function tumble(a,msg,dir=1){if(a.act=='hook'&&a.target?.act=='hook'&&a.target.target===a){a.target.act='';a.target.land=t}action(a,'fall');a.fallDir=dir;a.vz=0;fx('fall');tell(a.n+'　'+msg)}
function windStep(){
 if((!gust||gust.over)&&t>=[13.5,31,47][gustIndex]){
 gustIndex++
 gust={start:t,x0:viewLeft+8.1/zoom,phase:rand()*4,hit:new Set}
 tell('🌪 돌풍이다! 오른쪽을 조심해!',3)
 tone(130,610,1.4,'sine',.07);tone(610,95,2.6,'sine',.07,1.4)
 }
 if(!gust||gust.over)return
 let g=gust,d=t-g.start
 g.x=g.x0-2.82*d
 g.z=.5+.38*Math.asin(.985*sin(4.9*d+g.phase))/1.398
 if(g.x<viewLeft-2.5/zoom){g.over=true;return}
 for(let a of A){
 if(a.goal||g.hit.has(a)||a.act=='pit'||height(a)>156)continue
 if(((a.x-g.x)/.32)**2+((a.z-g.z)/.14)**2>1)continue
 if(a.act=='hook'&&a.target?.act=='hook'&&a.target.target===a){a.target.act='';a.target.land=t}
 g.hit.add(a);action(a,'wind');a.spin=g.hit.size*2.4
 tone(270,820,.21,'sine',.08);tell(a.n+'　돌풍에 휘말렸다!',2)
 }
}
function drawWind(){
 if(!gust||gust.over)return
 let x=px(gust.x)
 at(x,py(x,gust.z),sz)
 shadow(0,0,40,25)
 for(let j=0;j<10;j++){
 let y=9+j*19,w=10+j*5.6,cx=10*sin(j*.54-t*5)
 shape('t',j%2?0x79dafa:0xf2ffff,cx,y,0,w,w,22+j*3,.08*sin(t*6+j),PI/2)
 for(let i=0;i<13;i++){
 let ang=t*10+j*.8+i*.22
 ball(i<3?0xffffff:0x51aedb,cx+w*cos(ang),y+i*.86,w*sin(ang),3+i*.19,3,4)
 }
 }
 for(let j=0;j<19;j++){
 let f=(j/19+t*.81)%1,w=22+59*f,b=j*2.4+t*9
 ball(j%2?0x6aa726:0xd28a38,w*cos(b),f*185,w*sin(b),6,2,3,b)
 }
}
function emerge(){
 for(let m of moles){
 if(m.at!=null||t<m.when)continue
 let pool=rank.filter(a=>!a.goal&&a.x<54&&a.v>.52&&a.v<1.6&&a.z>.065&&a.z<.935&&!a.act)
 if(!pool.length)continue
 let a=pick(pool)
 m.at=t;m.x=a.x+1.32*a.v;m.z=cl(a.z+a.vz*.62,.07,.93)
 tone(90,220,.22,'triangle',.12);tone(165,570,.27,'sine',.15,.39)
 tell('두더지가 쏙! 발밑 조심!',1)
 }
}
function moleLift(m){
 if(m.at==null)return 0
 let u=t-m.at
 return smooth((u-.29)/.32)*(1-smooth((u-3.4)/.42))
}
function drawMoles(){
 for(let m of moles){
 if(m.at==null)continue
 let u=t-m.at,x=px(m.x),y=py(x,m.z)
 if(u>4.15||x< -110||x>1710)continue
 let lift=moleLift(m),grow=smooth(u/.24)*(1-smooth((u-3.78)/.37))
 at(x,y,1.08*zoom*grow)
 ball(0x5e3522,0,2,0,31,3,26)
 for(let j=0;j<12;j++){
 let v=j*PI/6
 ball(j%2?0xad5d2e:0x884626,28*cos(v),4+2*sin(j*6.9),22*sin(v),8,5,7)
 let p=cl((u-.22-j*.009)/.55)
 if(p>0&&p<1)ball(0x8b4623,(25+38*p)*cos(v),5+sin(p*PI)*(28+j*2),(21+22*p)*sin(v),4*(1-p)+1)
 }
 if(lift<=.001)continue
 Y+=S*((lift-1)*42+1.7*sin(6*u))
 ball(0x523337,0,20,0,23,24,20)
 ball(0xe4ae76,0,17,14,15,10,10)
 ball(0xff8592,0,23,24,7,5,5)
 for(let i of [-1,1]){
 ball(0x1b1422,i*10,30,15,3.6,4.5,4)
 ball(wh,i*10-1,31.8,18,1.6)
 ball(0xf5b181,i*20,10,16,8,6,6)
 for(let j=-1;j<=1;j++)ball(wh,i*20+j*4,9,21,1.5,3,2)
 box(wh,i*2.4,14,24,2,3,1)
 }
 }
}
function surfaces(a,old){
 if(hitLog(a,old))return
 if(a.act=='fall'||a.act=='wind'||a.act=='pit'||a.act=='dig')return
 let j=cl(Math.floor(a.z*6),0,5)
 a.arc=0
 for(let b of bars){
 let dx=a.x-b.x
 if(abs(dx)>.68)continue
 if(dx<0&&dx>-.43&&b.down[j]===null&&a.bar!=b&&height(a)<2&&a.act!='fall'){
 a.bar=b;a.miss=rand()<.15
 }
 if(a.bar==b&&!a.miss)a.arc=72*cos(PI*cl(dx/.86,-.5,.5))
 if(old<b.x&&dx>=0&&b.down[j]===null&&height(a)<49){
 b.down[j]=t;a.arc=0;tumble(a,'허들과 함께 꽈당!')
 }
 }
 if(height(a)>1||a.act=='fall'||a.act=='jump'||a.act=='storm'&&t-a.since>.58)return
 for(let m of moles){
 if(moleLift(m)<.53||m.hit.has(a))continue
 if(((a.x-m.x)/.158)**2+((a.z-m.z)/.054)**2>1)continue
 m.hit.add(a);tumble(a,'두더지에 걸려 꽈당!');return
 }
 for(let e of spills){
 if(e.gone||e.hit.has(a))continue
 if(e.k=='pit'){
 if(a.act=='hook'||t-e.at<.12||((a.x-e.x)/.22)**2+((a.z-e.z)/.109)**2>1)continue
 e.hit.add(a);action(a,'pit');a.hole=e;burst(e,0xb66730,6);tone(430,80,.26);tell(a.n+'　구덩이에 풍덩!',2);return
 }
 if(e.k==='peel'){
 if(!peelTarget(e.owner,a))continue
 if(e.target&&e.target!==a&&!e.target.goal&&e.target.x<e.x+.1&&t-e.at<1.4)continue
 if(old<=e.x&&a.x>=e.x-.025&&abs(a.z-e.z)<.058){e.gone=true;slipPeel(a);return}
 continue
 }
 let oil=e.k=='oil'
 if(((a.x-e.x)/(oil?.24:.13))**2+((a.z-e.z)/(oil?.084:.054))**2>1)continue
 e.hit.add(a);if(!oil){e.gone=true;slipPeel(a);return}
 if(oil&&a.act==='hook'){
 a.dragSlide=t;a.fallDir=-1;burst(a,0x573944,6);fx('fall');tell(a.n+'　기름 위로 쭈욱!',2);return
 }
 tumble(a,'기름에 미끌!',-1);a.oilSlip=true;return
 }
 for(let e of course)if(e.k=='jump'&&a.pad!=e&&e.x-a.x<=.40&&e.x-a.x>=.08&&abs(a.z-e.z)<.088&&t-e.pressed>.59){
 if(a.act=='hook'&&a.target?.act=='hook'&&a.target.target===a){a.target.act='';a.target.land=t}
 a.pad=e;action(a,'jump');e.pressed=t+.32;e.rider=a;return
 }
}
function peelTarget(a,b){
 return b&&b!==a&&!b.goal&&!['fall','pit','wind','hook','dig'].includes(b.act)&&height(b)<3
}
function aimPeel(a){
 const pool=rank.filter(b=>b!==a&&!b.goal)
 const ready=pool.filter(b=>peelTarget(a,b))
 const list=ready.length?ready:pool
 const ahead=list.filter(b=>b.x>=a.x),behind=list.filter(b=>b.x<a.x)
 const targets=ahead.length&&behind.length?(rand()<.5?ahead:behind):ahead.length?ahead:behind
 a.peelAim=pick(targets.sort((b,c)=>dist(a,b)-dist(a,c)).slice(0,3))
 a.throwDir=a.peelAim&&a.peelAim.x>=a.x?1:-1
}
function toss(a,k){
 if(k==='peel'){
 const target=a.peelAim,dir=a.throwDir||-1
 let duration=dir>0?.75:.48
 if(target&&dir<0)duration=cl((a.x-target.x)/max(.8,target.v)*.75,.22,.58)
 flights.push({k,owner:a,at:t,x:a.x+dir*.14,z:a.z,tx:target?target.x+cl(target.v,0,2)*duration+3*PI/14.6:a.x+dir*1.4,tz:target?target.z:.5,target,duration,dir})
 return
 }
 let b=rank.filter(b=>b!=a&&b.x<a.x-.1&&b.x>a.x-3.1&&!b.goal)
 let target=pick(b.filter(v=>abs(v.z-a.z)>.32||v.x<a.x-2.3))||pick(b)
 flights.push({k,at:t,owner:a,x:a.x-.12,z:a.z,tx:k=='bottle'?a.x-5.8:target?target.x+1.26:a.x-1.56,tz:k=='bottle'?-1.3:target?cl(target.z,.06,.94):.5})
}
function slipPeel(a){
 tumble(a,'바나나 껍질에 꽈당!',-1);burst(a,0xffd32f,8)
}
function landObjects(){
 flights=flights.filter(e=>{
 if(e.k==='peel'){
 const remaining=e.duration-(t-e.at),b=e.target
 if(b&&!b.goal){
 e.tx=b.x+cl(b.v,0,2.8)*max(0,remaining)+3*PI/14.6
 e.tz=b.z
 }
 if(remaining>0)return true
 spills.push({k:'peel',x:e.tx,z:e.tz,hit:new Set([e.owner]),owner:e.owner,at:t,target:b})
 return false
 }
 if(t-e.at<1.08)return true

 return false})
}
function burst(a,c,num=9){for(let i=0;i<num;i++)particles.push({x:a.x,z:a.z,at:t,c,dx:rand()*1.3-1,dz:rand()*.16-.08,h:rand()*60+24})}
function tick(dt){
 let prev=t;t+=dt;if(Math.floor(t)!=Math.floor(prev)&&t<=.1){startSignal(t<0?Math.ceil(-t):0);if(t>=0){playMusic()}}
 if(t<0)return
 looseBirds=looseBirds.filter(b=>t-b.at<3.2)
 for(const a of A)if(a.act==='hook'&&a.casting&&t-a.since>=.54)landHook(a)
 windStep();emerge();landObjects();plans.forEach(plan);reserve();varyPace(dt)
 for(let a of A){
 a.prevZ=a.z
 if(a.goal){
 let age=t-a.goal,q=cl(age/a.coast)
 a.runout=a.extra*(2*q-q*q);a.v=2*a.extra/a.coast*(1-q);a.phase+=dt*11*a.v
 a.z=mix(a.finishZ,a.endZ,smooth(age/max(a.coast,1.3)));continue
 }
 let old=a.x,k=a.act,u=t-a.since,p=u/a.dur,idx=rank.indexOf(a)
 const surge=a.rally>0?a.rallyPower*smooth(a.rally/.65):0
 const gap=rank[Math.floor((done+A.length)/2)].x-a.x
 const finishMix=smooth((a.x-55)/4)
 const catchup=cl(gap*.26,-.46,.84)*(1-.73*finishMix)
 const fatigue=.47*smooth((a.front-.28)/1.46)*(1-.85*finishMix)
 let speed=cl(1.02+.23*sin(t*1.64+a.offset)+a.pace+.095*(t-a.x)+catchup-fatigue+surge,.47,2.93)
 if(a.x>48)speed=cl(speed+.33*sin(2.9*t+a.offset)+.1,.45,3.1)
 if(a.item){let j=a.item;a.z=mix(j.z0,j.z,smooth((a.x-j.origin)/(j.x-j.origin)));speed=min(j.k=='banana'?1.45:1,max(0,(j.x-a.x)/dt));if(a.x>=j.x-1e-7){a.z=j.z;grab(a);a.v=0;continue}}
 else if(k==='hook'&&a.casting)speed=0
 else if(k=='hook'){
 if(a.drop&&t-a.drop.at>=a.drop.duration){a.drop=null;a.land=t;burst(a,0xcb8040,7);tone(160,65,.15)}
 let f=smooth((u-.54)/1.16);a.x=mix(a.from,a.mid,f)+max(0,u-2.04);a.z=mix(a.z0,cl(a.mz+(a.owner?-.075:.075),.018,.982),f);speed=0;if(a.owner&&u>1.66&&!a.trigger){tell('갈고리! 끌어오기 성공!',2);a.trigger=true}}
 else if(k=='storm'){if(u>.58){speed=0;if(!a.trigger){a.trigger=true;let n=A.filter(b=>b.act=='storm').length;tell('번쩍! '+n+'명 잠깐 정지!',2);if(!A.some(b=>b!=a&&b.act=='storm'&&b.trigger))fx(k)}}}
 else if(k=='wind'){
 speed=0
 let b=a.spin+u*10,f=smooth(u/.16)
 if(u<.72){
 a.x=mix(a.from,gust.x+.14*cos(b),f)
 a.z=mix(a.z0,gust.z+.052*sin(b),f)
 a.dropX=a.x
 }else{
 a.x=a.dropX-.21*(1-(1-cl((u-.72)/.32))**2)
 if(u>=1.03&&!a.trigger){a.trigger=true;burst(a,0xffdead,6);tone(155,65,.12)}
 }
 }
 else if(k=='dig'){
 speed=u<.55?0:1
 if(u>.15&&!a.trigger){
 a.trigger=true
 a.dug={k:'pit',x:a.x+.15,z:a.z,hit:new Set([a]),at:t}
 spills.push(a.dug);burst(a.dug,0xb46030);tone(170,65,.1)
 }
 if(u>.42&&!a.opened){a.opened=true;burst(a.dug,0x914521);tone(210,60,.12)}
 if(u>.68&&!a.thrown){
 a.thrown=true;flights.push({k:'dig',at:t,x:a.x,z:a.z,tx:a.x-1.45,tz:a.z<.5?-.25:1.25});tone(500,1150,.16)
 }
 }
 else if(k=='pit'){
 speed=0
 a.x=mix(a.from,a.hole.x,smooth(u/.25))+.33*smooth((u-.8)/.56)
 a.z=mix(a.z0,a.hole.z,smooth(u/.44))
 if(u>.81&&!a.trigger){a.trigger=true;tone(250,780,.22);burst(a.hole,0xbd753d,5)}
 }
 else if(k=='hop')speed=a.jumpV
 else if(k==='fall'&&a.logCrash){
 let f=cl(u/.49)
 a.x=a.from+a.rollDir*a.rollDist*(1-(1-f)**1.36)+max(0,u-1.26)*.68
 if(u>=.49&&!a.trigger){a.trigger=true;burst(a,0xc48b45,10);tone(120,43,.22,'triangle',.22)}
 speed=0
 }
 else if(k=='fall')speed=u<.26?.62:u<1.04?0:.8
 else if(k=='cake'){speed=u<.82?0:.28+.72*smooth((u-3.86)/.59)
 if(!a.trigger&&u>.85){a.trigger=true;tell('🍰 '+a.n+'　배가 빵빵! 속도 28%',2)}}
 else if(k=='drink')speed=u<.75?0:2*smooth((u-.75)/.24)
 else if(k=='oil'){
 speed=.94
 if(u>.48&&!a.opened){a.opened=true;tone(970,420,.13)}
 if(u>.94&&!a.trigger){a.trigger=true;spills.push({k:'oil',x:a.x-.43,z:a.z,hit:new Set,owner:a,at:t});tell(a.n+'　뒤로 기름을 촤악!');tone(390,85,.48,'triangle')}
 if(u>1.39&&!a.thrown){a.thrown=true;toss(a,'bottle')}
 }
 else if(k=='banana'){
 speed=u<.34?.4:1.21;a.z=mix(a.z0,a.z0<.5?.24:.76,smooth((u-.2)/1.74))
 if(u>1.14&&!a.trigger){a.trigger=true;tone(370,115,.19,'triangle')}
 if(u>1.75&&!a.peelAim)aimPeel(a)
 if(u>2.02&&!a.thrown){a.thrown=true;toss(a,'peel');tell(a.n+(a.throwDir>0?'　앞으로 껍질 투척!':'　뒤로 껍질 투척!'));tone(790,250,.43)}
 }
 else if(k=='trip'){a.z=mix(a.z0,a.target.z,smooth(u*1.9)*.68);speed=1.02
 if(u>.46&&!a.trigger){a.trigger=true;if(free(a.target)&&height(a.target)<2&&abs(a.x-a.target.x)<.61){tumble(a.target,'태클에 꽈당!');tell(a.n+'의 태클!　'+a.target.n+' 꽈당!')}}}
 else if(k=='jump'){
 speed=0
 let f=cl(u/.32),q=cl((u-.64)/1.72),e=a.pad
 a.x=mix(a.from,e.x,f)+4.65*q
 a.z=mix(a.z0,e.z,smooth(f))
 if(u>=.32&&!a.opened){
 a.opened=true;e.hits=(e.hits||0)+1;tone(310,83,.17,'triangle',.16)
 }
 if(u>=.50&&!a.trigger){
 a.trigger=true;fx('jump');tone(530,230,.24,'triangle',.1,.14)
 tell(a.n+'　스프링 점프!',2)
 }
 if(u>=.64&&!a.thrown){a.thrown=true;burst(e,0xffda36,8)}
 if(p>=1){burst(a,0xffedba,5);tone(146,70,.1,'triangle',.08)}
 }
 else if(['gas','bike','bird'].includes(k)){
 let start={gas:1.18,bike:.48,bird:1.65}[k],q=cl((u-start)/(a.dur-start));speed=0
 if(u>=start){
 if(!a.trigger){a.trigger=true;a.before=idx;a.pass=min(idx,{gas:4,bike:5,bird:pick([7,8])}[k]);a.lift=t;if(k!='bike')fx(k);if(k=='gas')tell(a.n+'　뿌우우웅!!',3);if(k=='bird')tell(a.n+'　새의 보답! 날아라!',2)}
 let rivals=rank.filter(b=>b!=a),pos=max(0,a.before-a.pass),lead=rivals[pos-1],tail=rivals[pos],dest=lead&&tail?(lead.x+tail.x)/2:(tail?.x??a.from)+.55
 if(k!='gas'&&(!a.pass||!lead))dest=max(a.from+(a.dur-start)*1.35,dest)
 else if(!a.pass)dest=a.from+3
 let eta=max(dt,a.dur-u+dt),future=lead&&tail?cl((lead.v+tail.v)/2,0,2.5):1
 a.x+=cl((dest-a.x)/eta+future,0,3.9)*dt*smooth(q*6)
 if(k=='bird'||k=='bike')a.z=mix(a.z0,a.z0<.5?.24:.76,smooth(q))
 
 if(k=='gas'&&q>.965&&lead&&tail&&dest>=a.from&&abs(a.x-dest)<.08)a.x+=cl(dest-a.x,-dt*.35,dt*.35)
 if(k=='gas'&&rand()<dt*26)particles.push({x:a.x-.15,z:a.z,at:t,c:0xffdf00,gas:true,xx:a.xx-22,yy:a.yy,h:sin(q*PI)*93+20})
 }}
 else if(!k){
 if(a.x>13&&a.x<24){speed*=.89;if(rand()<dt*4)burst(a,0x934631,3)}
 prepareLog(a,speed,idx)
 let drift=.027*sin(t*.91+a.offset),brake=0
 for(let b of A)if(b!=a&&!b.goal){
 let dx=b.x-a.x,dz=a.z-b.z
 if(abs(dx)>1.05||abs(dz)>.208)continue
 let side=abs(dz)<.006?(a.i<b.i?1:-1):Math.sign(dz)
 let close=cl((.208-abs(dz))/.16)*cl((1.05-abs(dx))/.69)
 drift+=side*close*.21
 if(dx>0&&dx<.62&&abs(dz)<.13)brake=max(brake,.51*cl((.62-dx)/.38)*cl((.13-abs(dz))/.07))
 if(dx<0&&dx>-.48&&abs(dz)<.13)speed+=.038
 }
 if(a==rank.at(-1)){let hook=course.find(o=>o.k=='hook'&&!o.taken&&o.x>=a.x&&o.x-a.x<2.65);if(hook)drift=(hook.z-a.z)*3}
 drift+=max(0,.095-a.z)*3-max(0,a.z-.905)*3
 a.vz+=cl(cl(drift,-.155,.155)-a.vz,-dt*.49,dt*.49)
 a.z+=a.vz*dt
 speed*=1-brake*(surge?.29:.82)
 a.stride+=cl(speed-a.stride,-dt*1.85,dt*(surge?2.9:1.65));speed=a.stride
 }
 if(k!='jump'&&k!='wind'&&k!='hook'&&k!='bike'&&k!='bird'&&!a.item){
 a.z=cl(a.z,a.prevZ-dt*.19,a.prevZ+dt*.19)
 }
 if(k||a.item)a.vz=0
 if(!k&&!a.item)for(const peel of spills){
  if(peel.k!=='peel'||peel.gone||peel.target!==a||peel.x<a.x||peel.x-a.x>.69)continue
  a.z+=cl(peel.z-a.z,-dt*.24,dt*.24);a.vz=0;break
 }
 a.x+=speed*dt
 surfaces(a,old)
 a.v=(a.x-old)/dt;a.phase+=dt*(k=='cake'?29:!k||k=='coast'?14.6:12)*cl(abs(a.v),0,1.65)
 if(p>=1&&k&&a.act==k){if(k=='bike')particles.push({bike:true,xx:a.xx,yy:a.yy,x:a.x,z:a.z,at:t,c:a.c})
 if(k=='gas'||k=='bird'){let n=a.before-A.filter(b=>b.x>a.x).length;tell((k=='gas'?'뿌우웅! ':'훨훨! ')+(n>0?n+'명 추월!':a.n+' 질주!'),3)}
 a.act='';a.land=t}
 if(a.x>=finish){
 a.finishZ=a.z;a.runout=0
 let col=Math.floor(done/6),row=0,closest=Infinity
 for(let j=0;j<6;j++)if(!slots[col*6+j]&&abs(a.z-(j+.5)/6)<closest){closest=abs(a.z-(j+.5)/6);row=j}
 slots[col*6+row]=true;a.endZ=(row+.5)/6;a.extra=2.31-col*.445
 a.coast=max(.85,2*a.extra/cl(a.v,.94,1.54))
 a.goal=t-dt*(a.x-finish)/max(.0001,a.x-old);a.x=finish;a.wall=max(.05,raceWall());fx('goal');done++;if(done==1)tell('🏆 '+a.n+'　첫 번째 골인!',4);if(done==A.length){endTime=t;endRealAt=performance.now()}}
 }
 rank=A.slice().sort((a,b)=>a.goal&&b.goal?a.goal-b.goal:b.x-a.x)
 updateCamera(dt);if(done==A.length&&performance.now()-endRealAt>podiumDelay&&raceWall()>=raceSeconds-.25)podium()
}
let endTime, endRealAt=0
function bicycle(c,turn=0){c=0x00d4bf;
 for(let j of [-1,1]){
 ball(0xffb81a,j*27,16,3,3);ball(wh,j*27,17,5,1.5)
 line(ink,0,14,j*8*cos(turn),14+j*8*sin(turn),5,1.4)
 box(0xffcd19,j*8*cos(turn),14+j*8*sin(turn),6,4,1.8,2)}
 ball(0xff4d38,-19,39,1,3);ball(0xffe372,21,43,3,4)
 line(wh,-8,37,16,40,3,1.2)
 for(let i of [-1,1]){ring(ink,i*27,16,0,16);ring(wh,i*27,16,0,13);for(let j=0;j<3;j++)line(wh,i*27-13*cos(j+turn),16-13*sin(j+turn),i*27+13*cos(j+turn),16+13*sin(j+turn),0,.65)}
 for(let l of [[-27,16,-8,41],[-27,16,0,14],[0,14,-8,41],[0,14,18,39],[-8,36,18,39],[27,16,15,48]])line(c,...l,1,2.4)
 ball(ink,-9,42,1,10,3,5);box(ink,17,48,2,3,2,10);ring(ink,0,14,3,6)
}
function bird(f){
 for(let i=-1;i<=1;i++)ball(0x77c9ea,-37,21+i*4,i*6,19,4,5,-.35+i*.15)
 ball(0x69c6ed,0,19,0,36,20,20)
 ball(0xfff4cd,5,13,6,30,14,17)
 ball(0x8adaff,29,35,0,20,21,18)
 ball(0xfff7d5,35,30,6,15,13,13)
 ball(0xff9b14,50,31,0,12,5,9)
 for(let i of [-1,1]){
 ball(ink,36,41,i*15,3.7,5,3);ball(wh,37,43,i*17,1.3)
 ball(0xff9480,31,34,i*17,4,2,2)
 for(let j=0;j<4;j++)ball(j===0?0x308cc5:0x7ddafa,-19+j*7,23+f*(18-j*2),i*(35-j*4),7,5,31-j*4,0,-i*f*.86,.26*i)
 }}
function restingBird(c,x,y,s,time){
 c.save();c.translate(x,y);c.scale(s,s);c.lineCap=c.lineJoin='round'
 const ink='#382033',blue='#82d8fa',milk='#fff9e5'
 function paint(p,f,w=3,col=ink){if(typeof p==='string')p=new Path2D(p);if(f){c.fillStyle=f;c.fill(p)}if(w){c.strokeStyle=col;c.lineWidth=w;c.stroke(p)}}
 function oval(x,y,w,h,f,b=0){let p=new Path2D();p.ellipse(x,y,w,h,0,0,PI*2);paint(p,f,b)}
 oval(0,-2,43,6,'#60272c36')
 paint('M-15 -13L-17 -4L-7 -3M7 -11L10 -4L21 -3',null,6)
 paint('M-15 -13L-17 -4L-7 -3M7 -11L10 -4L21 -3',null,3,'#ffad22')
 paint('M-20 -18Q-47 -14 -55 -35L-40 -33Q-49 -39 -46 -45L-17 -32Z','#3996d4')
 paint('M-38 -30Q-32 -53 -10 -48Q-10 -67 11 -71L7 -78Q18 -77 23 -70Q50 -68 42 -38Q38 -4 3 -6Q-31 -3 -38 -30Z',blue)
 paint('M-12 -10Q-9 -29 5 -38Q17 -58 41 -42Q36 -4 -12 -10Z',milk,0)
 paint('M36 -46L54 -39L38 -33Z','#ffad26')
 paint('M38 -39L48 -39',null,1.8,'#ab511d')
 paint('M14 -45Q21 -39 27 -46M13 -50L19 -54',null,3.4)
 oval(17,-37,6,3.1,'#ff8d88')
 paint('M-7 -61Q13 -71 41 -60L44 -50Q13 -61 -9 -50Z',milk,2.6)
 paint('M2 -59L1 -54M8 -61L7 -56',null,1.7,'#cbc5bc')
 paint('M-1 -33Q-17 -49 -35 -23Q-33 -17 -25 -19Q-23 -12 -15 -16Q-3 -9 1 -22Z','#43abe5')
 paint('M-27 -33L-15 -39L-4 -17L-17 -14Z',milk,2.4)
 paint('M-22 -34L-13 -17M-17 -34L-9 -19',null,1.8,'#c5c8cc')
 c.translate(19,-105+2.6*sin(time*4))
 oval(0,1,20,20,'#d62742',2.8);oval(0,-1,17.4,17.4,'#fffef7')
 paint('M-4 -14H4V-5H13V3H4V12H-4V3H-13V-5H-4Z','#f03043',0)
 c.restore()
}
function spade(x,y,z,r){
 let dx=-sin(r),dy=cos(r)
 line(0x813c1c,x-dx*17,y-dy*17,x+dx*19,y+dy*19,z,2.6)
 box(ink,x-21*dx,y-21*dy,z,11,11,3,r)
 box(0xadd9ee,x-21*dx,y-21*dy,z+1,9,9,3,r)
 ball(0x7eabc6,x-29*dx,y-29*dy,z,8,5,3,r)
 box(0xff6524,x+22*dx,y+22*dy,z,10,7,4,r)
 box(ink,x+22*dx,y+22*dy,z+1,6,3,4,r)
}
function item(k,c=0x1286ff,x=0,y=0,z=0){
 if(k=='bike')bicycle(c)
 if(k=='bird')hurtBird()
 if(k=='dig')spade(0,34+2*sin(t*5),0,.48)

 if(k=='cake'){shape('c',0xff8d99,x,y+8,z,14,8,14);shape('c',wh,x,y+16,z,15,3,15);ball(0xf82948,x,y+22,z,6);ball(wh,x-2,y+24,z+5,1.7);ball(0x4bc641,x+4,y+28,z,5,2,2,.6)
 for(let i=-1;i<=1;i++)ball(wh,x+i*8,y+14,z+12-abs(i)*2,3,i?3:5,3)}
 if(k=='gas'){ball(0x993965,x,y+12,z,19,10,10,.5)
 ball(0xffc643,x+13,y+19,z+3,5,8,7,.45)
 for(let j=-1;j<2;j++)ball(0xff9981,x+j*6,y+14+j*3,z+9,1,2,1,-.4)}
 if(k=='drink'||k=='oil'){let h=k=='oil'?0x342039:0x04cbcc;shape('c',h,x,y+12,z,10,12,10);shape('c',k=='oil'?0xffbf00:wh,x,y+12,z,10.4,5,10.4);box(h,x,y+26,z,5,4,5);if(k=='drink'){shape('c',0xf52b39,x,y+26,z,7,3,7)
 ball(0xb0ffff,x-5,y+18,z+8,1.7,5,1);line(0xff8d00,x+2,y+16,x-2,y+12,z+11,1.5);line(0xff8d00,x-2,y+12,x+2,y+12,z+11,1.4);line(0xff8d00,x+2,y+12,x-1,y+8,z+11,1.5)}
 if(k=='drink')box(0xff3c4d,x+3,y+33,z,2,7,2,-.3)}
 if(k=='hook'){ring(ink,x,y+44,z,5);line(ink,x,y+39,x,y+13,z,2.6);for(let i=0;i<12;i++)line(ink,x+12-12*cos(i*PI/12),y+13-12*sin(i*PI/12),x+12-12*cos((i+1)*PI/12),y+13-12*sin((i+1)*PI/12),z,2.6);shape('p',ink,x+22,y+19,z,4,10,4,.3)}
}
// Periodic ankle path: contact, push-off, heel lift, knee drive, reach.
const stridePath=[[14,6,-12],[6,6,-5],[-5,6,0],[-15,7,-21],[-22,14,-46],[-22,24,-65],[-12,27,-59],[1,24,-31],[14,19,-9],[21,12,8]]
function strideAt(p,j){
 let x=p*10,n=Math.floor(x),f=x-n
 let a=stridePath[(n+9)%10][j],b=stridePath[n%10][j],c=stridePath[(n+1)%10][j],d=stridePath[(n+2)%10][j]
 return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
}
function person(a,time){
 let {c,hair,skin,phase:r}=a,k=a.goal?(time-a.goal>=a.coast?'win':'coast'):a.act,u=time-a.since||0,p=u/a.dur||0,leg=sin(r),step=cos(r),ride=k=='bike'&&u>.48,fly=k=='bird'&&u>1.65,gas=k=='gas'&&u>1.18,jump=k=='jump'||k=='hop',fall=k=='fall'?smooth(u*3.6)*(1-smooth((u-.82)*2)):0,shock=k=='storm'&&u>.58,win=k=='win',eat=['drink','gas','cake'].includes(k)&&u<.74,boost=k=='drink'&&!eat,still=shock||eat||k=='hook'||win||k=='bird'&&!fly||a.v<.25&&!ride,pre=a.item?cl(1-(a.item.x-a.x)*2):0
 let q=gas?(u-1.18)/2.02:fly?(u-1.65)/2.95:jump?(k=='hop'?p:cl((u-.64)/1.72)):0,h=sin(q*PI)*(gas?93:fly?120:k=='hop'?67:138)
 if(k==='hook'&&a.dragSlide!=null)fall=smooth((time-a.dragSlide)/.19)*(1-smooth((u-1.75)/.54))
 if(k==='fall'&&a.logCrash){h=height(a);fall=smooth(u/.43)*(1-smooth((u-1.03)/.49))}
 if(k==='hook'&&a.drop)h=dropHeight(a)
 let crouch=pre*.75+(k=='gas'&&!gas?smooth((u-.55)*3):0)+(k=='bird'&&!fly?.8:0)+(k=='jump'?smooth((u-.29)/.21)*(1-smooth((u-.50)/.14)):0)+cl(1-(time-(a.land??-10))/.21)*.58
 let running=(!k||k=='coast'||boost)&&!still&&!pre&&!a.arc
 let cycle=(r/(2*PI))%1,drive=cl(abs(a.v)/1.05,.55,1.08)
 let kick=k=='trip'?sin(PI*cl(p))**2:0;h=max(h,a.arc||0);let bob=still?sin(time*4)*1.4:abs(leg)*5,hip=30+bob-14*crouch-19*fall,lean=(boost?.48:ride?.68:gas?-.56:.18)+crouch*.49-fall*1.6
 hip-=kick*14;lean-=kick*.89;if(ride||fly||gas)hip=ride?46:fly?48:33
 let chop=k=='dig'?sin(PI*cl(u/.54)*2)**2:0,release=smooth((u-.54)/.14)
 let sx=24-32*release,sy=54-25*chop+18*release,angle=.47-.35*chop-1.6*release
 if(k=='dig'){lean=.27+.55*chop-.54*release;hip=30-11*chop}
 if(k=='pit'){hip=29;lean=.38;h+=-43*smooth(u/.24)*(1-smooth((u-.65)/.43))+21*sin(PI*cl((u-.87)/.49))}
 if(k=='wind'){
 let f=smooth(u/.23)*(1-cl((u-.72)/.31)**2)
 h+=f*(74+16*sin(a.spin+u*10));lean=.18+f*.89*sin(u*10+a.spin);hip=28
 }
 if(running){
 hip=31.5-3.4*cos(4*PI*(cycle-.145))-crouch*9
 lean=(boost?.36:.16)+.045*cos(4*PI*cycle)
 }
 if(fall){lean=mix(.18,a.fallDir*(a.logCrash?1.53:1.32),fall);hip=mix(31,14,fall)}
 if(shock){lean=sin(u*80)*.15;hip=32}
 let fullBelly=k=='cake'?smooth((u-.58)/.49)*(1-smooth((u-3.9)/.55)):0
 if(fullBelly){lean-=.34*fullBelly;hip+=fullBelly*(2+sin(r*2)*1.65)}
 if(win)h=abs(sin((time-a.goal)*5))*12
 if(k=='drink'&&eat)lean-=.45*sin(PI*u/.74);if(k=='bike'&&!ride){hip+=smooth(u/.48)*15;lean+=.4*smooth(u/.48)}
 let spring=k=='jump',tuck=spring?sin(PI*cl(u/.32)):0,air=spring?sin(PI*q):0
 if(spring){
 h=springHeight(a,u)
 if(q>0)h-=max(0,238-max(142,(a.yy-70)/(.835*S)-110))*air**2
 hip=31-14*crouch+3*air
 lean=.16+.61*crouch+.19*tuck+.27*air
 }
 shadow(1,1,30-h*.075,13)
 Y+=h*S
 if(k=='dig'&&u<.68)spade(sx,sy,15,angle)
 if(k=='bike'){bicycle(c,-r)}
 if(fly)bird(sin(time*17))
 if(k=='bird'&&!fly){let sc=.55+.45*smooth((u-1)/.65),move=24*(1-smooth((u-1)/.65));X+=move*S;S*=sc;if(u<1.25)hurtBird();else bird(sin(time*5));S/=sc;X-=move*S}
 const launch=mode===1&&time<.38?1-smooth(max(0,time)/.38):0
 const ready=smooth((time+.78)/.46)
 if(launch){
 hip=mix(hip,18+12*ready+.55*sin(time*4+a.offset),launch)
 lean=mix(lean,.87+.31*ready,launch)
 }
 let bx=-crouch*10,by=hip,tx=bx+sin(lean)*21,ty=by+cos(lean)*21,hx=bx+sin(lean)*43,hy=by+cos(lean)*43
 for(let i of [-1,1]){
 let v=i*leg,footX=bx+(still?3*i:v*(k=='cake'?7:23)),footY=5+(still?0:max(0,i*step)*13),bend=1
 let stride=(cycle+(i<0?.5:0))%1,shoe=0
 if(running){
 footX=bx+strideAt(stride,0)*drive
 footY=strideAt(stride,1)
 shoe=strideAt(stride,2)*PI/180
 }
 if(k=='cake'&&!eat){footY=5+max(0,i*step)*5}
 if(ride){footX=10*i*cos(r);footY=15+i*10*sin(r)}
 if(k=='wind'){footX=bx+i*23;footY=17+i*9*sin(u*16)}
 if(jump||gas||fly){footX=bx+(jump?i*21:24+i*7);footY=hip+(jump?-10:-7)+i*7}
 if(fall){
 let lift=sin(PI*cl(u/.46))
 footX=mix(footX,bx-a.fallDir*(27+i*4),fall)
 footY=mix(footY,9+(i+1)*3+lift*(a.fallDir<0?21:11),fall)
 }
 if(spring){
 footX=i*(9+9*tuck+17*air)+bx*.3
 footY=6+(10+5*i)*tuck+(14+7*i)*air
 }
 if(k=='hop'){let arc=sin(q*PI);footX=mix(footX,i>0?31:-21,arc);footY=hip-23+arc*(i>0?23:16)}
 if(a.arc>0){footX=mix(footX,i>0?32:-22,a.arc/72);footY+=a.arc*.32}
 if(k=='trip'){footX=mix(footX,i==1?56:-25,kick);footY=mix(footY,i==1?13:5,kick)}
 if(launch){footX=mix(footX,i>0?-22:6,launch);footY=mix(footY,i>0?8:5,launch)}
 let dx=footX-bx,dy=footY-hip,L=Math.hypot(dx,dy)||1,B=sqrt(max(0,17**2-L*L/4)),kx=bx+dx*.5-dy/L*B,ky=hip+dy*.5+dx/L*B,z=i*7+(k=='trip'&&i==1?18:0)
 if(launch){
 kx=mix(kx,i>0?-5:16,launch);ky=mix(ky,i>0?5.7+9*ready:20,launch)
 }
 line(skin,kx,ky,footX,footY,z,5.1);ball(skin,kx,ky,z,5.3);line([ink,0x233d72,0x3d3456,0x194947,a.trim][(a.slot??a.i)%5],bx,hip,kx,ky,z,6.6);let pitch=spring?-.46*air:running?shoe:still?0:v*.4
 if(launch)pitch=mix(pitch,i>0?-.74:0,launch)
 let bootX=footX+3*cos(pitch),bootY=footY+3*sin(pitch)
 for(let j of [1,4])ball(wh,bootX+j*cos(pitch)-3*sin(pitch),bootY+j*sin(pitch)+3*cos(pitch),z+4,1.1,1.9,1.8,pitch+.3)
 ball((a.slot??a.i)%2?a.trim:c,bootX,bootY,z,10,5.6,6.9,pitch);ball(wh,bootX+3*sin(pitch),bootY-3*cos(pitch),z,9.8,2.5,6.6,pitch)
 let ex=tx-i*leg*14-4,ey=ty-11,ax=tx-i*leg*23+3,ay=ty-13+max(0,-v)*12
 if(running){
 let swing=-cos(2*PI*(stride+.06)),upper=-.26+.93*swing,lower=upper+1.62+.16*swing
 ex=tx+16*sin(upper);ey=ty-16*cos(upper)
 ax=ex+15*sin(lower);ay=ey-15*cos(lower)
 }
 if(still){ex=tx;ax=tx+3;ay=ty-20}
 if(shock||win||jump||a.arc>6||kick>.4){ex=tx+i*13;ey=ty+7;ax=tx+i*20;ay=ty+24}
 if(fall){
 let reach=a.fallDir>0
 ex=mix(ex,tx+(reach?12:-7),fall);ey=mix(ey,reach?12:ty+13,fall)
 ax=mix(ax,tx+(reach?27:6)+i*4,fall);ay=mix(ay,reach?7:ty+24+i*5,fall)
 }
 if(spring){
 let stretch=smooth((u-.48)/.16)*(1-smooth((q-.7)/.30))
 ex=tx+i*(9+5*air)-14*crouch;ey=ty-9+21*stretch
 ax=tx+i*(14+12*air)-25*crouch;ay=ty-18+46*stretch-16*air+13*tuck
 }
 if(ride){ax=17;ay=48;ex=tx+3;ey=ty-13}
 if(eat||pre||k=='oil'||k=='hook'||k=='bird'&&!fly){ax=eat?hx+20:tx+21;ay=eat?hy-8:pre?9:ty+4;ex=tx+8;ey=ty-10}
 if(eat){ax=mix(14,hx+21,smooth(u/.34));ay=mix(10,hy-9,smooth(u/.34))}
 if(fullBelly){ex-=12*fullBelly;ax-=10*fullBelly}
 if(k=='oil'){ax=i==1?mix(19,-31,smooth((u-.43)/.39)):19;ay=i==1?34+28*smooth((u-1.12)/.27):50;ex=ax*.49;ey=ty-12}
 if(k=='banana'){let throwP=smooth((u-1.78)/.24);ax=u<.39?13:22+(a.throwDir>0?19:-46)*throwP;ay=u<.39?84:45+25*throwP;ex=ax*.6;ey=ay-7}
 if(k==='hook'&&a.drop){ax=tx+i*21;ay=ty+17;ex=tx+i*16;ey=ty+4}
 if(k=='wind'){ax=tx+i*27;ay=ty+16+sin(u*23+i)*12;ex=tx+i*14;ey=ty+4}
 if(gas){ax=tx-21;ay=ty+6;ex=tx-9}
 if(k=='dig'&&u<.68){ax=sx-i*12*sin(angle);ay=sy+i*12*cos(angle);ex=(tx+ax)/2-6;ey=(ty+ay)/2-9}
 if(k=='pit'){ax=tx+16;ay=ty+23+sin(u*20+i*2)*9;ex=tx+17;ey=ty+5}
 if(launch){
 ex=mix(ex,tx+1.5*i,launch);ey=mix(ey,18+2*ready,launch)
 ax=mix(ax,24+3*i+2*ready,launch);ay=mix(ay,5,launch)
 }
 line(a.kit%3==1?a.trim:c,tx,ty,ex,ey,i*13,6.3);line(skin,ex,ey,ax,ay,i*14,4.8);ball(skin,ax,ay,i*14,6.6)
 }
 ball(ink,bx,hip,0,13,10,13);ball(c,(tx+bx)/2,(ty+by)/2+2,0,15,18,15,-lean)
 if(!fullBelly){
 let mx=(bx+tx)/2,my=(ty+by)/2+2,trim=a.trim
 function band(d,b=3){ball(trim,mx+d*sin(lean),my+d*cos(lean),0,15.6*Math.sqrt(1-(d/18)**2),b,15.7*Math.sqrt(1-(d/18)**2),-lean)}
 switch(a.kit){
 case 0:band(0,4);break
 case 1:band(-8);band(7);break
 case 2:ball(trim,mx,my,14,5,6,2);break
 case 3:ball(trim,mx,my,13,3,17,3,-lean-.58);break
 case 4:for(let d of [-9,-3,3,9])band(d,1.6);break
 case 5:ball(trim,tx-10,ty+3,0,12,10,17);band(-11);break
 case 6:for(let j of [-1,1])ball(trim,mx+j*6,my,13,2.5,14,3,-lean);break
 case 7:box(trim,mx,my,14,5,5,2,.78-lean);break
 case 8:band(9,5);band(-9,5);break
 case 9:for(let j of [-1,0,1])ball(trim,mx+6*j,my+5*j,14-2*abs(j),2.8);break
 }
 }
 if(fullBelly){
 let f=fullBelly;ball(c,bx+10*f,hip+9,1,15+21*f,16+11*f,15+16*f)
 ball(c,bx+13*f,hip+7,4,14+19*f,14+10*f,13+18*f)
 ball(wh,bx+25*f,hip+10,28*f,4*f,2*f,2*f)
 }
 // Head-local axes keep the frames and facial features aligned.
 let baseX=X,baseY=Y,baseZ=Z
 headMatrix.makeRotationFromEuler(headRotation.set(-.23,1.19,-cl(lean*.24,-.32,.32),'YXZ'))
 if(fall)headMatrix.makeRotationZ(-a.fallDir*1.22*fall).multiply(headTurn.makeRotationFromEuler(headRotation))
 headMatrix.setPosition(X+hx*S,Y+hy*S,Z)
 localHead=true;X=Y=Z=0
 ball(skin,0,0,0,23.4,23,22.8)
 ball(hair,0,4,-7,24.7,23,20)
 ball(hair,0,16,2,24,12,19)
 for(let i of [-1,1]){
 ball(skin,i*22,-2,0,4.5,6,4)
 ball(hair,i*20,9,4,4.4,10,8)
 }
 ball(hair,-8,15,15,13,5,6,.22)
 ball(hair,10,15,14,11,5,6,-.27)
 let trim=a.trim,style=a.style,face=a.face
 if(a.g&&style!=2&&style!=5&&style!=7){ball(hair,-6,10,-23,10);ball(hair,-8,-2+leg*4,-29,10,18,11,-.32+leg*.22);ball(trim,-7,8,-24,10,3,10)}
 switch(style){
 case 0:for(let j=-2;j<=2;j++)ball(hair,j*8,21-abs(j)*2,6,7,11,9,-j*.23);break
 case 2:for(let j of [-1,1]){ball(hair,j*19,19,-6,12);ball(trim,j*17,15,3,6,3,6)}break
 case 3:for(let j=0;j<7;j++)ball(hair,19*cos(j*.9),17+6*sin(j*.9),14*sin(j*.9),9);break
 case 4:ball(trim,0,14,0,25,5,22);ball(hair,0,27,-6,12,11,12);break
 case 5:ball(hair,0,-5,-15,23,23,13);for(let j of [-1,1])ball(hair,j*20,-5,-6,6,16,10);break
 case 6:ball(c,0,21,0,25,14,23);ball(trim,0,15,0,26,5,24);ball(trim,0,36,0,7);break
 case 7:for(let j of [-1,1])for(let b=0;b<4;b++)ball(b==3?trim:hair,j*(21+b),7-b*8+leg*2,-11-b*3,8-b*.8);break
 case 8:ball(hair,0,24,3,8,12,20);for(let j of [-1,1])ball(trim,j*23,1,0,6,10,10);break
 case 9:ball(hair,-8,20,4,18,12,17,.45);ball(trim,-19,13,10,7,3,4,.5);break
 }
 if(style==1||ride){ball(c,0,20,0,26,13,25);ball(trim,0,15,20,22,2.5,14)}
 for(let i of [-1,1]){
 let x=i*8
 ball(hair,x,9,19.6,4.2,1.1,1.4,i*[-.1,.28,-.3,.04,.21,-.15,.08,.24,-.2][face])
 if(fall||shock){line(ink,x-2.5,-1.5,x+2.5,3.5,22,1.2);line(ink,x-2.5,3.5,x+2.5,-1.5,22,1.2)}
 else if(face==1||face==5&&i<0){for(let j of [-1,1])line(ink,x,3,x+j*3.5,.2,22,1.35)}
 else if(face==4)line(ink,x-3,1,x+3,1,22,1.4)
 else{ball(ink,x,1,21.5,face==2?3.5:2.35,face==6?2.3:3.6,1.65);ball(wh,x-.6,2.4,23,.79)}
 ball(0xff8976,i*13,-5,17.8,3.9,2.2,1.65);ball(0xffcdc2,i*13-1,-4.4,19.3,1.15,.55,.55)
 if(a.style==3||(a.slot??a.i)%7==4){
 shape('t',ink,x,1,23.6,6.65,6.25,9,0,0,i*.19)
 shape('c',ink,i*18.5,1,12,1,11,1,0,PI/2,-i*.35)
 }
 }
 if(a.style==3||(a.slot??a.i)%7==4)line(ink,-2,1.7,2,1.7,24.9,1)
 ball(skin,0,-3,22.8,2.25,1.9,2.3)
 if(eat||shock||k=='wind'||k=='pit')ball(0x612438,0,-10,20.6,3,3.6,1.6)
 else if(!fall&&[1,3,5].includes(face)){ball(0x682840,0,-10,20.7,5.6,3.9,1.7);ball(face==3?wh:0xff7794,0,face==3?-8.6:-11,22,4,1.4,1)}
 else if(!fall&&face==2)ball(ink,0,-10,21,2.7,3,1.6)
 else if(!fall&&face==7)line(ink,-4,-10,4,-10,21,1.3)
 else for(let i of [-1,1])line(0x63253a,0,-10,i*4.2,fall?-11.6:-8.3,20.8,1.1)
 localHead=false;X=baseX;Y=baseY;Z=baseZ
 if(k=='oil'&&u<1.39){
 let f=smooth((u-.43)/.39),x=mix(19,-31,f),y=mix(22,34,smooth(u/.32))+28*smooth((u-1.12)/.27),ang=f*2.12
 line(0x292038,x-9*sin(ang),y-9*cos(ang),x+10*sin(-ang),y+10*cos(ang),16,8)
 box(0x352342,x,y,16,9,13,8,ang);box(0xffb711,x,y,16,9.5,5,9,ang)
 box(ink,x-15*sin(ang),y+15*cos(ang),16,4,4,4,ang)
 if(u<.68)box(0xffb311,19,49+smooth((u-.3)/.35)*21,16,6,3,6)
 if(u>.74&&u<1.15)for(let j=0;j<9;j++){let q=cl((u-.74)*3.7-j*.05);ball(0x302737,x-14-31*q,y-8-23*q+5*sin(PI*q),15+j,4)}
 }
 if(k=='banana'&&u<2.02){
 let X0=X,Y0=Y,Z0=Z
 X+=S*(u<.34?11:22+(a.throwDir>0?19:-46)*smooth((u-1.78)/.24));Y+=S*(mix(81,44,smooth((u-.25)/.45))+25*smooth((u-1.78)/.24));Z+=16*S
 banana(smooth((u-.62)/.5),1-smooth((u-1.12)/.66));X=X0;Y=Y0;Z=Z0
 }
 if(eat){
 let lift=smooth(u/.34),bite=k=='oil'?1:1-.92*smooth((u-.48)/.26),saveS=S
 X+=mix(13,hx+23,lift)*S;Y+=mix(2,hy-8,lift)*S;Z+=10*S;S*=bite
 item(k,c);S=saveS;Z-=10*S;Y-=mix(2,hy-8,lift)*S;X-=mix(13,hx+23,lift)*S
 }
 if((a.flash>max(0,time)&&k!="hop")||boost)shape('t',0xffe832,0,2-h,0,33,33,25,0,PI/2)
 return [X+hx*S,Z*.55-(Y+hy*S)*.835-25*S]
}
let low,scale,sz,topY,depth,scroll
function px(x){return 290+(x-low)*scale}
function py(x,z){return topY+z*depth}
function updateCamera(dt){
 let lead=rank[0].x,tail=rank.at(-1).x
 let base=183,span=lead-tail,buffer=2.31*smooth((lead-55)/4)
 let fit=min(1,1120/(base*max(1,span+buffer)))
 zoom+=cl(fit-zoom,-dt*.45,done?0:dt*.12)
 zoom=min(zoom,1190/(base*max(1,span+buffer)))
 let unit=base*zoom,limit=60-730/unit
 let edge=viewLeft+925/unit
 if((lead>edge||lead>57.3)&&panV===0&&viewLeft<limit)panV=.001
 if(panV>0){
 let space=max(0,min(limit,tail+.1)-viewLeft)
 let target=min(2.04,sqrt(2*2.34*space))
 if(lead-viewLeft<620/unit&&lead<57.3)target=0
 panV=max(0,panV+cl(target-panV,-dt*2.34,dt*2.34))
 viewLeft+=panV*dt
 }
 viewLeft=min(limit,cl(viewLeft,lead+buffer-1160/unit,tail+.17))
 if(viewLeft>=limit)panV=0

}
let musicPath
function boostMusic(){
 if(musicPath)return
 const eq=audio.createBiquadFilter(),limiter=audio.createWaveShaper(),level=audio.createGain()
 eq.type='peaking';eq.frequency.value=2600;eq.Q.value=.85;eq.gain.value=2.5
 limiter.curve=Float32Array.from({length:8193},(_,i)=>{let x=i/2048-2,v=abs(x);return Math.sign(x)*(v<=.72?v:.72+.24*Math.tanh((v-.72)/.24))})
 musicGain=level.gain;musicGain.value=.15
 musicPath=audio.createMediaElementSource(bg)
 musicPath.connect(eq).connect(limiter).connect(level).connect(audio.destination)
}
const fanSheet=document.getElementById('cheerSheet')
const cheerParts=[
 [82,15,376,315,235, [373,65,738,248], '#0bb7fb','#0075ed','#91faff'],
 [876,0,1200,314,1036,[1177,65,1576,249],'#b6ed32','#80ca08','#efffa7'],
 [43,347,346,619,209,[349,388,761,572],'#ff4931','#eb1621','#ff9a50'],
 [860,344,1162,618,1029,[1163,391,1577,574],'#ffe42e','#ffad00','#fff7a2'],
 [95,646,349,928,239,[341,698,759,886],'#ff9113','#ff5609','#ffdf68'],
 [895,642,1205,923,1036,[1156,696,1577,886],'#ba59f9','#8624dd','#f7b5ff']]
let crowd=[],shareD=23,signD=31,instaD=50,likeD=34,artReady=false
function arrangeCrowd(){
 function select(d,side,r){
 let best=d,score=-Infinity
 for(let j=-26;j<=26;j++){
 let a=d+.1*j
 if(a<-.5||a>59.6)continue
 let clearance=min(r,...course.filter(e=>side?e.z>1:e.z<0).map(e=>abs(a-e.x)))
 if(!side)clearance=min(clearance,abs(a-2.4)-.6)
 if(a>35&&a<49)for(let f of [37,39,41,43,45,47])clearance=min(clearance,abs(a-f)+.26)
 let quality=clearance*10-abs(j)*.08
 if(quality>score){score=quality;best=a}
 }
 return best
 }
 crowd=[.35,10.6,20.5,28,43.8,55.8].map((d,i)=>({i,side:[1,0,1,0,1,0][i],d:select(d,[1,0,1,0,1,0][i],1.31)}))
 shareD=select(23,0,1.48);signD=select(17,0,1.48);instaD=select(50,0,1.48);likeD=select(34.7,0,1.48)
}
function canvasPart(w,h){const a=document.createElement('canvas');a.width=w;a.height=h;return a}
function loadCheerArt(){
 if(artReady||!fanSheet.naturalWidth)return
 const w=fanSheet.naturalWidth,h=fanSheet.naturalHeight,src=canvasPart(w,h),c=src.getContext('2d')
 c.drawImage(fanSheet,0,0)
 // Key only the connected green field. Closed leaf shapes keep their original pigment.
 const pixels=c.getImageData(0,0,w,h),rgba=pixels.data,queue=new Int32Array(w*h)
 let head=0,tail=0
 function flood(i){const p=i*4
 if(rgba[p+3]&&rgba[p+1]>132&&rgba[p+1]-rgba[p]>10&&rgba[p+1]-rgba[p+2]>55&&rgba[p]>95){
 rgba[p+3]=0;queue[tail++]=i}}
 flood(0)
 while(head<tail){const i=queue[head++];flood(i-1);flood(i+1);flood(i-w);flood(i+w)}
 c.putImageData(pixels,0,0)
 for(let i=0;i<6;i++){
 const part=cheerParts[i],[x,y,r,b,center,box,fill,low,hi]=part
 const [u,v,right,bottom]=box
 const balloon=canvasPart(right-u,bottom-v),bc=balloon.getContext('2d')
 if(i===0||i===5){bc.beginPath();bc.moveTo(i===5?53:7,0);bc.lineTo(right-u,0);bc.lineTo(right-u,bottom-v);bc.lineTo(0,bottom-v);bc.lineTo(0,i===5?122:90);bc.closePath();bc.clip()}
 bc.drawImage(src,-u,-v)
 if(i===1)bc.clearRect(0,0,24,78)
 if(i===4)bc.clearRect(0,0,22,80)
 part.word=balloon
 const air=canvasPart(370,334),a=air.getContext('2d')
 a.save();a.translate(185-center,330-b)
 if(i===0||i===5){
 a.beginPath();a.moveTo(x,y);a.lineTo(r,y);a.lineTo(r,i===5?795:178);a.lineTo(i===5?1146:352,i===5?836:201);a.lineTo(i===5?1146:352,b);a.lineTo(x,b);a.closePath();a.clip()}
 a.drawImage(src,x,y,r-x,b-y,x,y,r-x,b-y);a.restore()
 if(i===0)a.clearRect(325,149,45,160)
 if(i===1)a.clearRect(323,141,47,160)
 if(i===4)a.clearRect(282,202,88,128)
 if(i===5)a.clearRect(325,120,45,210)
 part.jump=air
 const land=canvasPart(370,334),p=land.getContext('2d')
 p.drawImage(air,0,0,370,286,0,0,370,286)
 if(i===2||i===3||i===4||i===5){
 const left=i===4||i===5
 const pos=left?0:239
 p.drawImage(air,pos,268,126,39,pos,268,126,39);if(left)p.clearRect(0,280,123,50)
 }
 p.lineCap=p.lineJoin='round'
 for(let side of [-1,1]){
 p.save();p.translate(185+side*3,330);p.scale(side*.72,.78);p.translate(0,-330)
 p.beginPath();p.moveTo(5,278);p.bezierCurveTo(2,245,49,252,56,274);p.lineTo(64,284);p.bezierCurveTo(93,287,94,319,75,324);p.quadraticCurveTo(50,332,19,325);p.quadraticCurveTo(0,320,5,278)
 p.closePath()
 const grad=p.createLinearGradient(0,266,0,325);grad.addColorStop(0,fill);grad.addColorStop(.59,fill);grad.addColorStop(1,low)
 p.fillStyle=grad;p.fill();p.strokeStyle='#280f24';p.lineWidth=7;p.stroke()
 p.beginPath();p.moveTo(54,287);p.quadraticCurveTo(37,285,24,298);p.strokeStyle=hi;p.lineWidth=6;p.stroke();p.restore()}
 if(i===0||i===2||i===3)p.clearRect(0,257,90,72);part.land=land
 }
 artReady=true
}
fanSheet.onload=loadCheerArt
if(fanSheet.complete)loadCheerArt()
function makeSign(insta=false,like=false,share=false){
 const neon=share?'#ffd12e':like?'#00fcec':insta?'#ff47de':'#ff4355'
 const a=canvasPart(720,258),c=a.getContext('2d')
 c.scale(2,2)
 function panel(x,y,w,h,r,f){c.fillStyle=f;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
 for(let x of [39,306]){panel(x,81,15,43,4,'#2e2134');panel(x+4,83,5,38,2,'#897184');panel(x-11,119,37,8,3,'#392438')}
 panel(1,4,358,98,14,'#32182c');panel(6,6,348,88,10,neon);panel(10,10,340,80,8,'#281936')
 for(let x=17;x<348;x+=7)for(let y=17;y<87;y+=7){panel(x,y,2,2,1,'#483049')}
 c.textAlign='center';c.textBaseline='middle'
 c.shadowColor=neon;c.shadowBlur=13;c.strokeStyle='#fff7fa';c.lineWidth=1.55
 c.beginPath();c.roundRect(8,8,344,84,9);c.stroke()
 if(share){
 const logo=document.getElementById('clubLogo')
 c.shadowColor='#ffc62e';c.shadowBlur=9
 if(logo.naturalWidth)c.drawImage(logo,17,16,86,68)
 c.font='900 29px "Malgun Gothic",sans-serif';c.fillStyle='#fff1a3'
 c.fillText('즐거움을 공유하다',222,50,224)
 }else if(like){
 c.font='900 38px "Malgun Gothic","Noto Sans CJK KR",sans-serif'
 c.fillStyle='#ff568a';c.shadowColor='#ff2383'
 c.fill(new Path2D('M51 73L29 52C7 29 41 14 51 35C61 14 95 29 73 52Z'))
 c.fillStyle='#78ffff';c.shadowColor=neon;c.fillText('구독과',142,49,113)
 c.fillStyle='#fffd9d';c.shadowColor='#ffbd12';c.fillText('좋아요!',270,49,124)
 }else if(insta){
 const grad=c.createLinearGradient(31,77,72,21)
 ;['#ffd540','#ff5735','#d91685','#7942f3'].forEach((v,i)=>grad.addColorStop(i/3,v))
 panel(24,22,56,56,15,grad);c.lineWidth=4;c.strokeStyle='#fff'
 c.beginPath();c.roundRect(33,31,38,38,11);c.stroke()
 c.beginPath();c.arc(52,50,9,0,PI*2);c.stroke()
 panel(61,36,5,5,2.5,'white')
 c.fillStyle='#fff6e9';c.font='900 34px Arial,"Noto Sans CJK KR",sans-serif';c.fillText('WOOKI_SSAM',212,50,232)
 }else{
 panel(20,28,66,44,12,'#ff0030');c.fillStyle='#fff';c.fill(new Path2D('M46 38L66 50L46 62Z'))
 c.font='900 38px "Malgun Gothic","Noto Sans CJK KR",sans-serif';c.lineWidth=1.4
 Array.from('전국놀이자랑').forEach((v,i)=>{c.strokeStyle=c.fillStyle=['#ff6952','#ff9d31','#ffe93d','#a5f56a','#5fe5ff','#ff9eff'][i];c.shadowColor=c.fillStyle;c.strokeText(v,117+i*39,49,36);c.fillText(v,117+i*39,49,36)})}
 return a
}
const clubSign=makeSign(),instaSign=makeSign(true),likeSign=makeSign(false,true)
let sharedPanel
function fans(base){
 if(!sharedPanel&&document.getElementById('clubLogo').naturalWidth)sharedPanel=makeSign(false,false,true)
 const z=zoom*min(1,H/900)
 for(const [d,sign,color] of [[signD,clubSign,'#ff305f'],[shareD,sharedPanel,'#ffd12e'],[likeD,likeSign,'#00fff2'],[instaD,instaSign,'#fd29ff']]){
 if(!sign)continue
 const x=px(d)
 if(x< -220||x>W+220)continue
 g.save();g.translate(x-180*z,topY-15*zoom-129*z);g.scale(z,z)
 const pulse=.5+.5*sin(t*3.1+d)
 g.shadowBlur=(11+9*pulse)*z*garden.width/W;g.shadowColor=color
 g.drawImage(sign,0,0,360,129)
 g.shadowBlur=0;g.globalAlpha=.65+.34*pulse;g.fillStyle='#fff'
 for(let m=0;m<4;m++){
 const u=22+((m*79+t*90+400)%316)
 g.beginPath();g.roundRect(u,6,11,4,2);g.roundRect(349-u,90,11,4,2);g.fill()
 }
 g.restore()
 }
 if(!artReady)return
 for(const {i,d,side} of crowd){
 const x=px(d),foot=side?base+H*.139*zoom:topY-18*zoom
 if(x< -245||x>W+115)continue
 const part=cheerParts[i],cycle=((t+i*.387+30)%1.36)/1.36,q=cl((cycle-.19)/.59),jump=4*q*(1-q)
 const sc=z*.291,pose=jump>.08?part.jump:part.land
 g.save();g.translate(x-54*z,foot)
 g.fillStyle='rgba(52,27,30,'+(.36-.16*jump)+')';g.beginPath();g.ellipse(0,0,(32-11*jump)*z,5*z,0,0,2*PI);g.fill()
 g.drawImage(pose,-185*sc,-330*sc-21*z*jump,370*sc,334*sc)
 const balloon=part.word,bs=.33*z
 ctx.drawImage(balloon,x-10*z,foot-(121+21*jump)*z,balloon.width*bs,balloon.height*bs)
 g.restore()
 }
}
const garden=document.getElementById('garden'),g=garden.getContext('2d')
const scenery=new Map()
if(typeof requestIdleCallback==='function'){
 const warm=[-1,0,1,2,3]
 function prepare(){if(mode===0&&warm.length){tile(warm.shift());if(warm.length)requestIdleCallback(prepare)}}
 requestIdleCallback(prepare)
}
function tile(index){
 if(scenery.has(index))return scenery.get(index)
 const block=document.createElement('canvas');block.width=1808;block.height=970
 const c=block.getContext('2d');c.translate(0,410)
 const phase=index*47
 const edge='#41262e',milk='#fff7d9',blue='#4babd5'
 c.lineJoin=c.lineCap='round'
 function paint(f,w=2.6){c.fillStyle=f;c.fill();if(w){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}}
 function box(x,y,w,h,f,r=2,l=2.6){c.beginPath();c.roundRect(x,y,w,h,r);paint(f,l)}
 function egg(x,y,w,h,f,l=2.5){c.beginPath();c.ellipse(x,y,w,h,0,0,PI*2);paint(f,l)}
 function path(p,f,l){c.beginPath();for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.closePath();paint(f,l)}
 function line(x,y,u,v,col,w){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
 for(let x of [128,490,856,1210,1640]){
 let y=32+52*sin(x+phase)
 for(let i=-2;i<=2;i++)egg(x+i*19,y-4*(2-abs(i)),25,24-abs(i)*7,'#fffbe6',0)
 box(x-63,y,126,10,'#fffbe6',5,0)}
 function bush(x,y,r){
 let cluster=new Path2D()
 for(let i=-2;i<=2;i++){let a=x+i*r*.7,b=y+r*.2*i*i;cluster.moveTo(a+r,b);cluster.arc(a,b,r,0,2*PI)}
 c.strokeStyle='#284330';c.lineWidth=5;c.stroke(cluster);c.fillStyle='#509d49';c.fill(cluster)
 for(let i=-2;i<=2;i++)egg(x+i*r*.7,y+r*.2*i*i-r*.32,r*.87,r*.64,'#91c843',0)
 for(let i=-1;i<=1;i++)egg(x+i*r,y+r*(.15+i*i*.25),r*.22,r*.12,'#cde851',0)}
 function playMark(x,y){
 c.save();c.translate(x,y);box(-15,-10,30,20,'#ee2938',7,1.6)
 path([-4,-6,7,0,-4,6],'#fffdf3',0);c.restore()
 }
 function tree(x,y,r){
 c.save();c.translate(x,y);c.scale(r,r)
 egg(0,0,55,9,'#3e772b55',0)
 path([-14,0,-8,-67,-39,-96,-31,-101,0,-77,31,-111,39,-104,10,-62,14,0],'#a76132')
 line(-6,-49,-8,-8,'#efab58',4)
 bush(0,-108,36);bush(-4,-144,26);if(x>1060&&x<1360)playMark(27,-100)
 c.restore()}
 function stone(x,y,r){
 c.save();c.translate(x,y);c.scale(r,r)
 egg(0,0,49,8,'#58872c77',0)
 path([-39,-5,-27,-31,-5,-43,24,-36,42,-9,27,1,-21,2],'#948783')
 path([-37,-6,-26,-30,-5,-41,22,-35,8,-18,-15,-15],'#d1c0a6',0)
 path([10,-15,23,-32,39,-9,27,-2,2,-1],'#716572',0)
 line(-22,-26,-6,-34,'#fff1cc',3);if(x>260&&x<580)playMark(0,-18)
 for(let k=0;k<3;k++)line(-28,1,-40+9*k,-10-6*(k%2),'#478039',4)
 c.restore()}
 for(let i=0;i<10;i++){
 let x=90+i*180+22*sin(phase+i*23)
 if(index===0&&Math.abs(x-440)<197)continue
 if(cos(i*7.9+phase)>.09)tree(x,158+10*sin(i),.71+.21*cos(i+phase))
 else stone(x,164+9*sin(i),.69+.2*sin(i+phase))
 }
 if(index===0){c.save();c.translate(-464,0)
 box(782,85,244,100,'#ffe1a1');box(775,78,258,12,'#fa784b')
 for(let i=0;i<10;i++)for(let y of [99,133]){let x=792+23*i;box(x,y,17,24,'#58bade',1,2);line(x+3,y+12,x+10,y+4,'#baf6ff',2)}
 box(866,70,76,112,'#fff2cf');path([857,77,904,49,951,77,950,83,904,61,858,83],'#fa7040')
 line(904,50,904,13,edge,3);path([905,14,935,18,931,33,905,29],milk)
 egg(904,92,18,18,blue);egg(904,92,14,14,milk,2);line(904,92,904,82,edge,3);line(904,92,912,94,edge,3)
 box(882,127,44,51,'#68bde7');line(904,128,904,175,edge,3)
 bush(810,175,16);bush(994,175,15);c.restore()}
 for(let i=0;i<8;i++){
 let x=105+i*226+56*cos(phase+i*11)
 let fy=321+43*(1+sin(i*27.8+phase))
 if(i%3===1)stone(x,fy,.6+.2*sin(phase+i))
 else bush(x,fy,20+5*cos(phase+i))
 if(cos(phase+i*34)>.12)tree(x+44*sin(i),525+25*cos(i+phase),.7+.19*sin(i*13+phase))
 for(let j=0;j<5;j++)egg(x+24+8*cos(j*1.257),fy-11+8*sin(j*1.257),6,6,milk,0)
 egg(x+24,fy-11,5,5,'#ffaf17',0)}
 if(scenery.size>=6)scenery.delete(scenery.keys().next().value);scenery.set(index,block);return block
}
const clay=document.createElement('canvas')
function makeClay(){
 const w=2048,h=640,c=clay.getContext('2d')
 clay.width=w;clay.height=h
 let seed=52531
 function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const data=c.createImageData(w,h),p=data.data
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 let i=(y*w+x)*4,u=x*PI*2/w,v=y/h
 let tone=13*sin(v*PI)-8+2.7*sin(5*u+v*26)+1.6*sin(15*u+sin(v*36))+1.7*cos(3*u+v*80)+1.4*cos(38*u+v*131)
 let s=tone+(rnd()+rnd()-1)*19
 p[i]=218+s;p[i+1]=125+s*1.17;p[i+2]=60+s*.9;p[i+3]=255
 }
 c.putImageData(data,0,0)
 function oval(x,y,a,b,r,col){
 c.fillStyle=col;c.beginPath();c.ellipse(x,y,a,b,r,0,2*PI);c.fill()}
 for(let j=0;j<2200;j++){
 let x=100+rnd()*(w-200),y=rnd()*h
 oval(x,y,6+rnd()*75,.35+rnd()*2,(rnd()-.5)*.16,j%2?'#ffdf9b0c':'#8136180a')}
 for(let j=0;j<660;j++){
 let x=rnd()*w,y=rnd()*h
 for(let k=0;k<15;k++){
 let a=x+(rnd()-.5)*62,b=y+(rnd()-.5)*23,r=.25+rnd()**3*1.7
 oval(a,b,1.42*r,r*.7,rnd()-.5,k%3?'#7d310e29':'#ffe2a445')
 if(r>1.5)oval(a-.25,b-.65,r*.85,.42,0,'#ffd99266')
 }}
 for(let j=0;j<105;j++){
 let x=rnd()*w,y=rnd()*h,r=1.2+rnd()*2.5
 oval(x+1,y+1,r*1.28,r*.67,0,'#89371148')
 oval(x,y,r,r*.62,-.08,'#f4b064a3')
 oval(x-.4,y-.6,r*.58,.43,-.08,'#ffdc9888')
 }
}
makeClay()
function festival(){
 if(garden.width!==labels.width||garden.height!==labels.height){garden.width=labels.width;garden.height=labels.height}
 g.setTransform(garden.width/W,0,0,garden.height/H,0,0)
 const base=topY+depth,ink='#472024'
 const horizon=topY-112*zoom
 const sky=g.createLinearGradient(0,horizon-240*zoom,0,horizon+40*zoom)
 sky.addColorStop(0,'#69cef6');sky.addColorStop(.99,'#dbf8ef');sky.addColorStop(1,'#b4d959')
 g.fillStyle=sky;g.fillRect(0,0,W,H)
 g.save();g.beginPath();g.rect(0,0,W,horizon+40*zoom);g.clip()
 for(let i=Math.floor(scroll/410)-1;i<=Math.ceil((scroll+W/zoom)/410)+1;i++){
 let x=(410*i-scroll)*zoom
 g.fillStyle=i%2?'#98d594':'#a7dfa6';g.beginPath();g.ellipse(x,horizon+105*zoom,365*zoom,(160+47*sin(i*41))*zoom,0,0,2*PI);g.fill()}
 g.restore()
 const turf=g.createLinearGradient(0,base,0,base+280*zoom);turf.addColorStop(0,'#c8e369');turf.addColorStop(1,'#91c447')
 g.fillStyle=turf;g.fillRect(0,base,W,H-base)
 g.save();g.translate(px(0),topY);g.scale(zoom,zoom)
 for(let k=Math.floor(scroll/1808);k<=Math.floor((scroll+W/zoom)/1808);k++){
 const layer=tile(k)
 g.drawImage(layer,0,0,1808,610,k*1808,-637,1808,610)
 g.drawImage(layer,0,610,1808,360,k*1808,depth/zoom-23,1808,360)
 }
 g.restore()
 for(let [extra,c] of [[14,ink],[11,'#d48549'],[8,'#ffefc4'],[2,ink],[0,'#da7e3c']]){g.fillStyle=c;g.fillRect(0,topY-extra*zoom,W,depth+extra*2*zoom)}
 for(let k=Math.floor(scroll/2048);k<=Math.floor((scroll+W/zoom)/2048);k++)
 g.drawImage(clay,(2048*k-scroll)*zoom,topY,2048*zoom+.45,depth)
 const lip=g.createLinearGradient(0,topY,0,base)
 lip.addColorStop(0,'#74280b46');lip.addColorStop(.038,'#94381200');lip.addColorStop(.965,'#94381200');lip.addColorStop(1,'#853b1526')
 g.fillStyle=lip;g.fillRect(0,topY,W,depth)
 let a=px(13),b=px(25)
 if(a<W+100&&b>-100){
 g.save();g.beginPath();g.rect(0,topY,W,depth);g.clip()
 g.translate(a,topY);g.scale(zoom,zoom);{const a=0,b=12*183,topY=0,depth=H*.592,base=depth
 g.beginPath();g.moveTo(a+42,topY);g.lineTo(b-42,topY)
 for(let i=0;i<6;i++){let y=topY+depth*i/6,h=depth/6;g.bezierCurveTo(b+55,y+h*.09,b+36,y+h*.92,b-42,y+h)}
 g.lineTo(a+42,base)
 for(let i=6;i>0;i--){let y=topY+depth*i/6,h=depth/6;g.bezierCurveTo(a-77,y-h*.12,a-48,y-h*.91,a+42,y-h)}
 g.closePath();g.fillStyle='#913b1d';g.fill();g.strokeStyle='#401d22';g.lineWidth=4;g.stroke();g.clip()
 for(let i=0;i<135;i++){let x=a+(b-a)*((i*37)%137)/137,y=topY+depth*((i*73)%131)/131;g.fillStyle=i%3?'#ad4921':'#7b2e1a';g.beginPath();g.ellipse(x,y,18+i%40,3+i%8,-.045,0,2*PI);g.fill();g.fillStyle='#d8783955';g.fillRect(x-22,y-3,22,2)}}g.restore()}
 fans(base)
 for(let e of course)if(!e.taken&&(e.z<0||e.z>1)){
 let x=px(e.x),y=py(x,e.z),r=sz*(e.k==='banana'?88:66)
 if(x< -120||x>1720)continue
 let glow=g.createRadialGradient(x,y-r*.55,0,x,y-r*.55,r*1.28)
 glow.addColorStop(0,'#fffbdeda');glow.addColorStop(1,'#fffbd800');g.fillStyle=glow;g.fillRect(x-2*r,y-2*r,r*4,r*4)
 g.beginPath();g.ellipse(x,y,r*.71,r*.2,0,0,PI*2);g.fillStyle='#64311847';g.fill();g.lineWidth=3;g.strokeStyle='#fff5b8';g.stroke()
 for(let i of [-1,1]){let u=x+i*r*.78,v=y-r*(.6+.13*sin(5*t+i));g.fillStyle='#fffce8';g.strokeStyle='#ad6422';g.lineWidth=1.5;g.beginPath();for(let n=0;n<8;n++){let l=(n%2?3:10)*sz;g.lineTo(u+l*cos(n*PI/4),v+l*sin(n*PI/4))}g.closePath();g.fill();g.stroke()}}
}
const comicScene=new T.Scene(),flatCamera=new T.OrthographicCamera(-1,1,1,-1,0,2)
const buffer=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter})
const printShader=new T.ShaderMaterial({
 uniforms:{pic:{value:buffer.texture},stepUV:{value:new T.Vector2()}},depthTest:false,depthWrite:false,
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`
 varying vec2 v;
 uniform sampler2D pic;
 uniform vec2 stepUV;
 vec3 paper(vec3 c){return pow(max(c,vec3(0.)),vec3(.45455));}
 void main(){
 vec4 p=texture2D(pic,v);
 vec3 c=paper(p.rgb);
 float outside=0.,inside=0.,gap=0.;
 for(int i=0;i<4;i++){
 float a=float(i)*1.57079633;
 vec4 q=texture2D(pic,v+stepUV*vec2(cos(a),sin(a)));
 outside=max(outside,q.a);
 gap=max(gap,p.a-q.a);
 inside=max(inside,length(c-paper(q.rgb))*step(.68,q.a));
 }
 vec3 ink=vec3(.145,.057,.101);
 if(p.a<.55){
 float outline=smoothstep(.4,.93,outside);
 float alpha=max(outline,p.a);
 gl_FragColor=vec4(mix(vec3(.24,.04,.085),ink,outline)*alpha,alpha);
 }else{
 float l=dot(c,vec3(.30,.57,.13));
 c=mix(vec3(l),c,1.13);
 c*=.88+.115*smoothstep(.22,.26,l)+.08*smoothstep(.61,.65,l);
 c=mix(c,floor(c*10.+.5)*.1,.36);
 float pen=max(.78*smoothstep(.4,.88,inside),.72*smoothstep(.45,.9,gap));
 gl_FragColor=vec4(mix(clamp(c,0.,1.),ink,pen),1.);
 }
 }`})
comicScene.add(new T.Mesh(new T.PlaneGeometry(2,2),printShader))
function printRace(){
 const inkSize=mode?sz:2.05*min(W/(rw/rh<=1.2?992:1816),H*(rw/rh<=1.2?.43:1)/866)
 buffer.setSize(world.width,world.height)
 printShader.uniforms.stepUV.value.set(max(1.08/world.width,1.45*inkSize/W),max(1.08/world.height,1.45*inkSize/H))
 ren.setRenderTarget(buffer);ren.render(scene,cam);ren.setRenderTarget(null);ren.render(comicScene,flatCamera)
}
function logOffset(row,set){return [0,.084,-.036,.065,-.06,.038][set?5-row:row]}
function timber(x,j,set){
 const r=min(18*zoom,depth/33),half=(depth/6-r*1.36)/1.1
 at(x+scale*logOffset(j,set),py(x,(j+.5)/6))
 shadow(3,4,r*1.12,half+3)
 const barrel=(c,z,radius,len)=>shape('c',c,0,r,z,radius,len,radius,0,PI/2)
 barrel(0x783918,0,r,half)
 for(let i=-2;i<=2;i++){
 let u=i*.55
 shape('c',i%2?0x9c5022:0xbe7139,r*sin(u),r+r*.92*cos(u),0,r*.10,half*.96,r*.11,0,PI/2)}
 for(let side of [-1,1])barrel(0x502518,side*(half-r*.11),r*1.025,r*.11)
 barrel(0xffce7a,half+r*.035,r*.91,r*.055)
 for(let k of [.66,.35])shape('t',0x9c4a20,0,r,half+r*.105,r*k,r*k,r*.55)
 ball(0x853713,0,r,half+r*.133,r*.12,r*.12,r*.06)
}
function field(time,home){
 festival()
 for(let d=0;d<65;d+=1){
 let x=px(d)
 if(x< -520||x>2100)continue
 if([5.42,10.42,27.42,33.42].includes(d+.42)){x=px(d+.42)
 for(let j=0;j<6;j++){at(x,py(x,(j+.5)/6));let l=depth/7.25
 if(d<13){
 let fallStart=bars[d==5?0:1].down[j],tilt=fallStart===null?0:smooth((t-fallStart)/.32)*1.54
 skew=-.30;let L=depth/7.65,h=44*sz
 for(let sign of [-1,1]){
 let z=sign*L
 box(0x273758,-17*sz,2*sz,z,21*sz,2*sz,3.3*sz)
 box(0xdde8ee,-17*sz,4*sz,z,16*sz,1.3*sz,2.6*sz)
 box(0x284a7c,sin(tilt)*h*.36,cos(tilt)*h*.36,z,3*sz,h*.36,3*sz,-tilt)
 box(0xf6fbff,sin(tilt)*h*.79,cos(tilt)*h*.79,z,2.2*sz,h*.21,2.2*sz,-tilt)
 box(0x182948,sin(tilt)*h*.61,cos(tilt)*h*.61,z,3.3*sz,2*sz,3.3*sz)
 }
 X+=sin(tilt)*h;h=max(4,cos(tilt)*h);box(0x22314f,0,h-4*sz,0,2.6*sz,4.9*sz,L+3)
 box(0xfffdf1,0,h,0,2.9*sz,5.2*sz,L+3)
 for(let i=-2;i<=2;i++)box(0xe73637,0,h,i*L*.43,3*sz,5.35*sz,L*.102);skew=0
 }
 else timber(x,j,d===33)}}
 if(d>=37&&d<=47&&d%2){for(let z of [-.05,1.05]){at(x,py(x,z),zoom);box(wh,0,38,0,2,39,2);for(let i=0;i<9;i++)box(i%4<2?0xff4c36:wh,-i*6,70+6*sin(time*9-i*.65),0,3.4,11-i*.45,3)}}
 if(d==60||d==0)for(let j=0;j<32;j++){at(x,py(x,(j+.5)/32));for(let i=0;i<2;i++)box((i+j)%2?wh:ink,i*depth/32,1,0,depth/64,1,depth/35)}
 }
}
let homeTeam=[runner({g:true},5),runner({g:false},1),runner({g:true},2),runner({g:false},0)]
homeTeam.forEach((a,i)=>{a.v=[.89,1.04,.97,.92][i];a.slot=a.i})
function drawHome(time){
 const stack=rw/rh<=1.2,sx=W/(stack?992:1816),sy=H*(stack?.43:1)/866
 homeTeam.forEach((a,i)=>{a.phase=time*14.6*a.v+i*2;at(([156,416,695,866][i]+sin(time*1.7+i)*12)*sx,[660,757,670,787][i]*sy,min(sx,sy)*[2.1,2.8,2.2,1.92][i]);person(a,time)})
}
function stroke(x,y,u,v,c,w){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()}
function banana(open=0,fruit=1){
 let gold=0xffc508
 for(let s of [-1,1]){
 let dx=s*(4+open*15)
 line(gold,0,1,dx,10-open*11,s*3,4);line(0xffde19,dx,10-open*11,dx*1.3,19-open*23,s*4,3)
 ball(0x91462c,dx*1.3,19-open*23,s*4,2)
 }
 if(fruit>.03){line(0xfff4b0,0,4,5,4+22*fruit,0,4.6)}
 else line(gold,0,2,0,13,0,3)
}
function hurtBird(){restingBird(ctx,X,Z*.55-Y*.835,S,t)}
function drawSpring(e){
 let age=t-e.pressed,top=springTop(age),lift=top-17
 shape('c',ink,0,4,0,34,4,34)
 shape('c',0x1573c5,0,8,0,30,2,30)
 // Helical steel coil, with overlapping ends between successive turns.
 let x=17,y=9,z=0
 for(let j=1;j<=48;j++){
 let rad=PI*j/8,R=17+2*cl((56-top)/32),nx=R*cos(rad),nz=R*sin(rad),ny=9+lift*j/48
 let dx=nx-x,dy=ny-y,dz=nz-z,len=Math.hypot(dx,dy,dz)
 shape('c',nz>0?0xe5faff:0x546487,(x+nx)/2,(y+ny)/2,(z+nz)/2,3.4,len/2+.72,3.4,-Math.atan2(dx,dy),Math.asin(dz/len))
 x=nx;y=ny;z=nz
 }
 shape('c',ink,0,top-7,0,36,4,36)
 shape('c',0x008cec,0,top-3,0,35,3,35)
 shape('t',0xffcb20,0,top-1,0,32,32,34,0,PI/2)
 for(let h of [-10,5])for(let i of [-1,1])box(wh,h,top+.65,i*7,3,1,10,0,0,-i*.58)
 if(age>.29&&age<.61){
 let f=(age-.29)/.32
 for(let i=0;i<9;i++){
 let b=2*PI*i/9,r=39+26*f
 ball(i%2?wh:0xffd937,r*cos(b),top+45*f,r*sin(b),3*(1-f),10*(1-f),3*(1-f),-.45*cos(b))
 }
 }
}
function drawProps(){
 drawMoles()
 for(let e of course){
 let x=px(e.x),y=py(x,e.z)
 if(x< -140||x>1750||e.taken&&e.k!='banana')continue
 if(e.k==='bird'){restingBird(g,x,y,min(sz*1.13,H*.00114*zoom),t);continue}
 at(x,y,sz*(e.k==="banana"?.77:1.14));shadow(0,0,27,14)
 if(e.k=='banana'){
 let s=e.z<.5?-1:1
 Z+=s*38*S
 for(let j=0;j<7;j++)shape('c',j%2?0xb58a31:0x948127,-9+j,8+15*j,0,10-j*.65,8,10-j*.65)
 for(let i=-2;i<=2;i++){
 let q=i*.76
 ball(i%2?0x18b652:0x028c52,32*sin(q),109+24*cos(q),i*4,13,47,12,-q)
 ball(0x55c636,58*sin(q),111+31*cos(q),i*4,10,28,9,-q*1.38)
 }
 if(!e.taken){
 line(0x66401e,-2,113,16,91,32,3)
 for(let j=-1;j<=1;j++){
 let u=17+j*12,v=92-abs(j)*5,z=40+3*j
 line(0xffbf00,u,v,u-3,v-15,z,5)
 line(0xffde13,u-3,v-15,u+3,v-24,z,5)
 line(0xffea38,u+3,v-24,u+10,v-22,z,4)
 ball(0x603319,u+11,v-21,z,2.6)
 }}
 }else if(e.k=='jump'){
 at(x,y,sz);drawSpring(e)
 }else item(e.k,0x10bfcc)
 }
 for(let e of spills){
 if(e.gone)continue
 let x=px(e.x);if(x< -100||x>1700)continue
 at(x,py(x,e.z),zoom)
 if(e.k=='pit'){
 let f=.38+.62*smooth((t-e.at)/.32),w=45*f,d=68*f
 ball(0x9a5028,0,1,0,w+6,3,d+6);ball(0x432119,0,3,0,w,3,d);ball(0x190f1d,0,5,d*.09,w*.9,2,d*.85)
 for(let j=0;j<22;j++){let u=j*PI/11;ball(j%2?0xe88932:0xbc5923,w*cos(u),6,d*sin(u),7*f,7*f,11*f);ball(0xffbd5f,w*cos(u)-2,12,d*sin(u),3*f,1,4*f)}
 continue
 }
 if(e.k=='oil'){
 let f=.12+.88*smooth((t-e.at)/.28),w=44*f,d=56*f
 ball(0x272433,0,1,0,w,2,d*.87);ball(0x272433,-14*f,1,d*.4,w*.65,2,d*.62);ball(0x272433,16*f,1,-d*.52,w*.5,2,d*.55)
 ball(0xa29db2,-18*f,3,-d*.48,10*f,.9,3*f);ball(0x878693,23*f,3,5,6*f,1,2)
 for(let i=0;i<5;i++)ball(0x32293b,46*f*cos(i*3),1,d*sin(i*2),4*f,1,5*f)
 }else{shadow(0,0,19,10);banana(1,0)}
 }
 for(let b of flights){
 let q=cl((t-b.at)/(b.duration||1.08)),x=px(mix(b.x,b.tx,q)),z=mix(b.z,b.tz,q)
 const lift=0
 at(x,py(x,z),sz,sz*(62*(1-q)+152*sin(PI*q)+lift))
 if(b.k=='dig')spade(0,0,0,-1.13+q*15)
 else if(b.k=='peel'){banana(1,0)}
 else{box(ink,0,0,0,9,14,8,q*21);box(0xf2bc16,0,0,0,9.5,5,9,q*21);box(ink,-16*sin(q*21),16*cos(q*21),0,5,5,5,q*21)}
 }
}
function effects(a){
 if(a.goal||a.act=='jump'||a.act=='hook'||a.v<1.32&&!(a.item?.k=='banana'))return
 let y=a.yy-(height(a)+32)*sz
 for(let i=0;i<3;i++){
 let phase=(t*3.6+i*.32)%1,x=a.xx-(23+42*phase)*sz
 stroke(x,y+(i-1)*10*sz,x-(14+14*phase)*sz,y+(i-1)*10*sz+2,'rgba(255,255,244,'+(.84*(1-phase))+')',2.9*sz)
 }
}
function lightning(a,x,y){
 let elapsed=t-a.since,fire=elapsed>.58&&elapsed<1.38
 let cx=a.lx,cy=min(y-23,a.ly-50),s=cl(sz,.75,1.05)
 ctx.save();ctx.translate(cx,cy);ctx.scale(s,s);ctx.globalAlpha=cl(elapsed*5)*cl((1.88-elapsed)*4)
 let g=ctx.createLinearGradient(0,-18,0,13);g.addColorStop(0,'#696b88');g.addColorStop(1,'#28233e');ctx.fillStyle=g
 for(let [dx,dy,r] of [[-16,0,11],[0,-5,16],[16,1,11],[1,4,11]]){ctx.beginPath();ctx.arc(dx,dy,r,0,PI*2);ctx.fill()}
 ctx.restore()
 if(!fire)return
 let end=a.ly+8*sz,side=x>cx?-1:1
 let pts=[[cx,cy+5],[cx+side*16,cy+17],[x+side*33,y-2],[x+side*27,y+14],[x+side*39,y+10],[cx,end]]
 ctx.save();ctx.lineJoin='round';ctx.shadowColor='#ffdb11';ctx.shadowBlur=8
 ctx.beginPath();pts.forEach(([u,v])=>ctx.lineTo(u,v));ctx.lineWidth=6;ctx.strokeStyle='#ffcf00';ctx.stroke();ctx.lineWidth=2.4;ctx.strokeStyle='#ffffe8';ctx.stroke();ctx.restore()
 if(elapsed>.65&&elapsed<1.24){
 ctx.save();ctx.translate(a.xx+sin(t*78)*1.7,a.yy);ctx.scale(sz,sz)
 function oval(x,y,w,h,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,PI*2);ctx.fill()}
 let dark='#292242',bone='#fffbe0'
 for(let i of [-1,1]){
 stroke(0,-41,i*22,-59,dark,11);stroke(i*5,-25,i*12,-4,dark,12)
 stroke(0,-41,i*22,-59,bone,4);stroke(i*5,-25,i*12,-4,bone,4)
 oval(i*22,-59,4,4,bone)
 }
 oval(1,-35,15,17,dark);stroke(1,-48,1,-21,bone,4)
 for(let i=0;i<3;i++)stroke(-10+i,-41+i*6,12-i,-41+i*6,bone,3)
 oval(4,-62,24,22,dark);oval(4,-62,18,16,bone);oval(4,-49,10,6,bone)
 for(let i of [-1,1])oval(4+i*7,-63,4.7,5.7,dark)
 oval(4,-56,2,2,dark)
 for(let i=-1;i<=1;i++)stroke(4+i*5,-50,4+i*5,-44,dark,1.5)
 ctx.restore()
 }
}

const hudLetters={"9": "M255 -14C402 -14 539 107 539 387C539 644 414 754 273 754C146 754 40 659 40 507C40 350 128 274 252 274C302 274 365 304 404 354C397 169 329 106 247 106C203 106 157 129 130 159L52 70C96 25 163 -14 255 -14ZM402 459C366 401 320 379 280 379C216 379 175 420 175 507C175 598 220 643 275 643C338 643 389 593 402 459Z", "0": "M295 -14C446 -14 546 118 546 374C546 628 446 754 295 754C144 754 44 629 44 374C44 118 144 -14 295 -14ZM295 101C231 101 183 165 183 374C183 580 231 641 295 641C359 641 406 580 406 374C406 165 359 101 295 101Z", "8": "M295 -14C444 -14 544 72 544 184C544 285 488 345 419 382V387C467 422 514 483 514 556C514 674 430 753 299 753C170 753 76 677 76 557C76 479 117 423 174 382V377C105 341 47 279 47 184C47 68 152 -14 295 -14ZM341 423C264 454 206 488 206 557C206 617 246 650 296 650C358 650 394 607 394 547C394 503 377 460 341 423ZM298 90C229 90 174 133 174 200C174 256 202 305 242 338C338 297 407 266 407 189C407 125 361 90 298 90Z", "돌": "M40 463V358H878V463H525V521H780V625H277V702H772V807H145V521H393V463ZM137 18V-82H801V18H269V71H776V310H136V211H645V163H137Z", "질": "M677 837V363H810V837ZM194 19V-83H833V19H325V77H810V326H193V226H678V171H194ZM80 795V690H264C255 592 188 496 44 456L106 352C218 384 294 452 336 539C378 461 451 401 558 372L619 474C480 512 412 600 402 690H584V795Z", "1": "M82 0H527V120H388V741H279C232 711 182 692 107 679V587H242V120H82Z", "허": "M312 542C186 542 90 449 90 322C90 194 186 101 312 101C438 101 534 194 534 322C534 449 438 542 312 542ZM312 431C369 431 411 390 411 322C411 252 369 212 312 212C255 212 213 252 213 322C213 390 255 431 312 431ZM246 822V701H42V593H582V701H379V822ZM563 474V366H685V-89H818V837H685V474Z", "진": "M677 837V169H810V837ZM80 772V666H265V656C265 540 199 420 44 370L112 266C220 301 294 373 335 464C376 380 448 314 551 282L618 385C468 433 401 546 401 656V666H584V772ZM193 229V-73H834V34H326V229Z", "5": "M277 -14C412 -14 535 81 535 246C535 407 432 480 307 480C273 480 247 474 218 460L232 617H501V741H105L85 381L152 338C196 366 220 376 263 376C337 376 388 328 388 242C388 155 334 106 257 106C189 106 136 140 94 181L26 87C82 32 159 -14 277 -14Z", "나": "M632 839V-87H766V378H895V488H766V839ZM69 249V138H148C285 138 433 147 587 179L573 287C444 262 318 252 201 250V750H69Z", "판": "M49 278C203 278 413 282 594 314L586 411C552 407 516 403 480 400V656H554V762H59V656H132V386H35ZM260 656H353V392L260 389ZM636 837V155H769V467H892V576H769V837ZM172 219V-73H802V34H306V219Z", "통": "M457 215C254 215 136 162 136 63C136 -36 254 -89 457 -89C661 -89 779 -36 779 63C779 162 661 215 457 215ZM457 118C586 118 645 101 645 63C645 24 586 9 457 9C329 9 269 24 269 63C269 101 329 118 457 118ZM144 814V417H392V361H40V257H877V361H524V417H789V518H276V568H761V665H276V713H781V814Z", ":": "M163 366C215 366 254 407 254 461C254 516 215 557 163 557C110 557 71 516 71 461C71 407 110 366 163 366ZM163 -14C215 -14 254 28 254 82C254 137 215 178 163 178C110 178 71 137 71 82C71 28 110 -14 163 -14Z", "들": "M42 478V374H879V478ZM145 820V528H780V633H277V715H772V820ZM137 21V-81H801V21H269V76H776V322H136V221H645V170H137Z", "6": "M316 -14C442 -14 548 82 548 234C548 392 459 466 335 466C288 466 225 438 184 388C191 572 260 636 346 636C388 636 433 611 459 582L537 670C493 716 427 754 336 754C187 754 50 636 50 360C50 100 176 -14 316 -14ZM187 284C224 340 269 362 308 362C372 362 414 322 414 234C414 144 369 97 313 97C251 97 201 149 187 284Z", "흙": "M483 265V172H653V-89H784V265ZM459 670C255 670 149 633 149 551C149 471 255 434 459 434C663 434 769 471 769 551C769 633 663 670 459 670ZM459 585C581 585 628 576 628 551C628 528 581 519 459 519C337 519 290 528 290 551C290 576 337 585 459 585ZM40 402V307H878V402ZM126 265V176H309V137H128V-83H189C366 -83 433 -81 512 -63L501 27C436 12 379 9 256 8V54H437V265ZM393 848V783H80V691H835V783H525V848Z", "2": "M43 0H539V124H379C344 124 295 120 257 115C392 248 504 392 504 526C504 664 411 754 271 754C170 754 104 715 35 641L117 562C154 603 198 638 252 638C323 638 363 592 363 519C363 404 245 265 43 85Z", "탕": "M467 258C274 258 154 195 154 85C154 -25 274 -89 467 -89C661 -89 780 -25 780 85C780 195 661 258 467 258ZM467 158C586 158 649 134 649 85C649 36 586 12 467 12C349 12 286 36 286 85C286 134 349 158 467 158ZM636 837V275H769V511H892V621H769V837ZM74 778V320H151C337 320 448 324 573 347L559 450C451 431 355 427 207 426V499H490V602H207V673H509V778Z", "4": "M337 0H474V192H562V304H474V741H297L21 292V192H337ZM337 304H164L279 488C300 528 320 569 338 609H343C340 565 337 498 337 455Z", "막": "M67 772V340H509V772ZM378 667V444H198V667ZM151 247V141H636V-89H769V247ZM636 837V288H769V508H892V618H769V837Z", "무": "M137 792V419H779V792ZM649 688V523H268V688ZM41 320V213H390V-89H523V213H879V320Z", "7": "M186 0H334C347 289 370 441 542 651V741H50V617H383C242 421 199 257 186 0Z", "명": "M386 666V449H209V666ZM502 271C306 271 185 205 185 92C185 -23 306 -89 502 -89C698 -89 819 -23 819 92C819 205 698 271 502 271ZM502 169C622 169 686 144 686 92C686 38 622 13 502 13C381 13 317 38 317 92C317 144 381 169 502 169ZM682 598V519H516V598ZM78 771V345H516V413H682V295H816V837H682V704H516V771Z", "풍": "M457 137C582 137 644 117 644 74C644 30 582 9 457 9C333 9 270 30 270 74C270 117 333 137 457 137ZM40 400V295H393V234C231 223 136 166 136 74C136 -30 256 -89 457 -89C658 -89 778 -30 778 74C778 166 685 222 525 234V295H878V400ZM120 563V458H796V563H686V701H804V806H113V701H231V563ZM364 701H553V563H364Z", "주": "M115 790V685H381C367 597 270 507 81 483L130 380C292 401 405 471 460 565C515 471 628 401 790 380L839 483C651 507 553 597 539 685H802V790ZM41 327V220H390V-89H523V220H879V327Z", "3": "M273 -14C415 -14 534 64 534 200C534 298 470 360 387 383V388C465 419 510 477 510 557C510 684 413 754 270 754C183 754 112 719 48 664L124 573C167 614 210 638 263 638C326 638 362 604 362 546C362 479 318 433 183 433V327C343 327 386 282 386 209C386 143 335 106 260 106C192 106 139 139 95 182L26 89C78 30 157 -14 273 -14Z", "/": "M14 -181H112L360 806H263Z"}
function drawLetters(el,value){
 if(el.dataset.last===value)return
 el.dataset.last=value;el.setAttribute('aria-label',value)
 let x=0,p=''
 for(const c of value){
 if(c===' '){x+=350;continue}
 p+='<path transform="translate('+x+' 0)" d="'+hudLetters[c]+'"/>'
 x+=c===':'?342:c==='/'?458:c<'A'?603:984
 }
 el.innerHTML='<svg aria-hidden="true" viewBox="-90 -990 '+(x+260)+' 1290"><g transform="skewX(-9) scale(1 -1)" stroke="#32132d" stroke-linejoin="round" stroke-width="42" fill="#32132d">'+p+'</g></svg>'
}
const labelOffsets=[0,-1,1,-2,2];function drawRace(){
 let n=A.length
 sz=min(1.12,1.165-.017*n,H/950)*zoom;depth=H*.592*zoom;topY=H*.55-depth/2
 scale=183*zoom;low=viewLeft;scroll=low*183-290/zoom
 field(t,false)
 for(let a of A){a.xx=px(a.x+(a.runout||0));a.yy=py(a.xx,a.z)}
 for(let a of A){
 if(a.act=='hook'&&a.owner){
 let b=a.target,q=smooth((t-a.since)/.54),x=mix(a.xx,b.xx,q),y=mix(a.yy-36*sz,b.yy-(39+.835*height(b))*sz,q)-42*sz*sin(q*PI)
 stroke(a.xx,a.yy-36*sz,x,y,'#41234b',3);at(x,y+20*sz,sz);item('hook')
 }
 }
 drawProps();drawEscapes();drawWind()
 particles=particles.filter(b=>t-b.at<(b.bike?1.3:b.gas?.94:.55))
 for(let b of particles){let d=t-b.at,x=px(b.x),y=py(x,b.z)
 if(b.bike){at(x+d*1300,y-d*1350,sz);bicycle(b.c)}
 else if(b.gas){at(x,y,sz);ball(b.c,0,b.h,0,23*(1-d))}
 else{at(x+b.dx*d*92,y+b.dz*d*500,sz);ball(b.c,0,sin(d/.55*PI)*b.h,0,4)}}
 for(let a of A){at(a.xx,a.yy,sz);[a.lx,a.ly]=person(a,t)}
 for(let a of A)effects(a)
 let fs=cl(H*.025,18,25),boxes=[]
 ctx.font='900 '+fs+'px "Malgun Gothic",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
 for(let a of A.slice().sort((a,b)=>a.ly-b.ly)){
 if(a.widthFS!==fs){a.widthFS=fs;a.textW=min(148,ctx.measureText(a.n).width+20)};let name=a.n,w=a.textW,h=fs+10,x=cl(a.lx,w/2+4,W-w/2-5),y=cl(a.ly-h*.5-(0),80,H-30)
 let best=1e8,bx=x,by=y
 for(let j=0;j<9&&best>0;j++)for(let i of labelOffsets){let xx=cl(x+i*(w+4)*.54,w/2+5,W-w/2-5),yy=y+(j%2?1:-1)*Math.ceil(j/2)*(h+3);if(yy<77||yy>H-24)continue
 let cost=abs(xx-x)+abs(yy-y)*1.4+(yy>y?24:0)
 if(cost>=best)continue
 if(boxes.some(b=>abs(xx-b.x)<(w+b.w)/2+2&&abs(yy-b.y)<h+2))cost+=5000
 if(A.some(b=>abs(xx-b.lx)<w/2+15*sz&&abs(yy-b.ly-24*sz)<h/2+15*sz))cost+=180
 if(cost<best){bx=xx;by=yy;best=cost;if(!cost)break}}
 let smoothLabel=1-Math.exp(-max(0,t-(a.labelTime??-10))*13)
 a.labelTime=t;a.tagX=mix(a.tagX??0,bx-x,smoothLabel);a.tagY=mix(a.tagY??0,by-y,smoothLabel)
 boxes.push({x:x+a.tagX,y:y+a.tagY,w,a,h})
 }
 for(let b of boxes)if(b.a.act=='storm')lightning(b.a,b.x,b.y-b.h/2)
 for(let b of boxes)stroke(b.x,b.y,b.a.lx,b.a.ly+5,'#673948',2)
 for(let {x,y,w,a,h} of boxes){ctx.fillStyle=a.goal?'#affab7':a.flash>max(t,0)&&a.act!='hop'?'#ffdf31':'#fff6da';ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w,h,9);ctx.fill();ctx.strokeStyle='#301321';ctx.lineWidth=2.8;ctx.stroke();ctx.fillStyle='#301321';ctx.fillText(a.n,x,y+1,w-10)}
 drawLetters(clock,'0'+Math.floor(max(0,t)/60)+':'+String(Math.floor(max(t,0)%60)).padStart(2,'0'))
 drawLetters(r42stage,['허들','진흙탕','통나무','돌풍','막판 질주'][[13,25,37,47].filter(v=>rank[0].x>=v).length]+' '+done+'/'+n+'명')
 if(t<.75||count.textContent){count.style.top=t<.7?'11%':'35%';count.style.fontSize='min(calc(8 * var(--r42w)),calc(12 * var(--r42h)))';count.textContent=t<0?Math.ceil(-t):t<.7?'출발!':''}
 if(t>lastNote&&!news.hidden)news.hidden=true
 let topNames=rank.slice(0,5).map(a=>a.n),key=JSON.stringify(topNames)
 if(board.dataset.s!==key){board.dataset.s=key;board.textContent=''
 topNames.forEach((v,i)=>{const d=document.createElement('div'),label=document.createElement('span')
 d.style.setProperty('--y',[-196,-242,-284,-325,-366][i]+'px')
 d.dataset.place=i+1;d.setAttribute('aria-label',(i+1)+'위 '+v);label.textContent=v;label.style.fontSize=Math.max(15,Math.min(26,104/v.length))+'px'
 d.append(label);board.append(d)})}
}
const batches=Object.values(pool)
function syncData(attr,n){
 if(!attr)return
 attr.clearUpdateRanges()
 attr.addUpdateRange(0,n*attr.itemSize)
 attr.needsUpdate=true
}
let last=performance.now()
let raceSeconds=30, raceRate=2   // v2.1: 경기 시간(초) — 실제 벽시계가 선택한 초에 맞춰 결승하도록 속도를 피드백 조절
let raceStartReal=0, racePausedAcc=0, racePauseAt=0, raceDeadline=28.5, podiumDelay=1500, T_est=0
function raceWall(){const nw=racePauseAt||performance.now();return (nw-raceStartReal-racePausedAcc)/1000}
function forceFinishAll(elapsed){
 const rest=A.filter(a=>!a.goal).sort((a,b)=>b.x-a.x||a.i-b.i)
 if(!rest.length)return
 let k=0
 for(const a of rest){
  a.finishZ=a.z
  let col=Math.floor(done/6),row=0,closest=Infinity
  for(let j=0;j<6;j++)if(!slots[col*6+j]&&abs(a.z-(j+.5)/6)<closest){closest=abs(a.z-(j+.5)/6);row=j}
  slots[col*6+row]=true;a.endZ=(row+.5)/6;a.extra=2.31-col*.445
a.coast=.85
  a.goal=t+.0001*(k+1);a.x=finish
  a.wall=max(.1,elapsed-.03*(rest.length-1-k))
  done++;k++
  fx('goal')
  if(done===1)tell('🏆 '+a.n+'　첫 번째 골인!',4)
 }
 if(done===A.length){endTime=t;endRealAt=performance.now()}
 rank=A.slice().sort((a,b)=>a.goal&&b.goal?a.goal-b.goal:b.x-a.x)
}
function setRaceSeconds(sec){const ok=[10,15,20,30,45,60];raceSeconds=ok.includes(Number(sec))?Number(sec):30;raceRate=60/raceSeconds;try{raceRate=Math.max(raceRate,1)}catch(e){};try{localStorage.setItem('class-tv:race42dur',String(raceSeconds))}catch(e){};raceDeadline=max(2.5,raceSeconds-1.5);podiumDelay=cl((raceSeconds-raceDeadline)*1000,400,2300);[...document.querySelectorAll('#timeRow [data-dur]')].forEach(b=>{const on=Number(b.dataset.dur)===raceSeconds;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});try{hint.textContent=(raceSeconds>=60?'약 1분':'약 '+raceSeconds+'초')+' · 최대 30명 · 빈칸은 제외해요'}catch(e){}}
try{const saved=Number(localStorage.getItem('class-tv:race42dur'));if([10,15,20,30,45,60].includes(saved))raceSeconds=saved;raceRate=60/raceSeconds;raceDeadline=max(2.5,raceSeconds-1.5);podiumDelay=cl((raceSeconds-raceDeadline)*1000,400,2300)}catch(e){}
function frame(now){requestAnimationFrame(frame);let dt=min(.2,(now-last)/1000);last=now
 if(!active){last=now;return}
 if(mode===1&&!stop&&now>qualityCooldown&&pixelBudget>690000&&world.width*world.height>690000){
  slowFrames=dt>.026?slowFrames+1:max(0,slowFrames-1)
  if(slowFrames>=21){
   pixelBudget=max(680000,Math.floor(world.width*world.height*.70))
   ren.setPixelRatio(sqrt(pixelBudget/(rw*rh)))
   slowFrames=0;qualityCooldown=now+2500
  }
 }
 if(!stop&&mode!=2){
  if(mode==1){
   /* v2.1 — 선택한 초(10~60초)에 맞춰 실제로 결승하도록: 남은 시뮬레이션 시간 / 남은 벽시계 시간 으로 속도를 매 프레임 조절 + 시간 되면 남은 선수 전원 결승 처리 */
   const elapsed=raceWall()
   if(t>1.2&&A.length&&rank.length&&rank[0]&&done<A.length){
    let prog=0
    for(const a of A)prog+=a.goal?1:cl(a.x/finish)
    prog/=max(1,A.length)
    if(prog>0.02){
     const inst=t/prog
     T_est=T_est?T_est*.86+inst*.14:inst
     const remSim=max(0,T_est*(1-prog))
     const remWall=max(.2,raceDeadline-elapsed-.35)
     const want=cl(remSim/remWall*1.08,.5,24)
     raceRate=raceRate*.8+want*.2
    }
   }
   let dts=dt
   while(dts>0.0000001&&mode==1){let q=min(dts,1/75);tick(q*(t<0?1:raceRate));dts-=q}
   if(mode==1&&elapsed>=raceDeadline&&done<A.length)forceFinishAll(elapsed)
  }
  for(const m of batches)m.count=0;ctx.clearRect(0,0,W,H)
 scene.background=null;if(!mode)drawHome(now/1000);else drawRace()
 for(const m of batches)if(m.count){syncData(m.instanceMatrix,m.count);syncData(m.instanceColor,m.count)}
 printRace()}
 }
requestAnimationFrame(frame)
requestAnimationFrame(()=>{if(active)onRootResize();root.classList.add('ready')})


  /* ── 교실 화면 연동 API ── */
  function fillRoster(list) {
    syncing = true;
    try {
      rows.replaceChildren();
      const arr = Array.isArray(list) ? list : [];
      if (!arr.length) row();
      else arr.forEach((s, i) => row(String(s && s.name || '').slice(0, 10), s && s.gender === 'f' ? true : (s && s.gender === 'm' ? false : i % 2)));
      refresh();
    } finally { syncing = false; }
    syncDurationUI();
  }
  function syncDurationUI() {
    try { setRaceSeconds(raceSeconds); } catch (e) { /* 무시 */ }
    const tr = document.getElementById('timeRow');
    if (tr) tr.querySelectorAll('[data-dur]').forEach(b => b.onclick = () => setRaceSeconds(Number(b.dataset.dur)));
    const rr = document.getElementById('reloadRoster');
    if (rr) rr.onclick = () => { if (host.onReload) host.onReload(); };
  }
  syncDurationUI();
  function enter() {
    active = true;
    rw = root.clientWidth || 1448; rh = root.clientHeight || 900;
    onRootResize();
    last = performance.now();
    try { if (mode === 0) playMusic(); } catch (e) { /* 무시 */ }
  }
  function leave() {
    active = false;
    try { bg.pause(); intro.pause(); readyLoop.pause(); if (audio && audio.state === 'running') audio.suspend(); } catch (e) { /* 무시 */ }
    try {
      if (mode !== 0) { stop = false; mode = 0; result.hidden = true; lobby.hidden = false; race.hidden = pause.hidden = resetRace.hidden = true; pause.dataset.paused = false; pause.textContent = 'Ⅱ 일시정지'; }
    } catch (e) { /* 무시 */ }
    document.querySelectorAll('#scr-race42 dialog[open]').forEach(d => { try { d.close(); } catch (e) {} });
  }
  function state() {
    return { active, mode, phase: mode === 0 ? 'lobby' : (mode === 1 ? 'race' : 'result'), raceSeconds, raceRate, deadline: raceDeadline, elapsedWall: mode === 1 ? +raceWall().toFixed(2) : 0, sinceEnd: Math.round(performance.now()-endRealAt), podiumDelay,
      names: list().filter(a => a.n).map(a => a.n), rows: rows.children.length,
      t, done, total: A.length, timeRow: [...document.querySelectorAll('#timeRow [data-dur]')].map(b => ({ sec: Number(b.dataset.dur), on: b.classList.contains('on') })),
      resultVisible: !document.getElementById('result').hidden, lobbyVisible: !document.getElementById('lobby').hidden };
  }
  return { enter, leave, fillRoster, setDuration: setRaceSeconds, getDuration: () => raceSeconds, state, root };
}
