import test from 'node:test';
import assert from 'node:assert/strict';
import { PresentationClock, PRESENTATION_MS } from './presentation.ts';

test('illustration and all particles reach zero visibility at the absolute 4000ms deadline', () => {
  const clock = new PresentationClock(500);
  assert.equal(clock.progress(500), 0);
  assert.equal(clock.progress(2700), 0);
  assert.ok(clock.progress(3500) > 0 && clock.progress(3500) < 1);
  assert.equal(clock.progress(4500), 1);
  assert.equal(clock.progress(100000), 1);
  assert.equal(clock.finishesAt - clock.startedAt, PRESENTATION_MS);
});

test('tap accelerates continuously and cannot restart or extend the presentation', () => {
  const clock = new PresentationClock(0);
  const before = clock.progress(3000);
  clock.reveal(3000);
  assert.equal(clock.progress(3000), before);
  assert.ok(clock.progress(3180) > before);
  assert.equal(clock.progress(3360), 1);
  const deadline = clock.finishesAt;
  clock.reveal(3200);
  assert.equal(clock.finishesAt, deadline);
});

test('late tap preserves the original deadline and background resumption is already closed', () => {
  const clock = new PresentationClock(0);
  clock.reveal(3990);
  assert.equal(clock.finishesAt, 4000);
  assert.equal(clock.progress(4000), 1);
  assert.equal(clock.progress(9000), 1);
});

test('progress stays monotonic throughout the automatic and accelerated transitions', () => {
  for (const tap of [null, 0, 100, 2199, 2500, 3999]) {
    const clock = new PresentationClock(0);
    let last = 0;
    for (let now = 0; now <= 4100; now++) {
      if (now === tap) clock.reveal(now);
      const next = clock.progress(now);
      assert.ok(next >= last && next <= 1);
      last = next;
    }
  }
});
