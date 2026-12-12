import type { MobilePlaybackRequest, MobilePlaybackResolver, MobilePlaybackSource } from './types';

interface Registration {
  resolve: MobilePlaybackResolver;
  lifetime: AbortController;
}

const resolvers = new Map<string, Registration>();

export function registerMobilePlayback(pluginId: string, resolve: MobilePlaybackResolver): () => void {
  resolvers.get(pluginId)?.lifetime.abort();
  const registration = { resolve, lifetime: new AbortController() };
  resolvers.set(pluginId, registration);
  return () => {
    registration.lifetime.abort();
    if (resolvers.get(pluginId) === registration) resolvers.delete(pluginId);
  };
}

export interface ActiveMobilePlayback extends MobilePlaybackSource {
  signal: AbortSignal;
}

export function resolveMobilePlayback(request: MobilePlaybackRequest): ActiveMobilePlayback | null {
  for (const { resolve, lifetime } of resolvers.values()) {
    try {
      const source = resolve(request);
      if (source) {
        let closed = false;
        const close = () => {
          if (closed) return;
          closed = true;
          lifetime.signal.removeEventListener('abort', close);
          source.close();
        };
        if (lifetime.signal.aborted) {
          close();
          continue;
        }
        lifetime.signal.addEventListener('abort', close, { once: true });
        return { playlist: (signal) => source.playlist(signal), close, signal: lifetime.signal };
      }
    } catch {
      // Give another provider or the built-in player a chance to open the stream.
    }
  }
  return null;
}
