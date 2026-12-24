// The driver in the hero (helmet over face, wiped away by a small fluid simulation) and the timeline car.
(()=>{const IMG='assets/driver2/',lin=h=>[1,3,5].map(i=>Math.pow(parseInt(h.slice(i,i+2),16)/255,2.2)),PAINT={a:lin('#0c1b56'),g:['#010205','#16264f','#cfd9ee'].map(lin)};
(()=>{const $=s=>document.querySelector(s),still=document.documentElement.classList.contains('motion-off'),calm=document.documentElement.classList.contains('still');
const img=s=>{const m=new Image();m.src=s;return m},ready=m=>m.decode?m.decode().catch(()=>{}):Promise.resolve(),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
/* ---------- helmet over face, wiped away by a real fluid ---------- */
const hero=$('#top'),box=$('#portrait'),cv=$('#gl'),btn=$('#off');
{let W,H,busy=0;const size=()=>{const cw=cv.clientWidth;if(!cw&&W)return;const w=clamp(Math.round(cw*Math.min(devicePixelRatio||1,2)),700,2200);if(w!==W){W=w;H=Math.round(W*1130/1800);cv.width=W;cv.height=H}busy=performance.now()};size();new ResizeObserver(size).observe(cv);   // only as many pixels as the screen shows
 const gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false}),ok=gl&&gl.getExtension('EXT_color_buffer_float')&&(gl.getExtension('OES_texture_float_linear')||1);
 let far=null,want=0,open=0,on=false,touched=false,px=null,py=null,mx=0,my=0,sx=0,sy=0,started=0;const splats=[],coarse=matchMedia('(pointer:coarse)').matches;
 const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
 const move=(x,y)=>{busy=performance.now();if(px!==null){const dx=x-px,dy=y-py,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.018));for(let i=1;i<=n;i++)splats.push([px+dx*i/n,py+dy*i/n,dx/n,dy/n])}px=x;py=y};
 hero.addEventListener('pointermove',e=>{touched=true;busy=performance.now();$('#ghost').style.opacity=0;const p=at(e);mx=clamp(p[0]*2-1,-1,1);my=clamp(p[1]*2-1,-1,1);const t=performance.now();far=p[0]-.485;away=0;if(Math.abs(far)<.25&&p[1]>-.05&&p[1]<1)hold=t+2200;if(!still)move(...p)});hero.addEventListener('pointerleave',()=>{px=null;away=performance.now()});hero.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){[px,py]=at(e);splats.push([px,py,0,0]);busy=performance.now();if(Math.abs(px-.485)<.25&&py>0)hold=busy+2600}});
 const set=v=>{busy=performance.now();want=v?1:0;btn.setAttribute('aria-pressed',!!v);btn.textContent=v?'Helmet back on':'Take the helmet off';$('#hint').textContent=v?'':'or wipe it off with your '+(coarse?'finger':'cursor')};btn.onclick=()=>{touched=true;$('#ghost').style.opacity=0;set(!want)};set(0);
 if(!ok){cv.hidden=true;const f=new Image();f.className='flat';f.alt=cv.getAttribute('aria-label');f.src=IMG+'helmet.webp';cv.after(f);btn.addEventListener('click',()=>{f.src=want?IMG+'face.webp':IMG+'helmet.webp'})}
 else{
 const VS=`#version 300 es
 in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`,HD=`#version 300 es
 precision highp float;in vec2 v;out vec4 o;`;
 const mk=(fs)=>{const pr=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,HD+fs]]){const q=gl.createShader(t);gl.shaderSource(q,s);gl.compileShader(q);if(!gl.getShaderParameter(q,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(q));gl.attachShader(pr,q)}gl.bindAttribLocation(pr,0,'p');gl.linkProgram(pr);const u={},n=gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(pr,i).name;u[a]=gl.getUniformLocation(pr,a)}return{pr,u}};
 const AS=(1800/1130).toFixed(4);
 const P={
  splat:mk(`uniform sampler2D a;uniform vec2 c;uniform vec3 k;uniform float r,cap;void main(){vec2 d=(v-c)*vec2(${AS},1.);vec3 q=texture(a,v).xyz+exp(-dot(d,d)/r)*k;o=vec4(cap>0.?min(q,vec3(cap)):q,1);}`),
  adv:mk(`uniform sampler2D a,u;uniform float dt,f;void main(){vec2 c=v-dt*texture(u,v).xy*vec2(1./${AS},1.);o=texture(a,c)*f;}`),
  curl:mk(`uniform sampler2D u;uniform vec2 e;void main(){o=vec4(texture(u,v+vec2(e.x,0)).y-texture(u,v-vec2(e.x,0)).y-texture(u,v+vec2(0,e.y)).x+texture(u,v-vec2(0,e.y)).x);}`),
  vort:mk(`uniform sampler2D u,w;uniform vec2 e;uniform float dt;void main(){float L=abs(texture(w,v-vec2(e.x,0)).x),R=abs(texture(w,v+vec2(e.x,0)).x),B=abs(texture(w,v-vec2(0,e.y)).x),T=abs(texture(w,v+vec2(0,e.y)).x),C=texture(w,v).x;vec2 f=vec2(T-B,L-R);f=f/(length(f)+1e-4)*C*7.;o=vec4(clamp(texture(u,v).xy+f*dt,-4.,4.),0,1);}`),
  div:mk(`uniform sampler2D u;uniform vec2 e;void main(){o=vec4(.5*(texture(u,v+vec2(e.x,0)).x-texture(u,v-vec2(e.x,0)).x+texture(u,v+vec2(0,e.y)).y-texture(u,v-vec2(0,e.y)).y));}`),
  pres:mk(`uniform sampler2D a,d;uniform vec2 e;void main(){o=vec4((texture(a,v+vec2(e.x,0)).x+texture(a,v-vec2(e.x,0)).x+texture(a,v+vec2(0,e.y)).x+texture(a,v-vec2(0,e.y)).x-texture(d,v).x)*.25);}`),
  grad:mk(`uniform sampler2D a,u;uniform vec2 e;void main(){o=vec4(texture(u,v).xy-.5*vec2(texture(a,v+vec2(e.x,0)).x-texture(a,v-vec2(e.x,0)).x,texture(a,v+vec2(0,e.y)).x-texture(a,v-vec2(0,e.y)).x),0,1);}`),
  show:mk(`uniform sampler2D hl,hr,ht,fc,zz,dy,vl;uniform sampler2D ya,yb,hm;uniform vec3 cA,g0,g1,g2;uniform vec2 m;uniform vec3 w,yw;uniform float t,op;
   float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
   float field(vec2 q){float d=texture(dy,q).x;if(op>.001){vec2 u=texture(vl,q).xy;vec2 c=(q-u*.05-vec2(.485,.66))*vec2(${AS},1.);float a=length(c)+(n(q*4.+vec2(0,-t*.5))-.5)*.30+(n(q*11.-t*.4)-.5)*.07;float R=op*1.75;d=max(d,smoothstep(R,R-.22,a));}return d;}
   vec3 lin(vec3 c){return pow(c,vec3(2.2));}
   vec3 tone(vec3 c){return pow(clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2));}
   // k.r marks the painted part of the shell, k.g the visor film
   vec3 grade(vec3 c,vec3 k){float L=dot(c,vec3(.3333)),hi=max(0.,L-.75)*.9;c=mix(c,min(c,vec3(1.1))*cA*1.25+max(0.,L-1.15)*.55,k.r);float t=clamp(L*1.5,0.,1.);vec3 G=t<.45?mix(g0,g1,t/.45):mix(g1,g2,(t-.45)/.55);return mix(c,G*(.25+L*1.6)+hi,k.g);}
   void main(){float z=texture(zz,vec2(v.x,1.-v.y)).x;vec2 par=(z-.45)*m*vec2(-.016,.012);
    float e=.0022;float f=field(v);vec2 g=vec2(field(v+vec2(e,0))-field(v-vec2(e,0)),field(v+vec2(0,e))-field(v-vec2(0,e)));
    float s=smoothstep(.30,.36,f),rim=smoothstep(.08,.30,f)*(1.-smoothstep(.34,.70,f));s*=1.-yw.y;rim*=1.-yw.y;vec2 rf=g*rim*.055;
    vec2 a=v+par-rf,b=v+par*.55+rf*.5;a.y=1.-a.y;b.y=1.-b.y;
    vec4 L=texture(hl,a),R=texture(hr,a),T=texture(ht,a);float ca=rim*.0025;
    vec3 c=lin(L.rgb/max(L.a,.004))*w.x+lin(R.rgb/max(R.a,.004))*w.y+lin(T.rgb/max(T.a,.004))*w.z;c=tone(grade(c*2.7,texture(hm,a).rgb))*T.a;
    if(yw.y>.001){vec4 p=mix(texture(ya,vec2(v.x,1.-v.y)),texture(yb,vec2(v.x,1.-v.y)),yw.x);vec3 q=p.rgb*yw.z;c=mix(c,q,yw.y);T.a=mix(T.a,p.a,yw.y);}
    vec4 F=texture(fc,b);F.r=mix(F.r,texture(fc,b+vec2(ca,0)).r,step(.99,F.a));F.rgb*=clamp(w.z*.9+(w.x+w.y)*.1,0.,1.);
    vec4 q=mix(vec4(c,T.a),F,s);vec2 nn=normalize(g+1e-6);float sp=pow(clamp(dot(nn,normalize(vec2(-.6,.8))),0.,1.),2.)*smoothstep(.01,.10,length(g));
    q.rgb+=rim*(sp*.55-.05)*max(q.a,.0);q.rgb+=(h(v*913.+t)-.5)*.012*q.a;o=vec4(clamp(q.rgb,0.,q.a),q.a);}`)};
 const bf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const fbo=(w,h)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const[k,x]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,x);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return{t,f,w,h}},two=(w,h)=>({a:fbo(w,h),b:fbo(w,h),swap(){[this.a,this.b]=[this.b,this.a]}});
 const SW=200,SH=126,vel=two(SW,SH),pr=two(SW,SH),dye=two(560,352),dv=fbo(SW,SH),cu=fbo(SW,SH),E=[1/SW,1/SH];
 const run=(p,dst,tx,un)=>{gl.useProgram(p.pr);let k=0;for(const n in tx){gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,tx[n]);gl.uniform1i(p.u[n],k++)}for(const n in un){const x=un[n],u=p.u[n];if(!u)continue;Array.isArray(x)?(x.length===2?gl.uniform2f(u,...x):gl.uniform3f(u,...x)):gl.uniform1f(u,x)}gl.bindFramebuffer(gl.FRAMEBUFFER,dst?dst.f:null);gl.viewport(0,0,dst?dst.w:W,dst?dst.h:H);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
 const tex=(m,flat)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);for(const[k,x]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,flat===true?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,x);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,m);if(flat!==true)gl.generateMipmap(gl.TEXTURE_2D);return t};
 let T,Y=[];const YN=18,A0=-52,AS_=4,FRONT=(0-A0)/AS_,REST=innerWidth<820?-32:-40;let ya=calm?(REST-A0)/AS_:0,hold=0,away=0;   // pictures of the head, 4 degrees apart; ya is which one is showing
 load=()=>{const yf=still?[]:Array.from({length:YN},(_,i)=>img(`${IMG}y${String(i).padStart(2,'0')}.webp`));const files=['l','r','t','face','z','m'].map(n=>img(`${IMG}${n==='face'?'face':'h-'+n}.webp`));
 Promise.all([...files,...yf].map(ready)).then(()=>{T=files.map(m=>tex(m));Y=yf.filter(m=>m.naturalWidth).map(m=>tex(m,true));started=performance.now();if(still||calm)started-=9e3;size();if(on)requestAnimationFrame(loop);box.classList.add('ready');ghost()})};let begun=false;
 new IntersectionObserver(e=>{const w=on;on=e[e.length-1].isIntersecting;if(on){size();if(!begun){begun=true;load()}}if(on&&!w&&T)requestAnimationFrame(loop)}).observe(hero);
 let lt=0;const flick=(t,a)=>t<a?0:t<a+.05?.8:t<a+.12?.15:t<a+.17?.9:t<a+.24?.35:1;
 function loop(n){if(!on)return;const real=Math.min(.5,(n-lt)/1000||.016);if(n-busy>7000&&n-started>9000&&!still&&open===want){lt=n;requestAnimationFrame(loop);return}   // nothing is moving: rest
  const dt=Math.min(.033,(n-lt)/1000||.016);lt=n;
  sx+=(mx-sx)*(1-Math.exp(-dt*5));sy+=(my-sy)*(1-Math.exp(-dt*5));open+=(want-open)*(still?1:1-Math.exp(-real*(want?1.5:2.4)));if(want&&open>.985)open=1;if(!want&&open<.004)open=0;
  for(const q of splats.splice(0,40)){const c=[q[0],1-q[1]];run(P.splat,vel.b,{a:vel.a.t},{c,k:[q[2]*42,-q[3]*42,0],r:.0032,cap:0});vel.swap();run(P.splat,dye.b,{a:dye.a.t},{c,k:[.55,0,0],r:.0078,cap:1.1});dye.swap()}
  run(P.curl,cu,{u:vel.a.t},{e:E});run(P.vort,vel.b,{u:vel.a.t,w:cu.t},{e:E,dt});vel.swap();run(P.div,dv,{u:vel.a.t},{e:E});
  run(P.adv,pr.b,{a:pr.a.t,u:vel.a.t},{dt:0,f:.8});pr.swap();for(let i=0;i<12;i++){run(P.pres,pr.b,{a:pr.a.t,d:dv.t},{e:E});pr.swap()}
  run(P.grad,vel.b,{a:pr.a.t,u:vel.a.t},{e:E});vel.swap();run(P.adv,vel.b,{a:vel.a.t,u:vel.a.t},{dt,f:Math.exp(-dt*1.5)});vel.swap();run(P.adv,dye.b,{a:dye.a.t,u:vel.a.t},{dt,f:Math.exp(-dt*.42)});dye.swap();
  const s=(n-started)/1000,w=[flick(s,.55)*(1.05-sx*.75),flick(s,.15)*(.95+sx*.75),flick(s,1)*(1-sy*.25)];
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);// where the head looks: at the cursor, straight ahead while the helmet is being wiped or is off, otherwise resting at an angle
  const deg=want||open>.02||n<hold?0:far===null||(away&&n-away>1200)?REST:far<0?-46*clamp((-far-.22)/.55):14*clamp((far-.22)/.3),goal=!calm&&s<.3?0:(Math.round(deg/AS_)*AS_-A0)/AS_;
  if(Y.length===YN){const d=goal-ya;ya+=d*(1-Math.exp(-real*(want||n<hold?9:4.2)));if(Math.abs(goal-ya)<.02)ya=goal;if(ya!==goal)busy=n}else ya=FRONT;
  const k0=Math.min(YN-2,Math.floor(ya)),yo=clamp(Math.abs(ya-FRONT)/.5);
  const H0=PAINT;run(P.show,null,{hm:T[5],ya:Y[k0]||T[2],yb:Y[k0+1]||T[2],hl:T[0],hr:T[1],ht:T[2],fc:T[3],zz:T[4],dy:dye.a.t,vl:vel.a.t},{m:still?[0,0]:[sx,sy],w,yw:[ya-k0,yo,flick(s,.15)],t:n/1000%100,op:open,cA:H0.a,g0:H0.g[0],g1:H0.g[1],g2:H0.g[2]});
  requestAnimationFrame(loop)}
 // if nobody moves, a cursor comes in, wipes across the visor and presses the button
 async function ghost(){if(calm)return;const G=$('#ghost'),wait=ms=>new Promise(r=>setTimeout(r,ms));await wait(3600);if(touched)return;G.style.opacity=1;const c=cv.getBoundingClientRect(),h=box.getBoundingClientRect(),b=btn.getBoundingClientRect(),X=u=>c.left-h.left+c.width*u,Y=u=>c.top-h.top+c.height*u;
  const pts=[[.74,.10],[.36,.26],[.62,.33],[.37,.46],[.60,.56]].map(q=>[X(q[0]),Y(q[1])]).concat([[b.left-h.left+b.width*.55,b.top-h.top+b.height*.5]]);
  for(let i=0;i<pts.length-1;i++){const a=pts[i],q=pts[i+1],D=i===4?950:640,t0=performance.now();for(;;){if(touched)return;const u=clamp((performance.now()-t0)/D),k=u*u*(3-2*u),x=a[0]+(q[0]-a[0])*k,y=a[1]+(q[1]-a[1])*k;G.style.transform=`translate(${x}px,${y}px)`;const cx=(x-X(0))/c.width,cy=(y-Y(0))/c.height;mx=clamp(cx*2-1,-1,1);my=clamp(cy*2-1,-1,1);if(i<4)move(cx,cy);if(u===1)break;await new Promise(requestAnimationFrame)}}
  await wait(250);if(!touched){set(1);await wait(700)}G.style.opacity=0;px=null}
 }
}
})();

(()=>{const $=s=>document.querySelector(s),still=document.documentElement.classList.contains('motion-off'),calm=document.documentElement.classList.contains('still'),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const link=(t,h,c)=>{const a=document.createElement('a');a.textContent=t;a.href=h;a.className=c;return a};
/* ---------- the years ----------
   Everything sits at its real date. m counts months from April 2024.
   m, label under the road (or ''), date, title, words, picture (or null), what the photo should be, lane it belongs to */
{const NOW=clamp((new Date()-new Date(2024,3,1))/2629800000,0,37),END=40;
 const S=[...$('#stops').children].map(e=>({k:e.dataset.k,m:e.dataset.m==='NOW'?NOW:+e.dataset.m,l:e.dataset.l||'',on:(e.dataset.on||'').split(','),date:e.querySelector('time').textContent,title:e.querySelector('h3').textContent,words:[...e.querySelectorAll('p')].map(x=>x.textContent)}));
 const LANES=[['ec','Election Commission',12,NOW,0,4],['cog','COGSASH, student representative',19,NOW,1,7],['ent','Entrepreneurship',22,26,2,8],['gri','Grievance Committee',28,NOW,2,10],['zam','ZAMAC, Head of Outreach',22,32,3,8]],WORK=[[8,10,3],[14,16,5],[26,28,9],[38,40,13]];
 const N=S.length,HERE=N-2,road=$('#road'),world=$('#world'),car=$('#f1'),cv=car.firstElementChild,g=cv.getContext('2d'),stop=$('#stop'),sec=$('#years'),I=s=>{const m=new Image();m.src=s;m.decoding='async';return m};
 stop.hidden=false;$('#stops').hidden=true;
 let base,spin=[],cur=-1,lit=-1,pos=S[HERE].m,goal=pos,v=0,a=0,tilt=0,roll=0,held=false,raf=0,last=0,drawn=null,grab=0,G;
 const el=(c,t,tag='div')=>{const e=document.createElement(tag);e.className=c;if(t)e.textContent=t;world.append(e);return e},dots=[],lanes={};
 // beside the words: his photo when there is one, otherwise the figure that matters at that stop
 const FIG={school:['88.4%','in Class XII'],jgu:['7.9','out of 8, so far'],letters:['2','letters in the first year'],ion:['1','form, in place of files that didn’t match'],election:['JGBS','the school whose student elections we run'],reddys:['5','years of employee costs, 2021 to 2025'],uday25:['2nd','in the IBM batch'],cogsash:['COGSASH','the university’s gender sensitisation committee'],clubs:['200+','members in the Entrepreneurship Club'],roundtable:['23','site visits in seven weeks'],grievance:['Food','and mess committee, for students'],uday26:['3rd','in my batch'],now:['No page one','the paper I’m writing'],open:['June 2027','your company here']},PH=((window.PORTFOLIO||{}).gallery||[]).filter(p=>p.stop);
 function fill(box,s){box.replaceChildren();const p=PH.find(x=>x.stop===s.title);if(p){const m=new Image();m.src=p.src;m.alt=p.alt||p.caption;box.append(m);return}const d=document.createElement('div'),b=document.createElement('b'),t=document.createElement('span');d.className='fig'+(FIG[s.k][0].length>5?' long':'');b.textContent=FIG[s.k][0];t.textContent=FIG[s.k][1];d.append(b,t);box.append(d)}
 const parts=[[el('line'),0,NOW],[el('line rest'),NOW,END],...WORK.map(([f,t,i])=>{const e=el(i===N-1?'work open':'work');return[e,f,t]})],marks=[];
 for(const[y,m]of[['2024',-.4],['2025',9],['2026',21],['2027',33]])marks.push([el('yr',y),m]);
 S.forEach((s,i)=>{const b=el('dot','','button');b.setAttribute('aria-label',s.date+', '+s.title);b.onclick=()=>go(i);dots.push(b);marks.push([b,s.m]);if(s.l)marks.push([el('m',s.l),s.m])});
 for(const[k,n,f,t,row,i]of LANES){const b=el('lane'+(t===NOW?' go':''),n,'button');b.style.top=`calc(var(--floor) + ${98+row*30}px)`;b.onclick=()=>go(i);lanes[k]=b;parts.push([b,f,t])}
 car.setAttribute('aria-valuemax',N-1);
 // on a phone the road is longer than the screen and slides under the car
 const measure=()=>{const W=road.clientWidth,c=car.offsetWidth,e=clamp(W*.05,20,Math.max(64,(W-1280)/2)),w=Math.max(W,1120);G={W,c,w,x0:e,s:(w-2*e)/END}};
 const X=m=>G.x0+m*G.s,at=()=>X(pos)-G.c*(.13+.74*pos/END);
 function lay(){measure();for(const[e,f,t]of parts){e.style.left=X(f)+'px';e.style.width=(t-f)*G.s+'px'}for(const[e,m]of marks)e.style.left=X(m)+'px';world.style.width=G.w+'px';place()}
 function place(){const x=at(),o=clamp(x+G.c/2-G.W/2,0,G.w-G.W);world.style.transform=`translateX(${-o.toFixed(1)}px)`;car.style.transform=`translateX(${(x-o).toFixed(1)}px)`}
 function paint(m){if(m&&m.complete&&m.naturalWidth&&m!==drawn){drawn=m;g.clearRect(0,0,1800,566);g.drawImage(m,0,0,1800,566)}}
 const near=p=>S.reduce((b,s,i)=>Math.abs(s.m-p)<Math.abs(S[b].m-p)?i:b,0);
 function light(i){if(i===lit)return;lit=i;const s=S[i];car.setAttribute('aria-valuenow',i);car.setAttribute('aria-valuetext',s.date+', '+s.title);dots.forEach((d,k)=>k===i?d.setAttribute('aria-current','true'):d.removeAttribute('aria-current'));const on=s.on;for(const k in lanes)lanes[k].classList.toggle('on',on.includes(k))}
 function show(i){light(i);if(i===cur)return;const back=i<cur,s=S[i];cur=i;
  stop.style.setProperty('--d',back?'-22px':'22px');stop.classList.add('turning');clearTimeout(show.t);show.t=setTimeout(()=>{stop.querySelector('time').textContent=s.date;stop.querySelector('h3').textContent=s.title;const w=stop.querySelector('.words');w.querySelectorAll('p,a').forEach(e=>e.remove());s.words.forEach(t=>{const p=document.createElement('p');p.textContent=t;w.append(p)});
   if(i===N-1){const p=document.createElement('p');p.append(link('Ask me about it','mailto:ch.tejith@gmail.com?subject=June%202027','btn btn-primary'));w.append(p)}
   fill(stop.querySelector('.pic'),s,i);
   stop.style.setProperty('--d','0px');stop.classList.remove('turning')},still?0:190)}
 function go(i){goal=S[clamp(i,0,N-1)].m;sec.classList.add('moved');wake()}
 const wake=()=>{if(!raf){last=performance.now();raf=requestAnimationFrame(step)}};
 function step(n){let left=Math.min(.6,(n-last)/1000)||.016;const dt=Math.min(.033,(n-last)/1000)||.016;last=n;const u=G.s-G.c*.74/END,old=v;   // u: pixels the car moves for one month
  if(still){pos=goal;v=0}else if(held){const p=pos+(goal-pos)*(1-Math.exp(-dt*16));v=(p-pos)/dt;pos=p}
  else{ // power, then brakes: it has to slow down in time for the stop
   for(;left>0&&pos!==goal;left-=.033){const dt=Math.min(.033,left);   // small steps, so a slow screen still arrives on time
   const d=goal-pos,s=Math.sign(d),A=26,B=40,want=s*Math.min(21,Math.sqrt(2*B*Math.abs(d))*.94),brake=Math.abs(want)<Math.abs(v)||want*v<0,dv=(brake?B*1.5:A)*dt;v+=clamp(want-v,-dv,dv);const p=pos+v*dt;if((goal-p)*s<=0||(Math.abs(goal-p)<.012&&Math.abs(v)<.8)){pos=goal;v=0}else pos=p}}
  a+=((v-old)/dt-a)*.18;tilt+=(clamp(-a*.020,-.75,.75)-tilt)*.2;                         // nose down under braking, squat on power
  roll+=v*dt*G.s/(G.c*.0595*2*Math.PI)*8;                                                // eight pictures to one turn of the wheel
  const fast=Math.abs(v)*u>26;paint(fast&&spin.length?spin[((Math.floor(roll)%8)+8)%8]:base);const sh=still?0:Math.min(1,Math.abs(v)/20);cv.style.transform=`translateY(${(Math.sin(n*.09)*sh*.7).toFixed(2)}px) rotate(${tilt.toFixed(3)}deg)`;
  place();const c=near(pos);light(c);if(held||Math.abs(goal-pos)<1.6)show(held?c:near(goal));   // the words wait until the car is nearly there
  if(!held&&pos===goal&&Math.abs(tilt)<.01&&Math.abs(a)<.1){a=tilt=0;cv.style.transform='';paint(base);raf=0;return}raf=requestAnimationFrame(step)}
 const drag=e=>(e.clientX-road.getBoundingClientRect().left)/(G.w>G.W?(G.W-G.c)*1.15/END:(G.s-G.c*.74/END));
 car.addEventListener('pointerdown',e=>{held=true;grab=drag(e)-pos;car.setPointerCapture(e.pointerId);sec.classList.add('moved')});
 car.addEventListener('pointermove',e=>{if(held){goal=clamp(drag(e)-grab,0,S[N-1].m);wake()}});
 const drop=()=>{if(!held)return;held=false;goal=S[near(pos+v*.06)].m;wake()};car.addEventListener('pointerup',drop);car.addEventListener('pointercancel',drop);
 car.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(d){e.preventDefault();go(near(goal)+d)}else if(e.key==='Home'){e.preventDefault();go(0)}else if(e.key==='End'){e.preventDefault();go(N-1)}});
 let seen=false;const wheels=()=>{spin=Array.from({length:8},(_,i)=>I(`${IMG}s${i}.webp`));return Promise.all(spin.map(m=>m.decode?m.decode().catch(()=>{}):0))};
 const dress=()=>{const b=I(`${IMG}car.webp`);b.onload=()=>{base=b;if(!raf)paint(base)};if(seen)wheels()};dress();
 new ResizeObserver(()=>road.clientWidth&&lay()).observe(road);show(HERE);lay();
 new IntersectionObserver((e,o)=>{if(!e[0].isIntersecting)return;o.disconnect();seen=true;if(!calm){pos=0;place()}wheels().then(()=>{if(!calm&&!sec.classList.contains('moved')){goal=S[HERE].m;wake()}})},{threshold:.4}).observe(road);
}
})();
})();
