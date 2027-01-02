// Small things every page shares: a skip link, the light and dark switch, reading options and the quick website check.
(()=>{const K='tejith-pro-v1',d=document.documentElement,$=s=>document.querySelector(s);
 const get=()=>{try{return JSON.parse(localStorage.getItem(K))||{}}catch(e){return{}}},put=o=>{try{localStorage.setItem(K,JSON.stringify(Object.assign(get(),o)))}catch(e){}};
 try{localStorage.removeItem('tejith-admin-key')}catch(e){} // an old version of the admin page could leave its key behind
 const skip=$('.skip');if(skip)skip.addEventListener('click',e=>{const m=$('main');if(!m)return;e.preventDefault();m.tabIndex=-1;m.focus({preventScroll:true});scrollTo({top:Math.max(0,m.getBoundingClientRect().top+scrollY-90),behavior:'instant'})});
 const t=$('.sb-theme:not(.sb-read)');
 if(t){const name=()=>t.setAttribute('aria-label',d.dataset.theme==='light'?'Switch to dark mode':'Switch to light mode');name();t.addEventListener('click',()=>{d.dataset.theme=d.dataset.theme==='light'?'dark':'light';name();put({theme:d.dataset.theme})})}
 const r=$('.sb-read'),p=$('#sbRead');
 if(r&&p){const shut=f=>{if(p.hidden)return;p.hidden=true;r.setAttribute('aria-expanded','false');if(f)r.focus()};
  const show=()=>p.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.zoom?+b.dataset.zoom===(get().zoom||1):b.dataset.contrast===(get().contrast||'std'))));show();
  r.addEventListener('click',()=>{p.hidden=!p.hidden;r.setAttribute('aria-expanded',String(!p.hidden));if(!p.hidden)p.querySelector('button').focus()});
  p.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.zoom){put({zoom:+b.dataset.zoom});d.style.setProperty('--zoom',b.dataset.zoom)}else{put({contrast:b.dataset.contrast});d.dataset.contrast=b.dataset.contrast}show()});
  addEventListener('keydown',e=>{if(e.key==='Escape')shut(true)});addEventListener('pointerdown',e=>{if(!p.contains(e.target)&&!r.contains(e.target))shut()})}
 const q=$('[data-quick]');
 if(q)q.addEventListener('submit',e=>{e.preventDefault();const i=q.querySelector('input'),v=i.value.trim();if(!/\.[a-z]{2,}/i.test(v)){q.querySelector('.msg').textContent='Enter a web address, such as example.com.';i.setAttribute('aria-invalid','true');return i.focus()}location.href='/geo-check.html?url='+encodeURIComponent(v)});
})();
