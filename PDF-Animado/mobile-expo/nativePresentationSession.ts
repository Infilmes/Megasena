import {PresentationClock} from '../packages/visual-engine/src/presentation.ts';
// A visual session only; it never controls narration. Start the four-second
// lifetime at the first submitted frame, not at asynchronous GPU setup.
export class NativePresentationSession {
 private clock:PresentationClock|null=null;
 private pendingReveal=false;
 private ended=false;
 get startedAt(){return this.clock?.startedAt??null}
 get finished(){return this.ended}
 present(now:number){if(this.ended||this.clock)return false;this.clock=new PresentationClock(now);if(this.pendingReveal)this.clock.reveal(now);return true}
 reveal(now:number){if(this.ended)return;if(this.clock)this.clock.reveal(now);else this.pendingReveal=true}
 progress(now:number){return this.ended?1:this.clock?.progress(now)??0}
 finish(){if(this.ended)return false;this.ended=true;return true}
}
