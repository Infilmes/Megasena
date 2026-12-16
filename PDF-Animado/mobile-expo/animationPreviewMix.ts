import type {Timeline} from './timelineModel.ts';
/** Preview-only master mute. Do not alter the original exported timeline. */
export function previewMix(t:Timeline,muted:boolean):Timeline{return !muted||!t.media?.length?t:{...t,media:t.media.map(clip=>({...clip,muted:true}))}}
