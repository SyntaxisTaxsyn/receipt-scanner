importScripts('ort.wasm.min.js','opencv.js')
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./',self.location.href).href
let det,rec,keys
async function init(){
  if(rec)return
  while(!cv.Mat)await new Promise(r=>setTimeout(r,30))
  keys=await (await fetch('keys.json')).json()
  const options={executionProviders:['wasm'],enableCpuMemArena:false}
  det=await ort.InferenceSession.create('det.onnx',options)
  rec=await ort.InferenceSession.create('rec.onnx',options)
}
async function run(session,mat,w,h,detect=false){
  const scaled=new cv.Mat()
  cv.resize(mat,scaled,new cv.Size(w,h))
  const n=w*h,data=new Float32Array(n*3),pixels=scaled.data
  for(let c=0;c<3;c++){
    const mean=detect?[.485,.456,.406][c]:.5,std=detect?[.229,.224,.225][c]:.5
    let j=mat.channels()===1?0:2-c
    const step=mat.channels()
    for(let i=0;i<n;i++,j+=step)data[c*n+i]=(pixels[j]/255-mean)/std
  }
  scaled.delete()
  const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',data,[1,3,h,w])})
  return out[session.outputNames[0]]
}
async function read(mat){
  const out=await run(rec,mat,Math.max(8,Math.floor(48*mat.cols/mat.rows)),48)
  let text='',last=-1,sum=0,count=0
  const n=out.dims[2],a=out.data
  for(let i=0;i<a.length;i+=n){
    let k=0
    for(let j=1;j<n;j++)if(a[i+j]>a[i+k])k=j
    if(k&&k!==last){text+=keys[k];sum+=a[i+k];count++}
    last=k
  }
  return {text:text.trim().toUpperCase(),score:sum/(count||1)}
}
async function locate(src){
  const w=960,h=Math.round(src.rows/32)*32
  const out=await run(det,src,w,h,true)
  const mask=new cv.Mat(h,w,cv.CV_8UC1)
  for(let i=0;i<w*h;i++)mask.data[i]=out.data[i]>.3?255:0
  const kernel=cv.Mat.ones(2,2,cv.CV_8U),contours=new cv.MatVector(),hier=new cv.Mat()
  cv.dilate(mask,mask,kernel)
  cv.findContours(mask,contours,hier,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)
  const boxes=[]
  for(let i=0;i<contours.size();i++){
    const con=contours.get(i),r=cv.minAreaRect(con)
    con.delete()
    let a=r.size.width,b=r.size.height,t=r.angle*Math.PI/180
    if(b>a){[a,b]=[b,a];t-=Math.PI/2}
    if(Math.abs(t)>Math.PI/2)t-=Math.sign(t)*Math.PI
    if(a<27||b<4||Math.abs(t)>.4)continue
    const pad=1.6*a*b/(a+b)
    const x=r.center.x,y=r.center.y*src.rows/h
    a+=pad;b+=pad
    const pts=[]
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      pts.push(Math.round(Math.max(0,Math.min(w-1,x+(u*a*Math.cos(t)-v*b*Math.sin(t))/2))),
        Math.round(Math.max(0,Math.min(src.rows-1,y+(v*b*Math.cos(t)+u*a*Math.sin(t))*src.rows/h/2))))
    }
    const width=Math.floor(Math.hypot(pts[2]-pts[0],pts[3]-pts[1]))
    const height=Math.floor(Math.hypot(pts[6]-pts[0],pts[7]-pts[1]))
    if(height>=9&&width>=40)boxes.push({x,y,width,height,pts,left:pts[0],slope:Math.tan(t)*src.rows/h})
  }
  for(const m of [mask,kernel,contours,hier])m.delete()
  return boxes.sort((a,b)=>a.y-b.y)
}
function crop(src,{width:w,height:h,pts}){
  const a=cv.matFromArray(4,1,cv.CV_32FC2,pts),b=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,w,0,w,h,0,h])
  const transform=cv.getPerspectiveTransform(a,b),result=new cv.Mat()
  cv.warpPerspective(src,result,transform,new cv.Size(w,h))
  a.delete();b.delete();transform.delete()
  return result
}
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
function nameOf(ink,text,raw){
  let s=text.replaceAll(' ',''),alt=raw.replaceAll(' ','').slice(6)
  if(alt.includes('/')&&[alt.replaceAll('/',''),alt.replaceAll('/','V')].includes(s))s=alt
  if(alt.includes('&')&&alt.replaceAll('&','')===s)s=alt
  const marks=[],gaps=[]
  ink.forEach((p,i)=>{if(p<195)marks.push(i)})
  for(let i=1;i<marks.length;i++)if(marks[i]-marks[i-1]>19)gaps.push((marks[i]+marks[i-1])/2)
  const cells=s.length+gaps.length
  for(let k=gaps.length-1;k>=0;k--){
    const pos=Math.round((gaps[k]-marks[0]+8)*cells/(marks.at(-1)-marks[0]+17)-.5)-k
    if(pos>0&&pos<s.length)s=s.slice(0,pos)+' '+s.slice(pos)
  }
  return s.replace(/\b\d[0-9O]*(?=(?:ML|KG|G|L|PK)\b|%)/g,t=>t.replaceAll('O','0')).replace(/([A-Z])0(?=[A-Z])/g,'$1O')
}
async function fields(src,b,scale){
  const strip=crop(src,b),gray=new cv.Mat(),blur=new cv.Mat()
  cv.cvtColor(strip,gray,cv.COLOR_RGBA2GRAY)
  cv.GaussianBlur(gray,blur,new cv.Size(0,0),6)
  cv.divide(gray,blur,gray,220)
  blur.delete()
  if(scale<.88)cv.resize(gray,gray,new cv.Size(0,0),1/scale,1/scale,cv.INTER_CUBIC)
  const ink=new Uint8Array(gray.cols).fill(255)
  for(let i=0;i<gray.data.length;i++)ink[i%ink.length]=Math.min(ink[i%ink.length],gray.data[i])
  let cut=140,max=0
  for(let x=125;x<162;x++){
    const sum=ink.slice(x-6,x+6).reduce((a,b)=>a+b,0)
    if(sum>max){cut=x;max=sum}
  }
  const id=gray.roi(new cv.Rect(0,0,140,gray.rows)),desc=gray.roi(new cv.Rect(cut,0,gray.cols-cut,gray.rows))
  const code=await read(id),label=await read(desc)
  let number=/^\d{6}$/.test(code.text)?code.text:''
  if(/^\d{6}/.test(b.text)&&(!number||scale<.88||b.pts[1]===0||b.text[6]===' '))number=b.text.slice(0,6)
  let name=nameOf(ink.slice(cut),label.text,b.text)
  // If a measure was split by the gap detector, try the recognizer's own spacing.
  if(/\d\s+[O0]+ML$/.test(name)){
    const alt=label.text.replace(/\d[0-9O]+(?=ML$)/,v=>v.replaceAll('O','0'))
    if(/\b\d+ML$/.test(alt)&&alt.replaceAll(' ','')===name.replaceAll(' ','').replace(/\d[0-9O]+(?=ML$)/,v=>v.replaceAll('O','0')))name=alt
  }
  if(/\b\d[0-9O]*M[I1]?$/.test(name)){
    const pts=b.pts.slice()
    pts[2]+=10;pts[4]+=10
    const wide=crop(src,{...b,pts,width:b.width+10})
    const retry=await read(wide)
    const expected=name.replace(/M[I1]?$/,'ML').replace(/\d[0-9O]*(?=ML$)/,s=>s.replaceAll('O','0'))
    if(retry.text.replaceAll(' ','').replace(/\d[0-9O]*(?=ML$)/,s=>s.replaceAll('O','0')).endsWith(expected.replaceAll(' ','')))name=expected
    wide.delete()
  }
  for(const m of [strip,gray,id,desc])m.delete()
  return {number,name,price:'',weak:!number||!name||label.score<.73||!b.text.startsWith(number),y:b.y}
}
async function scan(src){
  const boxes=await locate(src)
  for(const b of boxes){
    const mat=crop(src,b)
    Object.assign(b,await read(mat))
    mat.delete()
  }
  const candidates=boxes.filter(b=>/^\d{6}/.test(b.text)&&b.text.length>10)
  const totals=boxes.filter(b=>/TOTAL|GOODS|CARDSALES/.test(b.text.replaceAll(' ','')))
  let total=totals.map(b=>b.text.match(/\d+\.\d\d/)?.[0]||boxes.find(p=>p.x>b.x&&Math.abs(p.y-b.y)<25&&/^\d+\.\d\d$/.test(p.text))?.text).find(Boolean)
  const copy=boxes.find(b=>b.text.includes('CUSTOMER COPY'))
  if(!total&&copy)total=boxes.find(b=>b.y>copy.y&&/^\d+\.\d\d$/.test(b.text))?.text
  if(!candidates.length)return {rows:[],total}
  const start=median(candidates.map(b=>b.left))
  const prices=[]
  for(const b of boxes){
    const p=b.text.replaceAll(' ','').match(/^(-?\d+\.\d\d)[AB68]?$/)
    if(p&&b.x>start+340)prices.push({...b,price:p[1]})
  }
  const edge=median(prices.map(b=>b.left))||start+600,scale=Math.max(.4,(edge-start)/600)
  const column=median(prices.map(b=>b.x))||edge+60
  const rows=[]
  let voidY=-Infinity
  for(const b of boxes){
    if(b.text.includes('VOID')){voidY=b.y;continue}
    if(Math.abs(b.left-start)>85*scale||b.width<Math.max(170,200*scale)||!/^\D?\d{3}/.test(b.text)||b.text.length<9||b.text.includes(':')&&/^\d\d:/.test(b.text))continue
    const row=await fields(src,b,scale)
    const y=b.y+(column-b.x)*b.slope
    prices.sort((a,b)=>Math.abs(a.y-y)-Math.abs(b.y-y))
    if(prices.length&&Math.abs(prices[0].y-y)<21*scale){
      const p=prices.shift()
      row.price=p.price
      if(p.score<.65)row.weak=true
      if(b.y-voidY<52*scale)row.price='-'+row.price.replace('-','')
    }
    voidY=-Infinity
    if(row.number||row.price)rows.push(row)
  }
  return {rows,total}
}
self.onmessage=async({data})=>{
  try{
    await init()
    const src=cv.matFromImageData(data)
    try{postMessage(await scan(src))}finally{src.delete()}
  }catch(e){postMessage({error:String(e?.message||e)})}
}

