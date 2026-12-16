import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { droppedIcon, stripManifest, stripProfile, stripStrings } from './src/content/strip';

// Build modes map to (platform, content profile, ads) per SPEC §2.
const MODES: Record<string, { platform: string; profile: string; ads: string; debug: string }> = {
  development: { platform: 'local', profile: 'portal12', ads: 'fake', debug: '1' },
  crazygames: { platform: 'crazygames', profile: 'portal12', ads: 'sdk', debug: '0' },
  // Basic Launch: the SDK (gameplay events, cloud saves, username, locale, mute) without any ad. CrazyGames turns
  // ads off in Basic Launch and only says so when a request fails, which would leave a video button that does
  // nothing on its first press (requirements/ads). This build never shows one. Upload the ads build at Full Launch.
  'crazygames-basic': { platform: 'crazygames', profile: 'portal12', ads: 'none', debug: '0' },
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
      if (MODES[mode]?.platform !== 'crazygames') return html;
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

// The loader hides content made for another edition (src/content/load.ts); a shipped build should not carry it
// at all, so mature-only rackets, activities and cards (and their biz./act. strings and icons) leave a portal
// build here. Frames inside shared sheets (the street strips) stay: that is the art pipeline's job (tools/art/).
function stripOtherEditions(profile: string): Plugin {
  const dropped = new Set<string>();
  let root = process.cwd();
  const jsonFiles = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? jsonFiles(p) : f.endsWith('.json') ? [p] : [];
    });
  return {
    name: 'afoo-strip-other-editions',
    enforce: 'pre',
    apply: 'build',
    configResolved(c) {
      root = c.root;
    },
    buildStart() {
      dropped.clear();
      for (const f of jsonFiles(join(root, 'data')))
        stripProfile(JSON.parse(readFileSync(f, 'utf8')), profile, dropped);
    },
    // Their icons too: the file is not emitted (src/assets.ts globs every PNG) and the manifest forgets the key.
    load(id) {
      const icon = /[\\/]assets[\\/]art[\\/]icons[\\/]([\w-]+)\.png\?url$/.exec(id);
      return icon?.[1] && droppedIcon(icon[1], dropped) ? 'export default ""' : null;
    },
    transform(code, id) {
      if (/[\\/]assets[\\/]manifest\.json$/.test(id))
        return { code: JSON.stringify(stripManifest(JSON.parse(code), dropped)), map: null };
      if (!/[\\/]data[\\/].+\.json$/.test(id)) return null;
      const json: unknown = JSON.parse(code);
      const out = /[\\/]strings[\\/]/.test(id)
        ? stripStrings(json as Record<string, string>, dropped)
        : stripProfile(json, profile);
      return { code: JSON.stringify(out), map: null };
    },
  };
}

export default defineConfig(({ mode }) => {
  const m = MODES[mode] ?? MODES.development;
  return {
    base: './',
    publicDir: false,
    plugins: [
      preact(),
      crazySdk(mode),
      stripAudioSources(),
      stripOtherEditions(process.env.VITE_PROFILE ?? m.profile),
    ],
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
