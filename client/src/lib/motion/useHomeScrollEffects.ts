import { useEffect, type MutableRefObject } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { refreshScroll } from "./refreshScroll";
import { follow } from "./follow";
import { prefersReducedMotion } from "./usePrefersReducedMotion";
import { checkFinished, resetFinished } from "./pageFinish";
import { releasedAbove, releasedTotal, releasePassed } from "./pinRelease";

gsap.registerPlugin(ScrollTrigger);

type StepOffset = {
  dx: number;
  dy: number;
};

const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;
/** Worth writing: changed enough to see, or arrived at either end. */
const changed = (v: number, last: number, eps: number) =>
  Math.abs(v - last) > eps || (v !== last && (v === 0 || v === 1));

/**
 * High-FPS continuous scroll-linked motion driver for Home (`/`) only:
 * 1. Top reading/scroll progress hairline (`scaleX` `0 -> 1`).
 * 2. Hero multi-plane exit parallax (`.hc-slides` drift + `.hero-center` fade/lift).
 * 3. Browse by category layered parallax (`.hc-parallax-head` slower, `.hc-parallax-body` faster).
 * 4. Four Sourcing steps unstack from one central scaled circle before the progress line draws.
 * 5. Why OPRL showcase / Reviews `4.9` score subtle drift & CTA finale scale settle.
 *
 * Animations follow the scroll in both directions, always. Only the review
 * section (ReviewPhone.tsx) stays finished once the very bottom of the page
 * has been reached (pageFinish.ts); the stretch it was held for is then taken
 * out of the page here (pinRelease.ts).
 *
 * Uses cached layout geometry, writes only compositor-friendly transforms/opacities,
 * pauses work when sections are off-screen, and restores cleanly on unmount.
 */
export function useHomeScrollEffects(
  whyMorphRef?: MutableRefObject<number>,
  /** Welcome split (wider than 640px): 0..1 while the video opens between
   * "Welcome" and "to", holds, then grows to fill the screen. */
  welcomeSplitRef?: MutableRefObject<number>,
  /** 0..1: the wide ribbons behind "Welcome to OPRL" running in. */
  welcomeSilkRef?: MutableRefObject<number>
) {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;

    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;

    const progressBar = document.querySelector<HTMLElement>(".m-scroll-progress");
    const hcSlides = main.querySelector<HTMLElement>(".home-hero .hc-slides");
    const heroCenter = main.querySelector<HTMLElement>(".home-hero .hero-center");
    // Hero and facts row: held in place while the Why OPRL photo zooms.
    const heroSection = main.querySelector<HTMLElement>(".facts-deck > .home-hero");
    const heroHoldTargets = Array.from(
      main.querySelectorAll<HTMLElement>(".facts-deck > :is(.home-hero, .home-facts)")
    );

    // Cards stack: Why OPRL (Card 1, which turns into "Welcome to OPRL"), Video (Card 2), and Browse by category sheet
    const whyCatStack = main.querySelector<HTMLElement>(".why-cat-stack");
    const stackWhyCard = whyCatStack?.querySelector<HTMLElement>(":scope > .stack-card-why") ?? null;
    // Phones: pinned just under the header (its top is in HomePage.css).
    const facts = main.querySelector<HTMLElement>(".facts-deck > .home-facts");
    const factsTop = () => (facts ? parseFloat(getComputedStyle(facts).top) || 0 : 0);
    const whyPanel = stackWhyCard?.querySelector<HTMLElement>(".why-panel") ?? null;
    const whyDim = whyPanel?.querySelector<HTMLElement>(":scope > .stack-card-dim") ?? null;
    const whyVideoRunway = whyCatStack?.querySelector<HTMLElement>(":scope > .why-video-runway") ?? null;

    const stackVideoCard = whyCatStack?.querySelector<HTMLElement>(":scope > .stack-card-video") ?? null;
    const videoPanel = stackVideoCard?.querySelector<HTMLElement>(".video-stack-panel") ?? null;
    const videoDim = videoPanel?.querySelector<HTMLElement>(":scope > .stack-card-dim") ?? null;

    // Mobile Skiper-16 split Why OPRL + Video cards stack targets
    const whyIntroCard = whyPanel?.querySelector<HTMLElement>(".why-intro-card") ?? null;
    const whyPanelHead = whyPanel?.querySelector<HTMLElement>(".panel-head") ?? null;
    const whyLabImg = whyPanelHead?.querySelector<HTMLElement>(".why-lab-bg > img") ?? null;
    const whyTextLayers = Array.from(
      whyPanelHead?.querySelectorAll<HTMLElement>(":scope > :not(.why-lab-bg)") ?? []
    );
    const whyShowcaseCard = whyPanel?.querySelector<HTMLElement>(".why-showcase-wrap") ?? null;
    const whyListCard = whyPanel?.querySelector<HTMLElement>(".why-list-card") ?? null;
    const whyList = whyPanel?.querySelector<HTMLElement>(".why-list") ?? null;
    // Target actual rendered boxes (note .why-intro-card / .why-list-card use display: contents on desktop)
    const whyFadeTargets = [whyPanelHead, whyShowcaseCard, whyList].filter(
      (el): el is HTMLElement => Boolean(el)
    );
    // Phones: the film is the 3rd card of the deck (wider screens show it in
    // the Welcome split instead; this card is hidden there by CSS).
    const phoneFilmPanel =
      whyCatStack?.querySelector<HTMLElement>(":scope > .stack-card-film-m .video-stack-panel") ?? null;
    const mobileCards = [
      whyIntroCard,
      whyListCard,
      videoPanel ?? phoneFilmPanel,
    ].filter(
      (el): el is HTMLElement => Boolean(el)
    );
    const mobileDims = mobileCards.map(card =>
      card.querySelector<HTMLElement>(":scope > .m-stack-dim, :scope > .stack-card-dim")
    );

    // The section that follows the deck and rises over it: Browse by category,
    // unless another one was moved there (Admin → Home page). Only Browse by
    // category has the parallax of its heading and tiles.
    const hcSection =
      (main.querySelector(".facts-deck")?.nextElementSibling as HTMLElement | null) ??
      main.querySelector<HTMLElement>(".home-categories-section");
    const hcHead = hcSection?.querySelector<HTMLElement>(".hc-parallax-head") ?? null;
    // The heading lines with a parallax of their own (motion.css, "Text parallax").
    const hcLines = Array.from(hcHead?.querySelectorAll<HTMLElement>(".eyebrow, h2, .text-link") ?? []);
    const hcBody = hcSection?.querySelector<HTMLElement>(".hc-parallax-body") ?? null;

    let card1H = 560;
    let card1StickyTop = 88;
    let card2StickyTop = 110;
    let card2FlowTop = 0;
    let card2H = 480;
    let videoRunwayPx = 0;
    let expandPinStartY = 0;
    let expandPreHold = 160;
    let expandAnimSpan = 400;
    // Distance the Why OPRL content scrolls up to leave the screen.
    let whyLiftSpan = 800;
    // Welcome split: where (scrollY) it starts and how long it runs.
    const hasWelcomeSplit = Boolean(welcomeSplitRef && whyPanel?.querySelector(".why-split-video"));
    let splitStartY = 0;
    let splitSpan = 1;
    let fadeWhyBehindVideo = false;
    let lastMorphP = -1;
    let lastWhyParallax = -99;
    // Top of the photo area inside Card 1, and the photo's last offset.
    let whyLabOffset = 0;
    let lastLabY = NaN;
    let lastHeroHold = -1;
    let lastStackP = -1;
    let lastCoverP = -1;
    let mCardH = 300;
    let mStickyTops: number[] = [];
    let mFlowTops: number[] = [];
    let mLockY: number[] = [];
        let lastMobileP = -1;
    let lastMobileCoverP = -1;

    // Steps pin stage + unstack + sequential circle completion targets
    const stepsStage = main.querySelector<HTMLElement>(".steps-pin-stage");
    const stepsFrame = stepsStage?.querySelector<HTMLElement>(".steps-pin-frame") ?? null;
    const stepsSection = stepsStage?.querySelector<HTMLElement>(".steps-section") ?? main.querySelector<HTMLElement>(".steps-section");
    const stepsGrid = stepsSection?.querySelector<HTMLElement>(".steps-grid") ?? null;
    const stepsLine = stepsSection?.querySelector<HTMLElement>(".steps-line") ?? null;
    const stepCircles = Array.from(stepsSection?.querySelectorAll<HTMLElement>(".step-circle") ?? []);
    const stepsCore = stepsSection?.querySelector<HTMLElement>(".steps-core") ?? null;
    const stepCopyGroups = stepCircles.map(c =>
      Array.from(c.querySelectorAll<HTMLElement>("h3, p"))
    );

    let viewH = window.innerHeight || 900;
    let docMaxY = 1;
    let isPhone = window.matchMedia("(max-width: 640px)").matches;
    let isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;

    let heroH = 700;
    // Phones: where the hero photo's lower edge stops (px from the screen top).
    let heroPinBottom = 92;

    let hcTop = 0;
    let hcH = 600;

    let stepsStageTopY = 0;
    let stepsStickyTop = 108;
    let stepsRunwayPx = 880;
    // Part of the runway in which the one circle splits into four.
    let stepsSplitShare = 0.34;
    let stepsTop = 0;
    let stepsH = 400;
    let stepsGridTop = 0;
    let stepsGridH = 220;
    let stepOffsets: StepOffset[] = [];
    let stepBigScale = 1.28;

    let lastPageProg = -1;
    let lastHeroP = -1;
    let lastHcP = -1;
    let lastSplitP = -1;
    let lastSettled = false;
    let lastCopyOp = -1;
    let lastStepP = -1;

    // Phones: the address bar hides and shows while scrolling, changing
    // innerHeight (and firing resize). Everything pinned here (the card deck,
    // "A clearer way to source") is placed from the screen height, so using
    // the live value made those pinned parts jump: the shake. Use the
    // smallest height seen at this width instead (the screen with the bar
    // showing), which stays the same while the bar moves.
    let stableW = 0;
    let stableH = 0;
    const stableViewH = () => {
      const w = window.innerWidth;
      const h = window.innerHeight || 900;
      if (!isPhone || w !== stableW || stableH === 0 || Math.abs(h - stableH) > 220) {
        stableW = w;
        stableH = h;
      } else {
        stableH = Math.min(stableH, h);
      }
      return stableH;
    };
    // Resize events that are only the address bar moving (phones, same width,
    // small height change) need no re-measure.
    let lastResizeW = window.innerWidth;
    let lastResizeH = window.innerHeight;
    const isBarOnlyResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const barOnly = isPhone && w === lastResizeW && Math.abs(h - lastResizeH) < 220;
      lastResizeW = w;
      lastResizeH = h;
      return barOnly;
    };

    const layoutCenterIn = (el: HTMLElement, ancestor: HTMLElement) => {
      let x = el.offsetWidth * 0.5;
      let y = el.offsetHeight * 0.5;
      let cur: HTMLElement | null = el;
      while (cur && cur !== ancestor) {
        x += cur.offsetLeft;
        y += cur.offsetTop;
        cur = cur.offsetParent as HTMLElement | null;
      }
      return { x, y };
    };

    const collect = () => {
      const y = window.scrollY;
      isPhone = window.matchMedia("(max-width: 640px)").matches;
      viewH = stableViewH();
      isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;

      const heroEl = main.querySelector<HTMLElement>(".home-hero");
      if (heroEl) heroH = Math.max(320, heroEl.getBoundingClientRect().height);

      // Configure cards stack inside .why-cat-stack (mobile 4-card Skiper-16 split OR desktop 2-card zoom+video stack)
      // before computing Category & Steps coordinates below it.
      if (isPhone && whyCatStack && mobileCards.length >= 3) {
        // Clear desktop expand/stack properties if resized down from desktop
        whyCatStack.style.removeProperty("--stack-why-top");
        whyCatStack.style.removeProperty("--stack-video-top");
        whyCatStack.style.removeProperty("--stack-video-runway");
        if (whyPanel) {
          whyPanel.classList.remove("is-why-morphed");
          whyPanel.style.transform = "";
          whyPanel.style.opacity = "";
        }
        whyFadeTargets.forEach(el => {
          el.style.transition = "";
          el.style.willChange = "";
          el.style.opacity = "";
          el.style.transform = "";
        });
        videoPanel?.style.removeProperty("--stack-video-min-h");
        whyVideoRunway?.style.removeProperty("height");
        hcSection?.style.removeProperty("margin-top");

        mCardH = Math.max(240, mobileCards[0].offsetHeight || 300);
        const stepPx = 16;
        const stepCount = Math.max(1, mobileCards.length - 1);
        // The four stats stay pinned under the header for the whole deck and
        // the cards stop below them. Short screens get a tighter row.
        const deckRoom = () => viewH - (factsTop() + (facts?.offsetHeight ?? 0) + 14 + mCardH + stepCount * stepPx);
        facts?.classList.remove("is-tight");
        if (deckRoom() < 12) facts?.classList.add("is-tight");
        const baseTop = factsTop() + (facts?.offsetHeight ?? 0) + 14;
        // The hero photo stops together with the stats, so the two stay exactly as
        // they sit on the page: the photo ends 16px into the first row.
        heroPinBottom = factsTop() + 16;
        heroSection?.style.setProperty("--hero-pin-top", `${heroPinBottom - heroH}px`);
        heroSection?.parentElement?.style.setProperty("--facts-h", `${facts?.offsetHeight ?? 0}px`);
        mStickyTops = mobileCards.map((_, i) => baseTop + i * stepPx);
        mStickyTops.forEach((topPx, i) => {
          whyCatStack.style.setProperty(`--m-stack-top-${i}`, `${topPx}px`);
        });

        const baseTopY =
          stepsStage && stepsFrame && stepsFrame.contains(whyCatStack)
            ? stepsStage.getBoundingClientRect().top +
              y +
              (whyCatStack.getBoundingClientRect().top - stepsFrame.getBoundingClientRect().top)
            : whyCatStack.getBoundingClientRect().top + y;
        const stackPadTop = parseFloat(window.getComputedStyle(whyCatStack).paddingTop) || 0;

        mFlowTops = [];
        mLockY = [];
        let cursorY = baseTopY + stackPadTop;
        for (let i = 0; i < mobileCards.length; i++) {
          const card = mobileCards[i];
          const mt = parseFloat(window.getComputedStyle(card).marginTop) || 0;
          cursorY += mt;
          mFlowTops.push(cursorY);
          mLockY.push(cursorY - mStickyTops[i]);
          cursorY += card.offsetHeight || mCardH;
        }

        if (hcSection) {
          const hcMarginTop = parseFloat(window.getComputedStyle(hcSection).marginTop) || 0;
          // The section is pulled up into the runway at the end of the deck.
          hcTop = cursorY + (whyVideoRunway?.offsetHeight ?? 0) + hcMarginTop;
          hcH = hcSection.getBoundingClientRect().height;
        }
      } else if (whyCatStack && stackWhyCard && whyPanel) {
        for (let i = 0; i < 4; i++) whyCatStack.style.removeProperty(`--m-stack-top-${i}`);
        mobileCards.forEach((c, idx) => {
          if (idx < 3) {
            c.style.willChange = "";
            c.style.transform = "";
          }
        });
        mobileDims.forEach(d => {
          if (d) {
            d.style.willChange = "";
            d.style.opacity = "";
          }
        });

        card1H = Math.max(240, whyPanel.offsetHeight || stackWhyCard.offsetHeight);
        const hdrClear = isPhone ? 74 : 88;
        const stackOffset = isPhone ? 16 : 22;

        const dockTop =
          card1H + hdrClear + 16 <= viewH
            ? Math.round(clamp((viewH - card1H) * 0.44, hdrClear, 108))
            : Math.round(Math.min(hdrClear, viewH - card1H - 12));
        // Card 1 stops (and its photo zooms) as soon as it is fully on screen, with
        // the hero still showing above it, instead of first docking under the header.
        // The video card still docks where it did before.
        card1StickyTop = Math.max(dockTop, Math.round(viewH - card1H - 40));
        card2StickyTop = Math.max(hdrClear + 8, dockTop + stackOffset);

        whyCatStack.style.setProperty("--stack-why-top", `${card1StickyTop}px`);
        whyCatStack.style.setProperty("--stack-video-top", `${card2StickyTop}px`);

        // Pinned: first the Why OPRL content scrolls up and away (whyLiftSpan),
        // then "Welcome to OPRL" forms, starting as the last of it leaves.
        whyLiftSpan = card1StickyTop + card1H;
        expandPreHold = Math.round(whyLiftSpan * 0.56);
        expandAnimSpan = Math.round(clamp(viewH * 0.74, 560, 780));
        // "Welcome to OPRL" sits in the middle of the screen, inside its panel.
        const welcomeRoom = Math.max(0, card1H / 2 - 170);
        whyPanel.style.setProperty(
          "--welcome-shift",
          `${Math.round(clamp(viewH / 2 - (card1StickyTop + card1H / 2), -welcomeRoom, welcomeRoom))}px`
        );
        const expandPostHold = isPhone ? 120 : 260;
        const gapBelowCard1 = Math.max(0, viewH - (card1StickyTop + card1H));
        // Welcome split, after "Welcome to OPRL" has formed: the video opens
        // in the gap (open), holds on its first frame (hold), grows to fill
        // the screen as the words move out (zoom), then plays for a while
        // (watch) before Browse by category rises over it.
        let splitRunway = 0;
        if (hasWelcomeSplit) {
          // About 40% less scrolling than before (open+hold+zoom was 1.75
          // screens, now 1.03).
          // settle: "Welcome to OPRL" rests fully formed before the gap opens.
          const settle = Math.round(viewH * 0.35);
          const open = Math.round(viewH * 0.4);
          const hold = Math.round(viewH * 0.18);
          const zoom = Math.round(viewH * 0.45);
          // watch: the film rests at its full size (shorter than settle) before
          // Browse by category rises over it.
          const watch = Math.round(viewH * 0.3);
          splitSpan = open + hold + zoom;
          splitRunway = settle + splitSpan + watch;
          // Set below, once the pin start is known.
          splitStartY = settle;
        }
        const videoRunway =
          expandPreHold + expandAnimSpan + Math.max(expandPostHold, gapBelowCard1 + 48) + splitRunway;
        videoRunwayPx = Math.max(0, videoRunway);
        whyCatStack.style.setProperty("--stack-video-runway", `${videoRunwayPx}px`);
        if (!stackVideoCard) {
          // Run the video pin inside .why-cat-stack via .why-video-runway so
          // the Video card unpins naturally right before Browse by category,
          // instead of Browse by category sliding over the pinned video.
          if (whyVideoRunway) whyVideoRunway.style.height = `${videoRunwayPx}px`;
          if (hcSection) {
            const splitOverhang = hasWelcomeSplit
              ? Math.max(0, Math.round(viewH - 24 - (card1StickyTop + card1H)))
              : 0;
            hcSection.style.marginTop = splitOverhang > 0 ? `${splitOverhang}px` : "";
          }
          card2StickyTop = card1StickyTop;
        }

        if (videoPanel) {
          const coverWhyH = Math.max(
            0,
            Math.round(card1H * (isPhone ? 0.94 : 0.93) - Math.max(0, card2StickyTop - card1StickyTop))
          );
          const safeVideoMaxH = Math.max(220, viewH - card2StickyTop - 16);
          const targetMinH = Math.min(coverWhyH, safeVideoMaxH);
          videoPanel.style.setProperty("--stack-video-min-h", targetMinH > 0 ? `${targetMinH}px` : "0px");
        }

        const baseTop =
          stepsStage && stepsFrame && stepsFrame.contains(whyCatStack)
            ? stepsStage.getBoundingClientRect().top +
              y +
              (whyCatStack.getBoundingClientRect().top - stepsFrame.getBoundingClientRect().top)
            : whyCatStack.getBoundingClientRect().top + y;
        const stackPadTop = parseFloat(window.getComputedStyle(whyCatStack).paddingTop) || 0;
        const card1FlowTop = baseTop + stackPadTop;
        expandPinStartY = card1FlowTop - card1StickyTop;
        if (hasWelcomeSplit) {
          // splitStartY holds the settle distance here (set above).
          splitStartY = expandPinStartY + expandPreHold + expandAnimSpan + splitStartY;
        }
        if (whyPanelHead) {
          whyLabOffset =
            layoutCenterIn(whyPanelHead, stackWhyCard).y -
            whyPanelHead.offsetHeight / 2 +
            whyPanelHead.clientTop;
        }
        const card2MarginTop = stackVideoCard
          ? parseFloat(window.getComputedStyle(stackVideoCard).marginTop) || 0
          : 0;
        card2FlowTop = card1FlowTop + stackWhyCard.offsetHeight + card2MarginTop;
        card2H = stackVideoCard
          ? Math.max(200, videoPanel?.offsetHeight || stackVideoCard.offsetHeight || 420)
          : card1H;
        // On narrow screens where Video card is shorter than Why OPRL, fade Card 1 out cleanly as Card 2 docks over it
        // so Card 1 never overhangs awkwardly above/below the shorter video card.
        fadeWhyBehindVideo = card2H + 24 < card1H * 0.92 || card1StickyTop < hdrClear - 8;

        if (hcSection) {
          const cr = hcSection.getBoundingClientRect();
          hcTop =
            stepsStage && stepsFrame && stepsFrame.contains(hcSection)
              ? stepsStage.getBoundingClientRect().top + y + (cr.top - stepsFrame.getBoundingClientRect().top)
              : cr.top + y;
          if (!stackVideoCard) card2FlowTop = hcTop;
          hcH = cr.height;
        }
      } else if (hcSection) {
        const cr = hcSection.getBoundingClientRect();
        hcTop =
          stepsStage && stepsFrame && stepsFrame.contains(hcSection)
            ? stepsStage.getBoundingClientRect().top + y + (cr.top - stepsFrame.getBoundingClientRect().top)
            : cr.top + y;
        hcH = cr.height;
      }

      if (stepsSection && stepsGrid) {
        const sr = stepsSection.getBoundingClientRect();
        const gr = stepsGrid.getBoundingClientRect();
        stepsH = sr.height;
        stepsGridH = gr.height;
        if (stepsStage && stepsFrame) {
          const stRect = stepsStage.getBoundingClientRect();
          const frRect = stepsFrame.getBoundingClientRect();
          stepsStageTopY = stRect.top + y;
          const stepsOffsetInFrame = sr.top - frRect.top;
          const frameH = frRect.height;
          stepsTop = stepsStageTopY + stepsOffsetInFrame;
          stepsGridTop = stepsTop + (gr.top - sr.top);

          // .steps-pin-frame now combines "A clearer way to source" and
          // "Featured products" in one frame. Pin flush to top (0) so the
          // brand-blue feather meets the viewport edge and the Steps circles
          // stay visible at the top with Featured products filling below.
          stepsStickyTop = 0;
          stepsFrame.style.setProperty("--steps-frame-top", "0px");

          // Runway keeps the combined frame pinned while all 4 circles finish (by pinP = 0.78)
          // before releasing smoothly into the Watch band.
          // Phones and tablets have no line to draw after the split, so the
          // hold is just the split plus a short rest.
          stepsRunwayPx = isPhone ? 310 : isDesktopSteps ? 860 : 390;
          stepsSplitShare = isDesktopSteps ? 0.34 : 0.75;
          const runwayStr = `${stepsRunwayPx}px`;
          if (stepsStage.style.getPropertyValue("--steps-pin-runway") !== runwayStr) {
            stepsStage.style.setProperty("--steps-pin-runway", runwayStr);
          }
        } else {
          stepsTop = sr.top + y;
          stepsGridTop = gr.top + y;
        }
        const gridCx = stepsGrid.offsetWidth * 0.5;
        const gridCy = stepsGrid.offsetHeight * 0.5 + (isDesktopSteps ? 16 : 0);
        stepOffsets = stepCircles.map(circle => {
          const c = layoutCenterIn(circle, stepsGrid);
          return { dx: gridCx - c.x, dy: gridCy - c.y };
        });
        stepBigScale = isPhone ? 1.24 : 1.28;
      }

      docMaxY = Math.max(1, document.documentElement.scrollHeight - viewH);

      document.documentElement.classList.toggle("has-scroll-steps", Boolean(stepsSection));

      lastMorphP = -1;
      lastWhyParallax = -99;
      lastLabY = NaN;
      lastHeroP = -1;
      lastStackP = -1;
      lastCoverP = -1;
      lastMobileP = -1;
      lastMobileCoverP = -1;
      lastHeroHold = -1;
      lastHcP = -1;
      lastSplitP = -1;
      lastCopyOp = -1;
      lastStepP = -1;
    };

    // Why OPRL content (card and the 3 boxes under it) carries on scrolling up
    // while its blue panel stays pinned; "Welcome to OPRL" (WelcomeLogo.tsx)
    // then forms on the empty panel. p: 0 = in place, 1 = above the screen.
    const applyWhyLift = (p: number) => {
      if (!whyPanel || p === lastMorphP) return;
      lastMorphP = p;
      whyPanel.classList.toggle("is-why-morphed", p > 0.5);
      const y = Math.round(-p * whyLiftSpan);
      whyFadeTargets.forEach(el => {
        // The card's entrance transition (.m-reveal) would make it lag behind
        // the boxes under it, so it is off from the first move on.
        if (p > 0) el.style.transition = "none";
        el.style.willChange = p > 0 && p < 1 ? "transform" : "";
        el.style.transform = p > 0 ? `translate3d(0, ${y}px, 0)` : "";
        el.style.opacity = p >= 1 ? "0" : "";
      });
    };

    // The lab photo inside the WHY OPRL card is fixed to the screen: the card
    // moves as usual and shows the part of the photo it is passing over (the
    // photo is one screen high, HomePage.css). cardTop: the card's place on
    // screen. (background-attachment: fixed does not work here, as the card is
    // moved with a transform.)
    const applyWhyLabFixed = (cardTop: number) => {
      if (!whyLabImg) return;
      const labY = r1(clamp(-cardTop, -viewH, viewH));
      if (labY === lastLabY) return;
      lastLabY = labY;
      whyLabImg.style.willChange = Math.abs(labY) < viewH ? "transform" : "";
      whyLabImg.style.transform = `translate3d(0, ${labY}px, 0)`;
    };

    // Each text line of the WHY OPRL box glides at a stepped speed as the
    // panel enters and exits.
    const applyWhyLabParallax = (shift: number) => {
      if (Math.abs(shift - lastWhyParallax) <= 0.003) return;
      lastWhyParallax = shift;
      const speeds = [8, 15, 22, 28];
      whyTextLayers.forEach((el, idx) => {
        // Whole pixels and no layer of its own, so the text stays sharp.
        const dy = Math.round(shift * (speeds[idx] ?? 20));
        el.style.transform = dy ? `translateY(${dy}px)` : "";
      });
    };

    // Keep the hero and facts row still (offset by the distance scrolled) while Card 1
    // is pinned for its photo zoom, so the whole first screen holds; then let them go.
    // While held, the hero also stops its own motion (slide changes, photo zoom):
    // HeroCarousel and HeroCarousel.css react to the is-scroll-held class.
    let lastHeroOp = -1;
    // splitZoomP (0..1): the Welcome split video growing to fill the screen.
    // The hero and facts row sit above Card 1, so they fade out with it.
    const applyHeroHold = (
      px: number,
      maxPx: number,
      nearHold: boolean,
      morphP: number,
      splitZoomP = 0
    ) => {
      heroSection?.classList.toggle("is-scroll-held", px > 0.5 && px < maxPx - 0.5);
      const willTransform = nearHold || (px > 0 && px < maxPx);
      const targetOp =
        px <= 0.5 ? 1 : r3((1 - clamp(morphP, 0, 1) * 0.38) * (1 - clamp(splitZoomP, 0, 1)));
      if (Math.abs(targetOp - lastHeroOp) > 0.005) {
        lastHeroOp = targetOp;
        heroHoldTargets.forEach(el => {
          el.style.opacity = targetOp >= 0.999 ? "" : String(targetOp);
        });
      }
      if (Math.abs(px - lastHeroHold) <= 0.01) {
        heroHoldTargets.forEach(el => {
          const targetWill = willTransform ? "transform" : "";
          if (el.style.willChange !== targetWill) el.style.willChange = targetWill;
        });
        return;
      }
      lastHeroHold = px;
      heroHoldTargets.forEach(el => {
        el.style.willChange = willTransform ? "transform" : "";
        el.style.transform = px <= 0.01 ? "" : `translate3d(0, ${px}px, 0)`;
      });
    };

    // Cards stack: as Card 2 (Video) glides over Card 1 (Why OPRL), Card 1 scales back
    // and dims slightly; as Browse by category glides over Card 2, both cards recede smoothly.
    // filmFull: the Welcome split's film fills the screen. Then Card 1 must
    // not shrink or fade as Browse by category rises (that pulled the film
    // off the screen edges and washed it out); the sheet simply covers it.
    let lastFilmFull = false;
    const applyCardStack = (stackP: number, coverP: number, filmFull = false) => {
      if (
        filmFull === lastFilmFull &&
        Math.abs(stackP - lastStackP) <= 0.002 &&
        Math.abs(coverP - lastCoverP) <= 0.002
      ) {
        return;
      }
      lastStackP = stackP;
      lastCoverP = coverP;
      lastFilmFull = filmFull;

      const e1 = stackP * stackP * (3 - 2 * stackP);
      const e2 = coverP * coverP * (3 - 2 * coverP);

      if (whyPanel) {
        if (!stackVideoCard && !hasWelcomeSplit) {
          // Browse by category follows directly with a solid background: keep
          // the Welcome to OPRL panel crisp instead of dimming before it arrives.
          whyPanel.style.willChange = "";
          whyPanel.style.transform = "";
          whyPanel.style.opacity = "";
        } else if (filmFull || (e1 <= 0.001 && e2 <= 0.001)) {
          whyPanel.style.willChange = "";
          whyPanel.style.transform = "";
          whyPanel.style.opacity = "";
        } else {
          const sc1 = r3(1 - e2 * 0.05);
          const dy1 = r1(-e2 * 6);
          const op1 = fadeWhyBehindVideo
            ? r3(clamp(1 - clamp((stackP - 0.55) / 0.45, 0, 1), 0, 1))
            : r3(clamp(1 - e1 * 0.14 - e2 * 0.86, 0, 1));
          whyPanel.style.willChange =
            e1 < 0.999 || (e2 > 0 && e2 < 0.999) ? "transform, opacity" : "";
          whyPanel.style.transform = `translate3d(0, ${dy1}px, 0) scale(${sc1})`;
          whyPanel.style.opacity = op1 >= 0.999 ? "" : String(op1);
        }
      }
      if (whyDim) {
        whyDim.style.willChange = "";
        whyDim.style.opacity = "";
      }

      if (videoPanel) {
        if (e2 <= 0.001) {
          videoPanel.style.willChange = "";
          videoPanel.style.transform = "";
        } else {
          const sc2 = r3(1 - e2 * (isPhone ? 0.05 : 0.06));
          const dy2 = r1(-e2 * (isPhone ? 4 : 6));
          videoPanel.style.willChange = e2 < 0.999 ? "transform" : "";
          videoPanel.style.transform = `translate3d(0, ${dy2}px, 0) scale(${sc2})`;
        }
      }
      if (videoDim) {
        const d2 = r3(e2 * 0.36);
        videoDim.style.willChange = e2 > 0 && e2 < 1 ? "opacity" : "";
        videoDim.style.opacity = d2 <= 0.001 ? "" : String(d2);
      }
    };

    // Mobile Skiper-16 deck: 3 uniform sticky cards (Intro, 3 Pillars, Film)
    // scale progressively as later cards dock above them.
    const applyMobileDeck = (p: number, coverP: number) => {
      const pChanged = changed(p, lastMobileP, 0.002);
      const cChanged = changed(coverP, lastMobileCoverP, 0.002);

      if (pChanged || cChanged) {
        lastMobileP = p;
        lastMobileCoverP = coverP;
        const lastIdx = mobileCards.length - 1;
        for (let i = 0; i <= lastIdx; i++) {
          const card = mobileCards[i];
          const dim = mobileDims[i];
          const targetScale = 1 - (lastIdx - i) * 0.045;
          const rangeStart = i / Math.max(1, lastIdx);
          const localP = i === lastIdx ? 0 : clamp((p - rangeStart) / (1 - rangeStart), 0, 1);
          const sc = r3((1 - localP * (1 - targetScale)) * (1 - coverP * 0.04));

          if (sc >= 0.999) {
            card.style.willChange = "";
            card.style.transform = "";
          } else {
            card.style.willChange = (p > 0 && p < 1) || (coverP > 0 && coverP < 1) ? "transform" : "";
            card.style.transform = `scale(${sc})`;
          }

          if (dim) {
            const dOp = r3(localP * 0.14 + coverP * 0.28);
            dim.style.willChange = (localP > 0 && localP < 1) || (coverP > 0 && coverP < 1) ? "opacity" : "";
            dim.style.opacity = dOp <= 0.001 ? "" : String(dOp);
          }
        }
      }
    };

    // Browse by category: the tiles move with the sheet; only the heading
    // text has parallax. Eyebrow, title and "All categories" link settle at
    // different speeds as p goes 0 -> 1 (speeds in motion.css, "Text parallax").
    const applyCategories = (p: number) => {
      if (!hcHead || !hcBody || !changed(p, lastHcP, 0.003)) return;
      lastHcP = p;
      for (const line of hcLines) {
        if (p < 1) line.style.setProperty("--cat-tp", String(p));
        else line.style.removeProperty("--cat-tp");
      }
      hcHead.style.willChange = "";
      hcBody.style.willChange = "";
      hcHead.style.transform = "";
      hcBody.style.transform = "";
    };

    const applySteps = (splitP: number, lineP: number) => {
      if (stepsSection && changed(splitP, lastSplitP, 0.002)) {
        lastSplitP = splitP;
        // Hold circles unified in [0..0.12], then ease cleanly out along grid diagonals
        const u = clamp((splitP - 0.12) / 0.88, 0, 1);
        const t = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        // Phones keep the circles on their own layers for the whole pin:
        // switching will-change on and off re-rasterises them, which shows
        // as a jump in sharpness while they move.
        const active = isPhone || (u > 0 && splitP < 1);
        // With a little give, so a finger resting near the end does not
        // flip the settled look (shadows, captions) on and off.
        const settled = lastSettled ? splitP >= 0.95 : splitP >= 0.99;
        if (settled !== lastSettled) {
          lastSettled = settled;
          // On the section, not <html>: there it restyled the whole page.
          stepsSection.classList.toggle("has-steps-settled", settled);
        }

        const copyOp = r3(clamp((u - 0.18) / 0.42, 0, 1));
        if (Math.abs(copyOp - lastCopyOp) > 0.015 || copyOp === 0 || copyOp === 1) {
          lastCopyOp = copyOp;
          const val = copyOp >= 0.999 ? "" : String(copyOp);
          for (const els of stepCopyGroups) {
            for (const el of els) el.style.opacity = val;
          }
        }

        // Logo and line on the merged circle: gone before the step text shows.
        if (stepsCore) stepsCore.style.opacity = String(r3(clamp(1 - u / 0.18, 0, 1)));

        for (let k = 0; k < stepCircles.length; k++) {
          const circle = stepCircles[k];
          if (splitP >= 0.999) {
            circle.style.willChange = isPhone ? "transform" : "";
            circle.style.transform = "";
          } else {
            const off = stepOffsets[k] || { dx: 0, dy: 0 };
            const tx = r1(off.dx * (1 - t));
            const ty = r1(off.dy * (1 - t));
            const sc = r3(stepBigScale + (1 - stepBigScale) * t);
            circle.style.willChange = active ? "transform" : "";
            circle.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${sc})`;
          }
        }
      }

      if (changed(lineP, lastStepP, 0.003)) {
        lastStepP = lineP;
        if (isDesktopSteps && stepsLine) {
          stepsLine.style.transform = `scaleX(${lineP})`;
        }
      }
    };

    const applyHero = (heroP: number) => {
      if (!changed(heroP, lastHeroP, 0.002)) return;
      lastHeroP = heroP;
      const heroActive = heroP > 0 && heroP < 1;
      if (hcSlides) {
        hcSlides.style.willChange = heroActive ? "transform" : "";
        hcSlides.style.transform =
          heroP > 0 ? `translate3d(0, ${r1(heroP * (isPhone ? 14 : 34))}px, 0)` : "";
      }
      if (heroCenter) {
        if (heroP > 0) {
          const lift = r1(heroP * (isPhone ? -18 : -30));
          const op = heroP > 0.14 ? r3(1 - ((heroP - 0.14) / 0.86) * (isPhone ? 0.34 : 0.48)) : 1;
          heroCenter.style.willChange = heroActive ? "transform, opacity" : "";
          heroCenter.style.transform = `translate3d(0, ${lift}px, 0)`;
          heroCenter.style.opacity = op < 0.999 ? String(op) : "";
        } else {
          heroCenter.style.willChange = "";
          heroCenter.style.transform = "";
          heroCenter.style.opacity = "";
        }
      }
      // Text parallax: each line of hero copy lifts at its own speed
      // (eyebrow fastest, search box slowest). The speeds live in CSS
      // (motion.css, "Text parallax"); this only sets the progress.
      setHeroLines(heroP);
    };
    const setHeroLines = (heroP: number) => {
      if (!heroCenter) return;
      for (const line of Array.from(heroCenter.children) as HTMLElement[]) {
        if (!line.matches(".eyebrow, h1, p")) continue;
        if (heroP > 0) line.style.setProperty("--hero-tp", String(heroP));
        else line.style.removeProperty("--hero-tp");
      }
    };
    // The slide change replaces the headline: the new one takes the progress over.
    const heroLinesMo = new MutationObserver(() => {
      if (lastHeroP > 0) setHeroLines(lastHeroP);
    });
    if (heroCenter) heroLinesMo.observe(heroCenter, { childList: true });

    // These glide after the scroll, so a hard flick plays them through
    // instead of jumping to their end. What is pinned or held still against
    // the scroll is set directly in updateFrame, or it would shake.
    const heroGlide = follow(v => applyHero(r3(v)), { time: 0.1, maxSpeed: 4 });
    let deckNow = 0;
    let deckCoverNow = 0;
    const deckGlide = follow(v => applyMobileDeck((deckNow = r3(v)), deckCoverNow), { time: 0.1, maxSpeed: 3 });
    const deckCoverGlide = follow(v => applyMobileDeck(deckNow, (deckCoverNow = r3(v))), { time: 0.1, maxSpeed: 3 });
    const categoriesGlide = follow(v => applyCategories(r3(v)), { time: 0.14, maxSpeed: 2.2 });
    let splitNow = 0;
    let lineNow = 0;
    let lineWanted = 0;
    const lineGlide = follow(v => applySteps(splitNow, (lineNow = r3(v))), { time: 0.14, maxSpeed: 1.6 });
    // The line waits for the circles to be apart.
    const splitGlide = follow(
      v => {
        splitNow = r3(v);
        applySteps(splitNow, lineNow);
        lineGlide.to(splitNow >= 0.97 ? lineWanted : 0);
      },
      { time: 0.14, maxSpeed: 1.9 }
    );
    const glideSteps = (splitP: number, lineP: number, snap = false) => {
      lineWanted = lineP;
      if (snap) lineGlide.to(lineP, true);
      splitGlide.to(splitP, snap);
    };

    // Scroll position the last frame was worked out for (see onNativeScroll).
    let lastFrameY = NaN;
    const updateFrame = (scrollOverride?: number) => {
      raf = 0;
      const y = typeof scrollOverride === "number" ? scrollOverride : window.scrollY;
      lastFrameY = y;
      const viewBottom = y + viewH;
      checkFinished();

      // Global page scroll progress hairline
      // (counted over the full page, including released stretches)
      const pageProg = r3(clamp((y + releasedAbove(y)) / (docMaxY + releasedTotal()), 0, 1));
      if (progressBar && Math.abs(pageProg - lastPageProg) > 0.002) {
        lastPageProg = pageProg;
        progressBar.style.transform = `scaleX(${pageProg})`;
      }

      // Hero text parallax: banner photography lags downward while hero text lifts across depth layers
      const heroHoldLimit = !isPhone && expandPinStartY > 120 ? expandPinStartY : heroH;
      const heroParallaxSpan = Math.max(240, heroHoldLimit);
      const heroP = r3(clamp(Math.min(y, heroParallaxSpan) / heroParallaxSpan, 0, 1));
      heroGlide.to(heroP, y > heroH + viewH * 2);

      // Mobile: 4-card Skiper-16 split Why OPRL + Video sticky deck
      // Desktop/Tablet: 2-card Why OPRL (photo zoom) + Video stack
      let coverP = -1;
      if (isPhone && whyCatStack && hcSection && mobileCards.length >= 3) {
        const span = Math.max(120, mLockY[mLockY.length - 1] - mLockY[0]);
        const p = r3(clamp((y - mLockY[0]) / span, 0, 1));
        const deckBottom = mStickyTops[mStickyTops.length - 1] + mCardH;
        const hcViewTop = hcTop - y;
        if (hcViewTop >= deckBottom) {
          coverP = 0;
        } else if (hcViewTop + hcH <= -viewH * 0.2) {
          coverP = 1;
        } else {
          const coverSpan = Math.max(200, Math.min(hcH, deckBottom - mStickyTops[mStickyTops.length - 1]));
          coverP = r3(clamp((deckBottom - hcViewTop) / coverSpan, 0, 1));
        }
        const deckAway = y < mLockY[0] - viewH || coverP === 1;
        deckGlide.to(p, deckAway);
        deckCoverGlide.to(coverP, deckAway);
        applyHeroHold(0, 0, false, 0);
        // Behind the stats the photo rests: no slide changes, no buttons.
        heroSection?.classList.toggle("is-scroll-held", y > heroH - heroPinBottom - 40);
        applyWhyLift(0);
        applyWhyLabParallax(0);
        if (welcomeSplitRef) welcomeSplitRef.current = 0;
      } else if (whyCatStack && hcSection) {
        // Stage 1: scrolling down from the hero to the pinned Why OPRL card
        const fallSpan = Math.round(clamp(viewH * 0.62, 360, 560));
        const fallStart = Math.max(0, expandPinStartY - fallSpan);
        const fallEnd = expandPinStartY + Math.round(expandPreHold * 0.18);
        const fallP = clamp((y - fallStart) / Math.max(120, fallEnd - fallStart), 0, 1);

        // Stage 2: the Why OPRL content scrolls up and away with the hero...
        const liftP = clamp((y - expandPinStartY) / Math.max(1, whyLiftSpan), 0, 1);
        applyWhyLift(liftP);
        applyWhyLabFixed(
          card1StickyTop + whyLabOffset + Math.max(0, expandPinStartY - y) - Math.round(liftP * whyLiftSpan)
        );
        // ...then "Welcome to OPRL" forms.
        const morphStart = expandPinStartY + expandPreHold;
        const morphSpan = Math.max(1, expandAnimSpan);
        const morphP = r3(clamp((y - morphStart) / morphSpan, 0, 1));
        if (whyMorphRef) {
          whyMorphRef.current = r3(fallP + morphP);
        }
        // The wide ribbons run in while the content is still leaving, so the
        // panel under it is never empty.
        if (welcomeSilkRef) {
          const silkStart = expandPinStartY - viewH * 0.12;
          const silkEnd = morphStart + morphSpan * 0.3;
          welcomeSilkRef.current = r3(clamp((y - silkStart) / Math.max(1, silkEnd - silkStart), 0, 1));
        }
        const approachT = clamp(
          y / Math.max(240, expandPinStartY > 120 ? expandPinStartY : 520),
          0,
          1
        );
        applyWhyLabParallax(r3((1 - approachT) - liftP * 0.72));
        const splitP = hasWelcomeSplit
          ? r3(clamp((y - splitStartY) / Math.max(1, splitSpan), 0, 1))
          : 0;
        if (welcomeSplitRef) welcomeSplitRef.current = splitP;
        // 0.563 = where the split film starts to grow; the hero
        // is gone a little before the video reaches its full size.
        // The hero follows the live position until the film has filled the screen,
        // so it is never left faded at the top of the page.
        const splitZoomP = r3(clamp((splitP - 0.563) / 0.37, 0, 1));

        // Without the split film the hero is not held: it scrolls away together
        // with the Why OPRL content. With it, it stays behind the pinned panel.
        const videoAppearY = card2FlowTop - Math.round(viewH * 0.38);
        const heroHoldMax =
          !stackVideoCard && !hasWelcomeSplit
            ? videoRunwayPx
            : Math.max(expandPreHold + expandAnimSpan + 260, Math.round(videoAppearY - expandPinStartY));
        const nearHold = y >= expandPinStartY - 120 && y <= expandPinStartY + heroHoldMax + 120;
        if (!hasWelcomeSplit) applyHeroHold(0, heroHoldMax, false, 0);
        else {
          applyHeroHold(
            clamp(y - expandPinStartY, 0, heroHoldMax),
            heroHoldMax,
            nearHold,
            morphP,
            splitZoomP
          );
        }

        const card2ViewTop = card2FlowTop - y;
        const stackStartTop = Math.min(viewH, Math.max(card2StickyTop + 160, card1StickyTop + card1H));
        const stackP = r3(
          clamp((stackStartTop - card2ViewTop) / Math.max(160, stackStartTop - card2StickyTop), 0, 1)
        );

        const card2Bottom = card2StickyTop + card2H;
        const hcViewTop = hcTop - y;
        if (hcViewTop >= card2Bottom) {
          coverP = 0;
        } else if (hcViewTop + hcH <= -viewH * 0.2) {
          coverP = 1;
        } else {
          const coverSpan = Math.max(220, Math.min(hcH, card2Bottom - card2StickyTop));
          coverP = r3(clamp((card2Bottom - hcViewTop) / coverSpan, 0, 1));
        }
        applyCardStack(stackP, 0, hasWelcomeSplit && splitP > 0.5);
      }

      // Browse by category inner parallax: heading and tiles settle at different
      // speeds while the sheet slides over Why OPRL (not before).
      if (hcSection) {
        if (coverP >= 0) {
          categoriesGlide.to(coverP, hcTop > viewBottom || hcTop + hcH < y);
        } else if (hcTop + hcH < y - viewH * 0.2) {
          categoriesGlide.to(1, true);
        } else if (viewBottom < hcTop - viewH * 0.2) {
          categoriesGlide.to(0, true);
        } else {
          categoriesGlide.to(r3(clamp((viewBottom - hcTop) / Math.max(280, viewH * 0.78), 0, 1)));
        }
      }

      // 4. "A clearer way to source" (with Browse-bottom above it) stays fixed in place
      // until the central circle splits into 4 and all 4 circles complete their animations.
      if (stepsSection && stepsGrid) {
        if (stepsStage && stepsFrame) {
          const pinStartY = stepsStageTopY - stepsStickyTop;
          if (y + viewH < stepsTop - viewH * 0.25) {
            glideSteps(0, 0, true);
          } else if (y > pinStartY + stepsRunwayPx + stepsH + viewH * 0.25) {
            glideSteps(1, 1, true);
          } else {
            const pinP = r3(clamp((y - pinStartY) / Math.max(1, stepsRunwayPx), 0, 1));
            const splitP = r3(clamp(pinP / stepsSplitShare, 0, 1));
            const seqP =
              pinP < stepsSplitShare
                ? 0
                : r3(clamp((pinP - stepsSplitShare) / 0.44, 0, 1));
            glideSteps(splitP, seqP);
          }
        } else {
          if (stepsTop + stepsH < y - viewH * 0.25) {
            glideSteps(1, 1, true);
          } else if (viewBottom < stepsTop - viewH * 0.25) {
            glideSteps(0, 0, true);
          } else {
            const gridCenter = stepsGridTop + stepsGridH * 0.5;
            const splitP = r3(
              clamp((y + viewH * 0.88 - gridCenter) / Math.max(190, viewH * 0.42), 0, 1)
            );
            const lineP =
              splitP < 0.995
                ? 0
                : r3(clamp((y + viewH * 0.46 - gridCenter) / Math.max(150, viewH * 0.22), 0, 1));
            glideSteps(splitP, lineP);
          }
        }
      }
    };

    let raf = 0;
    let lenisRaf = 0;
    let inLenisTick = false;
    let listenersAttached = false;
    let lenis: Lenis | null = null;
    const onNativeScroll = () => {
      if (inLenisTick) return;
      // Lenis moves the page inside its own frame and runs updateFrame there;
      // the browser's scroll event for that same position arrives afterwards
      // and would redo the whole frame for nothing.
      if (window.scrollY === lastFrameY) return;
      // Run immediately on native scroll so counter-transforms never lag a full frame behind.
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      updateFrame(window.scrollY);
    };
    const remeasure = () => {
      collect();
      updateFrame();
      lenis?.resize();
    };
    // <main> resizes as each image loads and as collect() sets the runway
    // heights; re-measuring (dozens of forced layouts) for every callback,
    // or when nothing changed, was wasted work. At most once per frame, and
    // only when main's size really changed.
    let mainW = -1;
    let mainH = -1;
    let roFrame = 0;
    const onMainResize = (entries: ResizeObserverEntry[]) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (box && Math.abs(box.width - mainW) < 1 && Math.abs(box.height - mainH) < 1) return;
      if (box) {
        mainW = box.width;
        mainH = box.height;
      }
      if (!roFrame) {
        roFrame = requestAnimationFrame(() => {
          roFrame = 0;
          remeasure();
        });
      }
    };
    let inStRefresh = false;
    const onStRefresh = () => {
      if (inStRefresh) return;
      inStRefresh = true;
      remeasure();
      inStRefresh = false;
    };
    const onWindowResize = () => {
      if (isBarOnlyResize()) return;
      remeasure();
    };

    collect();
    updateFrame();

    lenis = new Lenis({
      // Lower = a longer, softer glide after each turn of the wheel. Much
      // lower than this, the page trails behind the hand on a fast scroll.
      lerp: 0.11,
      wheelMultiplier: 0.95,
      smoothWheel: true,
      syncTouch: false,
      // With a panel or menu open (Radix marks the body), the wheel belongs to
      // it: the page behind stays put and the panel scrolls.
      prevent: () => document.body.hasAttribute("data-scroll-locked"),
    });
    const stopLenis = () => lenis?.scrollTo(window.scrollY, { immediate: true, force: true });

    // The held review section: once the page is finished, take the hold out
    // when the visitor pauses or is about to scroll up. Invisible: the scroll
    // position moves with it.
    const release = () => {
      if (!checkFinished()) return;
      const y = window.scrollY;
      const px = releasePassed(y);
      if (!px) return;
      const root = document.documentElement;
      root.style.overflowAnchor = "none";
      collect();
      window.scrollTo({ top: y - px, behavior: "instant" });
      ScrollTrigger.refresh();
      window.scrollTo({ top: y - px, behavior: "instant" });
      lenis?.resize();
      stopLenis();
      remeasure();
      ScrollTrigger.update();
      requestAnimationFrame(() => root.style.removeProperty("overflow-anchor"));
    };
    let touching = false;
    let idleTimer = 0;
    const releaseWhenIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        if (!touching) release();
      }, 160);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0 && !e.ctrlKey) release();
    };
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowUp", "PageUp", "Home"].includes(e.key) || (e.key === " " && e.shiftKey)) release();
    };
    const onTouchStart = () => {
      touching = true;
      release();
    };
    const onTouchEnd = (e: TouchEvent) => {
      touching = e.touches.length > 0;
      if (!touching) releaseWhenIdle();
    };
    window.addEventListener("scroll", releaseWhenIdle, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true, capture: true });
    window.addEventListener("keydown", onKey, { capture: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    lenis.on("scroll", () => {
      inLenisTick = true;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      // Keep GSAP ScrollTrigger pins and scrubbed timelines locked with Lenis.
      ScrollTrigger.update();
      // Read actual window.scrollY (browser-quantized scroll offset) so
      // applyHeroHold's translate3d cancels the scroll pixel-for-pixel with zero subpixel drift.
      updateFrame(window.scrollY);
      inLenisTick = false;
    });
    const tickLenis = (time: number) => {
      lenis?.raf(time);
      lenisRaf = requestAnimationFrame(tickLenis);
    };
    lenisRaf = requestAnimationFrame(tickLenis);

    ScrollTrigger.addEventListener("refresh", onStRefresh);
    const ro = "ResizeObserver" in window ? new ResizeObserver(onMainResize) : null;
    ro?.observe(main);
    // Each refresh calls onStRefresh, which measures here too.
    const settleTimer = window.setTimeout(refreshScroll, 500);
    document.fonts?.ready?.then(refreshScroll).catch(() => {});

    // Attach after Shell's useHeaderTint so header bounding reads happen before our writes
    const attachTimer = window.setTimeout(() => {
      listenersAttached = true;
      window.addEventListener("scroll", onNativeScroll, { passive: true });
      window.addEventListener("resize", onWindowResize, { passive: true });
    }, 0);

    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener("scroll", releaseWhenIdle);
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      resetFinished();
      [heroGlide, deckGlide, deckCoverGlide, categoriesGlide, splitGlide, lineGlide].forEach(g => g.stop());
      if (raf) cancelAnimationFrame(raf);
      if (roFrame) cancelAnimationFrame(roFrame);
      if (lenisRaf) cancelAnimationFrame(lenisRaf);
      lenis.destroy();
      window.clearTimeout(settleTimer);
      window.clearTimeout(attachTimer);
      ScrollTrigger.removeEventListener("refresh", onStRefresh);
      ro?.disconnect();
      if (listenersAttached) {
        window.removeEventListener("scroll", onNativeScroll);
        window.removeEventListener("resize", onWindowResize);
      }
      if (progressBar) progressBar.style.transform = "";
      heroHoldTargets.forEach(el => {
        el.style.willChange = "";
        el.style.transform = "";
        el.style.opacity = "";
      });
      heroSection?.classList.remove("is-scroll-held");
      if (hcSlides) {
        hcSlides.style.willChange = "";
        hcSlides.style.transform = "";
      }
      if (heroCenter) {
        heroCenter.style.willChange = "";
        heroCenter.style.transform = "";
        heroCenter.style.opacity = "";
      }
      heroLinesMo.disconnect();
      setHeroLines(0);
      hcLines.forEach(line => line.style.removeProperty("--cat-tp"));
      if (whyCatStack) {
        whyCatStack.style.removeProperty("--stack-why-top");
        whyCatStack.style.removeProperty("--stack-video-top");
        whyCatStack.style.removeProperty("--stack-video-runway");
        for (let i = 0; i < 4; i++) whyCatStack.style.removeProperty(`--m-stack-top-${i}`);
      }
      whyVideoRunway?.style.removeProperty("height");
      hcSection?.style.removeProperty("margin-top");
      mobileCards.forEach(c => {
        c.style.removeProperty("position");
        c.style.removeProperty("top");
        c.style.willChange = "";
        c.style.transform = "";
      });
      mobileDims.forEach(d => {
        if (d) {
          d.style.willChange = "";
          d.style.opacity = "";
        }
      });
      if (whyMorphRef) whyMorphRef.current = 0;
      if (welcomeSilkRef) welcomeSilkRef.current = 0;
      if (welcomeSplitRef) welcomeSplitRef.current = 0;
      if (whyPanel) {
        whyPanel.classList.remove("is-why-morphed");
        whyPanel.style.willChange = "";
        whyPanel.style.transform = "";
        whyPanel.style.opacity = "";
      }
      whyFadeTargets.forEach(el => {
        el.style.transition = "";
        el.style.willChange = "";
        el.style.opacity = "";
        el.style.transform = "";
      });
      if (whyLabImg) {
        whyLabImg.style.willChange = "";
        whyLabImg.style.transform = "";
      }
      whyTextLayers.forEach(el => {
        el.style.willChange = "";
        el.style.transform = "";
      });
      if (whyDim) {
        whyDim.style.willChange = "";
        whyDim.style.opacity = "";
      }
      if (videoPanel) {
        videoPanel.style.removeProperty("--stack-video-min-h");
        videoPanel.style.willChange = "";
        videoPanel.style.transform = "";
      }
      if (videoDim) {
        videoDim.style.willChange = "";
        videoDim.style.opacity = "";
      }
      if (hcHead) {
        hcHead.style.willChange = "";
        hcHead.style.transform = "";
      }
      if (hcBody) {
        hcBody.style.willChange = "";
        hcBody.style.transform = "";
      }
      if (stepsStage) stepsStage.style.removeProperty("--steps-pin-runway");
      if (stepsFrame) stepsFrame.style.removeProperty("--steps-frame-top");
      if (stepsLine) stepsLine.style.transform = "";
      document.documentElement.classList.remove("has-scroll-steps");
      stepsSection?.classList.remove("has-steps-settled");
      if (stepsCore) stepsCore.style.opacity = "";
      stepCircles.forEach(circle => {
        circle.style.willChange = "";
        circle.style.transform = "";
      });
      for (const els of stepCopyGroups) {
        for (const el of els) el.style.opacity = "";
      }
    };
  }, []);
}
