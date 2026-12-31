# Theme render review fixes — 31 December 2026

Source review: `theme-render-review-2026-12-31/README.md` against live `2511335`.

## Resolution by finding

1. **Sliders barely changed the look:** Art strength now changes world and scene brightness in addition to opacity. Darkness/glow retain their separate controls. Composition changes below address the larger issue.
2. **Title collisions:** Scene copy now has a protected dark halo, narrower balanced subtitles and increased top spacing. Clockwork information uses opaque dark backplates.
3. **Empty lower half:** Scene content moved down; Casino gets a larger gold winner pool, Clockwork keeps lower machinery, and Wonderland uses more of its tea/cards/soldier composition.
4. **“Anna WIN”:** corrected to `Anna WINS`; split winners retain `WIN`.
5. **Casino climax:** enlarged gold pool, stronger weighted chips and more visible predator layers in dark chapters.
6. **Clockwork contrast:** pot, player hands and verified-fact surfaces use stronger opaque backing.
7. **Transparent bottom bar:** stable themed bars are now opaque and no longer reveal ghost seat text.
8. **Noisy Wonderland felt:** a central dark radial reading zone sits behind pot, board and status text.
9. **Quiet world barely visible:** stable world art uses full art opacity with a lighter readability veil.
10. **Quiet preview played ALL IN:** Run moment now leaves Quiet in the actual quiet state.

## Additional owner corrections

- Table artwork no longer clips or miscenters cards.
- Casino uses a traditional rounded rectangle.
- Clockwork retains a clock image without a circular clipping container.
- Wonderland uses an asymmetrical storybook shape.
- Flop and turn return to the normal all-in probability interface with background effects only.
- Dedicated river reveal restored; final showdown remains explicit.
- Nine rotating custom card backs added, including the 2% Casino prestige back.

## Validation

- Complete V3 suite: 169/169 at review-fix stage; 167/167 before review additions.
- Three-theme 390×844 geometry: all board cards inside, no sideways scroll, no overlap.
- Timed sequence sampled at reveal, normal flop, normal turn, river, showdown and winner: expected visibility and no page errors.
- Post-fix quiet/all-in/winner matrix: 9/9, titles/subtitles within viewport, no page errors.
- Targeted dealt soak: five hands, eight all-ins, 468 steps, zero problems.
- Card-back generator and visual contact sheet checked.

Candidate PWA shell: 37. Not yet pushed.
