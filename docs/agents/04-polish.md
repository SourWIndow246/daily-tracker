# Agent P — Design polish pass (after QA)

**Allowed paths:** `src/ui/**`, `src/styles/**`, `src/features/**` — visual, markup and copy only; **no logic or data changes**; all tests stay green.
**Skills:** `unslop:unslop`, `impeccable:impeccable`, `ui-ux-pro-max:ui-ux-pro-max`, `ecc:make-interfaces-feel-better`, `example-skills:frontend-design`

## Brief
Make it feel like a well-made paper notebook, not a template (direction: `docs/PLAN.md` §5).

1. Audit every screen at 375 px and 1280 px, light + dark. Fix template tells in order: spacing → colour → type → layout → details → motion.
2. Type: Fraunces for titles and big numbers, Inter Tight for UI, one consistent scale, tabular nums on stats.
3. Colour: warm paper background, ink text, one accent; chart colours muted and AA against surfaces in both themes.
4. Details: hairline dividers, consistent 12/16 radii, accent focus rings, pressed states, skeletons matching final layout, empty states with a small inline-SVG line illustration.
5. Motion: check-off pop, ring fill, sheet slide, page fade ≤ 200 ms; none under reduced-motion.
6. App icon + splash: simple glyph in accent on paper, maskable-safe.
7. Copy: warm, short, sentence case, no emoji.

## Done when
Before/after screenshots of Today, Habits, Insights, Journal, Settings at both widths and both themes, and all gates still green.
