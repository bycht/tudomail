// Letters in the sample speak of "Friday" and "tomorrow". Its calendar always shows the
// same Monday afternoon and runs on from there, so those words stay true on any day.
const sampleStart=+new Date(2027,0,4,14,19,29)
const longest=5*3600_000
let opened:number|undefined
export const now=()=>opened===undefined?Date.now():sampleStart+Math.min(longest,Math.max(0,Date.now()-opened))
/** Use the calendar of the sample from this moment, or the real one again. */
export function setSampleClock(since?:number){opened=since}
