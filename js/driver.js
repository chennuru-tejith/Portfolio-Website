// The driver in the hero and the timeline. Plain pictures and one small 2D canvas, so nothing runs unless the visitor is moving something.
(()=>{const $=s=>document.querySelector(s),off=document.documentElement.classList.contains('motion-off'),calm=document.documentElement.classList.contains('still'),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
/* ---------- the visor sits level with the name whenever the two stand side by side ---------- */
{const box=$('#portrait'),cv=$('#gl'),name=$('.hero h1.name'),copy=$('.hero-copy'),nav=$('#nav');let was=null;
 const line=()=>{if(!cv.clientWidth||!name)return;const old=parseFloat(box.style.getPropertyValue('--dy'))||0,c=cv.getBoundingClientRect(),n=name.getBoundingClientRect(),fs=parseFloat(getComputedStyle(name).fontSize);let d=0;
  if(innerWidth>720&&c.left+c.width*.2>n.left+fs){const mid=n.top+fs*.43;d=mid-(c.top-old+c.height*.425);const roof=c.top-old+c.height*.06+d+scrollY,min=nav.offsetHeight+14;if(roof<min)d+=min-roof}
  d=Math.round(d);if(d!==was){was=d;box.style.setProperty('--dy',d+'px')}};
 line();const ro=new ResizeObserver(line);ro.observe(copy.clientWidth?copy:name);ro.observe(cv);ro.observe(name);if(document.fonts)document.fonts.ready.then(line)}
/* ---------- the helmet: a scratch card ----------
   It turns to the cursor. Scratching scrapes it away in sparks and flakes; once enough is gone the rest breaks apart, and it stays off
   until the site is opened again. At rest only a picture is on the page: the canvas appears, and runs, only while something is moving. */
{const IMG='assets/driver3/',hero=$('#top'),box=$('#portrait'),cv=$('#gl'),rest=$('#poster'),face=$('#face'),btn=$('#off'),LAST=10,CX=.485,AR=753/1200,GONE=.52;
 const g=cv.getContext('2d'),mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c},MW=300,MH=188,mask=mk(MW,MH),m=mask.getContext('2d'),glow=mk(MW,MH),hc=glow.getContext('2d'),mix=mk(2,2),x2=mix.getContext('2d'),tiny=mk(40,25),tc=tiny.getContext('2d',{willReadFrequently:true});
 let W=0,H=0,heads=null,faceBit=null,at=0,to=0,live=false,cut=false,hot=0,bits=[],shards=null,brk=0,way=1,bare=false,hit=[CX,.42],px=null,py=null,leave=0,last=0,seen=0;
 const coarse=matchMedia('(pointer:coarse)').matches,hint=()=>{btn.textContent=bare?'Helmet back on':'Take the helmet off';btn.setAttribute('aria-pressed',bare);$('#hint').textContent=bare?'':'or scratch it off with your '+(coarse?'finger':'cursor')};hint();
 // ragged strokes, drawn once, are the whole brush
 const brush=Array.from({length:5},(_,k)=>{const c=mk(96,96),b=c.getContext('2d');b.beginPath();for(let i=0;i<=46;i++){const a=i/46*Math.PI*2,r=31+5*Math.sin(a*3+k*2)+4*Math.sin(a*8+k*5)+4.5*Math.sin(a*17+k*3);b.lineTo(48+Math.cos(a)*r,48+Math.sin(a)*r*.86)}b.fill();return c});
 const stamp=(x,y,s,a)=>{const k=brush[(Math.random()*5)|0],d=s*MW;for(const[c,e]of[[m,d],[hc,d*1.16]]){c.save();c.translate(x*MW,y*MH);c.rotate(a+(Math.random()-.5)*.7);c.drawImage(k,-e/2,-e/2,e,e);c.restore()}};
 const size=()=>{const w=clamp(Math.round(cv.clientWidth*Math.min(devicePixelRatio||1,1.5)),320,1500);if(!cv.clientWidth||w===W)return;W=w;H=Math.round(W*AR);cv.width=mix.width=W;cv.height=mix.height=H;if(live||cut)draw()};
 // how much of the helmet has been scraped off
 const share=()=>{tc.globalCompositeOperation='copy';tc.drawImage(mask,0,0,40,25);const d=tc.getImageData(0,0,40,25).data;let n=0,k=0;for(let y=1;y<21;y++)for(let x=0;x<40;x++){const u=((x+.5)/40-CX)/.185,v=((y+.5)/25-.42)/.38;if(u*u+v*v<1){n++;if(d[(y*40+x)*4+3]>110)k++}}return k/n};
 // sparks burn out quickly, flakes of paint and carbon tumble and fall
 const COL=['#fff3d6','#ffc981','#f29a45'],FL=['#1b2f9c','#0f1d6b','#2a2d33','#8d939c'];
 const spray=(x,y,dx,dy,n)=>{for(let i=0;i<n&&bits.length<190;i++){const f=Math.random()<.34,a=Math.random()*6.3,s=f?.12+Math.random()*.25:.2+Math.random()*.75;bits.push({f,x,y:y*AR,vx:dx*(f?3:7)+Math.cos(a)*s,vy:dy*AR*(f?3:7)+Math.sin(a)*s-.16,r:a,w:(Math.random()-.5)*16,t:0,l:f?.7+Math.random()*.5:.22+Math.random()*.4,s:f?.0025+Math.random()*.006:.0011+Math.random()*.0013,c:f?FL[(Math.random()*4)|0]:COL[(Math.random()*3)|0]})}};
 const drawBits=()=>{for(const b of bits){const k=1-b.t/b.l;g.globalAlpha=b.f?Math.min(1,k*2.4):k;if(b.f){g.save();g.translate(b.x*W,b.y*W);g.rotate(b.r);g.scale(1,Math.cos(b.r*1.7));g.fillStyle=b.c;const q=b.s*W;g.beginPath();g.moveTo(-q,-q*.4);g.lineTo(q*.8,-q*.7);g.lineTo(q*.5,q*.8);g.fill();g.restore()}else{g.strokeStyle=b.c;g.lineWidth=b.s*W;g.lineCap='round';g.beginPath();g.moveTo(b.x*W,b.y*W);g.lineTo((b.x-b.vx*.028)*W,(b.y-b.vy*.028)*W);g.stroke()}}g.globalAlpha=1};
 const moveBits=dt=>{for(const b of bits){b.t+=dt;b.vy+=(b.f?1.5:.9)*dt;b.vx*=1-dt*1.4;b.x+=b.vx*dt;b.y+=b.vy*dt;b.r+=b.w*dt}bits=bits.filter(b=>b.t<b.l)};
 const helmet=()=>{g.drawImage(heads[at],0,0,W,H);if(cut){g.globalCompositeOperation='destination-out';g.drawImage(mask,0,0,W,H);g.globalCompositeOperation='source-over'}};
 const tint=(c,fill)=>{x2.globalCompositeOperation='copy';x2.drawImage(c,0,0,W,H);x2.globalCompositeOperation='source-in';if(fill){x2.fillStyle=fill;x2.fillRect(0,0,W,H)}else x2.drawImage(faceBit,0,0,W,H)};
 // what is left of the helmet, cut into splinters
 const splinter=()=>{const NX=11,NY=8,src=mk(W,H),s=src.getContext('2d');s.drawImage(heads[LAST],0,0,W,H);s.globalCompositeOperation='destination-out';s.drawImage(mask,0,0,W,H);
  tc.globalCompositeOperation='copy';tc.drawImage(src,0,0,40,25);const al=tc.getImageData(0,0,40,25).data,pt=[];for(let j=0;j<=NY;j++)for(let i=0;i<=NX;i++)pt.push([(i+(i%NX?(Math.random()-.5)*.75:0))/NX*W,(j+(j%NY?(Math.random()-.5)*.75:0))/NY*H]);
  shards=[];for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const a=pt[j*(NX+1)+i],b=pt[j*(NX+1)+i+1],c=pt[(j+1)*(NX+1)+i+1],d=pt[(j+1)*(NX+1)+i];for(const p of Math.random()<.5?[[a,b,c],[a,c,d]]:[[a,b,d],[b,c,d]]){
   const X=p.map(q=>q[0]),Y=p.map(q=>q[1]),x0=Math.floor(Math.min(...X)),y0=Math.floor(Math.min(...Y)),w=Math.ceil(Math.max(...X))-x0+1,h=Math.ceil(Math.max(...Y))-y0+1;let on=0;for(let v=Math.max(0,(y0/H*25)|0);v<=Math.min(24,((y0+h)/H*25)|0);v++)for(let u=Math.max(0,(x0/W*40)|0);u<=Math.min(39,((x0+w)/W*40)|0);u++)on+=al[(v*40+u)*4+3]>20;if(!on)continue;
   const k=mk(w,h),q=k.getContext('2d');q.beginPath();p.forEach(z=>q.lineTo(z[0]-x0,z[1]-y0));q.closePath();q.clip();q.drawImage(src,-x0,-y0);
   const cx=(X[0]+X[1]+X[2])/3/W,cy=(Y[0]+Y[1]+Y[2])/3/W,dx=cx-hit[0],dy=cy-hit[1]*AR,r=Math.hypot(dx,dy)+.02;shards.push({k,ox:cx*W-x0,oy:cy*W-y0,x:cx,y:cy,vx:dx/r*(.25+Math.random()*.55)+dx*.8,vy:dy/r*(.2+Math.random()*.4)-.22,w:(Math.random()-.5)*9,z:Math.random()*.7-.15,d:r*.42})}}
  shards.sort((a,b)=>a.z-b.z)};
 const drawBreak=()=>{g.drawImage(faceBit,0,0,W,H);for(const s of shards){const t=Math.max(0,brk-s.d-.05),e=clamp((t-.42)/.55);if(e===1)continue;const k=(1+s.z*t)*(t?1:brk>s.d*.5?.985:1);const Y=s.y+s.vy*t+.95*t*t,X=s.x+s.vx*t,f=clamp(Math.min(Y-.03,AR-Y-.03,X-.03,.97-X)/.07);g.globalAlpha=(1-e*e)*(1+(f-1)*clamp(t*7));g.setTransform(k*Math.cos(s.w*t),k*Math.sin(s.w*t),-k*Math.sin(s.w*t),k*Math.cos(s.w*t),(s.x+s.vx*t)*W,(s.y+s.vy*t+.95*t*t)*W);g.drawImage(s.k,-s.ox,-s.oy)}g.setTransform(1,0,0,1,0,0);g.globalAlpha=1};
 const draw=()=>{g.clearRect(0,0,W,H);if(!heads)return;if(shards){drawBreak();drawBits();return}
  helmet();if(cut){tint(mask);g.globalCompositeOperation='lighter';g.drawImage(mix,0,0);if(hot>0){tint(glow,'#ff9a3c');g.globalAlpha=.62;g.drawImage(mix,0,0);g.globalAlpha=1}g.globalCompositeOperation='source-over'}drawBits()};
 const show=k=>{cv.style.visibility=k==='canvas'?'visible':'hidden';rest.style.visibility=k==='rest'?'visible':'hidden';face.hidden=false;face.style.visibility=k==='face'?'visible':'hidden'};
 const wake=()=>{if(live||!heads)return;live=true;last=performance.now();requestAnimationFrame(tick)};
 const wipe=()=>{m.clearRect(0,0,MW,MH);hc.clearRect(0,0,MW,MH);cut=false;hot=0};
 const shatter=()=>{bare=true;hint();px=null;leave=0;if(!heads){show('face');return}if(off){wipe();show('face');return}at=LAST;splinter();brk=0;way=1;for(let i=0;i<5;i++)spray(hit[0]+(Math.random()-.5)*.1,hit[1]+(Math.random()-.5)*.12,0,0,14);wake()};
 const restore=()=>{bare=false;hint();wipe();to=0;if(!heads||off){at=0;show('rest');return}at=LAST;hit=[CX,.42];splinter();brk=1.25;way=-1;show('canvas');wake()};
 function tick(n){const dt=Math.min(.05,(n-last)/1000);last=n;
  if(leave&&n>leave){to=0;leave=0}
  const aim=bare||cut||shards?LAST:to;if(at!==aim)at=off?aim:at+Math.sign(aim-at)*Math.min(Math.abs(aim-at),Math.max(1,Math.round(dt*75)));   // the whole turn takes about a sixth of a second
  if(hot>0){hot-=dt;hc.globalCompositeOperation='destination-out';hc.fillStyle=`rgba(0,0,0,${Math.min(1,dt*6)})`;hc.fillRect(0,0,MW,MH);hc.globalCompositeOperation='source-over';if(hot<=0)hc.clearRect(0,0,MW,MH)}
  if(bits.length)moveBits(dt);
  if(shards){brk+=dt*(way>0?1:-2.1);if(way>0&&brk>1.5&&!bits.length){shards=null;wipe();show('face');live=false;return}if(way<0&&brk<=0)shards=null}
  else if(cut&&!bare&&n-seen>140){seen=n;if(share()>GONE)shatter()}
  if(!cut&&!shards&&!bare&&at===0&&to===0&&!leave&&!bits.length){show('rest');live=false;return}
  draw();show('canvas');
  if(at===aim&&!leave&&!(hot>0)&&!bits.length&&!shards&&!bare){live=false;return}                                // holding still
  requestAnimationFrame(tick)}
 const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
 const paint=(x,y)=>{if(bare||shards||!heads)return;if(px!==null&&at>=LAST-2){const dx=x-px,dy=y-py,d=Math.hypot(dx,dy*AR);if(d<.004)return;const k=Math.min(24,Math.ceil(d/.02)),a=Math.atan2(dy*AR,dx);for(let i=1;i<=k;i++)stamp(px+dx*i/k,py+dy*i/k,.135+Math.random()*.035,a);cut=true;hot=.75;hit=[x,y];wake();if(!off)spray(x,y,clamp(dx,-.05,.05),clamp(dy,-.05,.05),Math.min(9,2+Math.round(d*90)))}px=x;py=y};
 hero.addEventListener('pointermove',e=>{if(bare||shards)return;const[x,y]=pos(e),d=Math.abs(x-CX),on=d<.24&&y>-.02&&y<.98;leave=0;to=on?LAST:x<CX?Math.round(clamp(1-(d-.24)/.5)*LAST*.8):6;if(on)paint(x,y);else px=null;wake()},{passive:true});
 hero.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'){const[x,y]=pos(e);if(Math.abs(x-CX)<.24&&y>0&&y<1){to=LAST;px=x;py=y;wake()}}},{passive:true});
 hero.addEventListener('pointerleave',()=>{px=null;if(bare||shards)return;leave=performance.now()+500;wake()});
 btn.onclick=()=>{if(shards)return;if(bare)restore();else{if(!cut)hit=[CX,.42];shatter()}};
 new ResizeObserver(size).observe(cv);
 // the other pictures arrive after the page is ready, decoded away from the page itself
 const pic=async n=>createImageBitmap(await(await fetch(IMG+n+'.webp')).blob());
 const load=async()=>{try{const a=await Promise.all([pic('me'),...Array.from({length:LAST+1},(_,i)=>pic('h'+i))]);faceBit=a[0];heads=a.slice(1);size();box.classList.add('ready');if(!calm)setTimeout(hello,900)}catch(e){}};
 const begin=()=>(window.requestIdleCallback||setTimeout)(load,{timeout:1200});document.readyState==='complete'?begin():addEventListener('load',begin,{once:true});
 // once, as the site opens, one scratch across the visor shows what to do; the mark stays
 const hello=()=>{if(live||bare||cut||px!==null||scrollY>300||document.body.dataset.page!=='home')return;to=LAST;wake();const t0=performance.now()+300;const go=n=>{const u=clamp((n-t0)/620);if(u>0)paint(.395+.18*u,.525-.035*u+.012*Math.sin(u*19));if(u<1&&!bare)requestAnimationFrame(go);else px=null};requestAnimationFrame(go)};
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
