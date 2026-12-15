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

    // Why OPRL scroll expansion targets (pins before the video & category stack)
    const whyStage = main.querySelector<HTMLElement>(".why-expand-stage");
    const whySection = main.querySelector<HTMLElement>(".why-section");
    const whyPanel = whySection?.querySelector<HTMLElement>(".why-panel") ?? null;
    const whyExpandMedia = whyPanel?.querySelector<HTMLElement>(":scope > .why-expand-media") ?? null;
    const whyExpandImg = whyExpandMedia?.querySelector<HTMLImageElement>(":scope > img") ?? null;
    const whyPanelHead = whyPanel?.querySelector<HTMLElement>(".panel-head") ?? null;
    const whyTrustPill = whyPanel?.querySelector<HTMLElement>(".why-trust-pill") ?? null;
    const whyList = whyPanel?.querySelector<HTMLElement>(".why-list") ?? null;
    const whySlot = whyPanel?.querySelector<HTMLElement>(".why-showcase-wrap .home-image-slot") ?? null;

    // After-Why video sticky pin + Browse by category slide-over targets
    const whyCatStack = main.querySelector<HTMLElement>(".why-cat-stack");
    const homePin = whyCatStack?.querySelector<HTMLElement>(".home-pin") ?? null;
    const whyDim = homePin?.querySelector<HTMLElement>(":scope > .why-dim") ?? null;

    // Categories parallax targets
    const hcSection = main.querySelector<HTMLElement>(".home-categories-section");
    const hcHead = hcSection?.querySelector<HTMLElement>(".hc-parallax-head") ?? null;
    const hcBody = hcSection?.querySelector<HTMLElement>(".hc-parallax-body") ?? null;

    let stageTopY = 0;
    let stageStickyTop = 88;
    let stagePreHold = 180;
    let stageAnimSpan = 460;
    let panelRadius = 32;
    let slotInsets = { top: 0, right: 0, bottom: 0, left: 0, radius: 20 };
    let lastExpandP = -1;

    let whyH = 720;
    let whyStickyTop = 24;
    let lastWhyP = -1;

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

      // Measure Why OPRL expand stage first and update --why-expand-runway before
      // measuring sections below it (hcSection, stepsSection, entries, docMaxY).
      if (whyStage && whySection && whyPanel) {
        const stageRect = whyStage.getBoundingClientRect();
        const secRect = whySection.getBoundingClientRect();
        const panelRect = whyPanel.getBoundingClientRect();
        stageTopY = stageRect.top + y;

        const panelOffsetTop = panelRect.top - secRect.top;
        const panelH = Math.max(240, panelRect.height);
        const secH = Math.max(260, secRect.height);

        const desiredPanelTop = Math.round(
          clamp(88 + (viewH - 108 - panelH) * 0.42, 82, 112)
        );
        stageStickyTop =
          panelH + 96 <= viewH
            ? Math.round(desiredPanelTop - panelOffsetTop)
            : Math.round(
              Math.min(desiredPanelTop - panelOffsetTop, viewH - panelOffsetTop - panelH - 12)
            );
        whyStage.style.setProperty("--why-stage-top", `${stageStickyTop}px`);

        panelRadius = parseFloat(window.getComputedStyle(whyPanel).borderTopLeftRadius) || (isPhone ? 24 : 32);

        if (whySlot) {
          const slotRect = whySlot.getBoundingClientRect();
          slotInsets = {
            top: Math.max(0, Math.round(slotRect.top - panelRect.top)),
            right: Math.max(0, Math.round(panelRect.right - slotRect.right)),
            bottom: Math.max(0, Math.round(panelRect.bottom - slotRect.bottom)),
            left: Math.max(0, Math.round(slotRect.left - panelRect.left)),
            radius: parseFloat(window.getComputedStyle(whySlot).borderTopLeftRadius) || (isPhone ? 16 : 20),
          };
        }

        stagePreHold = isPhone
          ? Math.round(clamp(viewH * 0.18, 100, 150))
          : Math.round(clamp(viewH * 0.24, 150, 220));
        stageAnimSpan = isPhone
          ? Math.round(clamp(viewH * 0.44, 250, 360))
          : Math.round(clamp(viewH * 0.52, 380, 520));
        const gapBelowSec = Math.max(0, viewH - (stageStickyTop + secH));
        const postHold = isPhone
          ? Math.round(clamp(gapBelowSec + 20, 40, 120))
          : Math.round(clamp(gapBelowSec + 24, 56, 150));
        whyStage.style.setProperty("--why-expand-runway", `${stagePreHold + stageAnimSpan + postHold}px`);
      }

      if (homePin) {
        whyH = Math.max(320, homePin.offsetHeight || homePin.getBoundingClientRect().height);
        whyStickyTop =
          whyH + 104 <= viewH
            ? Math.round(clamp((viewH - whyH) * 0.48, 72, 108))
            : Math.round(Math.min(0, viewH - whyH));
        homePin.style.setProperty("--why-sticky-top", `${whyStickyTop}px`);
      }

      if (hcSection) {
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
      lastWhyP = -1;
      lastHcP = -1;
      lastSplitP = -1;
      lastCopyOp = -1;
      lastStepP = -1;
    };

    // Scroll-driven Why OPRL photo takeover: details fade out cleanly as the showcase
    // photo expands via GPU clip-path from its right slot to fill 100% of .why-panel.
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

    // After-Why video stays still while pinned and covered; a soft shade deepens underneath Categories.
    const applyWhyCover = (p: number) => {
      if (!whyDim || Math.abs(p - lastWhyP) <= 0.002) return;
      lastWhyP = p;
      whyDim.style.willChange = p > 0 && p < 1 ? "opacity" : "";
      whyDim.style.opacity = p <= 0.001 ? "" : String(r3(0.42 * p));
    };

    const applyCategories = (p: number) => {
      if (!hcHead || !hcBody || Math.abs(p - lastHcP) <= 0.003) return;
      lastHcP = p;
      const active = p > 0 && p < 1;
      const e = 1 - Math.pow(1 - p, 2.2);

      hcHead.style.willChange = active ? "transform" : "";
      hcBody.style.willChange = active ? "transform" : "";

      if (p >= 0.999) {
        hcHead.style.transform = "";
        hcBody.style.transform = "";
      } else {
        const headDy = r1((1 - e) * (isPhone ? 10 : 18));
        const bodyDy = r1((1 - e) * (isPhone ? 30 : 54));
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

      // Why OPRL sticky pin + one-scroll reading hold + photo expansion before video rises into view.
      if (whyStage && whyPanel && whyExpandMedia) {
        const pinStartY = stageTopY - stageStickyTop;
        const rawExpand = clamp((y - (pinStartY + stagePreHold)) / Math.max(1, stageAnimSpan), 0, 1);
        applyWhyExpand(r3(rawExpand));
      }

      // After-Why video sticky pin + Browse by category sheet slide-over.
      // coverP is 0 until the sheet's top edge actually reaches the pinned video's
      // bottom edge, so nothing moves before the video is pinned.
      let coverP = -1;
      if (homePin && hcSection) {
        const pinBottom = whyStickyTop + whyH;
        const hcViewTop = hcTop - y;
        if (hcViewTop >= pinBottom) {
          coverP = 0;
        } else if (hcViewTop + hcH <= -viewH * 0.2) {
          coverP = 1;
        } else {
          const coverSpan = Math.max(240, Math.min(hcH, pinBottom - Math.max(0, whyStickyTop)));
          coverP = r3(clamp((pinBottom - hcViewTop) / coverSpan, 0, 1));
        }
        applyWhyCover(coverP);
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
      if (hcSlides) {
        hcSlides.style.willChange = "";
        hcSlides.style.transform = "";
      }
      if (heroCenter) {
        heroCenter.style.willChange = "";
        heroCenter.style.transform = "";
        heroCenter.style.opacity = "";
      }
      if (whyStage) {
        whyStage.style.removeProperty("--why-expand-runway");
        whyStage.style.removeProperty("--why-stage-top");
      }
      if (homePin) homePin.style.removeProperty("--why-sticky-top");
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
