import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

// Build modes map to (platform, content profile, ads) per SPEC §2.
const MODES: Record<string, { platform: string; profile: string; ads: string; debug: string }> = {
  development: { platform: 'local', profile: 'portal12', ads: 'fake', debug: '1' },
  crazygames: { platform: 'crazygames', profile: 'portal12', ads: 'sdk', debug: '0' },
  itch: { platform: 'local', profile: 'portal12', ads: 'none', debug: '0' },
  mature: { platform: 'local', profile: 'mature', ads: 'none', debug: '0' },
};

// The CrazyGames SDK tag only goes into the CrazyGames build (SPEC §17). It loads async so
// an ad blocker or a slow network never holds up the first paint.
function crazySdk(mode: string): Plugin {
  return {
    name: 'afoo-crazygames-sdk',
    transformIndexHtml(html) {
      if (mode !== 'crazygames') return html;
      return html.replace(
        '<!--sdk-->',
        '<script id="cg-sdk" async src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>',
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const m = MODES[mode] ?? MODES.development;
  return {
    base: './',
    publicDir: false,
    plugins: [preact(), crazySdk(mode)],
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
