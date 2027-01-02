/** Midnight of a day, some days away. Right across daylight saving time. */
export function calendarDay(time:number,offset=0){
  const d=new Date(time)
  return +new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset)
}
