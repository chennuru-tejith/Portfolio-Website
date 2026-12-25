// The driver in the hero and the timeline. Plain pictures and one small 2D canvas, so nothing runs unless the visitor is moving something.
(()=>{const $=s=>document.querySelector(s),off=document.documentElement.classList.contains('motion-off'),calm=document.documentElement.classList.contains('still'),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
/* ---------- the visor sits level with the name whenever the two stand side by side ---------- */
{const box=$('#portrait'),cv=$('#gl'),name=$('.hero h1.name'),copy=$('.hero-copy'),nav=$('#nav');let was=null;
 const line=()=>{if(!cv.clientWidth||!name)return;const old=parseFloat(box.style.getPropertyValue('--dy'))||0,c=cv.getBoundingClientRect(),n=name.getBoundingClientRect(),fs=parseFloat(getComputedStyle(name).fontSize);let d=0;
  if(innerWidth>720&&c.left+c.width*.2>n.left+fs){const mid=n.top+fs*.43;d=mid-(c.top-old+c.height*.425);const roof=c.top-old+c.height*.06+d+scrollY,min=nav.offsetHeight+14;if(roof<min)d+=min-roof}
  d=Math.round(d);if(d!==was){was=d;box.style.setProperty('--dy',d+'px')}};
 line();const ro=new ResizeObserver(line);ro.observe(copy.clientWidth?copy:name);ro.observe(cv);ro.observe(name);if(document.fonts)document.fonts.ready.then(line)}
/* ---------- the helmet: turns to the cursor, wipes open, closes again ----------
   At rest only a picture is on the page. The canvas appears while something is happening. */
{const IMG='assets/driver3/',hero=$('#top'),box=$('#portrait'),cv=$('#gl'),rest=$('#poster'),face=$('#face'),btn=$('#off'),LAST=10,CX=.485;
 const g=cv.getContext('2d'),mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c},MW=300,MH=188,mask=mk(MW,MH),m=mask.getContext('2d'),mix=mk(2,2),x2=mix.getContext('2d');
 let W=0,H=0,heads=null,faceBit=null,at=0,to=0,live=false,wetTill=0,bare=false,grow=0,px=null,py=null,leave=0,last=0;
 const coarse=matchMedia('(pointer:coarse)').matches,hint=()=>{btn.textContent=bare?'Helmet back on':'Take the helmet off';btn.setAttribute('aria-pressed',bare);$('#hint').textContent=bare?'':'or wipe it off with your '+(coarse?'finger':'cursor')};hint();
 // a few rough-edged blobs, drawn once, are the whole brush
 const brush=Array.from({length:4},(_,k)=>{const c=mk(96,96),b=c.getContext('2d');b.filter='blur(2px)';b.beginPath();for(let i=0;i<=40;i++){const a=i/40*Math.PI*2,r=34+5*Math.sin(a*3+k*2)+3.5*Math.sin(a*7+k*5)+2*Math.sin(a*11+k);b.lineTo(48+Math.cos(a)*r,48+Math.sin(a)*r)}b.fill();return c});
 const stamp=(x,y,s)=>{const k=brush[(Math.random()*4)|0],d=s*MW;m.save();m.translate(x*MW,y*MH);m.rotate(Math.random()*6.3);m.drawImage(k,-d/2,-d/2,d,d);m.restore()};
 const size=()=>{const w=clamp(Math.round(cv.clientWidth*Math.min(devicePixelRatio||1,1.5)),320,1500);if(!cv.clientWidth||w===W)return;W=w;H=Math.round(W*753/1200);cv.width=mix.width=W;cv.height=mix.height=H;if(live)draw()};
 const draw=()=>{const wet=wetTill>0||grow>0;g.clearRect(0,0,W,H);if(!heads)return;g.drawImage(heads[at],0,0,W,H);
  if(wet){g.globalCompositeOperation='destination-out';g.drawImage(mask,0,0,W,H);x2.globalCompositeOperation='copy';x2.drawImage(mask,0,0,W,H);x2.globalCompositeOperation='source-in';x2.drawImage(faceBit,0,0,W,H);g.globalCompositeOperation='lighter';g.drawImage(mix,0,0);g.globalCompositeOperation='source-over'}};
 const show=k=>{cv.style.visibility=k==='canvas'?'visible':'hidden';rest.style.visibility=k==='rest'?'visible':'hidden';face.hidden=false;face.style.visibility=k==='face'?'visible':'hidden'};
 const wake=()=>{if(live||!heads)return;live=true;last=performance.now();requestAnimationFrame(tick)};
 function tick(n){const dt=Math.min(.1,(n-last)/1000);last=n;
  if(leave&&n>leave){to=0;leave=0}
  const aim=bare||grow>0||wetTill>0?LAST:to;
  if(at!==aim)at=off?aim:at+Math.sign(aim-at)*Math.min(Math.abs(aim-at),Math.max(1,Math.round(dt*75)));          // the whole turn takes about a sixth of a second
  if(bare&&grow<1&&at===LAST){grow=off?1:Math.min(1,grow+dt*2.6);const r=grow*grow*(3-2*grow);for(let i=0;i<3;i++)stamp(CX+(Math.random()-.5)*.05,.45,.15+r*2.1);if(grow===1){m.fillRect(0,0,MW,MH)}}
  if(!bare&&(grow>0||(wetTill&&n>wetTill))){m.globalCompositeOperation='destination-out';m.fillStyle=`rgba(0,0,0,${Math.min(1,dt*7)})`;m.fillRect(0,0,MW,MH);m.globalCompositeOperation='source-over';m.fillStyle='#000';grow=Math.max(0,grow-dt*2);if(grow===0){wetTill=wetTill||n;if(n>wetTill+650){wetTill=0;m.clearRect(0,0,MW,MH)}}}
  if(bare&&grow===1){show('face');live=false;return}
  if(!wetTill&&!grow&&!bare&&at===0&&to===0&&!leave){show('rest');live=false;return}
  draw();show('canvas');
  if(at===to&&!wetTill&&grow===0&&!leave&&!bare){live=false;return}                                             // holding still, facing the cursor
  requestAnimationFrame(tick)}
 const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
 const paint=(x,y)=>{if(bare||!heads)return;if(px!==null&&at>=LAST-2){const d=Math.hypot(x-px,(y-py)*.63),k=Math.max(1,Math.ceil(d/.022));for(let i=1;i<=k;i++)stamp(px+(x-px)*i/k,py+(y-py)*i/k,.19+Math.random()*.03);wetTill=performance.now()+1500}px=x;py=y};
 hero.addEventListener('pointermove',e=>{const[x,y]=pos(e),d=Math.abs(x-CX),on=d<.24&&y>-.02&&y<.98;leave=0;to=on?LAST:x<CX?Math.round(clamp(1-(d-.24)/.5)*LAST*.8):6;if(on)paint(x,y);else px=null;wake()},{passive:true});
 hero.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'){const[x,y]=pos(e);if(Math.abs(x-CX)<.24&&y>0&&y<1){to=LAST;px=x;py=y;wake()}}},{passive:true});
 hero.addEventListener('pointerleave',()=>{px=null;leave=performance.now()+500;wake()});
 btn.onclick=()=>{bare=!bare;hint();if(!heads){show(bare?'face':'rest');return}if(!bare){show('canvas');wetTill=0}wake()};
 new ResizeObserver(size).observe(cv);
 // the other pictures arrive after the page is ready, decoded away from the page itself
 const pic=async n=>createImageBitmap(await(await fetch(IMG+n+'.webp')).blob());
 const load=async()=>{try{const a=await Promise.all([pic('me'),...Array.from({length:LAST+1},(_,i)=>pic('h'+i))]);faceBit=a[0];heads=a.slice(1);size();box.classList.add('ready');if(!calm)setTimeout(hello,1400)}catch(e){}};
 const begin=()=>(window.requestIdleCallback||setTimeout)(load,{timeout:1200});document.readyState==='complete'?begin():addEventListener('load',begin,{once:true});
 // once, on its own, it shows that it can be wiped
 const hello=()=>{if(live||bare||px!==null||scrollY>300||document.body.dataset.page!=='home')return;to=LAST;wake();const t0=performance.now()+260;const go=n=>{const u=clamp((n-t0)/900);if(u>0)paint(.36+.25*u,.36+.05*Math.sin(u*6));if(u<1)requestAnimationFrame(go);else{px=null;leave=performance.now()+1500}};requestAnimationFrame(go)};
}
/* ---------- the timeline: four years, one car ---------- */
{const track=$('#track'),car=$('#f1'),tabs=[...track.querySelectorAll('[role=tab]')],panels=tabs.map(t=>document.getElementById(t.getAttribute('aria-controls'))),bar=track.querySelector('.track-line i');let cur=-1,drag=null;
 const wheels=[...car.querySelectorAll('.wh')],body=car.querySelector('.bd'),trail=car.querySelector('.tr');let x=null,goal=0,raf=0,v=0,then=0,lean=0;
 const mid=i=>{const a=track.getBoundingClientRect(),b=tabs[i].getBoundingClientRect();return b.left-a.left+b.width/2};
 // the wheels turn exactly as far as the car has rolled; the nose lifts under power and dips under braking
 const lay=()=>{const w=track.clientWidth,c=car.offsetWidth,p=clamp(x-c/2,0,w-c);car.style.transform=`translate3d(${p}px,0,0)`;bar.style.transform=`scaleX(${x/w})`;const deg=p/(c*.0576)*57.3;wheels.forEach(e=>e.style.transform=`rotate(${deg}deg)`);body.style.transform=`rotate(${lean}deg)`;trail.style.transform=`scaleX(${clamp(Math.abs(v)/900)})`;trail.classList.toggle('back',v<0)};
 const roll=n=>{const dt=Math.min(.034,(n-then)/1000);then=n;const a=(goal-x)*70-v*15;v+=a*dt;x+=v*dt;lean+=(clamp(-a/14000,-.7,.7)-lean)*Math.min(1,dt*14);if(Math.abs(goal-x)<.4&&Math.abs(v)<4){x=goal;v=0;lean=0;raf=0;lay();return}lay();raf=requestAnimationFrame(roll)};
 const put=(p,jump)=>{goal=p;if(x===null||jump||off){x=p;v=0;lean=0;if(raf){cancelAnimationFrame(raf);raf=0}lay();return}if(!raf){then=performance.now();raf=requestAnimationFrame(roll)}};
 // the words change at once; the car catches up by itself
 const pick=(i,move=true)=>{i=clamp(i,0,tabs.length-1);if(move)put(mid(i));if(i===cur)return;cur=i;tabs.forEach((t,k)=>{t.setAttribute('aria-selected',k===i);t.tabIndex=k===i?0:-1;panels[k].hidden=k!==i})};
 const near=x=>tabs.reduce((b,_,i)=>Math.abs(mid(i)-x)<Math.abs(mid(b)-x)?i:b,0);
 tabs.forEach((t,i)=>{t.onclick=()=>pick(i);t.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;e.preventDefault();pick(cur+d);tabs[cur].focus()}});
 car.onpointerdown=e=>{e.preventDefault();car.setPointerCapture(e.pointerId);drag=e.clientX-(track.getBoundingClientRect().left);track.classList.add('held')};
 car.onpointermove=e=>{if(drag===null)return;const x=clamp(e.clientX-track.getBoundingClientRect().left,0,track.clientWidth);put(x);pick(near(x),false)};
 car.onpointerup=car.onpointercancel=()=>{if(drag===null)return;drag=null;track.classList.remove('held');put(mid(cur))};
 // his own photos, added on the admin page, sit on the card they belong to
 for(const p of((window.PORTFOLIO||{}).gallery||[]).filter(p=>p.stop)){const li=[...document.querySelectorAll('.yc')].find(e=>e.dataset.stop===p.stop);if(li&&!li.querySelector('img')){const im=new Image();im.src=p.src;im.alt=p.alt||p.caption;im.loading='lazy';li.prepend(im)}}
 pick(2);new ResizeObserver(()=>{if(drag===null&&track.clientWidth&&!raf)put(mid(cur),true)}).observe(track);
 // the first time the timeline comes on screen, the car drives up to this year
 if(!off&&'IntersectionObserver'in window){const io=new IntersectionObserver(e=>{if(!e[0].isIntersecting)return;io.disconnect();if(cur!==2||drag!==null)return;put(mid(0),true);put(mid(cur))},{threshold:.6});io.observe(track)}
}
})();
