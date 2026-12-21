export function subscriptionManagementURL(platform: string) {
  if (platform === 'ios') return 'https://apps.apple.com/account/subscriptions';
  if (platform === 'android') return 'https://play.google.com/store/account/subscriptions';
  return null;
}

export async function openSubscriptionManagement(platform: string, open: (url: string) => Promise<unknown>) {
  const url = subscriptionManagementURL(platform);
  if (!url) return false;
  await open(url);
  return true;
}
