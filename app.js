const $=s=>document.querySelector(s)
const video=$('video'), preview=$('#preview'), camera=$('#camera'), input=$('input')
let stream, selected=-1, pending=0
const photos=[]
function display(){
  const live=!!stream, has=photos.length>0
  $('#sample').hidden=live||has
  video.hidden=!live
  preview.hidden=live||!has
  $('#guides').hidden=has&&!live
  $('#stop').hidden=!live
  $('#review').hidden=!has
  $('#order').hidden=live
  $('#earlier').disabled=selected<=0
  $('#later').disabled=selected===photos.length-1
  $('#build').textContent=live?'Finish and read receipt':'Read receipt'
  $('#remove').hidden=live
  $('#camera span').textContent=live?'Capture':'Open camera'
  $('#title').textContent=live?'Frame the receipt':has?'Review section '+(selected+1):'Start at the top'
  $('#hint').textContent=has?'Overlap the previous section by a few lines. Include the total in your last shot.':'Keep both edges in view. Overlap each photo by a few lines as you move down.'
  $('#count').textContent=photos.length+' section'+(photos.length===1?'':'s')
  if(has) preview.src=photos[selected].url
  else preview.removeAttribute('src')
  $('#strip').replaceChildren(...photos.map(({thumb},i)=>{
    const b=document.createElement('button'), img=new Image()
    img.src=thumb
    img.alt='Review section '+(i+1)
    b.append(img)
    b.setAttribute('aria-pressed',String(i===selected))
    b.onclick=()=>{selected=i;stop()}
    return b
  }))
  if(has) $('#strip').scrollLeft=Math.max(0,selected*63-125)
}
function stop(){
  pending++
  stream?.getTracks().forEach(t=>t.stop())
  stream=null
  video.srcObject=null
  display()
}
function notify(msg){$('#notice').textContent=msg}
async function add(blob){
  if(!blob) throw Error()
  const url=URL.createObjectURL(blob)
  const img=new Image()
  img.src=url
  try{await img.decode()}catch(err){URL.revokeObjectURL(url);throw err}
  const small=document.createElement('canvas')
  small.width=110;small.height=136
  small.getContext('2d').drawImage(img,0,0,110,136)
  selected=photos.push({url,blob,thumb:small.toDataURL('image/jpeg',.8)})-1
  display()
}
camera.onclick=async()=>{
  notify('')
  camera.disabled=true
  const ticket=++pending
  try{
    if(stream){
      const canvas=document.createElement('canvas')
      canvas.width=video.videoWidth
      canvas.height=video.videoHeight
      if(!canvas.width) throw Error()
      canvas.getContext('2d').drawImage(video,0,0)
      await add(await new Promise(done=>canvas.toBlob(done,'image/jpeg',.96)))
      notify('')
    }else{
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}}})
      if(ticket!==pending){media.getTracks().forEach(t=>t.stop());return}
      stream=media
      video.srcObject=media
      display()
      await video.play()
      media.getVideoTracks()[0].onended=()=>{if(stream===media)stop()}
    }
  }catch(e){
    if(ticket===pending){stop();notify('Camera unavailable. Check camera permissions or use Add photos.')}
  }finally{camera.disabled=false}
}
$('#stop').onclick=stop
$('#import').onclick=()=>{stop();input.click()}
input.onchange=async()=>{
  notify('')
  $('#build').disabled=camera.disabled=$('#import').disabled=true
  for(const f of Array.from(input.files)){
    try{await add(f)}catch{notify('One photo could not be opened. Try a JPEG.')}
  }
  input.value=''
  $('#build').disabled=camera.disabled=$('#import').disabled=false
}
$('#remove').onclick=()=>{
  URL.revokeObjectURL(photos.splice(selected,1)[0].url)
  selected=Math.min(selected,photos.length-1)
  display()
}
$('#save').onclick=async()=>{
  const {blob,url}=photos[selected]
  const file=new File([blob],blob.name||'section-'+(selected+1)+'.jpg',{type:blob.type})
  try{
    if(navigator.canShare?.({files:[file]})) await navigator.share({files:[file]})
    else{
      const a=document.createElement('a')
      a.href=url;a.download=file.name;a.click()
    }
  }catch(e){if(e.name!=='AbortError')notify('Could not save this photo.')}
}
$('#help').onclick=()=>{stop();$('#instructions').showModal()}
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
async function offline(){
  try{
    const reg=await navigator.serviceWorker.register('./sw.js')
    if(!reg.active)await navigator.serviceWorker.ready
    $('#status').textContent='Offline ready'
  }catch{$('#status').textContent='Online only'}
}
offline()


