/**
 * Controls whether optional external binary packs (.wav, .glb, .hdr, .bsp, photo .jpg)
 * should be fetched over HTTP. In the self-contained MIT web build those files are not
 * shipped in public/assets, so skipping unconfigured fetches prevents 150+ HTTP 404s
 * while immediately activating the procedural audio, weapon, soldier, and texture systems.
 *
 * External packs remain 100% supported via `?externalAssets=1` or `SANDLINE_CONFIG.externalAssets = true`.
 */
export function externalAssetsEnabled(): boolean {
  const cfg = (globalThis as { SANDLINE_CONFIG?: { externalAssets?: boolean } }).SANDLINE_CONFIG;
  if (cfg?.externalAssets === true) return true;
  if (typeof location !== 'undefined') {
    const params = new URLSearchParams(location.search);
    if (params.get('externalAssets') === '1') return true;
  }
  return false;
}
