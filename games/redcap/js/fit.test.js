import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFitScale, computeCanvasMetrics } from "./fit.js";

test("fit scale considers both width and height", () => {
  assert.equal(computeFitScale(1024, 960), 4);
  // 1280×800 desktop: chrome leaves ~600px height → scale 2, not width-only 4
  assert.equal(computeFitScale(1280, 600), 2);
  assert.equal(computeFitScale(256, 240), 1);
  assert.equal(computeFitScale(200, 200), 1);
  assert.ok(computeFitScale(1920, 400) <= 1);
});

test("computeCanvasMetrics delivers exact physical integer pixels across 1080p, 2K, 4K and fractional DPR", () => {
  // 1080p fullscreen stage (DPR 1.0) -> 4x (1024x960)
  const m1080 = computeCanvasMetrics(1860, 976, 1);
  assert.equal(m1080.renderScale, 4);
  assert.equal(m1080.backingW, 1024);
  assert.equal(m1080.backingH, 960);
  assert.equal(m1080.displayW, 1024);
  assert.equal(m1080.displayH, 960);
  assert.equal(m1080.pixelPerfect, true);

  // 1080p @ 125% Windows scaling (1536x864 CSS, DPR 1.25) -> 4x physical (1024x960 backing, 819.2x768 CSS)
  const m125 = computeCanvasMetrics(1480, 772, 1.25);
  assert.equal(m125.renderScale, 4);
  assert.equal(m125.backingW, 1024);
  assert.equal(m125.backingH, 960);
  assert.ok(Math.abs(m125.displayW * 1.25 - m125.backingW) < 1e-6);
  assert.ok(Math.abs(m125.displayH * 1.25 - m125.backingH) < 1e-6);
  assert.equal(m125.pixelPerfect, true);

  // 2K (2560x1440, DPR 1.0) -> 5x (1280x1200)
  const m2k = computeCanvasMetrics(2480, 1290, 1);
  assert.equal(m2k.renderScale, 5);
  assert.equal(m2k.backingW, 1280);
  assert.equal(m2k.backingH, 1200);
  assert.equal(m2k.pixelPerfect, true);

  // 4K (3840x2160, DPR 1.0) -> 8x (2048x1920)
  const m4k = computeCanvasMetrics(3760, 1980, 1);
  assert.equal(m4k.renderScale, 8);
  assert.equal(m4k.backingW, 2048);
  assert.equal(m4k.backingH, 1920);
  assert.equal(m4k.pixelPerfect, true);

  // 4K Retina (1920x1080 CSS, DPR 2.0) -> 7x or 8x physical integer pixels
  const m4kRetina = computeCanvasMetrics(1860, 910, 2);
  assert.equal(m4kRetina.renderScale, 7);
  assert.equal(m4kRetina.backingW, 1792);
  assert.equal(m4kRetina.backingH, 1680);
  assert.equal(m4kRetina.displayW, 896);
  assert.equal(m4kRetina.displayH, 840);
  assert.equal(m4kRetina.pixelPerfect, true);

  // Modern phone (390x844 CSS, DPR 3.0) -> 4x physical integer pixels
  const mPhone3x = computeCanvasMetrics(366, 520, 3);
  assert.equal(mPhone3x.renderScale, 4);
  assert.equal(mPhone3x.backingW, 1024);
  assert.equal(mPhone3x.backingH, 960);
  assert.equal(mPhone3x.pixelPerfect, true);

  // Compact low-DPR mobile fallback preserves 16:15 aspect ratio & supersamples
  const mSmall = computeCanvasMetrics(350, 420, 1);
  assert.ok(mSmall.displayW <= 350 && mSmall.displayH <= 420);
  assert.ok(Math.abs(mSmall.displayW / mSmall.displayH - 256 / 240) < 0.01);
  assert.equal(mSmall.backingW % 256, 0);
  assert.equal(mSmall.backingH % 240, 0);
});
