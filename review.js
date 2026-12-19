const busy=$('#busy'),edit=$('#edit')
let receipt,order=[],filtered=false,activeWorker
function move(delta){
  const to=selected+delta
  if(to<0||to>=photos.length)return
  photos.splice(to,0,photos.splice(selected,1)[0])
  selected=to
  display()
}
$('#earlier').onclick=()=>move(-1)
$('#later').onclick=()=>move(1)
function showResult(show){
  document.body.classList.toggle('reviewing',show)
  $('#results').hidden=!show
  window.scrollTo(0,0)
}
$('#back').onclick=()=>showResult(false)
async function analyse(worker,photo){
  const img=new Image()
  img.src=photo.url
  await img.decode()
  const canvas=document.createElement('canvas')
  canvas.width=960
  canvas.height=Math.min(2560,Math.round(img.height*960/img.width))
  const ctx=canvas.getContext('2d')
  ctx.drawImage(img,0,0,960,canvas.height)
  const frame=ctx.getImageData(0,0,960,canvas.height)
  canvas.width=canvas.height=1
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>fail('Scan timed out. Try a smaller section.'),180000)
    function fail(msg){clearTimeout(timer);reject(Error(msg))}
    worker.onerror=()=>fail('Could not load the OCR worker. Reopen online and try again.')
    worker.onmessage=({data})=>{
      clearTimeout(timer)
      if(data.error)fail('OCR failed. '+data.error.slice(0,120))
      else resolve(data)
    }
    if(worker!==activeWorker)return fail('Cancelled')
    worker.postMessage(frame,[frame.data.buffer])
  })
}
function cancel(){
  activeWorker?.terminate()
  activeWorker=null
  busy.close()
}
$('#cancel').onclick=cancel
busy.oncancel=cancel
$('#build').onclick=async()=>{
  stop()
  notify('')
  if(receipt&&order.length===photos.length&&order.every((p,i)=>photos[i]===p)){
    showResult(true);return
  }
  if(receipt&&!confirm('Rebuild from the new photo order? This replaces manual edits.'))return
  const progress=$('progress')
  progress.max=photos.length;progress.value=0
  busy.showModal()
  let worker
  try{
    activeWorker=worker=new Worker('./ocr.js')
    for(const [i,photo] of photos.entries()){
      $('#progress').textContent='Reading photo '+(i+1)+' of '+photos.length
      if(!photo.scan)photo.scan=await analyse(worker,photo)
      if(worker!==activeWorker)return
      progress.value=i+1
    }
    receipt=combine(photos.map(p=>p.scan))
    order=photos.slice()
    if(!receipt.rows.length){receipt=null;throw Error('No items detected. Try an upright close-up with both columns visible.')}
    filtered=false
    $('#printed').value=receipt.total
    $('#warnings').textContent=receipt.warnings.join(' ')
    render()
    showResult(true)
  }catch(err){if(worker===activeWorker)notify(err.message)}
  finally{if(worker===activeWorker)cancel()}
}
const cents=t=>/^-?\d+([.,]\d{1,2})?$/.test(t)?Math.round(Number(t.replace(',','.'))*100):null
const flagged=r=>r.weak||!r.number||!r.name||cents(r.price)===null
function balance(){
  const rows=receipt.rows
  const sum=rows.reduce((s,r)=>s+(cents(r.price)||0),0)
  const target=cents($('#printed').value)
  const missing=rows.filter(r=>cents(r.price)===null).length
  $('#sum').textContent='£'+(sum/100).toFixed(2)
  $('#stats').textContent=rows.length+' lines · '+rows.filter(flagged).length+' flagged · '+receipt.joins.length+' joins'
  $('#balance').textContent=missing?missing+' missing prices · subtotal only':target===null?'Enter the printed total to check the sum.':target===sum?'Sum matches. Check descriptions and joins.':'Difference £'+(Math.abs(target-sum)/100).toFixed(2)
}
$('#printed').oninput=balance
function render(){
  balance()
  $('#filter').textContent=filtered?'Show all':'Check flagged'
  const list=$('#lines')
  list.replaceChildren()
  receipt.rows.forEach((r,i)=>{
    if(filtered&&!flagged(r))return
    const btn=document.createElement('button')
    if(flagged(r))btn.className='flag'
    for(const text of [i+1,r.name||'Missing description',r.price||'—',r.number+' · '+(r.source?'Photo '+r.source:'Manual')+(flagged(r)?' · Check':'')]){
      const span=document.createElement('span')
      span.textContent=text;btn.append(span)
    }
    btn.onclick=()=>openLine(i,false)
    list.append(btn)
  })
  if(filtered&&!list.children.length)list.textContent='No flagged lines.'
}
$('#filter').onclick=()=>{filtered=!filtered;render()}
function openLine(i,adding){
  const r=adding?{}:receipt.rows[i]
  $('#lineTitle').textContent=(adding?'Add line ':'Line ')+(i+1)
  $('#code').value=r.number||''
  $('#description').value=r.name||''
  $('#price').value=r.price||''
  $('#source').hidden=!r.source
  if(r.source){
    const img=new Image()
    img.onload=()=>{
      const canvas=document.createElement('canvas')
      canvas.width=960;canvas.height=146
      canvas.getContext('2d').drawImage(img,0,73-r.y,960,Math.min(2560,img.height*960/img.width))
      $('#source').src=canvas.toDataURL()
    }
    img.src=order[r.source-1].url
  }
  $('#deleteLine').hidden=$('#insert').hidden=adding
  $('#fields').onsubmit=e=>{
    e.preventDefault()
    receipt.rows.splice(i,adding?0:1,{...r,number:$('#code').value.trim(),name:$('#description').value.trim(),price:(cents($('#price').value)/100).toFixed(2),weak:false})
    edit.close();render()
  }
  $('#deleteLine').onclick=()=>{if(confirm('Delete this line?')){receipt.rows.splice(i,1);edit.close();render()}}
  $('#insert').onclick=()=>{edit.close();openLine(i+1,true)}
  edit.showModal()
}
$('#dismiss').onclick=()=>edit.close()
$('#append').onclick=()=>openLine(receipt.rows.length,true)
$('#clear').onclick=()=>{if(confirm('Clear all photos and results?'))location.reload()}
$('#share').hidden=!navigator.canShare
$('#share').onclick=()=>exportReceipt(true)
$('#export').onclick=()=>exportReceipt(false)
async function exportReceipt(share){
  function quote(s){
    if(/^[=+@\-\t\r]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  const lines=receipt.rows.map(r=>[quote(r.number),quote(r.name),r.price,flagged(r)?'check':''].join(','))
  const file=new File([['number,description,price_gbp,review',...lines].join('\r\n')],'receipt.csv',{type:'text/csv'})
  try{
    if(share&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file]})
    else{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(file);a.download=file.name;a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }
  }catch(e){if(e.name!=='AbortError')alert('Could not export. Try again.')}
}
