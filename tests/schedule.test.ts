import assert from 'node:assert/strict'
import test from 'node:test'
import {atTime,calendarDay,defaultReminder,monthGrid,parseClock,presets,shiftMonth,stepTime,timeFields} from '../src/schedule.ts'
import {hour,minute} from '../src/model.ts'

test('Calendar matches local week starts, leap days and year changes',()=>{
  const date=+new Date(2028,1,29)
  const days=monthGrid(date,true)
  assert.equal(days.length,42)
  assert.equal(new Date(days[0]).getDay(),1)
  assert.equal(new Date(monthGrid(date,false)[0]).getDay(),0)
  assert.ok(days.includes(date))
  assert.equal(shiftMonth(+new Date(2028,0,31),1),date)
  assert.equal(shiftMonth(date,-12),+new Date(2027,1,28))
  assert.equal(shiftMonth(+new Date(2026,11,31),1),+new Date(2027,0,31))
})
test('Local time entry, 12-hour conversion, paste, step and invalid input',()=>{
  const date=+new Date(2026,11,23)
  for(const mode of [true,false]){
    for(const n of [0,7,11,12,15,23]){
      const when=date+n*hour+42*minute
      assert.equal(atTime(date,timeFields(when,mode),mode),when)
    }
  }
  assert.equal(atTime(date,parseClock('12:20 am',true)!,true),date+20*minute)
  assert.equal(atTime(date,parseClock('12:20 PM',false)!,false),date+12*hour+20*minute)
  assert.equal(atTime(date,parseClock('20：05',true)!,true),date+20*hour+5*minute)
  assert.equal(parseClock('24:59',false),undefined)
  assert.equal(parseClock('13:60',false),undefined)
  assert.ok(Number.isNaN(atTime(date,{h:'',m:'20',pm:false},true)))
  assert.ok(Number.isNaN(atTime(date,{h:'00',m:'20',pm:false},true)))
  assert.deepEqual(stepTime({h:'11',m:'00',pm:false},'h',1,true),{h:'12',m:'00',pm:true})
  assert.deepEqual(stepTime({h:'12',m:'00',pm:false},'m',-1,true),{h:'12',m:'55',pm:false})
})
test('One-click reminders remain in the future across midnight and keep distinct Monday options',()=>{
  const now=+new Date(2026,11,27,23,58,31)
  const [later,tomorrow,monday]=presets(now)
  assert.equal(later,now+hour)
  assert.equal(tomorrow,+new Date(2026,11,28,9))
  assert.equal(monday,+new Date(2026,11,28,14))
  assert.equal(defaultReminder(now),tomorrow)
  assert.equal(defaultReminder(now,now+2*hour),now+2*hour)
  assert.equal(defaultReminder(now,now-1),tomorrow)
  assert.equal(calendarDay(presets(+new Date(2026,11,28))[2]),+new Date(2027,0,4))
})
test('Missing wall-clock times cannot accidentally move a reminder by an hour',()=>{
  const original=process.env.TZ
  try{
    process.env.TZ='America/New_York'
    const date=+new Date(2026,2,8)
    assert.ok(Number.isNaN(atTime(date,{h:'02',m:'15',pm:false},false)))
    assert.equal(calendarDay(date,1),+new Date(2026,2,9))
    assert.equal(presets(date)[1],+new Date(2026,2,9,9))
  }finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original}
})
