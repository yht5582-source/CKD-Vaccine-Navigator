const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const file = process.argv[2] || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const formStart = script.indexOf('const $ = selector');
const domTail = script.indexOf('function element(');
const validationStart = script.indexOf('const DATE_FIELDS');
const source = script.slice(0, formStart) + script.slice(validationStart, domTail);
const {evaluate, validateData, getReminders, DEMOS} = vm.runInNewContext(source+';({evaluate, validateData, getReminders, DEMOS})');
const make = (changes={}) => ({asOf:'2026-12-08', age:'60', pcvBirthYear:'1966', stage:'hd', ipd:'no', pcv:'conj', pcvDate:'2026-10-13', rzv:'0', ...changes});
const pick = (d,id='pcv') => evaluate(d).items.find(x=>x.id===id);
test('calendar year, not birthday, controls public age and 8-week rule',()=>{
  const d=make({age:'64',pcvBirthYear:'1961'});
  assert.match(pick(d).detail,/符合 ≥65 歲/);
  assert.equal(pick(d).events[0][0],'2026-12-08');
  assert.equal(pick(d,'covid').label,pick({...d,pcvBirthYear:''},'covid').label);
});
test('calendar boundaries for Indigenous 55 and designated IPD high-risk 19',()=>{
  assert.match(pick(make({age:'54',pcvBirthYear:'1971',indigenous:true,pcv:'never'})).detail,/符合 55–64 歲原住民/);
  assert.match(pick(make({age:'18',pcvBirthYear:'2007',ipd:'yes',pcv:'never'})).detail,/符合指定 IPD/);
  assert.doesNotMatch(pick(make({age:'18',pcvBirthYear:'2008',ipd:'yes',pcv:'never'})).detail,/符合指定 IPD/);
  assert.doesNotMatch(pick(make({age:'64',pcvBirthYear:'1961',asOf:'2025-12-08'})).detail,/符合 ≥65/);
});
test('missing birth year is a review, not inferred from chronological age',()=>{
  const d=make({age:'65',pcvBirthYear:''});
  assert.equal(pick(d).tone,'review');
  assert.match(pick(d).message,/出生年/);
  assert.equal(pick(d).events.length,0);
  assert.equal(validateData(make({age:'60',pcvBirthYear:'1960'}))[0],'pcvBirthYear');
});
test('age-60 dialysis alone does not trigger public 8 weeks; IPD does; PPV23 is 1 year',()=>{
  assert.equal(pick(make()).events[0][0],'2027-10-13');
  assert.match(pick(make()).detail,/未符合公費/);
  assert.equal(pick(make({ipd:'yes'})).events[0][0],'2026-12-08');
  assert.equal(pick(make({ipd:'yes',pcv:'ppv'})).events[0][0],'2027-10-13');
});
test('Q10 self-paid PCV20 has a manual check on five-year anniversary, not a booking',()=>{
  const d=make({age:'65',pcvBirthYear:'1961',pcv:'new',pcvNewFunding:'self',pcvDate:'2021-12-08'});
  assert.equal(pick(d).tone,'review');
  assert.match(pick(d).message,/醫師評估/);
  assert.match(pick(d).detail,/2026\/12\/08/);
  assert.equal(getReminders(evaluate(d),d).filter(x=>x.id==='pcv').length,0);
  assert.equal(pick({...d,asOf:'2026-12-07'}).tone,'wait');
  assert.equal(pick({...d,pcvDate:''}).tone,'review');
  assert.equal(pick({...d,pcvNewFunding:''}).tone,'review');
  assert.equal(pick({...d,pcvNewFunding:'public'}).tone,'done');
  assert.doesNotMatch(pick({...d,age:'60',pcvBirthYear:'1966'}).message,/可公費提供/);
});
test('Q10 dual eligible combinations and the disallowed reverse combination are distinct',()=>{
  const d=make({pcv:'dual',age:'65',pcvBirthYear:'1961',pcvDate:'2021-12-08'});
  assert.equal(pick({...d,pcvDualFunding:'selfBoth'}).tone,'review');
  assert.equal(pick({...d,pcvDualFunding:'selfConj'}).tone,'review');
  const reverse=pick({...d,pcvDualFunding:'selfPpv'});
  assert.equal(reverse.tone,'done');
  assert.match(reverse.detail,/Q10 不提供公費追加/);
  assert.equal(pick(d).tone,'review');
});
test('Q3 prior IPD pathway survives separately from Q10',()=>{
  const d=make({pcv:'dual',age:'65',pcvBirthYear:'1961',pcvDate:'2021-12-08',dualBefore65:true,pcvDualFunding:'publicBoth'});
  assert.equal(pick(d).tone,'ready');
  assert.equal(pick(d).events[0][0],'2026-12-08');
  assert.equal(pick({...d,age:'64'}).tone,'review');
});
test('no public date for unidentified clinical IPD status or invalid birth year',()=>{
  assert.equal(pick(make({ipd:''})).tone,'review');
  assert.equal(pick(make({ipd:''})).events.length,0);
  assert.equal(validateData(make({pcvBirthYear:'26'}))[0],'pcvBirthYear');
});
test('Yunlin referral is a dated informational link and does not change RZV dosing',()=>{
  assert.match(html,/ylshb\.yunlin\.gov\.tw\/News_Content\.aspx\?n=4903&s=593792/);
  assert.match(html,/低收[^。]+中低收入/);
  assert.match(html,/50–64 歲[^。]+重大傷病/);
  const d=make({rzv:'1',rzvDate:'2026-11-10'});
  assert.equal(pick(d,'rzv').events[0][0],'2027-01-10');
  assert.equal(pick(d,'rzv').events[0][2],'2027-05-10');
});
test('all eight demos still load with internally consistent birth year data',()=>{
  assert.equal(Object.keys(DEMOS).length,8);
  for(const d of Object.values(DEMOS)){
    assert.ok(d.pcvBirthYear);
    assert.equal(validateData(d),null);
    assert.equal(evaluate(d).items.length,6);
  }
});
