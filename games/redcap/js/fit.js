/** Integer pixel scale so the NES-sized view fits both width and height. */
export function computeFitScale(availW, availH, viewW = 256, viewH = 240, maxScale = 4) {
  const sw = Math.floor(Math.max(1, availW) / viewW) || 1;
  const sh = Math.floor(Math.max(1, availH) / viewH) || 1;
  return Math.max(1, Math.min(sw, sh, maxScale));
}

/**
 * Compute pixel-perfect backing buffer and CSS display dimensions for high-DPI,
 * 1080p, 2K, 4K, arbitrary window aspect ratios, and mobile viewports.
 *
 * Distinguishes:
 * - Logical Resolution:  viewW × viewH (256 × 240)
 * - Backing Resolution:  backingW × backingH (exact integer multiple of viewW × viewH)
 * - Display Resolution:  displayW × displayH (CSS px)
 * - Device Pixel Ratio:  dpr (physical px per CSS px)
 */
export function computeCanvasMetrics(
  availCssW,
  availCssH,
  dpr = 1,
  viewW = 256,
  viewH = 240,
  maxScale = 12,
) {
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? Math.min(dpr, 4) : 1;
  const cssW = Math.max(1, availCssW);
  const cssH = Math.max(1, availCssH);
  const availPhysW = Math.max(1, Math.floor(cssW * safeDpr));
  const availPhysH = Math.max(1, Math.floor(cssH * safeDpr));

  const maxPhysScale = Math.min(
    maxScale,
    Math.floor(availPhysW / viewW),
    Math.floor(availPhysH / viewH),
  );

  const isCompactViewport = cssW < 540 || cssH < 460;

  if (maxPhysScale >= 1) {
    const intBackingW = viewW * maxPhysScale;
    const intBackingH = viewH * maxPhysScale;
    const intDisplayW = intBackingW / safeDpr;
    const intDisplayH = intBackingH / safeDpr;
    const fillRatio = Math.max(intDisplayW / cssW, intDisplayH / cssH);

    // Use 100% exact 1:1 physical-pixel integer scaling on all desktop/tablet/2K/4K/HiDPI screens,
    // and on mobile whenever integer physical scaling already utilizes >= 78% of the stage axis.
    if (!isCompactViewport || fillRatio >= 0.78) {
      return {
        logicalW: viewW,
        logicalH: viewH,
        backingW: intBackingW,
        backingH: intBackingH,
        displayW: intDisplayW,
        displayH: intDisplayH,
        renderScale: maxPhysScale,
        dpr: safeDpr,
        pixelPerfect: true,
      };
    }
  }

  // Fallback for ultra-compact low-DPR mobile screens where strict integer physical scaling
  // would either exceed (< 1x) or under-fill (< 78%) the small screen:
  // lock exact 16:15 aspect ratio in CSS and render to an integer-supersampled backing buffer.
  const cssFitScale = Math.min(cssW / viewW, cssH / viewH);
  let displayW = Math.max(1, Math.floor(viewW * cssFitScale));
  let displayH = Math.max(1, Math.round((displayW * viewH) / viewW));
  if (displayH > cssH) {
    displayH = Math.max(1, Math.floor(cssH));
    displayW = Math.max(1, Math.round((displayH * viewW) / viewH));
  }
  const supersampleScale = Math.max(2, Math.min(maxScale, Math.ceil(cssFitScale * safeDpr)));

  return {
    logicalW: viewW,
    logicalH: viewH,
    backingW: viewW * supersampleScale,
    backingH: viewH * supersampleScale,
    displayW,
    displayH,
    renderScale: supersampleScale,
    dpr: safeDpr,
    pixelPerfect: false,
  };
}
