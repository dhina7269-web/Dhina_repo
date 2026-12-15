import { useEffect } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

type SectionKind = "whySlot" | "rating" | "cta";

type CachedEntry = {
  el: HTMLElement;
  top: number;
  height: number;
  kind: SectionKind;
  lastA: number;
  lastB: number;
};

type StepOffset = {
  dx: number;
  dy: number;
};

const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * High-FPS continuous scroll-linked motion driver for Home (`/`) only:
 * 1. Top reading/scroll progress hairline (`scaleX` `0 -> 1`).
 * 2. Hero multi-plane exit parallax (`.hc-slides` drift + `.hero-center` fade/lift).
 * 3. Browse by category layered parallax (`.hc-parallax-head` slower, `.hc-parallax-body` faster).
 * 4. Four Sourcing steps unstack from one central scaled circle before the progress line draws.
 * 5. Why OPRL showcase / Reviews `4.9` score subtle drift & CTA finale scale settle.
 *
 * Uses cached layout geometry, writes only compositor-friendly transforms/opacities,
 * pauses work when sections are off-screen, and restores cleanly on unmount.
 */
export function useHomeScrollEffects() {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;

    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;

    const progressBar = document.querySelector<HTMLElement>(".m-scroll-progress");
    const hcSlides = main.querySelector<HTMLElement>(".home-hero .hc-slides");
    const heroCenter = main.querySelector<HTMLElement>(".home-hero .hero-center");
    // Hero and facts row: held in place while the Why OPRL photo zooms.
    const heroSection = main.querySelector<HTMLElement>(":scope > .home-hero");
    const heroHoldTargets = Array.from(
      main.querySelectorAll<HTMLElement>(":scope > .home-hero, :scope > .home-facts")
    );

    // Cards stack: Why OPRL (Card 1 with showcase photo expansion), Video (Card 2), and Browse by category sheet
    const whyCatStack = main.querySelector<HTMLElement>(".why-cat-stack");
    const stackWhyCard = whyCatStack?.querySelector<HTMLElement>(":scope > .stack-card-why") ?? null;
    const whyPanel = stackWhyCard?.querySelector<HTMLElement>(".why-panel") ?? null;
    const whyDim = whyPanel?.querySelector<HTMLElement>(":scope > .stack-card-dim") ?? null;
    const whyExpandMedia = whyPanel?.querySelector<HTMLElement>(":scope > .why-expand-media") ?? null;
    const whyExpandImg = whyExpandMedia?.querySelector<HTMLImageElement>(":scope > img") ?? null;
    const whyPanelHead = whyPanel?.querySelector<HTMLElement>(".panel-head") ?? null;
    const whyTrustPill = whyPanel?.querySelector<HTMLElement>(".why-trust-pill") ?? null;
    const whyList = whyPanel?.querySelector<HTMLElement>(".why-list") ?? null;
    const whySlot = whyPanel?.querySelector<HTMLElement>(".why-showcase-wrap .home-image-slot") ?? null;

    const stackVideoCard = whyCatStack?.querySelector<HTMLElement>(":scope > .stack-card-video") ?? null;
    const videoPanel = stackVideoCard?.querySelector<HTMLElement>(".video-stack-panel") ?? null;
    const videoDim = videoPanel?.querySelector<HTMLElement>(":scope > .stack-card-dim") ?? null;

    // Mobile Skiper-16 split Why OPRL + Video cards stack targets
    const whyIntroCard = whyPanel?.querySelector<HTMLElement>(".why-intro-card") ?? null;
    const whyShowcaseCard = whyPanel?.querySelector<HTMLElement>(".why-showcase-wrap") ?? null;
    const whyListCard = whyPanel?.querySelector<HTMLElement>(".why-list-card") ?? null;
    const whyShowcaseImg = whyShowcaseCard?.querySelector<HTMLImageElement>(".home-image-slot img") ?? null;
    const mobileCards = [whyIntroCard, whyShowcaseCard, whyListCard, videoPanel].filter(
      (el): el is HTMLElement => Boolean(el)
    );
    const mobileDims = mobileCards.map(card =>
      card.querySelector<HTMLElement>(":scope > .m-stack-dim, :scope > .stack-card-dim")
    );

    // Categories parallax targets
    const hcSection = main.querySelector<HTMLElement>(".home-categories-section");
    const hcHead = hcSection?.querySelector<HTMLElement>(".hc-parallax-head") ?? null;
    const hcBody = hcSection?.querySelector<HTMLElement>(".hc-parallax-body") ?? null;

    let card1H = 560;
    let card1StickyTop = 88;
    let card2StickyTop = 110;
    let card2FlowTop = 0;
    let card2H = 480;
    let expandPinStartY = 0;
    let expandPreHold = 160;
    let expandAnimSpan = 400;
    let panelRadius = 32;
    let slotInsets = { top: 0, right: 0, bottom: 0, left: 0, radius: 20 };
    let fadeWhyBehindVideo = false;
    let lastExpandP = -1;
    let lastHeroHold = -1;
    let lastStackP = -1;
    let lastCoverP = -1;
    let mCardH = 300;
    let mStickyTops: number[] = [];
    let mFlowTops: number[] = [];
    let mLockY: number[] = [];
    let lastMobileP = -1;
    let lastMobileCoverP = -1;
    let lastMobileImgP = -1;

    // Steps pin stage + unstack + sequential circle completion targets
    const stepsStage = main.querySelector<HTMLElement>(".steps-pin-stage");
    const stepsFrame = stepsStage?.querySelector<HTMLElement>(".steps-pin-frame") ?? null;
    const stepsSection = stepsStage?.querySelector<HTMLElement>(".steps-section") ?? main.querySelector<HTMLElement>(".steps-section");
    const stepsGrid = stepsSection?.querySelector<HTMLElement>(".steps-grid") ?? null;
    const stepsLine = stepsSection?.querySelector<HTMLElement>(".steps-line") ?? null;
    const stepNodes = Array.from(stepsSection?.querySelectorAll<HTMLElement>(".step") ?? []);
    const stepCircles = Array.from(stepsSection?.querySelectorAll<HTMLElement>(".step-circle") ?? []);
    const stepCopyGroups = stepCircles.map(c =>
      Array.from(c.querySelectorAll<HTMLElement>("h3, p"))
    );

    let entries: CachedEntry[] = [];
    let viewH = window.innerHeight || 900;
    let docMaxY = 1;
    let isPhone = window.matchMedia("(max-width: 640px)").matches;
    let isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;

    let heroH = 700;

    let hcTop = 0;
    let hcH = 600;

    let stepsStageTopY = 0;
    let stepsStickyTop = 108;
    let stepsRunwayPx = 880;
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
    let lastCopyOp = -1;
    let lastStepP = -1;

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
      viewH = window.innerHeight || 900;
      isPhone = window.matchMedia("(max-width: 640px)").matches;
      isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;

      const heroEl = main.querySelector<HTMLElement>(".home-hero");
      if (heroEl) heroH = Math.max(320, heroEl.getBoundingClientRect().height);

      // Configure cards stack inside .why-cat-stack (mobile 4-card Skiper-16 split OR desktop 2-card zoom+video stack)
      // before computing Category & Steps coordinates below it.
      if (isPhone && whyCatStack && mobileCards.length === 4) {
        // Clear desktop expand/stack properties if resized down from desktop
        whyCatStack.style.removeProperty("--stack-why-top");
        whyCatStack.style.removeProperty("--stack-video-top");
        whyCatStack.style.removeProperty("--stack-video-runway");
        if (whyPanel) {
          whyPanel.classList.remove("is-why-expanded");
          whyPanel.style.transform = "";
          whyPanel.style.opacity = "";
        }
        if (whyExpandMedia) {
          whyExpandMedia.style.opacity = "";
          whyExpandMedia.style.clipPath = "";
        }
        if (whyPanelHead) {
          whyPanelHead.style.opacity = "";
          whyPanelHead.style.transform = "";
        }
        if (whyList) {
          whyList.style.opacity = "";
          whyList.style.transform = "";
        }
        if (whyTrustPill) whyTrustPill.style.opacity = "";
        videoPanel?.style.removeProperty("--stack-video-min-h");

        mCardH = Math.max(240, mobileCards[0].offsetHeight || 300);
        const stepPx = 16;
        const baseTop = Math.round(clamp((viewH - mCardH - 3 * stepPx) * 0.34, 82, 126));
        mStickyTops = mobileCards.map((_, i) => baseTop + i * stepPx);
        mStickyTops.forEach((topPx, i) => {
          whyCatStack.style.setProperty(`--m-stack-top-${i}`, `${topPx}px`);
        });

        const baseTopY =
          stepsStage && stepsFrame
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
          hcTop = cursorY + hcMarginTop;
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
        if (whyShowcaseImg) {
          whyShowcaseImg.style.willChange = "";
          whyShowcaseImg.style.transform = "";
        }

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

        panelRadius =
          parseFloat(window.getComputedStyle(whyPanel).borderTopLeftRadius) || (isPhone ? 24 : 32);

        if (whySlot) {
          let sx = 0;
          let sy = 0;
          let cur: HTMLElement | null = whySlot;
          while (cur && cur !== whyPanel) {
            sx += cur.offsetLeft;
            sy += cur.offsetTop;
            cur = cur.offsetParent as HTMLElement | null;
          }
          slotInsets = {
            top: Math.max(0, Math.round(sy)),
            left: Math.max(0, Math.round(sx)),
            right: Math.max(0, Math.round(whyPanel.offsetWidth - sx - whySlot.offsetWidth)),
            bottom: Math.max(0, Math.round(whyPanel.offsetHeight - sy - whySlot.offsetHeight)),
            radius:
              parseFloat(window.getComputedStyle(whySlot).borderTopLeftRadius) || (isPhone ? 16 : 20),
          };
        }

        expandPreHold = isPhone
          ? Math.round(clamp(viewH * 0.16, 90, 140))
          : Math.round(clamp(viewH * 0.22, 140, 200));
        expandAnimSpan = isPhone
          ? Math.round(clamp(viewH * 0.42, 240, 340))
          : Math.round(clamp(viewH * 0.48, 340, 460));
        const expandPostHold = isPhone ? 56 : 72;
        const gapBelowCard1 = Math.max(0, viewH - (card1StickyTop + card1H));
        const videoRunway = expandPreHold + expandAnimSpan + Math.max(expandPostHold, gapBelowCard1 + 48);
        whyCatStack.style.setProperty("--stack-video-runway", `${videoRunway}px`);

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
          stepsStage && stepsFrame
            ? stepsStage.getBoundingClientRect().top +
              y +
              (whyCatStack.getBoundingClientRect().top - stepsFrame.getBoundingClientRect().top)
            : whyCatStack.getBoundingClientRect().top + y;
        const stackPadTop = parseFloat(window.getComputedStyle(whyCatStack).paddingTop) || 0;
        const card1FlowTop = baseTop + stackPadTop;
        expandPinStartY = card1FlowTop - card1StickyTop;
        const card2MarginTop = stackVideoCard
          ? parseFloat(window.getComputedStyle(stackVideoCard).marginTop) || 0
          : 0;
        card2FlowTop = card1FlowTop + stackWhyCard.offsetHeight + card2MarginTop;
        card2H = Math.max(200, videoPanel?.offsetHeight || stackVideoCard?.offsetHeight || 420);
        // On narrow screens where Video card is shorter than Why OPRL, fade Card 1 out cleanly as Card 2 docks over it
        // so Card 1 never overhangs awkwardly above/below the shorter video card.
        fadeWhyBehindVideo = card2H + 24 < card1H * 0.92 || card1StickyTop < hdrClear - 8;

        if (hcSection) {
          const hcMarginTop = parseFloat(window.getComputedStyle(hcSection).marginTop) || 0;
          hcTop = card2FlowTop + (stackVideoCard?.offsetHeight || card2H) + hcMarginTop;
          hcH = hcSection.getBoundingClientRect().height;
        }
      } else if (hcSection) {
        const cr = hcSection.getBoundingClientRect();
        hcTop =
          stepsStage && stepsFrame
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

          // Pin the combined Browse-bottom + Steps frame once Steps sits in the lower
          // half below the Browse by category bottom bar, leaving no empty void.
          const desiredBottomPad = isPhone ? 12 : 20;
          const bottomAnchoredTop = viewH - frameH - desiredBottomPad;
          const minSafeFrameTop = (isPhone ? 68 : 84) - stepsOffsetInFrame;
          stepsStickyTop = Math.round(Math.max(minSafeFrameTop, bottomAnchoredTop));
          stepsFrame.style.setProperty("--steps-frame-top", `${stepsStickyTop}px`);

          // Runway keeps that exact frame pinned while all 4 circles finish (by pinP = 0.78)
          // before releasing smoothly into Featured products.
          stepsRunwayPx = isPhone ? 560 : 640;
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

      // (no Why OPRL image drift: that section stays still)
      const specs: Array<[HTMLElement | null, SectionKind]> = [
        [main.querySelector<HTMLElement>(".review-open .rating-big"), "rating"],
        [main.querySelector<HTMLElement>(".cta-band .cta-content"), "cta"],
      ];

      const next: CachedEntry[] = [];
      for (const [el, kind] of specs) {
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        next.push({
          el,
          top: rect.top + y,
          height: rect.height,
          kind,
          lastA: 99,
          lastB: 99,
        });
      }
      entries = next;
      document.documentElement.classList.toggle("has-scroll-steps", Boolean(stepsSection));

      lastExpandP = -1;
      lastStackP = -1;
      lastCoverP = -1;
      lastMobileP = -1;
      lastMobileCoverP = -1;
      lastMobileImgP = -1;
      lastHeroHold = -1;
      lastHcP = -1;
      lastSplitP = -1;
      lastCopyOp = -1;
      lastStepP = -1;
    };

    // Keep the hero and facts row still (offset by the distance scrolled) while Card 1
    // is pinned for its photo zoom, so the whole first screen holds; then let them go.
    // While held, the hero also stops its own motion (slide changes, photo zoom):
    // HeroCarousel and HeroCarousel.css react to the is-scroll-held class.
    const applyHeroHold = (px: number, maxPx: number) => {
      heroSection?.classList.toggle("is-scroll-held", px > 0.5 && px < maxPx - 0.5);
      if (Math.abs(px - lastHeroHold) <= 0.5) return;
      lastHeroHold = px;
      heroHoldTargets.forEach(el => {
        el.style.transform = px <= 0.5 ? "" : `translate3d(0, ${px}px, 0)`;
      });
    };

    // Why OPRL Card 1 photo zoom/expansion before Card 2 (Video) glides up to stack over it.
    const applyWhyExpand = (p: number) => {
      if (!whyPanel || !whyExpandMedia || Math.abs(p - lastExpandP) <= 0.002) return;
      lastExpandP = p;

      if (p <= 0.002) {
        whyPanel.classList.remove("is-why-expanded");
        whyExpandMedia.style.willChange = "";
        whyExpandMedia.style.opacity = "";
        whyExpandMedia.style.clipPath = "";
        if (whyExpandImg) {
          whyExpandImg.style.willChange = "";
          whyExpandImg.style.transform = "";
        }
        if (whyPanelHead) {
          whyPanelHead.style.willChange = "";
          whyPanelHead.style.opacity = "";
          whyPanelHead.style.transform = "";
        }
        if (whyTrustPill) {
          whyTrustPill.style.willChange = "";
          whyTrustPill.style.opacity = "";
        }
        if (whyList) {
          whyList.style.willChange = "";
          whyList.style.opacity = "";
          whyList.style.transform = "";
        }
        return;
      }

      whyPanel.classList.toggle("is-why-expanded", p > 0.35);

      const detailT = clamp(p / 0.48, 0, 1);
      const detailEase = 1 - (1 - detailT) * (1 - detailT);
      const detailOp = detailT >= 0.999 ? 0 : r3(1 - detailEase);
      const detailDy = r1(-12 * detailEase);

      if (whyPanelHead) {
        whyPanelHead.style.willChange = p < 0.5 ? "opacity, transform" : "";
        whyPanelHead.style.opacity = String(detailOp);
        whyPanelHead.style.transform =
          detailOp <= 0.001 ? "translate3d(0, -12px, 0)" : `translate3d(0, ${detailDy}px, 0)`;
      }
      if (whyList) {
        whyList.style.willChange = p < 0.5 ? "opacity, transform" : "";
        whyList.style.opacity = String(detailOp);
        whyList.style.transform =
          detailOp <= 0.001 ? "translate3d(0, -12px, 0)" : `translate3d(0, ${detailDy}px, 0)`;
      }
      if (whyTrustPill) {
        const pillT = clamp(p / 0.18, 0, 1);
        whyTrustPill.style.willChange = pillT < 1 ? "opacity" : "";
        whyTrustPill.style.opacity = String(r3(1 - pillT));
      }

      const mediaOp = r3(clamp(p / 0.12, 0, 1));
      const expandRaw = clamp((p - 0.08) / 0.92, 0, 1);
      const expandEase =
        expandRaw < 0.5
          ? 2 * expandRaw * expandRaw
          : 1 - Math.pow(-2 * expandRaw + 2, 2) / 2;

      const curTop = r1(slotInsets.top * (1 - expandEase));
      const curRight = r1(slotInsets.right * (1 - expandEase));
      const curBottom = r1(slotInsets.bottom * (1 - expandEase));
      const curLeft = r1(slotInsets.left * (1 - expandEase));
      const curRadius = r1(slotInsets.radius + (panelRadius - slotInsets.radius) * expandEase);

      whyExpandMedia.style.willChange = p < 0.998 ? "opacity, clip-path" : "";
      whyExpandMedia.style.opacity = String(mediaOp);
      whyExpandMedia.style.clipPath =
        expandRaw >= 0.998
          ? `inset(0px 0px 0px 0px round ${panelRadius}px)`
          : `inset(${curTop}px ${curRight}px ${curBottom}px ${curLeft}px round ${curRadius}px)`;

      if (whyExpandImg) {
        const imgScale = r3(1.06 - 0.06 * expandEase);
        whyExpandImg.style.willChange = p < 0.998 ? "transform" : "";
        whyExpandImg.style.transform = imgScale <= 1.001 ? "scale(1)" : `scale(${imgScale})`;
      }
    };

    // Cards stack: as Card 2 (Video) glides over Card 1 (Why OPRL), Card 1 scales back
    // and dims slightly; as Browse by category glides over Card 2, both cards recede smoothly.
    const applyCardStack = (stackP: number, coverP: number) => {
      if (Math.abs(stackP - lastStackP) <= 0.002 && Math.abs(coverP - lastCoverP) <= 0.002) {
        return;
      }
      lastStackP = stackP;
      lastCoverP = coverP;

      const e1 = stackP * stackP * (3 - 2 * stackP);
      const e2 = coverP * coverP * (3 - 2 * coverP);

      if (whyPanel) {
        if (e1 <= 0.001 && e2 <= 0.001) {
          whyPanel.style.willChange = "";
          whyPanel.style.transform = "";
          whyPanel.style.opacity = "";
        } else {
          const sc1 = r3(1 - e1 * (isPhone ? 0.06 : 0.07) - e2 * 0.03);
          const dy1 = r1(-e1 * (isPhone ? 4 : 6) - e2 * 6);
          const op1 = fadeWhyBehindVideo
            ? r3(clamp(1 - clamp((stackP - 0.35) / 0.55, 0, 1), 0, 1))
            : 1;
          whyPanel.style.willChange =
            e1 < 0.999 || (e2 > 0 && e2 < 0.999) ? "transform, opacity" : "";
          whyPanel.style.transform = `translate3d(0, ${dy1}px, 0) scale(${sc1})`;
          whyPanel.style.opacity = op1 >= 0.999 ? "" : String(op1);
        }
      }
      if (whyDim) {
        const d1 = r3(e1 * 0.22 + e2 * 0.20);
        whyDim.style.willChange = e1 > 0 && e1 < 1 ? "opacity" : "";
        whyDim.style.opacity = d1 <= 0.001 ? "" : String(d1);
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

    // Mobile Skiper-16 deck: 4 uniform sticky cards (Intro, Photo, 3 Pillars, Film)
    // scale progressively as later cards dock above them, plus Card 1 photo parallax zoom.
    const applyMobileDeck = (p: number, coverP: number, imgP: number) => {
      const pChanged = Math.abs(p - lastMobileP) > 0.002;
      const cChanged = Math.abs(coverP - lastMobileCoverP) > 0.002;
      const iChanged = Math.abs(imgP - lastMobileImgP) > 0.002;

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

      if (iChanged && whyShowcaseImg) {
        lastMobileImgP = imgP;
        const imgScale = r3(1.12 - 0.12 * imgP);
        whyShowcaseImg.style.willChange = imgP > 0 && imgP < 1 ? "transform" : "";
        whyShowcaseImg.style.transform = imgScale <= 1.001 ? "" : `scale(${imgScale})`;
      }
    };

    const applyCategories = (p: number) => {
      if (!hcHead || !hcBody || Math.abs(p - lastHcP) <= 0.003) return;
      lastHcP = p;
      const active = p > 0 && p < 1;
      const e = 1 - Math.pow(1 - p, 2.2);

      // Disable parallax on mobile
      if (isPhone) {
        hcHead.style.willChange = "";
        hcBody.style.willChange = "";
        hcHead.style.transform = "";
        hcBody.style.transform = "";
        return;
      }

      hcHead.style.willChange = active ? "transform" : "";
      hcBody.style.willChange = active ? "transform" : "";

      if (p >= 0.999) {
        hcHead.style.transform = "";
        hcBody.style.transform = "";
      } else {
        const headDy = r1((1 - e) * 18);
        const bodyDy = r1((1 - e) * 54);
        hcHead.style.transform = `translate3d(0, ${headDy}px, 0)`;
        hcBody.style.transform = `translate3d(0, ${bodyDy}px, 0)`;
      }
    };

    const applySteps = (splitP: number, lineP: number) => {
      if (stepsSection && Math.abs(splitP - lastSplitP) > 0.002) {
        lastSplitP = splitP;
        // Hold circles unified in [0..0.12], then ease cleanly out along grid diagonals
        const u = clamp((splitP - 0.12) / 0.88, 0, 1);
        const t = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const active = u > 0 && splitP < 1;
        const settled = splitP >= 0.99;

        document.documentElement.classList.toggle("has-steps-settled", settled);

        const copyOp = r3(clamp((u - 0.18) / 0.42, 0, 1));
        if (Math.abs(copyOp - lastCopyOp) > 0.015 || copyOp === 0 || copyOp === 1) {
          lastCopyOp = copyOp;
          const val = copyOp >= 0.999 ? "" : String(copyOp);
          for (const els of stepCopyGroups) {
            for (const el of els) el.style.opacity = val;
          }
        }

        for (let k = 0; k < stepCircles.length; k++) {
          const circle = stepCircles[k];
          if (splitP >= 0.999) {
            circle.style.willChange = "";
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

      if (Math.abs(lineP - lastStepP) > 0.003) {
        lastStepP = lineP;
        if (isDesktopSteps && stepsLine) {
          stepsLine.style.transform = `scaleX(${lineP})`;
        }
        const thresholds = [0.04, 0.33, 0.62, 0.90];
        stepNodes.forEach((node, idx) => {
          node.classList.toggle("is-step-reached", lineP >= thresholds[idx]);
        });
      }
    };

    const updateFrame = () => {
      raf = 0;
      const y = window.scrollY;
      const viewCenter = y + viewH * 0.5;
      const viewBottom = y + viewH;

      // Global page scroll progress hairline
      const pageProg = r3(clamp(y / docMaxY, 0, 1));
      if (progressBar && Math.abs(pageProg - lastPageProg) > 0.002) {
        lastPageProg = pageProg;
        progressBar.style.transform = `scaleX(${pageProg})`;
      }

      // Hero: no scroll motion. It stays exactly as laid out and scrolls away
      // with the page as one piece (no text lift/fade, no image drift).

      // Mobile: 4-card Skiper-16 split Why OPRL + Video sticky deck
      // Desktop/Tablet: 2-card Why OPRL (photo zoom) + Video stack
      let coverP = -1;
      if (isPhone && whyCatStack && hcSection && mobileCards.length === 4) {
        const span = Math.max(120, mLockY[3] - mLockY[0]);
        const p = r3(clamp((y - mLockY[0]) / span, 0, 1));
        const imgP = r3(
          clamp(
            (viewH - (mFlowTops[1] - y)) / Math.max(120, viewH - mStickyTops[1]),
            0,
            1
          )
        );

        const deckBottom = mStickyTops[3] + mCardH;
        const hcViewTop = hcTop - y;
        if (hcViewTop >= deckBottom) {
          coverP = 0;
        } else if (hcViewTop + hcH <= -viewH * 0.2) {
          coverP = 1;
        } else {
          const coverSpan = Math.max(200, Math.min(hcH, deckBottom - mStickyTops[3]));
          coverP = r3(clamp((deckBottom - hcViewTop) / coverSpan, 0, 1));
        }
        applyMobileDeck(p, Math.max(0, coverP), imgP);
        applyHeroHold(0, 0);
      } else if (whyCatStack && hcSection) {
        const heroHoldMax = expandPreHold + expandAnimSpan;
        applyHeroHold(r1(clamp(y - expandPinStartY, 0, heroHoldMax)), heroHoldMax);
        const expandP = r3(
          clamp((y - (expandPinStartY + expandPreHold)) / Math.max(1, expandAnimSpan), 0, 1)
        );
        applyWhyExpand(expandP);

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
        applyCardStack(stackP, Math.max(0, coverP));
      }

      // Browse by category inner parallax: heading and tiles settle at different
      // speeds while the sheet slides over Why OPRL (not before).
      if (hcSection) {
        if (coverP >= 0) {
          applyCategories(coverP);
        } else if (hcTop + hcH < y - viewH * 0.2) {
          applyCategories(1);
        } else if (viewBottom < hcTop - viewH * 0.2) {
          applyCategories(0);
        } else {
          applyCategories(r3(clamp((viewBottom - hcTop) / Math.max(280, viewH * 0.78), 0, 1)));
        }
      }

      // 4. "A clearer way to source" (with Browse-bottom above it) stays fixed in place
      // until the central circle splits into 4 and all 4 circles complete their animations.
      if (stepsSection && stepsGrid) {
        if (stepsStage && stepsFrame) {
          const pinStartY = stepsStageTopY - stepsStickyTop;
          if (y + viewH < stepsTop - viewH * 0.25) {
            applySteps(0, 0);
          } else if (y > pinStartY + stepsRunwayPx + stepsH + viewH * 0.25) {
            applySteps(1, 1);
          } else {
            const pinP = r3(clamp((y - pinStartY) / Math.max(1, stepsRunwayPx), 0, 1));
            const splitP = r3(clamp(pinP / 0.34, 0, 1));
            const seqP =
              pinP < 0.34
                ? 0
                : r3(clamp((pinP - 0.34) / 0.44, 0, 1));
            applySteps(splitP, seqP);
          }
        } else {
          if (stepsTop + stepsH < y - viewH * 0.25) {
            applySteps(1, 1);
          } else if (viewBottom < stepsTop - viewH * 0.25) {
            applySteps(0, 0);
          } else {
            const gridCenter = stepsGridTop + stepsGridH * 0.5;
            const splitP = r3(
              clamp((y + viewH * 0.88 - gridCenter) / Math.max(190, viewH * 0.42), 0, 1)
            );
            const lineP =
              splitP < 0.995
                ? 0
                : r3(clamp((y + viewH * 0.46 - gridCenter) / Math.max(150, viewH * 0.22), 0, 1));
            applySteps(splitP, lineP);
          }
        }
      }

      // Subtle section depth / finale settles
      for (const item of entries) {
        if (item.top + item.height < y - viewH * 0.35) {
          if (item.kind === "cta" && item.lastB !== 1) {
            item.lastB = 1;
            item.el.style.transform = "";
          }
          continue;
        }
        if (item.top > viewBottom + viewH * 0.35) {
          if (item.kind === "cta" && item.lastB !== 0) {
            item.lastB = 0;
            item.el.style.transform = `scale(${isPhone ? 0.985 : 0.965})`;
          }
          continue;
        }

        const elCenter = item.top + item.height * 0.5;
        const span = Math.max(1, (viewH + item.height) * 0.5);
        const centered = r3(clamp((viewCenter - elCenter) / span, -1, 1));
        const settled = r3(clamp(1 + centered * 1.18, 0, 1));

        if (item.kind === "cta") {
          if (Math.abs(settled - item.lastB) > 0.003) {
            item.lastB = settled;
            const sc = r3((isPhone ? 0.985 : 0.965) + settled * (isPhone ? 0.015 : 0.035));
            item.el.style.willChange = settled > 0 && settled < 1 ? "transform" : "";
            item.el.style.transform = sc >= 0.999 ? "" : `scale(${sc})`;
          }
        } else if (isPhone) {
          if (item.lastA !== 0) {
            item.lastA = 0;
            item.el.style.transform = "";
          }
        } else if (item.kind === "whySlot") {
          if (Math.abs(centered - item.lastA) > 0.004) {
            item.lastA = centered;
            item.el.style.transform = `translate3d(0, ${r1(centered * -18)}px, 0)`;
          }
        } else if (item.kind === "rating") {
          if (Math.abs(centered - item.lastA) > 0.004) {
            item.lastA = centered;
            item.el.style.transform = `translate3d(0, ${r1(centered * -12)}px, 0)`;
          }
        }
      }
    };

    let raf = 0;
    let listenersAttached = false;
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(updateFrame);
    };
    const remeasure = () => {
      collect();
      schedule();
    };

    collect();
    updateFrame();

    const ro = "ResizeObserver" in window ? new ResizeObserver(remeasure) : null;
    ro?.observe(main);
    const settleTimer = window.setTimeout(remeasure, 500);
    document.fonts?.ready?.then(remeasure).catch(() => { });

    // Attach after Shell's useHeaderTint so header bounding reads happen before our writes
    const attachTimer = window.setTimeout(() => {
      listenersAttached = true;
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", remeasure, { passive: true });
    }, 0);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      window.clearTimeout(attachTimer);
      ro?.disconnect();
      if (listenersAttached) {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", remeasure);
      }
      if (progressBar) progressBar.style.transform = "";
      heroHoldTargets.forEach(el => {
        el.style.transform = "";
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
      if (whyCatStack) {
        whyCatStack.style.removeProperty("--stack-why-top");
        whyCatStack.style.removeProperty("--stack-video-top");
        whyCatStack.style.removeProperty("--stack-video-runway");
        for (let i = 0; i < 4; i++) whyCatStack.style.removeProperty(`--m-stack-top-${i}`);
      }
      mobileCards.forEach(c => {
        c.style.willChange = "";
        c.style.transform = "";
      });
      mobileDims.forEach(d => {
        if (d) {
          d.style.willChange = "";
          d.style.opacity = "";
        }
      });
      if (whyShowcaseImg) {
        whyShowcaseImg.style.willChange = "";
        whyShowcaseImg.style.transform = "";
      }
      if (whyPanel) {
        whyPanel.classList.remove("is-why-expanded");
        whyPanel.style.willChange = "";
        whyPanel.style.transform = "";
        whyPanel.style.opacity = "";
      }
      if (whyExpandMedia) {
        whyExpandMedia.style.willChange = "";
        whyExpandMedia.style.opacity = "";
        whyExpandMedia.style.clipPath = "";
      }
      if (whyExpandImg) {
        whyExpandImg.style.willChange = "";
        whyExpandImg.style.transform = "";
      }
      if (whyPanelHead) {
        whyPanelHead.style.willChange = "";
        whyPanelHead.style.opacity = "";
        whyPanelHead.style.transform = "";
      }
      if (whyTrustPill) {
        whyTrustPill.style.willChange = "";
        whyTrustPill.style.opacity = "";
      }
      if (whyList) {
        whyList.style.willChange = "";
        whyList.style.opacity = "";
        whyList.style.transform = "";
      }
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
      document.documentElement.classList.remove("has-scroll-steps", "has-steps-settled");
      stepNodes.forEach(node => node.classList.remove("is-step-reached"));
      stepCircles.forEach(circle => {
        circle.style.willChange = "";
        circle.style.transform = "";
      });
      for (const els of stepCopyGroups) {
        for (const el of els) el.style.opacity = "";
      }
      for (const item of entries) {
        item.el.style.willChange = "";
        item.el.style.transform = "";
        item.el.style.opacity = "";
      }
    };
  }, []);
}
