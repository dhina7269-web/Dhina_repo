# Prompt: add premium motion and effects to the OPRL Biosciences website

Copy everything below the line into Claude Code (or hand it to a developer).

---

## Role and goal

You are a senior front-end motion designer and engineer. Add a complete, premium motion system to the OPRL Biosciences website: a B2B supplier of biotech kits, ELISA kits, reagents and lab equipment, based in Chennai.

The finished site should feel **precise, calm, modern and expensive**, like a top-tier scientific instrument brand. It must not feel playful or flashy. Every effect has to earn its place: it either guides the eye, confirms an action, or adds a sense of quality. If an effect does none of those, leave it out.

## Hard rules (do not break any of these)

1. **Do not change any text, prices, product data, links, images, video files, colours, layout, spacing or section order.** Only add motion, plus the small amount of CSS or markup that motion needs.
2. **Respect reduced motion.** When the user's device has `prefers-reduced-motion: reduce` turned on:
   - every effect is switched off or becomes a plain instant change;
   - no counting numbers, no auto-scrolling, no parallax, no slow zoom;
   - the content still appears, with nothing left hidden at opacity 0.
3. **Performance:**
   - Animate only `transform` and `opacity` (and `filter` only where noted, and only on small elements).
   - Never animate `width`, `height`, `top`, `left`, `margin`, `box-shadow` or `background-position` on large areas.
   - Target 60 fps on a mid-range Android phone.
   - Add `will-change` only while an element is animating, then remove it.
4. **Phones (≤ 640px):**
   - Run only the light effects marked **[phone ✓]**. Everything else is desktop and tablet only.
   - Never scroll-jack, never lock or alter scrolling, never block taps.
5. **No new heavy libraries.** Use CSS plus small React hooks, `IntersectionObserver` and `requestAnimationFrame`. Do not add GSAP, Framer Motion or Lottie unless an effect truly can't be done without it; if so, explain why and keep the added size under 30 kB gzipped.
6. **Accessibility:**
   - Focus outlines stay visible.
   - Nothing important is shown only on hover.
   - Animated numbers have their final value available to screen readers (use `aria-label` holding the final value).
   - Auto-moving content pauses on hover, on focus and when the tab is hidden.
7. **No layout shift.** Reveal animations must not change an element's size or push other content around. Measure CLS before and after; it must not get worse.
8. **Server rendering and no-JS:** content must be visible if JavaScript fails. Start hidden states only once JS has confirmed it is running, e.g. a `js-motion` class on `<html>` added by an early script.
9. Keep all motion code in clearly named files (see "Files"). Comment each effect with what it does and why.
10. Do not commit or push. Stop when done and report what you built, with measurements.

## Project facts

- **Stack:**
  - React + Vite client, wouter for routing, TypeScript, pnpm, on Windows.
  - Dev server: `npm run dev` on port 3100.
- **Styles:**
  - `client/src/styles/global.css` holds the site-wide rules.
  - Each page has its own CSS file, e.g. `client/src/pages/Home/HomePage.css`.
  - Many existing rules use `!important` and doubled class names (`.x.x`), so a new rule may need a stronger selector to win.
- **Brand colours:**

  | Use | Colour |
  |---|---|
  | Navy | `#0d4779` |
  | Blue | `#1d74bd` |
  | Light blue text on dark | `#9ec9f0` |
  | Dark band gradient | `#0d3b66 → #08213d → #050d18` |
  | Orange call-to-action | `#d2601a` |
  | Page background | blue-grey `#cbd9e8` to `#d5e0ec` |

- **Spacing:** the home page uses a golden-ratio scale (CSS variables `--g-8 … --g-144`: 8, 13, 21, 34, 55, 89, 144 px). Use those values for motion distances where possible, e.g. rise 21px, stagger 55ms or 89ms.
- **Branches:** work on `develop`. `old-design` is a saved copy of the earlier design; do not touch it.

## Motion language (use these tokens everywhere)

Define these once as CSS custom properties and as a TypeScript constant, and use only them:

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(.22, 1, .36, 1)` | entrances, reveals |
| `--ease-in-out` | `cubic-bezier(.65, 0, .35, 1)` | moves between two states |
| `--ease-spring` | `cubic-bezier(.34, 1.56, .64, 1)` | tiny confirm pops only (buttons, badges) |
| `--dur-fast` | `160ms` | hovers, presses |
| `--dur-base` | `340ms` | small reveals |
| `--dur-slow` | `610ms` | section reveals (≈ 377 × φ) |
| `--dur-hero` | `6000ms` | slow hero zoom |
| `--rise` | `21px` | reveal travel distance |
| `--stagger` | `55ms` | delay between siblings |

Principles:
- Things enter by **fading and rising**, never by sliding in from the side.
- Things leave instantly.
- Hover responses are fast (160ms); entrances are slower (340–610ms).
- At most **one** moving thing should draw the eye in any viewport at a time.

## Files to create

- `client/src/lib/motion/tokens.css`: the motion tokens above, plus the `js-motion` guard.
- `client/src/lib/motion/useReveal.ts`: an IntersectionObserver hook that adds `is-in` once an element is 15% visible (`threshold 0.15`, `rootMargin "0px 0px -8% 0px"`), then stops observing. It should stagger children through a CSS variable `--i`.
- `client/src/lib/motion/useCountUp.ts`: counts a number up when visible. Details:
  - eases out over 1200ms;
  - formats like the original ("2012", "46", "20%", "4.9");
  - keeps decimals;
  - jumps to the final value when reduced motion is on.
- `client/src/lib/motion/usePrefersReducedMotion.ts`
- `client/src/lib/motion/motion.css`: all reveal, hover and keyframe rules.
- Import `tokens.css` and `motion.css` once, globally, after `global.css`.

## Effects to build

Build them in this order. For each one: implement it, check it in the browser at 1440×900, 768×1024 and 375×812, then move on.

### 1. Section reveal on scroll [phone ✓]
- **Where:** every major section on every page. On Home that means `.why-panel`, `.welcome-video-section`, the categories section, `.steps-section`, `.featured-open`, `.watch-band`, `.review-open` and `.cta-band`. On other pages, cover `.page-intro`, `.about-lead`, `.welcome-panel`, `.section-soft`, `.about-grid`, `.contact-layout` and `.catalog-layout`.
- **How the section moves:** the heading block (eyebrow + h2) fades from 0 to 1 and rises by `--rise` over `--dur-slow` with `--ease-out`.
- **Children:** cards in a row (category tiles, shelf cards, video cards, review cards, About cards, profile rows) follow, staggered with `--stagger × index`. Cap the total stagger at 6 items; anything after the sixth shares the last delay.
- **Phones:** reduce the rise to 13px and the stagger to 34ms.
- **Must not:** re-animate when scrolling back up; delay the first screen. The hero is never hidden.

### 2. Page transitions [phone ✓]
- **What:** when the route changes, the old page fades out (120ms) and the new page fades in and rises 8px (240ms, `--ease-out`).
- **Scroll:** scroll position goes to the top on a new page, but is kept on browser back/forward.
- **Implementation:** use the View Transitions API where supported (`document.startViewTransition`) with a CSS fallback. The header and footer must **not** fade; only `<main>` does.

### 3. Header shrink on scroll
- **What:** after 80px of scroll, the header gets 8px shorter and slightly more opaque (frosted). Scrolling down more than 160px hides it with `translateY(-100%)`; any upward scroll brings it back. Transitions run 240ms with `--ease-in-out`.
- **Keep:** the About and Home pages' special see-through header at the very top must still work.
- **Phones:** shrink only, never hide.
- **Must not:** cause layout shift. Animate `transform` and `opacity` of the background layer, not the header's height; for the shorter state, scale the inner bar with transforms.

### 4. Hero: slow zoom + headline light sweep (Home)
- **Slow zoom [phone ✓]:**
  - The active slide image scales from 1.00 to 1.06 over `--dur-hero`, linear, and restarts each time a slide becomes active.
  - Earlier we deliberately removed a zoom because it cropped people's heads. So zoom from each slide's existing focus point (`object-position`, stored in `client/src/data/hero-slides.json`) and keep the scale ≤ 1.06.
  - Check that no slide crops a face or head.
- **Light sweep (desktop and tablet only):**
  - Once, 400ms after first load, a soft diagonal white gradient sweeps across the h1 "Tools for the work behind every discovery." over 1100ms.
  - Do it with a masked pseudo-element and `background-clip: text` or a `mask-image`, animating `transform` only.
  - Do not repeat it on every slide.
- **Slide change:** the existing crossfade stays as it is. Only add a 10px rise to the slide's text (if any) on change.

### 5. Count-up numbers [phone ✓]
- **Hero facts** (`.home-facts .fact b`): count up "2012", "46", "20%" when they come into view, over 1200ms with `--ease-out`.
  - "Made in India" has no number and doesn't animate.
  - Animate only the digits inside the text; keep the rest of each label as it is.
- **Reviews** (`.review-open .rating-big`): "4.9" counts from 0.0 to 4.9 over 1400ms. Then the five stars in the first review cards fill left to right, 80ms apart, using `opacity` and `scale` 0.6 → 1 with `--ease-spring`.
- **Screen readers:** read only the final values.

### 6. Steps line draw (Home, "Search. Compare. Connect. Quote.")
- **The line (desktop):**
  - When the section is 30% visible, a 2px line in `#1d74bd` draws from circle 01 to circle 04 behind the circles, over 1200ms.
  - Use an SVG path with `stroke-dasharray` / `stroke-dashoffset`, or a `scaleX` transform on a div.
- **Circles:** as the line reaches each one, it does a 1.0 → 1.06 → 1.0 pop (240ms, `--ease-spring`), and its big black number (01–04) fades from 0.3 to 1.
- **Phones [phone ✓]:**
  - The circles are a 2 × 2 grid, so there's no line.
  - Instead, the circles pop in turn, 120ms apart.

### 7. Featured products shelf (Home `.shelf`)
- **Card hover:** the photo scales 1.00 → 1.05 (400ms, `--ease-out`). The card's thin blue border goes from `rgba(29,116,189,.45)` to `#1d74bd`. "Get quote" gets a soft orange glow (an `opacity` change on a pseudo-element, never animated `box-shadow`).
- **Card press:** scale 0.98 for 120ms.
- **Arrows:** press feedback matches the card press. After each scroll ends, disable the left arrow at the start and the right arrow at the end (opacity .35).
- **Optional idle auto-scroll (desktop only, default OFF behind a flag):**
  - After 4s of no interaction, the shelf advances one card every 5s.
  - It stops for good after any interaction.
  - It pauses when the tab is hidden or the shelf is off-screen.
- **Must not:** change the card size or the "exactly 4 whole cards visible" rule. Cards stay plain white, with no shadows.

### 8. Watch band ambient glow (Home `.watch-band`)
- **Background:** behind the content, two very large blurred radial glows (`#1d74bd` at 18% and `#1f8a8a` at 12%) drift slowly over 24s, alternating, as `transform: translate` on fixed-size pseudo-elements. The blur is static; only `transform` animates.
- **Video thumbnails:** on hover they zoom 1.04, and the play button grows to 1.08 and turns orange (`#d2601a`).
- **Phones:** static glow, no drift.

### 9. Buttons and links [phone ✓ for press]
- **All `.button`:** hover lifts by `translateY(-1px)` (160ms); press scales to 0.98 (100ms).
- **"Request quote" (header) and "Request a quote" (CTA band):**
  - A thin diagonal shine sweeps across them once every 8s: a pseudo-element moving via `transform`, 900ms, with a long pause between.
  - It pauses on hover and stops entirely under reduced motion.
- **Arrow icons:** inside "Browse all products", "Read the reviews", "About the company" and the other arrow links, the arrow nudges 3px right on hover.

### 10. Category tiles 3D tilt (Home categories, desktop only)
- **The tilt:** on pointer move, tilt up to 4° on X and Y (with `perspective: 800px`) toward the pointer, and lift the image 6px with `translateZ`. On pointer leave, return to flat over 400ms.
- **Rendering:** throttle to `requestAnimationFrame`.
- **Off:** for touch and coarse pointers (`@media (hover: none)`), and under reduced motion.

### 11. Cursor glow on dark sections (desktop only)
- **Where:** only inside `.watch-band`, the dark Contact cards (`.contact-info`, `.contact-form-panel`) and the About "How we work" cards.
- **What:** a 320px soft radial glow (`#9ec9f0` at 10%) follows the pointer.
- **How:** set CSS variables `--mx` and `--my` via `requestAnimationFrame`, drawn with a `radial-gradient` on a pseudo-element. Hide it when the pointer leaves.
- **Off:** for `hover: none`.

### 12. Micro details [phone ✓]
- **Form fields (Contact):** on focus, the field border animates to `#1d74bd` over 160ms, and the label goes 1px up and to full contrast.
- **Back-to-top button:** fades and rises in after 600px of scroll; press pop on click.
- **Image loading:** product and category images fade from 0 to 1 (240ms) once loaded, and never flash.
- **Skeletons:** if any list loads asynchronously, show a calm shimmer (a 1.4s linear gradient sweep on a pseudo-element). Only if such loading exists; don't invent it.

## Testing and proof (required before you report done)

1. **Views:** check every page (Home, Products, a product detail, Contact, About, Reviews, Photos, Careers, Site map) at 1440×900, 768×1024 and 375×812.
2. **Reduced motion:** turn it on (emulate `prefers-reduced-motion: reduce`) and confirm all of the following:
   - nothing animates;
   - every number shows its final value;
   - nothing stays hidden;
   - nothing auto-scrolls.
3. **No JavaScript:** disable JS (or simulate the `js-motion` class missing) and confirm all content is visible.
4. **Smoothness:** scroll the whole home page with the performance panel on a 4× CPU slowdown. Report long frames, and fix any effect that drops below 50 fps.
5. **Layout shift:** measure CLS on Home before and after. It must not increase.
6. **Keyboard:** tab through Home, and confirm focus is always visible and auto-scroll pauses on focus.
7. **Console:** zero errors and zero warnings in the browser console, and no Vite error overlay.
8. **Types:** `npx tsc --noEmit` passes.

## Report back with

- A table of the 12 effects: built, skipped (and why), phone on/off, and the files touched.
- Before and after for CLS, plus the worst frame time on the home page.
- Anything you couldn't do within these rules, with a suggested alternative.
- A note of any existing CSS you had to override, with the selector you used.

Do not commit or push; I'll review first.
