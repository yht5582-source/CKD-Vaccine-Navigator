const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname,'..','index.html'),'utf8');
const js = source.match(/<script>([\s\S]*?)<\/script>/)[1];
const rules = js.slice(0, js.indexOf('const $ = selector'));
test('result summary reflects existing clinical categories without calculating eligibility',()=>{
  const first = js.indexOf('function assessmentSummary(');
  const last = js.indexOf('function renderAssessmentSummary(',first);
  assert.ok(first>=0 && last>first,'summary projection is missing');
  const data = vm.runInNewContext(rules + js.slice(first,last) + ';({evaluate, DEMOS, assessmentSummary})');
  for(const d of Object.values(data.DEMOS)){
    const items = data.evaluate(d).items;
    const groups = data.assessmentSummary(items);
    assert.equal(groups.reduce((sum,g)=>sum+g.items.length,0),items.length);
    for(const group of groups) assert.deepEqual(Array.from(group.items),Array.from(items.filter(x=>x.tone===group.tone).map(x=>x.id)));
  }
});
test('results open with the summary; mobile rows explicitly distinguish history and next steps',()=>{
  const render = js.slice(js.indexOf('function renderResult('),js.indexOf('function clearError('));
  assert.ok(render.indexOf('renderAssessmentSummary(analysis.items)')>=0);
  assert.ok(render.indexOf('renderAssessmentSummary(analysis.items)')<render.indexOf('renderOverview('));
  assert.equal((js.match(/mobile-column/g)||[]).length,1,'mobile labels use one shared helper');
  assert.ok(js.includes("mobileColumn('已接種／實際日期')") && js.includes("mobileColumn('下次接種／追蹤')"));
  assert.ok(source.includes('@media screen and (max-width:590px)'));
});
