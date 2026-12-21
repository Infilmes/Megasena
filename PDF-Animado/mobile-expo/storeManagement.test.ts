import assert from 'node:assert/strict';
import test from 'node:test';
import { openSubscriptionManagement } from './storeManagement.ts';

test('Conta hands subscription management to the exact official platform account URL', async () => {
  const opened: string[] = [];
  const open = async (url: string) => { opened.push(url); };
  assert.equal(await openSubscriptionManagement('ios', open), true);
  assert.equal(await openSubscriptionManagement('android', open), true);
  assert.equal(await openSubscriptionManagement('web', open), false);
  assert.deepEqual(opened, [
    'https://apps.apple.com/account/subscriptions',
    'https://play.google.com/store/account/subscriptions',
  ]);
  await assert.rejects(openSubscriptionManagement('ios', async () => { throw Error('Loja indisponível'); }), /indisponível/);
});
