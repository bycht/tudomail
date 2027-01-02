import assert from 'node:assert/strict'
import test from 'node:test'
import {calendarDay} from '../src/schedule.ts'
import {bucketOf,daysSince,daysUntil,endOf} from '../src/when.ts'

test('A day is a calendar day, also when clocks change or a year ends',()=>{
  const original=process.env.TZ
  try{
    process.env.TZ='America/New_York'
    const date=+new Date(2026,2,8)
    assert.equal(calendarDay(date,1),+new Date(2026,2,9))
    assert.equal(daysUntil(+new Date(2026,2,9,0,30),+new Date(2026,2,8,23,30)),1)
    assert.equal(daysSince(+new Date(2026,2,7,23,59),+new Date(2026,2,8,0,1)),1)
    assert.equal(endOf('2026-03-08'),+new Date(2026,2,9)-1)
  }finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original}
  assert.equal(calendarDay(+new Date(2026,11,31,18),1),+new Date(2027,0,1))
})
test('Weeks start on Monday, and what is overdue stays with today',()=>{
  const friday=+new Date(2027,0,8,16)
  assert.equal(bucketOf(+new Date(2027,0,4),friday),'today')
  assert.equal(bucketOf(+new Date(2027,0,8,9),friday),'today')
  assert.equal(bucketOf(+new Date(2027,0,10,9),friday),'week')
  assert.equal(bucketOf(+new Date(2027,0,11),friday),'later')
  assert.equal(bucketOf(undefined,friday),undefined)
})
