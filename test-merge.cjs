const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const combine=vm.runInNewContext(fs.readFileSync(__dirname+'/merge.js','utf8')+';combine')
function part(...codes){
  return {rows:codes.map(n=>({number:String(100000+Math.abs(n)),name:'ITEM '+Math.abs(n),price:n<0?'-1.00':'1.00'}))}
}
const x=combine([part(1,1,2,3,4),part(2,3,4,5,-5),{total:'5.00',rows:[]}])
assert.equal(x.rows.length,7)
assert.equal(x.rows.at(-1).price,'-1.00')
assert.equal(x.total,'5.00')
assert.equal(x.warnings.length,0)
for(const b of [part(6,7,8),part(3,4,5)]){
 const y=combine([part(1,2,3,4),b])
 assert.equal(y.rows.length,7)
 assert.equal(y.warnings.length,1)
}
const z=combine([part(1,1,1),part(1,1,1)])
assert.equal(z.rows.length,6)
assert.equal(z.warnings.length,1)
