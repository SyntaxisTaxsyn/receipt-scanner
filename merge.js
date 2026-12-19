function combine(parts){
  const rows=[],warnings=[],votes=new Map(),joins=[]
  const key=r=>JSON.stringify([r.number,r.name,r.price])
  for(const {rows:part} of parts)for(const r of part)votes.set(key(r),(votes.get(key(r))||0)+1)
  for(const [index,{rows:part,total}] of parts.entries()){
    const source=index+1
    if(!part.length){
      if(!total)warnings.push('No items read in photo '+source+'. Check the image.')
      continue
    }
    const next=part.map(r=>({...r,source}))
    if(!rows.length){rows.push(...next);continue}
    const choices=[]
    for(let k=3;k<=Math.min(rows.length,next.length);k++){
      let score=0
      const ids=new Set()
      for(let j=0;j<k;j++){
        const a=rows[rows.length-k+j],b=next[j]
        const sameCode=a.number&&a.number===b.number,sameName=a.name&&a.name===b.name
        if(sameCode||sameName)ids.add(a.number||a.name)
        score+=(sameCode?2:-1)+(sameName?1:0)+(a.price&&a.price===b.price?.3:0)
      }
      if(ids.size>=2&&score>=1.55*k)choices.push({score,k})
    }
    choices.sort((a,b)=>b.score-a.score)
    if(!choices.length||choices[0].score-(choices[1]?.score??-10)<1){
      warnings.push('Uncertain join at photo '+source+'. Both sections kept. Check for gaps or duplicates.')
      rows.push(...next)
      continue
    }
    const {k}=choices[0]
    joins.push(k)
    for(let j=0;j<k;j++){
      const at=rows.length-k+j
      const a=rows[at],b=next[j]
      const [p,q]=j<k/2?[a,b]:[b,a]
      const r={...p,number:p.number||q.number,name:p.name||q.name,price:p.price||q.price}
      if(a.name===b.name&&a.price===b.price&&votes.get(key(q))>votes.get(key(p)))r.number=q.number
      if(a.number&&a.number===b.number&&a.price===b.price){
        if(votes.get(key(q))>votes.get(key(p)))r.name=q.name
        const [short,long]=[a.name,b.name].sort((x,y)=>x.length-y.length)
        if(long.replace(/[&/]/g,'')===short&&long.length===short.length+1)r.name=long
      }
      r.weak=key(a)!==key(b)||(a.weak&&b.weak)
      rows[at]=r
    }
    rows.push(...next.slice(k))
  }
  const totals=[...new Set(parts.map(p=>p.total).filter(Boolean))]
  if(totals.length>1)warnings.push('Printed totals disagree. Enter the correct total.')
  return {rows,warnings,joins,total:totals.length===1?totals[0]:''}
}
