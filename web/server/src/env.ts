import type { Room } from './room.ts';

/** Bindings configured in wrangler.jsonc. */
export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
}
