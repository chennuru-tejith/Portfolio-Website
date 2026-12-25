// The driver in the hero and the timeline. Plain pictures and one small 2D canvas, so nothing runs unless the visitor is moving something.
(()=>{const $=s=>document.querySelector(s),off=document.documentElement.classList.contains('motion-off'),calm=document.documentElement.classList.contains('still'),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
/* ---------- the visor sits level with the name whenever the two stand side by side ---------- */
{const box=$('#portrait'),cv=$('#gl'),name=$('.hero h1.name'),copy=$('.hero-copy'),nav=$('#nav');let was=null;
 const line=()=>{if(!cv.clientWidth||!name)return;const old=parseFloat(box.style.getPropertyValue('--dy'))||0,c=cv.getBoundingClientRect(),n=name.getBoundingClientRect(),fs=parseFloat(getComputedStyle(name).fontSize);let d=0;
  if(innerWidth>720&&c.left+c.width*.2>n.left+fs){const mid=n.top+fs*.43;d=mid-(c.top-old+c.height*.425);const roof=c.top-old+c.height*.06+d+scrollY,min=nav.offsetHeight+14;if(roof<min)d+=min-roof}
  d=Math.round(d);if(d!==was){was=d;box.style.setProperty('--dy',d+'px')}};
 line();const ro=new ResizeObserver(line);ro.observe(copy.clientWidth?copy:name);ro.observe(cv);ro.observe(name);if(document.fonts)document.fonts.ready.then(line)}
/* ---------- the driver: helmet on, until the visitor wipes it off ----------
   Moving the cursor pours a liquid that opens the helmet and shows his face inside. Left alone it slowly closes again; once enough has been
   wiped the rest melts away from the top down, and his face stays until the site is opened again.
   With the helmet on, the head turns after the cursor, left and right; to be wiped it faces front, where his face is.
   At rest only a picture is on the page: the canvas appears, and runs, only while something is moving. */
{const IMG='assets/driver3/',hero=$('#top'),box=$('#portrait'),cv=$('#gl'),rest=$('#poster'),face=$('#face'),btn=$('#off'),CX=.485,AR=1130/1800,ENOUGH=.56;
 const g=cv.getContext('2d'),mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 // F is how much liquid is where, U and V how it is flowing; the mask is drawn finer than they are, so its edge stays clean
 const FW=150,FH=94,FN=FW*FH,F=new Float32Array(FN),F2=new Float32Array(FN),U=new Float32Array(FN),V=new Float32Array(FN),MW=450,MH=282,mask=mk(MW,MH),mc=mask.getContext('2d'),md=mc.createImageData(MW,MH),px32=new Uint32Array(md.data.buffer),NZ=new Float32Array(MW*MH),mix=mk(2,2),x2=mix.getContext('2d');
 // soft noise, made once: it gives the liquid its uneven rim
 {const oct=(n,s)=>{const a=Float32Array.from({length:(n+2)*(n+2)},Math.random),q=t=>t*t*(3-2*t);for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){const u=x/MW*n,v=y/MW*n,i=u|0,j=v|0,e=q(u-i),f=q(v-j),k=j*(n+2)+i;NZ[y*MW+x]+=s*((a[k]*(1-e)+a[k+1]*e)*(1-f)+(a[k+n+2]*(1-e)+a[k+n+3]*e)*f-.5)}};oct(9,.6);oct(26,.4);oct(80,.2)}
 let W=0,H=0,A=null,B=null,plate=null,dark=null,live=false,on=true,sweep=0,way=0,wet=0,lx=null,ly=null,last=0,clock=0,sx=0,sy=0,tx=0,ty=0,wx=0,wy=0,n0=0;const HEAD=[],MID=9,YAW=[];let at=MID,aim=MID,seenAt=-1,mouse=null,left=0,dry=1,room=.36;for(let j=0;j<FH;j++)for(let i=0;i<FW;i++)if(((i/FW-CX)/.17)**2+((j/FH-.42)/.34)**2<1)HEAD.push(j*FW+i);
 const coarse=matchMedia('(pointer:coarse)').matches,hint=()=>{btn.textContent=on?'Take the helmet off':'Put the helmet back on';btn.setAttribute('aria-pressed',on);$('#hint').textContent=on?(coarse?'or wipe it with your finger':'or wipe it with your cursor'):''};
 const size=()=>{const w=clamp(Math.round(cv.clientWidth*Math.min(devicePixelRatio||1,1.5)),320,1500);if(!cv.clientWidth||w===W)return;W=w;H=Math.round(W*AR);cv.width=mix.width=W;cv.height=mix.height=H;dark=null;seenAt=-1;if(live&&(wet||way))draw()};
 // outside the head the liquid is a faint brushed plate, fading towards the edges of the picture
 const back=()=>{const d=document.documentElement.dataset.theme!=='light';if(plate&&dark===d)return;dark=d;plate=mk(W,H);const c=plate.getContext('2d'),n=90;for(let i=0;i<n;i++){const a=(d?.27:.2)+.08*Math.sin(i*1.7)+.06*Math.sin(i*.61+2);c.fillStyle=d?`rgba(126,146,208,${a})`:`rgba(26,34,72,${a})`;c.fillRect(Math.floor(i*W/n),0,Math.ceil(W/n)+1,H)}
  c.globalCompositeOperation='destination-in';let q=c.createLinearGradient(0,0,W,0);q.addColorStop(0,'#0000');q.addColorStop(.12,'#000');q.addColorStop(.88,'#000');q.addColorStop(1,'#0000');c.fillStyle=q;c.fillRect(0,0,W,H);q=c.createLinearGradient(0,0,0,H);q.addColorStop(0,'#0000');q.addColorStop(.14,'#000');q.addColorStop(.8,'#000');q.addColorStop(1,'#0000');c.fillStyle=q;c.fillRect(0,0,W,H)};
 const pour=(x,y,vx,vy)=>{const R=FW*.083,cx=x*FW,cy=y*FH,r=R*2.1,x0=Math.max(1,cx-r|0),x1=Math.min(FW-2,cx+r|0),y0=Math.max(1,cy-r|0),y1=Math.min(FH-2,cy+r|0);for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){const d=((i-cx)**2+(j-cy)**2)/(R*R),e=Math.exp(-d*.8),k=j*FW+i;F[k]=Math.max(F[k],Math.min(1,e*1.25));U[k]+=(vx-U[k])*e*.5;V[k]+=(vy-V[k])*e*.5}wet=1};
 const SJ=new Float32Array(FH),CI=new Float32Array(FW);let bx0=0,bx1=FW,by0=0,by1=FH;
 const flow=dt=>{clock+=dt;const c=clock,drag=Math.exp(-3.4*dt);let top=0,l=FW,m=0,t=FH,q=0;for(let j=0;j<FH;j++)SJ[j]=Math.sin(j*.21+c*2.6)*3.2;for(let i=0;i<FW;i++)CI[i]=Math.cos(i*.19-c*2.3)*3.2+1.5;for(let j=1;j<FH-1;j++)for(let i=1;i<FW-1;i++){const k=j*FW+i;
   // each spot takes what the flow carried to it, spreads a little, and dries
   const u=U[k]+SJ[j],v=V[k]+CI[i],x=clamp(i-u*dt,0,FW-1.01),y=clamp(j-v*dt,0,FH-1.01),a=x|0,b=y|0,e=x-a,f=y-b,o=b*FW+a;
   let n=(F[o]*(1-e)+F[o+1]*e)*(1-f)+(F[o+FW]*(1-e)+F[o+FW+1]*e)*f;n+=((F[k-1]+F[k+1]+F[k-FW]+F[k+FW])*.25-n)*Math.min(.5,dt*5);n-=dt*(.17+.16*n)*dry;F2[k]=n>0?n:0;if(n>top)top=n;if(n>.17){if(i<l)l=i;if(i>m)m=i;if(j<t)t=j;if(j>q)q=j}U[k]=(U[k]*.8+(U[k-1]+U[k+1]+U[k-FW]+U[k+FW])*.05)*drag;V[k]=(V[k]*.8+(V[k-1]+V[k+1]+V[k-FW]+V[k+FW])*.05)*drag}
  F.set(F2);wet=top>.26?1:0;bx0=l-2;bx1=m+3;by0=t-2;by1=q+3;if(!wet){F.fill(0);U.fill(0);V.fill(0)}};
 // one number per point: how much helmet there is
 const shape=()=>{const base=on?1:0,kx=FW/MW,ky=FH/MH,t=way?sweep:2,edge=way>0?t*1.5-.25:1.25-t*1.5;
  px32.fill((base*255)<<24);const X0=way?0:Math.max(0,bx0/kx|0),X1=way?MW:Math.min(MW,bx1/kx|0),Y0=way?0:Math.max(0,by0/ky|0),Y1=way?MH:Math.min(MH,by1/ky|0);
  for(let y=Y0;y<Y1;y++){const fy=Math.min(FH-1.01,y*ky),j=fy|0,f=fy-j,row=j*FW;for(let x=X0;x<X1;x++){const p=y*MW+x,n=NZ[p];let b=base;
    if(way){const s=clamp(((way>0?1:-1)*(edge-y/MH)+n*.2)*55+.5);b=way>0?1-s:s}                               // taken off from the top down, put on from the bottom up
    if(wet){const fx=Math.min(FW-1.01,x*kx),i=fx|0,e=fx-i,o=row+i,q=(F[o]*(1-e)+F[o+1]*e)*(1-f)+(F[o+FW]*(1-e)+F[o+FW+1]*e)*f;if(q>.2){const l=clamp((q+n*.34-.43)*20);b*=1-l}}
    px32[p]=(b*255|0)<<24}}mc.putImageData(md,0,0)};
 const draw=()=>{if(!A)return;seenAt=-1;back();shape();g.globalCompositeOperation='source-over';g.clearRect(0,0,W,H);if(on||way>0){g.globalAlpha=way?Math.max(0,1-sweep*3):1;g.drawImage(plate,0,0);g.globalAlpha=1}g.drawImage(A,0,0,W,H);g.globalCompositeOperation='destination-out';g.drawImage(mask,0,0,W,H);
  x2.globalCompositeOperation='copy';x2.drawImage(mask,0,0,W,H);x2.globalCompositeOperation='source-in';x2.drawImage(B,0,0,W,H);g.globalCompositeOperation='lighter';g.drawImage(mix,0,0);g.globalCompositeOperation='source-over'};
 // the head turned to one side: just that picture
 const turned=()=>{const k=Math.round(at);if(k===seenAt&&cv.style.visibility==='visible')return;seenAt=k;g.globalCompositeOperation='source-over';g.clearRect(0,0,W,H);g.drawImage(YAW[k]||B,0,0,W,H)};
 const show=k=>{cv.style.visibility=k==='canvas'?'visible':'hidden';rest.style.visibility=k==='rest'?'visible':'hidden';face.hidden=false;face.style.visibility=k==='face'?'visible':'hidden'};
 const settle=()=>show(on?'rest':'face'),wake=()=>{if(live)return;live=true;last=performance.now();requestAnimationFrame(tick)};
 const turn=to=>{if(way)return;on=to;hint();if(to){F.fill(0);wet=0}if(!A||off){settle();return}way=to?-1:1;sweep=0;show('canvas');wake()};
 function tick(n){const dt=Math.min(.034,(n-last)/1000);last=n;
  // the whole portrait leans a few pixels after the cursor
  wx+=((tx-sx)*60-wx*13)*dt;wy+=((ty-sy)*60-wy*13)*dt;sx+=wx*dt;sy+=wy*dt;const still_=Math.abs(tx-sx)+Math.abs(ty-sy)+Math.abs(wx)+Math.abs(wy)<.12;if(still_){sx=tx;sy=ty;wx=wy=0}
  box.style.setProperty('--px',sx.toFixed(2)+'px');box.style.setProperty('--py',sy.toFixed(2)+'px');
  if(way){sweep+=dt/1.05;if(sweep>=1){way=0;sweep=0}}
  aim=look();dry=mouse!==null&&n-left>300?9:1;if(at!==aim&&YAW.length){const f=(aim-at)*Math.min(1,dt*(aim===MID?17:9));at=Math.abs(aim-at)<.35?aim:at+f}
  if(wet)flow(dt);
  if(on&&!way&&wet&&n-n0>160){n0=n;let c=0;for(const k of HEAD)c+=F[k]>.43;if(c/HEAD.length>ENOUGH)turn(false)}
  if(A&&(wet||way)){draw();show('canvas')}else if(A&&on&&Math.round(at)!==MID&&YAW.length){turned();show('canvas')}else settle();
  if(still_&&!wet&&!way&&at===aim){live=false;return}
  requestAnimationFrame(tick)}
 const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
 // where the mouse is: over the head it wipes, beside it the head turns to it
 const NEAR=.24,look=()=>{const d=mouse===null?0:mouse-CX,o=Math.abs(d)-NEAR;return!on||way||off||wet||o<0?MID:clamp(Math.round(MID+Math.sign(d)*(.18+.82*Math.min(1,o/(d>0?room:.36)))*MID),0,MID*2)};
 const move=(x,y,dt)=>{if(!A||off||way||!on)return;if(Math.abs(at-MID)>1&&YAW.length){lx=null;return}if(lx!==null){const dx=x-lx,dy=y-ly,d=Math.hypot(dx,dy*AR);if(d<.0015)return;const k=Math.min(24,Math.ceil(d/.018)),vx=clamp(dx*FW/dt*.55,-95,95),vy=clamp(dy*FH/dt*.55,-95,95);if(x>-.1&&x<1.1&&y>-.15&&y<1.15)for(let i=1;i<=k;i++)if(mouse===null||Math.abs(lx+dx*i/k-CX)<NEAR)pour(lx+dx*i/k,ly+dy*i/k,vx,vy)}lx=x;ly=y};
 let lt=0;hero.addEventListener('pointermove',e=>{const[x,y]=pos(e),n=performance.now();if(e.pointerType==='mouse'&&Math.abs(x-CX)<NEAR)left=n;move(x,y,clamp((n-lt)/1000,.008,.05));lt=n;if(!off&&e.pointerType==='mouse'){tx=clamp((x-CX)*2,-1,1)*9;ty=clamp((y-.45)*2,-1,1)*6}wake()},{passive:true});
 hero.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'){[lx,ly]=pos(e)}},{passive:true});
 hero.addEventListener('pointerleave',()=>{lx=null;tx=ty=0;wake()});
 // the head follows the mouse over the menu and the edges of the screen too, for as long as it can be seen
 addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||off||scrollY>innerHeight*.9)return;mouse=pos(e)[0];const r=cv.getBoundingClientRect();room=clamp(((innerWidth-r.left)/r.width-CX-NEAR)*.85,.06,.36);if(on&&look()!==aim)wake()},{passive:true,capture:true});
 document.documentElement.addEventListener('pointerleave',()=>{mouse=null;if(on)wake()});
 btn.onclick=()=>turn(!on);
 new ResizeObserver(size).observe(cv);
 // both pictures are decoded away from the page itself
 const pic=async n=>createImageBitmap(await(await fetch(IMG+n+'.webp')).blob());
 const load=async()=>{try{[A,B]=await Promise.all([pic('me'),pic('front09')]);size();box.classList.add('ready');
   // the turned heads come last, one at a time, and only where there is a mouse to follow
   if(coarse||off)return;const all=[];for(let i=0;i<=MID*2;i++)all[i]=i===MID?B:await pic('z'+i);YAW.push(...all)}catch(e){}};
 hint();document.readyState==='complete'?load():addEventListener('load',load,{once:true});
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
