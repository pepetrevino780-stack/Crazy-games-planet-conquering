import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

// Build modes map to (platform, content profile, ads) per SPEC §2.
const MODES: Record<string, { platform: string; profile: string; ads: string; debug: string }> = {
  development: { platform: 'local', profile: 'portal12', ads: 'fake', debug: '1' },
  crazygames: { platform: 'crazygames', profile: 'portal12', ads: 'sdk', debug: '0' },
  itch: { platform: 'local', profile: 'portal12', ads: 'none', debug: '0' },
  mature: { platform: 'local', profile: 'mature', ads: 'none', debug: '0' },
};

// The CrazyGames SDK tag only goes into the CrazyGames build (SPEC §17). The SDK v3 docs ask for it in <head>,
// loaded before the game code; the game's module script is deferred, so it always runs after the SDK. A blocked
// or failed script only leaves window.CrazyGames unset, and the game carries on without it.
function crazySdk(mode: string): Plugin {
  return {
    name: 'afoo-crazygames-sdk',
    transformIndexHtml(html) {
      if (mode !== 'crazygames') return html;
      return html.replace(
        '<!--sdk-->',
        '<script id="cg-sdk" src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>',
      );
    },
  };
}

// data/audio.json keeps the download URLs for tools/fetch_music.py. The game never reads them, and a
// portal build should not carry outside addresses, so they are dropped from shipped builds.
const DEV_ONLY_AUDIO_KEYS = new Set(['note', 'source', 'page', 'suggested']);
function stripAudioSources(): Plugin {
  return {
    name: 'afoo-strip-audio-sources',
    enforce: 'pre',
    apply: 'build',
    transform(code, id) {
      if (!/[\\/]data[\\/]audio\.json$/.test(id)) return null;
      const clean = JSON.parse(code, (k, v: unknown) => (DEV_ONLY_AUDIO_KEYS.has(k) ? undefined : v));
      return { code: JSON.stringify(clean), map: null };
    },
  };
}

export default defineConfig(({ mode }) => {
  const m = MODES[mode] ?? MODES.development;
  return {
    base: './',
    publicDir: false,
    plugins: [preact(), crazySdk(mode), stripAudioSources()],
    define: {
      'import.meta.env.VITE_PLATFORM': JSON.stringify(process.env.VITE_PLATFORM ?? m.platform),
      'import.meta.env.VITE_PROFILE': JSON.stringify(process.env.VITE_PROFILE ?? m.profile),
      'import.meta.env.VITE_ADS': JSON.stringify(process.env.VITE_ADS ?? m.ads),
      'import.meta.env.VITE_DEBUG': JSON.stringify(process.env.VITE_DEBUG ?? m.debug),
    },
    build: {
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 2500,
      target: 'es2020',
    },
    server: { host: true },
  };
});
