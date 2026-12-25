
'use strict'
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const ease='cubic-bezier(.20,.74,.22,1)'
const menu=$('.menu'), nav=$('nav')
function menuState(open){
 nav.classList.toggle('open',open)
 menu.setAttribute('aria-expanded',String(open))
 menu.setAttribute('aria-label',open?'Close menu':'Open menu')
 if(open)nav.querySelector('a').focus({preventScroll:true})
}
menu.onclick=()=>menuState(!nav.classList.contains('open'))
nav.addEventListener('click',()=>menuState(false))
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){menuState(false);menu.focus()}})
for(const c of all('.ts-button')){
 const inner=document.createElement('span')
 inner.textContent=c.textContent
 c.replaceChildren(inner)
}
function modal(d){
 menuState(false)
 d.showModal()
}
function revealStep(panel,direction=1){
 panel.hidden=false
 if(reduced.matches)return
 panel.getAnimations().forEach(animation=>animation.cancel())
 panel.animate([{opacity:.4,transform:'translateX('+direction*14+'px)'},{opacity:1,transform:'none'}],{duration:230,easing:ease})
}
for(const b of all('[data-open]'))b.onclick=()=>modal(document.getElementById(b.dataset.open))
for(const b of all('.close'))b.onclick=()=>b.closest('dialog').close()
const form=$('#request'),result=$('.result')
form.addEventListener('change',()=>{
 const question={'A custom website':'What would you like your new site to do for your business?','An online store':'What will you sell, and where?','A web app':'What problem will your app solve?','A brand identity':'Where will customers see the brand?'}
 $('#question').textContent=question[form.need.value]||'What would you like the project to achieve?'
})
form.onsubmit=e=>{
 e.preventDefault()
 if(!form.goal.value.trim()){form.goal.focus();return}
 const body=[form.need.value,form.goal.value.trim()].join('\n\n')
 $('.result p').textContent=body
 form.hidden=true
 revealStep(result)
 result.elements.namedItem('name').focus()
 $('#brief').scrollTop=0
}
$('#edit').onclick=()=>{result.hidden=true;revealStep(form,-1);form.goal.focus()}

function mountEnquiry(panel,sent,brief=false){
 const error=panel.querySelector('.form-error')
 const button=panel.querySelector('button[type=submit]'),text=button.querySelector('span')
 const label=text.textContent
 const fields=panel.querySelectorAll('.field input,.field textarea')
 let pending
 function check(field){
  const value=field.value.trim()
  let message=''
  if(field.required&&!value)message='Please enter your '+field.name+'.'
  if(field.type==='tel'&&value&&!/^[+()\d.\s-]+$/.test(value))message='Use a phone number with its area or country code.'
  if(field.type==='tel'&&value&&value.replace(/\D/g,'').length<5)message='Please enter a complete phone number.'
  field.setCustomValidity(message)
 }
 fields.forEach(field=>field.addEventListener('input',()=>check(field)))
 panel.addEventListener('submit',async event=>{
  event.preventDefault()
  if(button.disabled||panel.elements.botcheck.checked)return
  fields.forEach(check)
  if(!panel.reportValidity())return
  const data=Object.fromEntries([...fields].map(field=>[field.name,field.value.trim()]))
  data.source=brief?'Project':'Contact'
  data.page=location.pathname
  if(brief){
   data.need=form.need.value
   data.message=form.goal.value.trim()
  }
  // A network timeout may mean the site already received the message.
  // Keep its ID on retry until a field actually changes.
  const body=JSON.stringify(data)
  if(pending?.body!==body)pending={body,id:crypto.randomUUID()}
  for(const field of fields)field.readOnly=true
  if(brief)$('#edit').disabled=true
  button.disabled=true
  text.textContent='Sending…'
  error.hidden=true
  panel.setAttribute('aria-busy','true')
  const request=new AbortController()
  const timeout=setTimeout(()=>request.abort(),20000)
  try{
   const response=await fetch(panel.action,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...data,id:pending.id}),signal:request.signal
   })
   if(!response.ok||(await response.json()).success!==true)throw new Error('Submission failed')
   pending=null
   panel.reset()
   if(brief){
    form.reset()
    form.dispatchEvent(new Event('change'))
   }
   panel.hidden=true
   revealStep(sent)
   sent.querySelector('h2').focus()
  }catch{
   error.hidden=false
   error.scrollIntoView({block:'nearest'})
  }finally{
   clearTimeout(timeout)
   for(const field of fields)field.readOnly=false
   panel.removeAttribute('aria-busy')
   if(brief)$('#edit').disabled=false
   button.disabled=false
   text.textContent=label
  }
 })
 sent.querySelector('button').onclick=()=>{
  sent.hidden=true
  const target=brief?form:panel
  revealStep(target,-1)
  target.querySelector('input:not([hidden])').focus()
 }
}
mountEnquiry(result,$('.brief-received'),true)
const contactForm=$('#contact-form')
if(contactForm)mountEnquiry(contactForm,$('.contact-body .sent'))

function mountPreview(space){
 const screen=space.querySelector('.preview-screen'),poster=screen.querySelector('source')
 const controls=all('.preview-bar [data-size]')
 const message=space.querySelector('[role=status]'),retry=space.querySelector('button')
 const url=$('.preview-bar a').href
 let frame,timer,device

 // Scale the layout inside the original artwork bounds, independent of the page.
 function fit(){
  const {clientWidth:w,clientHeight:h}=space
  if(!w||!h)return
  const width=device==='phone'?390:Math.max(w,1280)
  const scale=Math.min(1,w/width)
  const height=Math.floor(h/scale)
  screen.style.width=width+'px'
  screen.style.height=height+'px'
  screen.style.transform='scale('+scale+')'
 }
 function select(size){
  device=size
  for(const b of controls)b.setAttribute('aria-pressed',String(b.dataset.size===device))
  poster.media=device==='phone'?'all':'not all'
  fit()
 }
 for(const b of controls)b.onclick=()=>select(b.dataset.size)

 function dispose(){
  clearTimeout(timer)
  frame?.remove()
  frame=null
 }
 function unavailable(text){
  dispose()
  message.textContent=text
  retry.hidden=false
 }
 function load(){
  dispose()
  space.classList.remove('ready')
  retry.hidden=true
  if(!navigator.onLine)return unavailable('You’re offline. Showing a screenshot.')
  message.textContent='Loading live site…'
  frame=$('.preview-group template').content.firstElementChild.cloneNode()
  frame.src=url
  frame.inert=true
  frame.onload=event=>{
   if(event.target!==frame)return
   clearTimeout(timer)
   space.classList.add('ready')
   frame.inert=false
   message.textContent=''
  }
  frame.onerror=event=>{
   if(event.target===frame)unavailable('The preview couldn’t load.')
  }
  timer=setTimeout(()=>unavailable('The site took too long to load.'),20000)
  screen.append(frame)
 }
 retry.onclick=load
 select(matchMedia('(max-width: 820px)').matches?'phone':'desktop')
 if(window.ResizeObserver)new ResizeObserver(fit).observe(space)
 else window.addEventListener('resize',fit)
 load()
}

function mountCase(){
 const preview=$('#inspect')
 if(preview)mountPreview(preview)
 const pack=$('#pack'),mix=$('[data-mix]')
 if(mix)mix.onclick=()=>{
  const set=mix.getAttribute('aria-pressed')!=='true'
  mix.setAttribute('aria-pressed',String(set))
  mix.firstElementChild.textContent=set?'Reset the mix':'Mix the flavours'
  pack.src=set?'assets/pw-three.webp':'assets/pw-one.webp'
  pack.alt=set?'All three flavours selected':'First tin selected'
  if(!reduced.matches)pack.animate([{transform:'translateY(9px)'},{transform:'none'}],{duration:310,easing:ease})
 }
}

function mountServices(){
 const tabs=all('.service-options [role="tab"]')
 const panels=tabs.map(t=>document.getElementById(t.getAttribute('aria-controls')))
 function select(tab){
  if(tab.getAttribute('aria-selected')==='true')return
  tabs.forEach((t,i)=>{
   t.setAttribute('aria-selected',String(t===tab))
   t.tabIndex=t===tab?0:-1
   panels[i].inert=t!==tab
   panels[i].setAttribute('aria-hidden',String(t!==tab))
  })
 }
 tabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>select(tab))
  tab.addEventListener('focus',()=>select(tab))
  tab.addEventListener('pointerenter',event=>{
   if(event.pointerType==='mouse'&&!$('#services :focus-visible'))select(tab)
  })
  tab.addEventListener('keydown',event=>{
   const next={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:tabs.length-1}[event.key]
   if(next===undefined)return
   event.preventDefault()
   tabs[(next+tabs.length)%tabs.length].focus()
  })
 })
}

function mountFan(work,gallery,step){
 // Deal the prints once, after the hero has released. Deep links and a
 // restored scroll position should arrive at a ready-to-use gallery.
 if(!reduced.matches&&!location.hash&&'IntersectionObserver' in window&&work.getBoundingClientRect().top>=innerHeight){
  gallery.classList.add('stacked')
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.intersectionRatio>=.2))spread()
  },{threshold:.2})
  function spread(){
   gallery.classList.remove('stacked')
   observer.disconnect()
   gallery.removeEventListener('focusin',spread)
   reduced.removeEventListener('change',spread)
  }
  observer.observe(gallery.querySelector('[data-position="0"]'))
  gallery.addEventListener('focusin',spread)
  reduced.addEventListener('change',spread)
 }

 // Keep a tap on the original link. Let the browser own vertical pan and
 // pinch, and only commit a horizontal drag on release.
 let drag=null,swiped=false
 gallery.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  swiped=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,limit:Math.min(110,gallery.clientWidth*.15)}
  e.target.setPointerCapture(e.pointerId)
 }
 gallery.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!swiped){
   if(Math.max(Math.abs(dx),Math.abs(dy))<7)return
   swiped=true
   if(Math.abs(dx)<Math.abs(dy)*1.25){drag=null;return}
  }
  if(reduced.matches)return
  const pull=Math.tanh(dx/drag.limit)
  gallery.classList.add('dragging')
  gallery.style.setProperty('--pull',pull*drag.limit+'px')
  gallery.style.setProperty('--lean',pull*5+'deg')
 }
 function release(e){
  if(!drag||e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  drag=null
  gallery.classList.remove('dragging')
  gallery.style.removeProperty('--pull')
  gallery.style.removeProperty('--lean')
  if(e.type==='pointerup'&&Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.25){
   swiped=true
   step(-Math.sign(dx))
  }
 }
 gallery.onpointerup=gallery.onpointercancel=gallery.onlostpointercapture=release
 gallery.addEventListener('click',e=>{if(swiped&&e.detail>0)e.preventDefault()})
}

function mountHome(){
 mountServices()
 const track=$('.sequence'),pin=$('.pin'),opening=$('.Aperture'),work=$('#work')
 const curtain=opening.querySelector('.gates'),left=curtain.querySelector('.curve'),right=curtain.querySelector('.step'),ember=curtain.querySelector('.ember')
 const letters=$('h1'),show=$('.Aperture .show')
 const gallery=$('.gallery'),prints=all('.print'),primary=$('.openprint'),cta=$('.toProject')
 const compact=matchMedia('(max-width:820px)')
 const clamp=x=>Math.min(1,Math.max(0,x))
 function smooth(x){x=clamp(x);return x*x*(3-2*x)}
 let range=0,enabled=false,active=0,last=-1,request=0
 function choose(step){
  active=(active+step+prints.length)%prints.length
  prints.forEach((card,j)=>{
   const pos=(j-active+7)%5-2
   card.dataset.position=String(pos)
   card.tabIndex=(compact.matches&&Math.abs(pos)>1)?-1:0
  })
  const target=prints[active]
  primary.href=cta.href=target.href
  const title=primary.querySelector('strong'),category=primary.querySelector('small')
  const changed=category.textContent!==target.dataset.category
  title.textContent=target.getAttribute('aria-label')
  if(changed)category.textContent=target.dataset.category
  $('.legend span').textContent='0'+(active+1)+' / 05'
  for(const label of [title,category]){
   label.getAnimations().forEach(animation=>animation.cancel())
   if(!step||reduced.matches||(label===category&&!changed))continue
   label.animate([{opacity:.2,transform:'translateX('+step*18+'px)'},{opacity:1,transform:'none'}],
    {duration:label===title?330:390,easing:ease})
  }
 }
 $('.prev').onclick=()=>choose(-1)
 $('.forward').onclick=()=>choose(1)
 // The inner curve and steps keep their original control points as the outer
 // contours enter the frame. The final proportions use the studio 96 × 100 artwork.
 function shape(left,x,y,dx,dy,edge,offset){
  const pt=(a,b)=>(x+a*dx).toFixed(2)+' '+(y+b*dy).toFixed(2)
  const inner=(a,b)=>pt(a+(left?-offset:offset),b)
  if(left)return 'M '+inner(-22,0)+' C '+inner(-22,17)+' '+inner(-17,28)+' '+inner(-4,36)+' L '+inner(-4,64)+' C '+inner(-17,72)+' '+inner(-22,83)+' '+inner(-22,100)+' L '+pt(-48-edge,100)+' C '+pt(-48-edge,77)+' '+pt(-40-edge,61)+' '+pt(-27-edge,50)+' C '+pt(-40-edge,39)+' '+pt(-48-edge,23)+' '+pt(-48-edge,0)+' Z'
  return 'M '+inner(24,0)+' L '+inner(24,17)+' L '+inner(14,17)+' L '+inner(14,33)+' L '+inner(4,33)+' L '+inner(4,67)+' L '+inner(14,67)+' L '+inner(14,83)+' L '+inner(24,83)+' L '+inner(24,100)+' L '+pt(48+edge,100)+' L '+pt(48+edge,76)+' L '+pt(38+edge,76)+' L '+pt(38+edge,61)+' L '+pt(27+edge,61)+' L '+pt(27+edge,39)+' L '+pt(38+edge,39)+' L '+pt(38+edge,24)+' L '+pt(48+edge,24)+' L '+pt(48+edge,0)+' Z'
 }
 const faces=[left,right].map(side=>Array.from(side.querySelectorAll('svg'),svg=>[...svg.querySelectorAll('path')]))
 const figure=opening.querySelector('.hero-x'),shade=opening.querySelector('.edge-shade')
 // A wide navigation layout can still be a short touch screen after unfolding.
 // Choose the renderer independently of the navigation breakpoint.
 const layered=matchMedia('(pointer:coarse), (max-width:820px), (max-height:659px)')
 const pinSize=matchMedia('(min-height:320px) and (max-height:1450px)')
 const nativeScroll=CSS.supports('animation-timeline:view()')&&CSS.supports('animation-range:contain')&&CSS.supports('view-timeline-inset:0px 0px')
 let stageWidth=0,stageHeight=0,scaleX=1,scaleY=1,native=false
 // Draw the complete mobile x once. Its containing layer scales as a unit.
 for(const [side,pair] of faces.entries()){
  for(const [i,path] of pair[1].entries()){
   path.setAttribute('d',shape(side===0,195,0,4.8,8.44,0,i*3.92))
  }
 }
 function shrinkDesktop(t,p){
  const size=Math.min(stageHeight*.357,stageWidth*.436)
  const ux=9*(1-t)+t*size*14.4/stageWidth
  const uy=9*(1-t)+t*size*9/stageHeight
  const extra=(1-smooth((p-.13)/.55))*62
  const pitch=3.62*t+(1-t)*49/9
  for(let side=0;side<2;side++){
   const paths=faces[side][0]
   for(let i=0;i<paths.length;i++){
    paths[i].setAttribute('d',shape(side===0,720,(900-100*uy)/2,ux,uy,extra,i*pitch))
    paths[i].setAttribute('stroke-width',(i===0?2:1.25)*(1-t*.30))
   }
  }
 }
 function draw(){
  request=0
  const p=enabled?clamp(window.scrollY/range):0
  if(p===last)return
  last=p
  const leave=smooth(p/.49)
  if(show.inert!==(leave>.89))show.inert=leave>.89
  if(p>.15&&nav.classList.contains('open'))menuState(false)
  if(native)return
  const t=smooth((p-.015)/.985)
  if(layered.matches){
   shade.style.opacity=1-leave
   figure.style.transform='scale('+(1+(scaleX-1)*t)+','+(1+(scaleY-1)*t)+')'
  }else shrinkDesktop(t,p)
  ember.style.transform='scale('+(1+.07*t)+') translateY('+(-4*t)+'%)'
  ember.style.opacity=String(1-.19*t)
  show.style.opacity=1-leave
  letters.style.transform='translateY('+(-22*leave)+'px) scale('+(1-leave*.94*.18)+')'
 }
 function go(dest,instant=false){
  menuState(false)
  let el=dest==='#work'?work:opening
  let y=el===opening?0:work.getBoundingClientRect().top+scrollY
  window.scrollTo({top:y,behavior:instant||reduced.matches?'instant':'smooth'})
 }
 // Listen to the pinned frame itself. A phone toolbar resize should never
 // rebuild the carousel, reset the slide, or trigger extra layout on scroll.
 function layout(){
  const previousRange=range
  enabled=!reduced.matches&&pinSize.matches
  track.classList.toggle('enabled',enabled)
  track.classList.toggle('layered',layered.matches)
  native=enabled&&layered.matches&&nativeScroll
  track.classList.toggle('native-scroll',native)
  stageWidth=pin.clientWidth;stageHeight=pin.clientHeight
  range=Math.max(1,track.offsetHeight-stageHeight)
  // When folding or rotating, the same scroll offset can skip the rest of
  // the animation. Only restore progress while inside the pinned sequence.
  if(enabled&&layered.matches&&range!==previousRange&&last>0&&last<1){
   window.scrollTo({top:Math.round(last*range),behavior:'instant'})
  }
  const size=Math.min(stageHeight*.357,stageWidth*.436)
  scaleX=size/(stageWidth*480/390)
  scaleY=size/stageHeight
  if(native){
   figure.style.setProperty('--end-x',scaleX)
   figure.style.setProperty('--end-y',scaleY)
  }
  if(native||!layered.matches)figure.style.removeProperty('transform')
  if(native)for(const el of [show,letters,ember,shade]){
   el.style.removeProperty('transform')
   el.style.removeProperty('opacity')
  }
  last=-1
  draw()
 }
 function onScroll(){
  if(!enabled||request)return
  if((last===1&&scrollY>=range)||(last===0&&scrollY<=0))return
  request=requestAnimationFrame(draw)
 }
 window.addEventListener('scroll',onScroll,{passive:true})
 if('ResizeObserver' in window)new ResizeObserver(layout).observe(track)
 else window.addEventListener('resize',layout)
 reduced.addEventListener('change',layout)
 pinSize.addEventListener('change',layout)
 layered.addEventListener('change',layout)
 compact.addEventListener('change',()=>{choose(0);layout()})
 choose(0)
 for(const a of all('a[href="#work"],a[href="#top"]'))a.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
  e.preventDefault()
  const keyboard=e.detail===0
  go(a.hash,keyboard)
  if(keyboard){draw();(a.hash==='#work'?work:$('.marklink')).focus({preventScroll:true})}
 }
 window.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||$('dialog[open]'))return
  const bounds=work.getBoundingClientRect()
  if(bounds.bottom<innerHeight*.4||bounds.top>innerHeight*.6)return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault()
   choose(e.key==='ArrowRight'?1:-1)
   if(e.target.closest('.gallery'))prints[active].focus({preventScroll:true})
  }
 })
 layout()
 mountFan(work,gallery,choose)
 if(location.hash==='#work')go('#work',true)
 window.addEventListener('pageshow',e=>{if(e.persisted){layout();return}if(location.hash==='#work')go('#work',true)})
}
if($('.sequence'))mountHome()
else mountCase()
