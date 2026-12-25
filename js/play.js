// Small things that move when the visitor does: light across the cards, and the five start lights.
(()=>{const $=s=>document.querySelector(s),off=document.documentElement.classList.contains('motion-off');
/* light follows the cursor over a card and shows the weave under it */
if(!off&&matchMedia('(hover:hover)').matches){let c=null,x=0,y=0,q=false;const paint=()=>{q=false;if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--lx',Math.round(x-r.left)+'px');c.style.setProperty('--ly',Math.round(y-r.top)+'px')};
 document.addEventListener('pointermove',e=>{const n=e.target instanceof Element?e.target.closest('.yc,.you-list>li,.lights'):null;if(n!==c){if(c)c.classList.remove('lit');c=n;if(c)c.classList.add('lit')}if(!c)return;x=e.clientX;y=e.clientY;if(!q){q=true;requestAnimationFrame(paint)}},{passive:true})}
/* lights out: five lamps come on one by one, go out together, and the visitor reacts */
const box=$('#lights');if(!box)return;
const pods=[...box.querySelectorAll('.pod')],btn=$('#go'),say=$('#say'),big=$('#ms'),best=$('#best'),car=$('#dash');let state='idle',timers=[],t0=0,top=0;
try{top=+localStorage.getItem('lights-best')||0}catch(e){}
const mark=()=>{best.textContent=top?`Your best: ${top} ms`:''};mark();
const clear=()=>{timers.forEach(clearTimeout);timers=[]},lamps=n=>pods.forEach((p,i)=>p.classList.toggle('on',i<n)),later=(f,ms)=>timers.push(setTimeout(f,ms));
const end=(num,words,again='Go again')=>{state='idle';clear();lamps(0);big.textContent=num;say.textContent=words;btn.textContent=again;btn.classList.remove('armed')};
const start=()=>{clear();ticket();sign.hidden=true;state='wait';big.textContent='';say.textContent='Wait for all five to go out.';btn.textContent='React';btn.classList.add('armed');lamps(0);if(anim)anim.cancel();
 for(let i=1;i<=5;i++)later(()=>lamps(i),i*800);
 later(()=>{state='go';lamps(0);t0=performance.now();requestAnimationFrame(()=>{if(state==='go')t0=performance.now()});later(()=>end('','Too slow, the others have gone.'),3000)},4000+700+Math.random()*2300)};
// the top ten. Nothing is sent until the visitor adds a name; the board itself is fetched only when it comes near the screen
const sign=$('#sign'),who=$('#who'),note=$('#signSay'),list=$('#boardList'),bsay=$('#boardSay'),gone=$('#boardOff');let run=null,mine=0,dev='',on=false;
try{dev=localStorage.getItem('lights-id')||'';who.value=localStorage.getItem('lights-name')||'';on=!!localStorage.getItem('lights-on')}catch(e){}
const ask=async b=>{let r;try{r=await fetch('api/lights',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})}catch(e){throw new Error("The board couldn't be reached. Check your connection.")}const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"The board couldn't be reached just now.");return j};
const ticket=()=>{run=ask({action:'start'}).then(j=>j.run,()=>null)};
const fill=(top,me)=>{list.replaceChildren(...top.map((t,i)=>{const li=document.createElement('li'),n=document.createElement('span'),v=document.createElement('b');n.textContent=t.name;v.textContent=t.ms+' ms';if(me&&t.ms===me.ms&&t.name===me.name)li.className='me';li.append(n,v);return li}));bsay.textContent=top.length?'':'Nobody is on it yet. The first place is yours to take.';bsay.hidden=!!top.length;gone.hidden=!on};
const fetchTop=()=>ask({action:'top'}).then(j=>fill(j.top),e=>{bsay.textContent=e.message;bsay.hidden=false});
if('IntersectionObserver'in window){const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){io.disconnect();fetchTop()}},{rootMargin:'500px'});io.observe(box)}else fetchTop();
const offer=ms=>{mine=ms;note.textContent='';sign.hidden=ms<120||ms>1000};
sign.onsubmit=async e=>{e.preventDefault();const b=sign.querySelector('[type=submit]'),name=who.value.trim();if(name.length<2){note.textContent='Use 2 to 16 letters for your name.';return who.focus()}b.disabled=true;note.textContent='Adding…';
 try{const t=await run;if(!t)throw new Error("The board couldn't be reached during that run. Play again and add that one.");if(!dev){dev=crypto.randomUUID();try{localStorage.setItem('lights-id',dev)}catch(x){}}
  const j=await ask({action:'save',run:t,ms:mine,name,device:dev});on=true;try{localStorage.setItem('lights-name',name);localStorage.setItem('lights-on','1')}catch(x){}setTimeout(()=>$('#board').scrollIntoView({block:'nearest',behavior:off?'auto':'smooth'}),60);fill(j.top,{name:name.replace(/\s+/g,' '),ms:j.best});note.textContent=j.best<mine?`Your ${j.best} ms still stands, number ${j.place} overall.`:j.place<=10?`You're number ${j.place}.`:`You're number ${j.place} overall. The top ten show here.`}catch(x){note.textContent=x.message}b.disabled=false};
gone.onclick=async()=>{gone.disabled=true;try{const j=await ask({action:'leave',device:dev});on=false;try{localStorage.removeItem('lights-on')}catch(x){}fill(j.top);note.textContent='Your name is off the board.'}catch(x){bsay.hidden=false;bsay.textContent=x.message}gone.disabled=false};
$('#dare').onclick=async()=>{const url=location.origin+location.pathname+'#lightsout',text=`I got off the line in ${mine} ms. Can you beat that?`;try{if(navigator.share&&matchMedia('(pointer:coarse)').matches)await navigator.share({text,url});else{await navigator.clipboard.writeText(text+' '+url);note.textContent='Copied. Paste it to a friend.'}}catch(x){if(x.name!=='AbortError')note.textContent=text+' '+url}};
let anim=null;const launch=()=>{if(off||!car.animate)return;const w=box.clientWidth+car.offsetWidth;anim=car.animate([{transform:'translateX(0)'},{transform:`translateX(${w}px)`}],{duration:900,easing:'cubic-bezier(.5,0,.9,.6)',fill:'forwards'});anim.onfinish=()=>{anim.cancel();anim=car.animate([{transform:`translateX(${-car.offsetWidth*1.3}px)`},{transform:'translateX(0)'}],{duration:800,easing:'cubic-bezier(.2,.7,.2,1)'})}};
const hit=e=>{if(state==='idle')return start();if(state==='wait')return end('','Jump start. You moved before the lights went out.');
 const ms=Math.max(1,Math.round((e&&e.timeStamp>t0?e.timeStamp:performance.now())-t0)),rec=!top||ms<top;if(rec){top=ms;try{localStorage.setItem('lights-best',ms)}catch(x){}}mark();
 end(ms+' ms',rec&&best.dataset.seen?'Your fastest yet.':ms<200?'Very quick off the line.':ms<280?'A clean start. Most people take about 250 ms.':'You got away. Most people take about 250 ms.');best.dataset.seen=1;launch();offer(ms)};
// the press itself counts, not the release
btn.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();btn.focus({preventScroll:true});hit(e)});
btn.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')){e.preventDefault();if(!e.repeat)hit(e)}});btn.addEventListener('click',e=>{if(e.detail===0&&!e.pointerType)hit(e)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state!=='idle')end('','Stopped because you left the page.','Start the lights')});
})();
