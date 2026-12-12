import Hls, { type LoaderCallbacks, type LoaderConfiguration, type PlaylistLoaderConstructor, type PlaylistLoaderContext } from 'hls.js';
import type { ActiveMobilePlayback } from '../../plugins-ui/mobilePlayback';

/** Keep the same player URL while an enabled plugin supplies its media playlist. */
export function pluginPlaylistLoader(streamUrl: string, playback: ActiveMobilePlayback) {
  // The default loader accepts all HLS requests. This adapter passes only playlist contexts.
  const NativeLoader = Hls.DefaultConfig.loader as PlaylistLoaderConstructor;
  return class extends NativeLoader {
    private pending: AbortController | null = null;
    private timer: number | undefined;

    load(context: PlaylistLoaderContext, config: LoaderConfiguration, callbacks: LoaderCallbacks<PlaylistLoaderContext>) {
      if (context.url !== streamUrl || playback.signal.aborted) {
        super.load(context, config, callbacks);
        return;
      }
      const request = new AbortController();
      this.pending = request;
      this.context = context;
      this.stats.loading.start = performance.now();
      const signal = AbortSignal.any([request.signal, playback.signal]);
      this.timer = window.setTimeout(() => {
        if (this.pending !== request) return;
        this.abort();
        callbacks.onTimeout(this.stats, context, null);
      }, config.loadPolicy.maxLoadTimeMs);

      const finish = () => {
        if (this.pending !== request) return false;
        this.pending = null;
        window.clearTimeout(this.timer);
        this.stats.loading.first = this.stats.loading.end = performance.now();
        return true;
      };
      const unavailable = () => {
        if (playback.signal.aborted) super.load(context, config, callbacks);
        else callbacks.onError({ code: 503, text: 'Plugin playlist unavailable' }, context, null, this.stats);
      };
      void Promise.resolve().then(() => playback.playlist(signal)).then((playlist) => {
        if (!finish()) return;
        if (playback.signal.aborted) {
          unavailable();
          return;
        }
        if (!playlist?.startsWith('#EXTM3U')) {
          unavailable();
          return;
        }
        this.stats.loaded = this.stats.total = new TextEncoder().encode(playlist).length;
        callbacks.onSuccess({ url: context.url, data: playlist }, this.stats, context, null);
      }, () => {
        if (finish()) unavailable();
      });
    }

    abort() {
      this.pending?.abort();
      this.pending = null;
      window.clearTimeout(this.timer);
      super.abort();
    }

    destroy() {
      this.abort();
      super.destroy();
    }
  };
}
