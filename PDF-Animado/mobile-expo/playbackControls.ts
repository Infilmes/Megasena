export function boundedPlaybackTime(value:number,duration:number){return Math.min(Math.max(0,Number.isFinite(value)?value:0),Math.max(0,Number.isFinite(duration)?duration:0))}
export function playbackTimeLabel(value:number){const t=Math.floor(boundedPlaybackTime(value,864000));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
