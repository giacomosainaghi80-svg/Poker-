# All-in Show Theme Lab candidate — 31 December 2026

## What is included

- Firebase-free visual tuning page: `v3/theme-lab.html`.
- V3 Test menu card only; stable V3 menu remains unchanged.
- Source-of-truth direction: `v3/THEME_WORLDS_SPEC.md`.
- Private Casino variants: The Arrival, The Sharks, The High Roller.
- Clockwork variants: Calibration, Pressure, Verdict.
- Cinematic-vector and realistic-WebP candidates for each variant, plus split comparison.
- Wonderland retained as the benchmark.
- Controls for intensity, moment, art, darkness, glow, texture, particles, motion, speed, copy, decorative marks, reduced motion, automatic fallback, sound and volume.
- Local save and JSON export.
- Live FPS display with reduced-detail and static fallback stages.
- Procedural Casino, Clockwork and Wonderland sound grammars. No external audio.

## Asset provenance

All candidate art is original and generated locally. No external image, protected character, logo or composition is used. The realistic WebPs are rasterizations of reproducible local SVG sources.

## Validation completed

- Theme generator syntax and freshness passed.
- Existing Wonderland/Casino/Clockwork art generator freshness passed.
- Six realistic WebPs are current and non-empty.
- Stable V3 embedded-module parity passed.
- Isolated V3 Test build and parity passed.
- Focused Theme Lab tests: 5/5.
- Loopback-only browser DOM smoke loaded the page, CSS, JavaScript, vector art and WebP art with HTTP 200 and no reported JavaScript/resource error. The only 404 was the browser's optional `/favicon.ico` request.
- The six realistic assets were visually inspected for composition and clipping.

## Deliberately not run

Per the owner's testing rhythm, the long V3 suite, screenshot matrix, soak tests, live Firebase tests and physical-phone checks were not run. The visible AgentSpaces Browser was unavailable, so no interactive AgentSpaces recording or screenshot was created.

## Production status

This is a design-lab candidate. It does not change production theme defaults or Firebase behavior. Casino and Clockwork variants should be promoted into the real All-in Show renderer only after owner playtesting and configuration approval.
