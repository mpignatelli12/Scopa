/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the multiplayer server, e.g. https://scopa-server.example.workers.dev */
  readonly VITE_SERVER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
