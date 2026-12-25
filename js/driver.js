// The driver in the hero and the timeline. Plain pictures and one small 2D canvas, so nothing runs unless the visitor is moving something.
(()=>{const $=s=>document.querySelector(s),off=document.documentElement.classList.contains('motion-off'),calm=document.documentElement.classList.contains('still'),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
/* ---------- the visor sits level with the name whenever the two stand side by side ---------- */
{const box=$('#portrait'),cv=$('#gl'),name=$('.hero h1.name'),copy=$('.hero-copy'),nav=$('#nav');let was=null;
 const line=()=>{if(!cv.clientWidth||!name)return;const old=parseFloat(box.style.getPropertyValue('--dy'))||0,c=cv.getBoundingClientRect(),n=name.getBoundingClientRect(),fs=parseFloat(getComputedStyle(name).fontSize);let d=0;
  if(innerWidth>720&&c.left+c.width*.2>n.left+fs){const mid=n.top+fs*.43;d=mid-(c.top-old+c.height*.425);const roof=c.top-old+c.height*.06+d+scrollY,min=nav.offsetHeight+14;if(roof<min)d+=min-roof}
  d=Math.round(d);if(d!==was){was=d;box.style.setProperty('--dy',d+'px')}};
 line();const ro=new ResizeObserver(line);ro.observe(copy.clientWidth?copy:name);ro.observe(cv);ro.observe(name);if(document.fonts)document.fonts.ready.then(line)}
/* ---------- the helmet: dust ----------
   It turns to the cursor. Rubbing it pushes its surface around as fine grains: the ones under the cursor are carried off and vanish, the ones
   beside it shake and settle back. Once enough is gone the whole helmet blows away, and it stays off until the site is opened again.
   At rest only a picture is on the page: the canvas appears, and runs, only while something is moving. */
{const IMG='assets/driver3/',hero=$('#top'),box=$('#portrait'),cv=$('#gl'),rest=$('#poster'),face=$('#face'),btn=$('#off'),LAST=10,CX=.485,AR=753/1200,GONE=.5;
 const g=cv.getContext('2d'),mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 // one grain is a 2 x 2 patch of a 760 x 476 copy of the helmet. A grain is: 0 in place, 1 shaken, 2 blowing away, 3 gone, 4 waiting for the wind, 5 coming back
 const S=2,GW=380,GH=238,PW=GW*S,PH=GH*S,N=GW*GH,dust=mk(PW,PH),dc=dust.getContext('2d'),mask=mk(GW,GH),mc=mask.getContext('2d'),mix=mk(2,2),x2=mix.getContext('2d');
 const st=new Uint8Array(N),X=new Float32Array(N),Y=new Float32Array(N),VX=new Float32Array(N),VY=new Float32Array(N),L=new Float32Array(N),D=new Float32Array(N),R=new Float32Array(N);for(let i=0;i<N;i++)R[i]=Math.random();
 const TB=new Float32Array(1024);for(let i=0;i<1024;i++)TB[i]=Math.sin(i/1024*6.2832);const sn=a=>TB[(a*163)&1023],cs=a=>TB[(a*163+256)&1023];                // a sine table: thousands of grains ask for one every frame
 let img=null,buf=null,md=null,src=null,zone=null,act=[],W=0,H=0,heads=null,faceBit=null,at=0,to=0,live=false,cut=false,bare=false,all=0,clock=0,hit=[CX,.42],px=null,py=null,leave=0,last=0,cx=-1,cy=-1,cvx=0,cvy=0,seen=0;
 const coarse=matchMedia('(pointer:coarse)').matches,hint=()=>{btn.textContent=bare?'Helmet back on':'Take the helmet off';btn.setAttribute('aria-pressed',bare);$('#hint').textContent=bare?'':'or rub it away with your '+(coarse?'finger':'cursor')};hint();
 const size=()=>{const w=clamp(Math.round(cv.clientWidth*Math.min(devicePixelRatio||1,1.5)),320,1500);if(!cv.clientWidth||w===W)return;W=w;H=Math.round(W*AR);cv.width=mix.width=W;cv.height=mix.height=H;if(live||cut)draw()};
 const ready=()=>{if(src)return;const c=mk(PW,PH),q=c.getContext('2d',{willReadFrequently:true});q.drawImage(heads[LAST],0,0,PW,PH);src=new Uint32Array(q.getImageData(0,0,PW,PH).data.buffer);img=dc.createImageData(PW,PH);buf=new Uint32Array(img.data.buffer);md=mc.createImageData(GW,GH);zone=[];
  for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const u=((i+.5)/GW-CX)/.185,v=((j+.5)/GH-.42)/.38;if(u*u+v*v<1)zone.push(j*GW+i)}};
 const solid=i=>src[((i/GW|0)*S+1)*PW+(i%GW)*S+1]>>>24;
 const home=i=>{X[i]=(i%GW)*S;Y[i]=(i/GW|0)*S;VX[i]=VY[i]=0};
 const hide=i=>{md.data[i*4+3]=255},back=i=>{md.data[i*4+3]=0};
 // rubbing at a point: grains inside the brush are carried off, grains around it are shaken
 const rub=(u,v,mx,my)=>{const x=u*PW,y=v*PH,r1=PW*.05,r2=r1*1.85,i0=Math.max(0,(x-r2)/S|0),i1=Math.min(GW-1,(x+r2)/S|0),j0=Math.max(0,(y-r2)/S|0),j1=Math.min(GH-1,(y+r2)/S|0);
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*GW+i,s=st[k];if(s>1)continue;const dx=i*S+1-x,dy=j*S+1-y,d=Math.sqrt(dx*dx+dy*dy)+.01;if(d>r2)continue;
   if(d<r1*(.7+.5*R[k])){hide(k);if(solid(k)<12){st[k]=3;continue}if(s===0){home(k);act.push(k)}st[k]=2;L[k]=D[k]=R[(k*11)%N]<.3?.2+R[k]*.25:.5+R[(k*7)%N]*1.05;const p=60+R[(k*13)%N]*150;VX[k]+=dx/d*p+mx*(.35+R[k]*.5);VY[k]+=dy/d*p+my*(.35+R[k]*.5)-30}
   else if(solid(k)>11){const p=(1-d/r2)*(50+90*R[k]);if(s===0){home(k);act.push(k);st[k]=1;hide(k)}VX[k]=clamp(VX[k]+dx/d*p+mx*.07,-230,230);VY[k]=clamp(VY[k]+dy/d*p+my*.07,-230,230)}}};
 const share=()=>{let n=0;for(const k of zone)n+=st[k]>1;return n/zone.length};
 // the whole helmet goes: the wind starts where the last rub was and runs outwards
 const blow=()=>{const x=hit[0]*PW,y=hit[1]*PH;act=[];for(let k=0;k<N;k++){if(st[k]===3)continue;if(st[k]!==2){if(st[k]===0)home(k);const dx=(k%GW)*S-x,dy=(k/GW|0)*S-y;L[k]=Math.sqrt(dx*dx+dy*dy)/520+R[k]*.16;st[k]=4}act.push(k)}all=1};
 const step=dt=>{clock+=dt;const c=clock,keep=[],sp=Math.hypot(cvx,cvy);
  for(const k of act){let s=st[k];
   if(s===4){L[k]-=dt;if(L[k]<=0){hide(k);if(solid(k)<12){st[k]=3;continue}const dx=X[k]-hit[0]*PW,dy=Y[k]-hit[1]*PH,d=Math.hypot(dx,dy)+20,p=40+R[k]*170;st[k]=s=2;L[k]=D[k]=R[(k*11)%N]<.35?.25+R[k]*.35:.8+R[(k*7)%N]*1.3;VX[k]+=dx/d*p+40;VY[k]+=dy/d*p-50}else{keep.push(k);continue}}
   if(s===5){L[k]+=dt;if(L[k]>=D[k]){st[k]=0;back(k);continue}keep.push(k);continue}
   if(s===1){VX[k]+=((k%GW)*S-X[k])*95*dt-VX[k]*8*dt;VY[k]+=((k/GW|0)*S-Y[k])*95*dt-VY[k]*8*dt;X[k]+=VX[k]*dt;Y[k]+=VY[k]*dt;if(!all&&Math.abs(X[k]-(k%GW)*S)<.6&&Math.abs(Y[k]-(k/GW|0)*S)<.6&&Math.abs(VX[k])+Math.abs(VY[k])<9){st[k]=0;back(k);continue}keep.push(k);continue}
   // blowing away: a slow swirling wind, and the cursor still pushes what floats past it
   L[k]-=dt;if(L[k]<=0){st[k]=3;continue}const x=X[k],y=Y[k],f=170+230*R[k];VX[k]+=(sn(y*.021+c*1.9)+sn((x+y)*.011-c*1.3)+.35)*f*dt;VY[k]+=(cs(x*.018-c*1.6)+sn((x-y)*.013+c)-.45)*f*dt;
   if(sp>40){const dx=x-cx,dy=y-cy,d=dx*dx+dy*dy;if(d<4900){const q=(1-d/4900)*dt*7;VX[k]+=(cvx*.8+dx*6)*q;VY[k]+=(cvy*.8+dy*6)*q}}
   const dr=1-1.5*dt;VX[k]*=dr;VY[k]*=dr;X[k]+=VX[k]*dt;Y[k]+=VY[k]*dt;keep.push(k)}
  act=keep;cvx*=1-Math.min(1,dt*9);cvy*=1-Math.min(1,dt*9)};
 const EMBER=0x5ab4ff;                                                                                          // a few grains glow (0xBBGGRR)
 const grains=()=>{buf.fill(0);for(const k of act){const s=st[k],hx=(k%GW)*S,hy=(k/GW|0)*S;let x=X[k],y=Y[k],a=1,z=S,c=src[(hy+1)*PW+hx+1];
   if(s===4&&Math.abs(x-hx)<1&&Math.abs(y-hy)<1){for(let j=0;j<S;j++){const o=(hy+j)*PW+hx;buf[o]=src[o];buf[o+1]=src[o+1]}continue}
   if(s===2){const t=L[k]/D[k];a=Math.min(1,t*2.3);z=t>.62+R[k]*.3||R[k]>.86?2:1;const e=Math.min(y,PH-y,x,PW-x)/46;if(e<1)a*=Math.max(0,e);if(R[(k*3)%N]<.05&&t<.92)c=(c&0xff000000)|EMBER}
   if(s===5){const t=clamp(L[k]/D[k]),e=1-Math.pow(1-t,3),q=(1-e);x=hx+VX[k]*q+Math.sin(t*5+R[k]*6)*26*q;y=hy+VY[k]*q+Math.cos(t*4+R[k]*6)*26*q;a=L[k]<0?0:Math.min(1,t*2.2);z=t>.45?2:1}
   const A=(c>>>24)*a|0;if(A<6)continue;x|=0;y|=0;if(x<0||y<0||x>PW-3||y>PH-3)continue;c=(c&0xffffff)|(A<<24);for(let j=0;j<z;j++){const o=(y+j)*PW+x;for(let i=0;i<z;i++)buf[o+i]=c}}
  dc.putImageData(img,0,0);g.drawImage(dust,0,0,W,H)};
 const draw=()=>{g.clearRect(0,0,W,H);if(!heads)return;
  if(!cut){g.drawImage(heads[at],0,0,W,H);return}
  mc.putImageData(md,0,0);if(!all){g.drawImage(heads[at],0,0,W,H);g.globalCompositeOperation='destination-out';g.drawImage(mask,0,0,W,H)}
  x2.globalCompositeOperation='copy';x2.drawImage(mask,0,0,W,H);x2.globalCompositeOperation='source-in';x2.drawImage(faceBit,0,0,W,H);g.globalCompositeOperation='lighter';g.drawImage(mix,0,0);g.globalCompositeOperation='source-over';if(act.length)grains()};
 const show=k=>{cv.style.visibility=k==='canvas'?'visible':'hidden';rest.style.visibility=k==='rest'?'visible':'hidden';face.hidden=false;face.style.visibility=k==='face'?'visible':'hidden'};
 const wake=()=>{if(live||!heads)return;live=true;last=performance.now();requestAnimationFrame(tick)};
 const clean=()=>{st.fill(0);act=[];if(md)md.data.fill(0);cut=false;all=0};
 const away=()=>{bare=true;hint();px=null;leave=0;if(!heads){show('face');return}if(off){clean();show('face');return}ready();at=LAST;cut=true;blow();wake()};
 const restore=()=>{bare=false;hint();to=0;clean();if(!heads||off){at=0;show('rest');return}ready();at=LAST;cut=true;all=2;for(let k=0;k<N;k++){hide(k);const a=R[k]*6.3,p=70+R[(k*7)%N]*210;VX[k]=Math.cos(a)*p+60;VY[k]=Math.sin(a)*p-40;L[k]=-R[(k*13)%N]*.32-(1-(k/GW|0)/GH)*.18;D[k]=.62;st[k]=5;act.push(k)}wake()};
 function tick(n){const dt=Math.min(.04,(n-last)/1000);last=n;
  if(leave&&n>leave){to=0;leave=0}
  const aim=bare||cut?LAST:to;if(at!==aim)at=off?aim:at+Math.sign(aim-at)*Math.min(Math.abs(aim-at),Math.max(1,Math.round(dt*75)));   // the whole turn takes about a sixth of a second
  if(act.length){step(dt);if(all&&!act.length){if(bare){clean();show('face');live=false;return}clean()}}
  if(cut&&!all&&!bare&&n-seen>140){seen=n;if(share()>GONE)away()}
  if(!cut&&!bare&&at===0&&to===0&&!leave){show('rest');live=false;return}
  draw();show('canvas');
  if(at===aim&&!leave&&!act.length&&!bare){live=false;return}                                                    // holding still
  requestAnimationFrame(tick)}
 const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
 const paint=(x,y)=>{if(bare||all||!heads)return;if(px!==null&&at>=LAST-2){const dx=(x-px)*PW,dy=(y-py)*PH,d=Math.hypot(dx,dy);if(d<2)return;ready();const k=Math.min(20,Math.ceil(d/11)),mx=clamp(dx*22,-520,520),my=clamp(dy*22,-520,520);for(let i=1;i<=k;i++)rub(px+(x-px)*i/k,py+(y-py)*i/k,mx,my);cx=x*PW;cy=y*PH;cvx=mx;cvy=my;cut=true;hit=[x,y];wake()}px=x;py=y};
 hero.addEventListener('pointermove',e=>{if(bare||all)return;const[x,y]=pos(e),d=Math.abs(x-CX),on=d<.24&&y>-.02&&y<.98;leave=0;to=on?LAST:x<CX?Math.round(clamp(1-(d-.24)/.5)*LAST*.8):6;if(on)paint(x,y);else px=null;wake()},{passive:true});
 hero.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'){const[x,y]=pos(e);if(Math.abs(x-CX)<.24&&y>0&&y<1){to=LAST;px=x;py=y;wake()}}},{passive:true});
 hero.addEventListener('pointerleave',()=>{px=null;if(bare||all)return;leave=performance.now()+500;wake()});
 btn.onclick=()=>{if(all)return;if(bare)restore();else{if(!cut)hit=[CX-.16,.3];away()}};
 new ResizeObserver(size).observe(cv);
 // the other pictures arrive after the page is ready, decoded away from the page itself
 const pic=async n=>createImageBitmap(await(await fetch(IMG+n+'.webp')).blob());
 const load=async()=>{try{const a=await Promise.all([pic('me'),...Array.from({length:LAST+1},(_,i)=>pic('h'+i))]);faceBit=a[0];heads=a.slice(1);size();box.classList.add('ready');(window.requestIdleCallback||setTimeout)(ready,{timeout:600});if(!calm)setTimeout(hello,900)}catch(e){}};
 const begin=()=>(window.requestIdleCallback||setTimeout)(load,{timeout:1200});document.readyState==='complete'?begin():addEventListener('load',begin,{once:true});
 // once, as the site opens, one rub across the visor shows what to do; the mark stays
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
