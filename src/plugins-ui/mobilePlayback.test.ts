import { describe, expect, it, vi } from 'vitest';
import { registerMobilePlayback, resolveMobilePlayback } from './mobilePlayback';

describe('Android playback plugins', () => {
  it('passes through the selected live rendition and stops an unloaded plugin', () => {
    const close = vi.fn();
    const playlist = vi.fn(async () => '#EXTM3U\n#EXTINF:2,live\nhttps://example.test/segment.ts\n');
    const resolver = vi.fn(() => ({ playlist, close }));
    const unregister = registerMobilePlayback('test.playback', resolver);
    const request = { channel: 'example', quality: '1080p60' };
    const playback = resolveMobilePlayback(request);

    expect(resolver).toHaveBeenCalledWith(request);
    expect(playback?.signal.aborted).toBe(false);
    unregister();
    playback?.close();
    expect(playback?.signal.aborted).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
    expect(resolveMobilePlayback(request)).toBeNull();
  });

  it('leaves playback alone if every plugin declines', () => {
    const unregister = registerMobilePlayback('test.decline', () => null);
    try {
      expect(resolveMobilePlayback({ channel: 'example', quality: 'best' })).toBeNull();
    } finally {
      unregister();
    }
  });
});
