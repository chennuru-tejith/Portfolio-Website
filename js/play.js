// Small things that move when the visitor does: light across the cards, and the five start lights.
(()=>{const $=s=>document.querySelector(s),off=document.documentElement.classList.contains('motion-off');
/* light follows the cursor over a card and shows the weave under it */
if(!off&&matchMedia('(hover:hover)').matches){let c=null,x=0,y=0,q=false;const paint=()=>{q=false;if(!c)return;const r=c.getBoundingClientRect();c.style.setProperty('--mx',Math.round(x-r.left)+'px');c.style.setProperty('--my',Math.round(y-r.top)+'px')};
 document.addEventListener('pointermove',e=>{const n=e.target instanceof Element?e.target.closest('.yc,.you-list>li,.lights'):null;if(n!==c){if(c)c.classList.remove('lit');c=n;if(c)c.classList.add('lit')}if(!c)return;x=e.clientX;y=e.clientY;if(!q){q=true;requestAnimationFrame(paint)}},{passive:true})}
/* lights out: five lamps come on one by one, go out together, and the visitor reacts */
const box=$('#lights');if(!box)return;
const pods=[...box.querySelectorAll('.pod')],btn=$('#go'),say=$('#say'),big=$('#ms'),best=$('#best'),car=$('#dash');let state='idle',timers=[],t0=0,top=0;
try{top=+localStorage.getItem('lights-best')||0}catch(e){}
const mark=()=>{best.textContent=top?`Your best: ${top} ms`:''};mark();
const clear=()=>{timers.forEach(clearTimeout);timers=[]},lamps=n=>pods.forEach((p,i)=>p.classList.toggle('on',i<n)),later=(f,ms)=>timers.push(setTimeout(f,ms));
const end=(num,words,again='Go again')=>{state='idle';clear();lamps(0);big.textContent=num;say.textContent=words;btn.textContent=again;btn.classList.remove('armed')};
const start=()=>{clear();state='wait';big.textContent='';say.textContent='Wait for all five to go out.';btn.textContent='React';btn.classList.add('armed');lamps(0);if(anim)anim.cancel();
 for(let i=1;i<=5;i++)later(()=>lamps(i),i*800);
 later(()=>{state='go';lamps(0);t0=performance.now();requestAnimationFrame(()=>{if(state==='go')t0=performance.now()});later(()=>end('','Too slow, the others have gone.'),3000)},4000+700+Math.random()*2300)};
let anim=null;const launch=()=>{if(off||!car.animate)return;const w=box.clientWidth+car.offsetWidth;anim=car.animate([{transform:'translateX(0)'},{transform:`translateX(${w}px)`}],{duration:900,easing:'cubic-bezier(.5,0,.9,.6)',fill:'forwards'});anim.onfinish=()=>{anim=car.animate([{transform:`translateX(${-car.offsetWidth*1.3}px)`},{transform:'translateX(0)'}],{duration:800,easing:'cubic-bezier(.2,.7,.2,1)'})}};
const hit=e=>{if(state==='idle')return start();if(state==='wait')return end('','Jump start. You moved before the lights went out.');
 const ms=Math.max(1,Math.round((e&&e.timeStamp>t0?e.timeStamp:performance.now())-t0)),rec=!top||ms<top;if(rec){top=ms;try{localStorage.setItem('lights-best',ms)}catch(x){}}mark();
 end(ms+' ms',rec&&best.dataset.seen?'Your fastest yet.':ms<200?'Very quick off the line.':ms<280?'A clean start. Most people take about 250 ms.':'You got away. Most people take about 250 ms.');best.dataset.seen=1;launch()};
// the press itself counts, not the release
btn.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();btn.focus({preventScroll:true});hit(e)});
btn.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')){e.preventDefault();if(!e.repeat)hit(e)}});btn.addEventListener('click',e=>{if(e.detail===0&&!e.pointerType)hit(e)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state!=='idle')end('','Stopped because you left the page.','Start the lights')});
})();
