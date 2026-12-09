/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_PLATFORM: 'local' | 'crazygames';
  readonly VITE_PROFILE: 'portal12' | 'mature';
  readonly VITE_ADS: 'fake' | 'sdk' | 'none';
  readonly VITE_DEBUG: '0' | '1';
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
