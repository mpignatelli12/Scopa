// The engine targets plain ES2022 so it stays environment-agnostic, but every
// runtime we use (browsers, Node 17+, Cloudflare Workers) provides structuredClone.
declare function structuredClone<T>(value: T): T;
