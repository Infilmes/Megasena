/** Visual lifetime only. This module never touches narration or audio state. */
export const PRESENTATION_MS = 4000;
export const AUTO_DISSOLVE_MS = 2200;
export const TAP_DISSOLVE_MS = 360;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };

export class PresentationClock {
  readonly startedAt: number;
  readonly deadline: number;
  private tapAt: number | null = null;
  private tapProgress = 0;
  private tapDeadline = 0;

  constructor(startedAt: number) {
    if (!Number.isFinite(startedAt)) throw new Error('Invalid presentation time');
    this.startedAt = startedAt;
    this.deadline = startedAt + PRESENTATION_MS;
  }

  progress(now: number): number {
    if (!Number.isFinite(now)) throw new Error('Invalid presentation time');
    if (now >= this.deadline) return 1;
    if (this.tapAt !== null) {
      const fraction = (now - this.tapAt) / (this.tapDeadline - this.tapAt);
      return this.tapProgress + (1 - this.tapProgress) * smooth(fraction);
    }
    return smooth((now - this.startedAt - AUTO_DISSOLVE_MS) / (PRESENTATION_MS - AUTO_DISSOLVE_MS));
  }

  reveal(now: number): void {
    if (this.tapAt !== null || now >= this.deadline) return;
    this.tapProgress = this.progress(now);
    this.tapAt = Math.max(this.startedAt, now);
    this.tapDeadline = Math.min(this.deadline, this.tapAt + TAP_DISSOLVE_MS);
  }

  get finishesAt(): number { return this.tapAt === null ? this.deadline : this.tapDeadline; }
}
