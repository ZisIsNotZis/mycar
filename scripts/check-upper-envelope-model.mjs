// This checks inline model math only; use verify-upper-envelope.mjs for the real UI.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function sample(version) {
  const html = readFileSync(new URL(`../蓝图-v${version}.html`,import.meta.url),'utf8');
  const model = html.split('<script>')[1].split('buildUI(); buildPresets();')[0];
  return runInNewContext(model+`
    Object.assign(P,LAYOUT_TARGETS[1],PRESETS.find(([name])=>name==='升顶')[1]);
    const sample=()=>{
      const d=derive(), j=d.dolls.find(j=>j.bunk);
      const e=lieEnv(j), op=d.C.opening;
      return {lo:e.lo,hi:e.hi,span:e.span,front:e.lo-op.x0,rear:op.x1-e.hi,
        c14:checks(d).find(c=>c.id==='C14').ok};
    };
    const base=sample();
    Object.assign(P,{x30:2000,x02:1580});
    ({base,short:sample()});
  `,{}, {timeout:12000});
}
const old=sample(25), next=sample(26);
for (const frame of ['base','short']) {
  const {c14:a,...oldGeometry}=old[frame];
  const {c14:b,...newGeometry}=next[frame];
  assert.deepEqual(newGeometry,oldGeometry,'the fix should not reposition or rescale the model');
  assert.equal(a,true,'reproduce the released v25 verdict');
  assert.equal(b,frame==='base','v26 must reject only the short-opening fixture');
}
assert.equal(Math.round(next.base.span),1786);
assert.equal(Math.round(next.short.front*10)/10,-31.3);
console.log(JSON.stringify({v25:old,v26:next},null,2));
