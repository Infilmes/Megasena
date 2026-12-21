// Expo Metro configuration only; application source remains TypeScript.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
// Keep the original shared engines in their canonical directories; no copies.
config.watchFolders = [...new Set([...(config.watchFolders || []),
  path.resolve(__dirname, '../packages/visual-engine/src'),
  path.resolve(__dirname, '../extensions/pdf-animado-webext')
])];
config.resolver.sourceExts = [...new Set([...config.resolver.sourceExts, 'mjs'])];
module.exports = config;
