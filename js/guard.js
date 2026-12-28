// The browser's right-click menu is off. In its place: a small menu with the few things a visitor actually needs.
// Text boxes keep the normal menu, so pasting still works. Touch screens are left alone, except on pictures.
(()=>{const D=window.PORTFOLIO||{},me=D.person||{},CV='/assets/Chennuru_Tejith_CV.pdf';let box=null,back=null;
 const mail=me.email||['ch.tejith','gmail.com'].join('@');
 const shut=()=>{if(!box)return;const f=box.contains(document.activeElement);box.remove();box=null;if(f&&back&&back.focus)back.focus()};
 const copy=(b,text)=>{const done=ok=>{b.textContent=ok?'Copied':text;setTimeout(shut,ok?700:4000)};navigator.clipboard?navigator.clipboard.writeText(text).then(()=>done(true),()=>done(false)):done(false)};
 const item=(t,fn)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.textContent=t;b.onclick=()=>fn(b);return b};
 addEventListener('contextmenu',e=>{const t=e.target instanceof Element?e.target:document.body;
  if(t.closest('input,textarea,select,[contenteditable="true"]'))return;
  if(e.pointerType==='touch'){if(t.closest('img,canvas,.portrait,.track-car'))e.preventDefault();return}
  e.preventDefault();shut();back=document.activeElement;const a=t.closest('a[href]'),picked=String(getSelection()).trim();
  box=document.createElement('div');box.className='rc';box.setAttribute('role','menu');box.setAttribute('aria-label','Page menu');
  if(a)box.append(item('Open link in a new tab',()=>{open(a.href,'_blank','noopener');shut()}));
  if(picked)box.append(item('Copy selected text',b=>copy(b,picked)));
  box.append(item('Copy my email',b=>copy(b,mail)),item('Copy link to this page',b=>copy(b,location.href)),item('Open my CV',()=>{open(CV,'_blank','noopener');shut()}));
  document.body.append(box);const w=box.offsetWidth,h=box.offsetHeight,x=e.clientX,y=e.clientY;box.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';box.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px';box.firstChild.focus({preventScroll:true})});
 addEventListener('pointerdown',e=>{if(box&&!box.contains(e.target))shut()},true);addEventListener('scroll',shut,{passive:true});addEventListener('blur',shut);addEventListener('resize',shut);
 addEventListener('keydown',e=>{if(!box)return;if(e.key==='Escape'){e.stopPropagation();return shut()}const d={ArrowDown:1,ArrowUp:-1}[e.key];if(e.key==='Tab')return shut();if(!d)return;e.preventDefault();const k=[...box.children],i=k.indexOf(document.activeElement);k[(i+d+k.length)%k.length].focus()},true);
 addEventListener('dragstart',e=>{if(e.target instanceof Element&&e.target.closest('img')&&!e.target.closest('#admin'))e.preventDefault()});
})();
// the light and dark switch, and the quick website check, on the pages outside the home page
(()=>{const t=document.querySelector('.sb-theme'),q=document.querySelector('[data-quick]'),K='tejith-pro-v1',d=document.documentElement;
 if(t){const name=()=>t.setAttribute('aria-label',d.dataset.theme==='light'?'Switch to dark mode':'Switch to light mode');name();
  t.addEventListener('click',()=>{d.dataset.theme=d.dataset.theme==='light'?'dark':'light';name();try{const s=JSON.parse(localStorage.getItem(K))||{};s.theme=d.dataset.theme;localStorage.setItem(K,JSON.stringify(s))}catch(e){}})}
 if(q)q.addEventListener('submit',e=>{e.preventDefault();const i=q.querySelector('input'),v=i.value.trim();if(!/\.[a-z]{2,}/i.test(v)){q.querySelector('.msg').textContent='Enter a web address, such as example.com.';i.setAttribute('aria-invalid','true');return i.focus()}location.href='/geo-check.html?url='+encodeURIComponent(v)});
})();
