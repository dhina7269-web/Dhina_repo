// Register scroll memory listeners before view-transition listeners so Back/Forward
// scroll restoration flags (`popPending`) are always captured prior to route commit.
import "@/lib/scrollMemory";
import { useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { BaseLocationHook, BaseSearchHook } from "wouter";
import { loadCatalogue, mustLoadFor } from "@/routes/catalogueLoader";
import { playLiquidRise } from "./liquidRise";
import { changePageUnderCover, isPhoneScreen } from "./phoneCover";
import { MOTION } from "./tokens";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

type Snapshot = {
  pathname: string;
  search: string;
  fallbackSeq: number;
};

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
};

const readWindow = (fallbackSeq = 0): Snapshot =>
  typeof window === "undefined"
    ? { pathname: "/", search: "", fallbackSeq }
    : { pathname: window.location.pathname, search: window.location.search, fallbackSeq };

let snapshot: Snapshot = readWindow(0);
const listeners = new Set<() => void>();
let activeVt: ViewTransitionLike | null = null;

function notify() {
  listeners.forEach(fn => fn());
}

function commit(next: Snapshot) {
  snapshot = next;
  notify();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Runs `go` once the files `pathname` needs are here; only the latest request counts. */
let request = 0;
function whenReady(pathname: string, go: () => void, url = pathname) {
  const mine = ++request;
  if (!mustLoadFor(pathname)) return go();
  loadCatalogue().then(
    () => {
      if (mine === request) go();
    },
    // Offline, or the site was republished meanwhile: open the page the plain way.
    () => {
      if (mine === request) window.location.assign(url);
    }
  );
}

const isAdmin = (pathname: string) => /^\/admin(\/|$)/.test(pathname);

function runTransition(
  applyUrl: () => void,
  isSameRoute: boolean,
  nextPath: string,
  /** The browser has already shown its own animation (swipe back on a phone). */
  alreadyAnimated = false
) {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike;
  };

  if (isSameRoute || alreadyAnimated || prefersReducedMotion()) {
    applyUrl();
    commit({
      pathname: window.location.pathname,
      search: window.location.search,
      fallbackSeq: snapshot.fallbackSeq,
    });
    return;
  }

  // Another page of the website: the liquid rise. Filters and search on the same
  // page, and the admin panel, keep the quick fade.
  const liquid =
    nextPath !== snapshot.pathname && !isAdmin(nextPath) && !isAdmin(snapshot.pathname);

  if (liquid && isPhoneScreen()) {
    void changePageUnderCover(() => {
      applyUrl();
      flushSync(() => {
        commit({
          pathname: window.location.pathname,
          search: window.location.search,
          fallbackSeq: snapshot.fallbackSeq,
        });
      });
    });
    return;
  }

  if (typeof doc.startViewTransition === "function") {
    try {
      activeVt?.skipTransition?.();
    } catch {}
    document.documentElement.classList.add("m-vt-active");
    document.documentElement.classList.toggle("m-vt-liquid", liquid);
    const vt = doc.startViewTransition(() => {
      applyUrl();
      flushSync(() => {
        commit({
          pathname: window.location.pathname,
          search: window.location.search,
          fallbackSeq: snapshot.fallbackSeq,
        });
      });
    });
    activeVt = vt;
    // Not ready = skipped (a newer click, a hidden tab): the page simply changes.
    let rise: Animation | undefined;
    vt.ready.then(
      () => {
        if (liquid) rise = playLiquidRise();
      },
      () => {}
    );
    vt.finished.finally(() => {
      rise?.cancel();
      if (activeVt === vt) {
        activeVt = null;
        document.documentElement.classList.remove("m-vt-active", "m-vt-liquid");
      }
    });
    return;
  }

  // CSS fallback when View Transitions API is unsupported
  applyUrl();
  commit({
    pathname: window.location.pathname,
    search: window.location.search,
    fallbackSeq: snapshot.fallbackSeq + 1,
  });
}

if (typeof window !== "undefined") {
  window.addEventListener("popstate", e => {
    const animated = Boolean((e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition);
    const nextPath = window.location.pathname;
    const nextSearch = window.location.search;
    const isSame = nextPath === snapshot.pathname && nextSearch === snapshot.search;
    whenReady(nextPath, () => runTransition(() => {}, isSame, nextPath, animated), window.location.href);
  });

  window.addEventListener("hashchange", () => {
    commit({
      pathname: window.location.pathname,
      search: window.location.search,
      fallbackSeq: snapshot.fallbackSeq,
    });
  });
}

export function motionNavigate<S = unknown>(
  to: string | URL,
  { replace = false, state = null }: { replace?: boolean; state?: S | null } = {}
) {
  if (typeof window === "undefined") return;
  const resolved = new URL(String(to), window.location.href);
  const isSameRoute =
    resolved.pathname === snapshot.pathname && resolved.search === snapshot.search;

  whenReady(resolved.pathname, () => runTransition(() => {
    window.history[replace ? "replaceState" : "pushState"](state, "", resolved.pathname + resolved.search + resolved.hash);
    if (isSameRoute && resolved.hash) {
      const target = document.getElementById(decodeURIComponent(resolved.hash.slice(1)));
      target?.scrollIntoView();
    }
  }, isSameRoute, resolved.pathname), resolved.href);
}

/** Custom wouter location hook triggering <main>-scoped page transitions (Effect 2). */
export const useMotionLocation: BaseLocationHook = () => {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
  return [state.pathname, motionNavigate];
};

/** Matching reactive search string hook synced cleanly with View Transitions. */
export const useMotionSearch: BaseSearchHook = () => {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
  return state.search;
};

/**
 * Fallback animation helper for browsers without View Transitions API.
 * Adds `m-page-enter` to `<main>` briefly on client route changes.
 */
export function useFallbackPageTransition() {
  const { fallbackSeq } = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    if (!fallbackSeq || prefersReducedMotion()) return;
    setEntering(true);
    const t = window.setTimeout(() => setEntering(false), MOTION.durBase + 20);
    return () => window.clearTimeout(t);
  }, [fallbackSeq]);

  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;
    main.classList.toggle("m-page-enter", entering);
  });
}
