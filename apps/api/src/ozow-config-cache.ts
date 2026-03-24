/** Shared flag so the Ozow config middleware in index.ts reloads from D1 on the next request. */
let ozowConfigLoaded = false;

export function isOzowConfigLoaded(): boolean { return ozowConfigLoaded; }
export function markOzowConfigLoaded(): void { ozowConfigLoaded = true; }
export function resetOzowConfigCache(): void { ozowConfigLoaded = false; }
