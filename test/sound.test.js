const test = require('node:test');
const assert = require('node:assert/strict');

test('sound works, silently, when storage and Web Audio are both unavailable', async () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  globalThis.window = {};
  const sound = await import('../web/js/sound.js');
  assert.equal(sound.isMuted(), false);
  assert.equal(sound.toggleMute(), true);
  sound.toggleMute();
  sound.wake();
  for (const play of Object.values(sound.sounds)) play(0);
});
