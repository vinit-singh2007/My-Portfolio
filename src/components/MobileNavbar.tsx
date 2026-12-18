'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useMotionValueEvent,
  useReducedMotion,
} from 'framer-motion';
import { Home, User, Briefcase, BookOpen, Mail } from 'lucide-react';
import styles from './MobileNavbar.module.css';

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'about', label: 'About', icon: User },
  { id: 'projects', label: 'Projects', icon: Briefcase },
  { id: 'blog', label: 'Blog', icon: BookOpen },
  { id: 'contact', label: 'Contact', icon: Mail },
];

const SECTION_OFFSETS: Record<string, number> = {
  about: 0,
  projects: -24,
  blog: -72,
  contact: -72,
};

const DOCK_HEIGHT = 44;
const DOCK_RADIUS = 17;
const DOCK_PAD_X = 12;
const ORB_SIZE = 30;

function getCenterX(idx: number, width: number): number {
  const trackW = Math.max(120, width - DOCK_PAD_X * 2);
  const slotW = trackW / NAV_ITEMS.length;
  return DOCK_PAD_X + (idx + 0.5) * slotW;
}

function buildNotchPath(idx: number, width: number, inset = 0, depthFactor = 1): string {
  const w = Math.max(200, width);
  const h = DOCK_HEIGHT;
  const r = DOCK_RADIUS - inset;
  const yTop = inset;
  const yBot = h - inset;
  const xL = inset;
  const xR = w - inset;

  const cx = getCenterX(idx, w);
  const frac = Math.min(0.5, Math.abs(idx - Math.round(idx)));
  // Smoothly flexes shallower mid-glide and scales smoothly from 0 (flat pill) to 1 (full notch)
  const notchDepth = (19.5 - frac * 10.5) * Math.max(0, Math.min(1, depthFactor));
  const nd = yTop + notchDepth;
  const maxL = Math.max(14, cx - (DOCK_RADIUS + 1));
  const maxR = Math.max(14, w - (DOCK_RADIUS + 1) - cx);
  const nw = Math.min(20.5, maxL, maxR);

  const c1x = cx - nw * 0.44;
  const c2x = cx - nw * 0.48;
  const c3x = cx + nw * 0.48;
  const c4x = cx + nw * 0.44;

  return [
    `M ${(xL + r).toFixed(2)},${yTop.toFixed(2)}`,
    `L ${(cx - nw).toFixed(2)},${yTop.toFixed(2)}`,
    `C ${c1x.toFixed(2)},${yTop.toFixed(2)} ${c2x.toFixed(2)},${nd.toFixed(2)} ${cx.toFixed(2)},${nd.toFixed(2)}`,
    `C ${c3x.toFixed(2)},${nd.toFixed(2)} ${c4x.toFixed(2)},${yTop.toFixed(2)} ${(cx + nw).toFixed(2)},${yTop.toFixed(2)}`,
    `L ${(xR - r).toFixed(2)},${yTop.toFixed(2)}`,
    `A ${r.toFixed(2)},${r.toFixed(2)} 0 0 1 ${xR.toFixed(2)},${(yTop + r).toFixed(2)}`,
    `L ${xR.toFixed(2)},${(yBot - r).toFixed(2)}`,
    `A ${r.toFixed(2)},${r.toFixed(2)} 0 0 1 ${(xR - r).toFixed(2)},${yBot.toFixed(2)}`,
    `L ${(xL + r).toFixed(2)},${yBot.toFixed(2)}`,
    `A ${r.toFixed(2)},${r.toFixed(2)} 0 0 1 ${xL.toFixed(2)},${(yBot - r).toFixed(2)}`,
    `L ${xL.toFixed(2)},${(yTop + r).toFixed(2)}`,
    `A ${r.toFixed(2)},${r.toFixed(2)} 0 0 1 ${(xL + r).toFixed(2)},${yTop.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Reliable scroll-spy for a stacked/sticky layout.
 * Uses getBoundingClientRect() so positions are always current, even for
 * sticky elements. Returns null when on the Hero landing view so no orb/notch
 * appears initially on load.
 */
function getActiveSection(): string | null {
  const scrollY = window.scrollY;
  const winH = window.innerHeight;
  const docH = document.documentElement.scrollHeight;

  if (scrollY <= 40) return null;
  if (scrollY + winH >= docH - 40) return 'contact';

  const trigger = winH * 0.55;
  let active: string | null = null;

  for (const item of NAV_ITEMS) {
    if (item.id === 'home') continue;
    const el = document.getElementById(item.id);
    if (!el) continue;
    if (el.getBoundingClientRect().top <= trigger) active = item.id;
  }

  return active;
}

export default function MobileNavbar() {
  const pathname = usePathname();
  const isBlog = pathname?.startsWith('/blog') || pathname !== '/';
  const shouldReduceMotion = useReducedMotion();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [orbIconIdx, setOrbIconIdx] = useState<number>(0);
  const [dockW, setDockW] = useState<number>(304);

  const navRef = useRef<HTMLElement | null>(null);
  const scrollLockRef = useRef<string | null>(null);
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerDownX = useRef<number>(0);
  const isPointerDown = useRef<boolean>(false);
  const didDragRef = useRef<boolean>(false);
  const prevShowOrbRef = useRef<boolean>(false);

  const targetIdxMv = useMotionValue(0);
  const targetDepthMv = useMotionValue(0);
  const widthMv = useMotionValue(304);
  const smoothIdx = useSpring(
    targetIdxMv,
    shouldReduceMotion
      ? { stiffness: 2000, damping: 100 }
      : { stiffness: 360, damping: 27, mass: 0.75 }
  );
  const smoothDepth = useSpring(
    targetDepthMv,
    shouldReduceMotion
      ? { stiffness: 2000, damping: 100 }
      : { stiffness: 340, damping: 28, mass: 0.7 }
  );

  // Measure responsive dock width
  useEffect(() => {
    const el = navRef.current;
    if (!el || isBlog) return;

    const updateSize = () => {
      const w = el.clientWidth || 304;
      setDockW(w);
      widthMv.set(w);
    };
    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [isBlog, widthMv]);

  // Sync scroll-spy target into Framer Motion spring
  const rawIdx = activeId ? NAV_ITEMS.findIndex((item) => item.id === activeId) : -1;
  const activeIdx = rawIdx >= 0 ? rawIdx : 0;
  const showOrb = activeId !== null || isDragging;

  useEffect(() => {
    const wasVisible = prevShowOrbRef.current;
    prevShowOrbRef.current = showOrb;

    if (showOrb) {
      if (!isPointerDown.current || !didDragRef.current) {
        if (!wasVisible && rawIdx >= 0) {
          // Rise straight up from the target icon instead of sliding over from Home
          smoothIdx.jump(activeIdx);
          setOrbIconIdx(activeIdx);
        }
        targetIdxMv.set(activeIdx);
      }
      targetDepthMv.set(1);
    } else {
      targetDepthMv.set(0);
    }
  }, [showOrb, rawIdx, activeIdx, smoothIdx, targetIdxMv, targetDepthMv]);

  // Swap the floating orb's active icon smoothly when crossing slot centers
  useMotionValueEvent(smoothIdx, 'change', (latest) => {
    const rounded = Math.max(0, Math.min(NAV_ITEMS.length - 1, Math.round(latest)));
    setOrbIconIdx((prev) => (prev === rounded ? prev : rounded));
  });

  useEffect(() => {
    if (isBlog) return;

    const onScroll = () => {
      if (scrollLockRef.current !== null) {
        setActiveId(scrollLockRef.current);
        return;
      }
      setActiveId(getActiveSection());
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [isBlog]);

  const navigateToSection = useCallback((id: string) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';

    if (id === 'home' && window.scrollY <= 40) {
      setActiveId(null);
      window.scrollTo({ top: 0, behavior });
      return;
    }

    setActiveId(id);
    scrollLockRef.current = id;
    if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    lockTimerRef.current = setTimeout(() => {
      scrollLockRef.current = null;
      setActiveId(getActiveSection());
    }, 1400);

    if (id === 'home') {
      window.scrollTo({ top: 0, behavior });
      return;
    }

    const el = document.getElementById(id);
    if (el) {
      const offset = SECTION_OFFSETS[id] ?? 70;
      const absTop = el.getBoundingClientRect().top + window.scrollY;
      const targetTop = Math.max(0, absTop - offset);
      window.scrollTo({ top: targetTop, behavior });
    }
  }, []);

  const handleNavClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
      e.preventDefault();
      if (didDragRef.current) {
        didDragRef.current = false;
        return;
      }
      navigateToSection(id);
    },
    [navigateToSection]
  );

  const getIndexFromClientX = useCallback((clientX: number): number => {
    const nav = navRef.current;
    if (!nav) return 0;
    const rect = nav.getBoundingClientRect();
    const trackW = Math.max(120, rect.width - DOCK_PAD_X * 2);
    const slotW = trackW / NAV_ITEMS.length;
    const raw = (clientX - rect.left - DOCK_PAD_X - slotW * 0.5) / slotW;
    return Math.max(0, Math.min(NAV_ITEMS.length - 1, raw));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    isPointerDown.current = true;
    didDragRef.current = false;
    pointerDownX.current = e.clientX;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isPointerDown.current) return;
    if (!didDragRef.current && Math.abs(e.clientX - pointerDownX.current) > 8) {
      didDragRef.current = true;
      setIsDragging(true);
      const startIdx = getIndexFromClientX(e.clientX);
      if (activeId === null) {
        smoothIdx.jump(startIdx);
      }
      targetIdxMv.set(startIdx);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer is inactive
      }
    }
    if (didDragRef.current) {
      targetIdxMv.set(getIndexFromClientX(e.clientX));
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    if (!isPointerDown.current) return;
    isPointerDown.current = false;
    setIsDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (didDragRef.current) {
      const snappedIdx = Math.round(getIndexFromClientX(e.clientX));
      targetIdxMv.set(snappedIdx);
      const target = NAV_ITEMS[snappedIdx];
      if (target) {
        if (target.id === 'home' && window.scrollY <= 40) {
          setActiveId(null);
        } else {
          navigateToSection(target.id);
        }
      }
      setTimeout(() => {
        didDragRef.current = false;
      }, 60);
    }
  };

  // Live 60/120fps SVG clip-path, border stroke, and orb coordinates
  const clipPathStyle = useTransform([smoothIdx, widthMv, smoothDepth], ([v, w, d]: number[]) => {
    return `path('${buildNotchPath(v, w, 0, d)}')`;
  });

  const strokePathD = useTransform([smoothIdx, widthMv, smoothDepth], ([v, w, d]: number[]) => {
    return buildNotchPath(v, w, 0.5, d);
  });

  const orbX = useTransform([smoothIdx, widthMv], ([v, w]: number[]) => {
    return getCenterX(v, w) - ORB_SIZE / 2;
  });

  // Orb dips slightly into the notch during travel and emerges smoothly out of the flat bar
  const orbY = useTransform([smoothIdx, smoothDepth], ([v, d]: number[]) => {
    const frac = Math.min(0.5, Math.abs(v - Math.round(v)));
    return frac * 11 + (1 - d) * 18;
  });

  const orbScale = useTransform([smoothIdx, smoothDepth], ([v, d]: number[]) => {
    const frac = Math.min(0.5, Math.abs(v - Math.round(v)));
    return (1 - frac * 0.16) * (0.45 + 0.55 * d);
  });

  if (isBlog) {
    return null;
  }

  const OrbIcon = NAV_ITEMS[orbIconIdx]?.icon ?? Home;

  return (
    <nav
      ref={navRef}
      aria-label="Main"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`${styles.dockShadowWrap} fixed left-1/2 -translate-x-1/2 z-50 md:hidden select-none touch-none`}
      style={{
        bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
        width: 'min(86vw, 304px)',
        height: `${DOCK_HEIGHT}px`,
      }}
    >
      {/* Floating Liquid Glass Orb nestled inside the concave notch */}
      <motion.div
        aria-hidden="true"
        className={`${styles.liquidOrb} absolute left-0 top-[-15px] z-20 rounded-full flex items-center justify-center pointer-events-none`}
        style={{
          width: `${ORB_SIZE}px`,
          height: `${ORB_SIZE}px`,
          x: orbX,
          y: orbY,
          scale: shouldReduceMotion ? (showOrb ? 1 : 0) : orbScale,
          opacity: smoothDepth,
        }}
      >
        <OrbIcon
          size={15}
          strokeWidth={2.1}
          className="text-[#93C572] drop-shadow-[0_0_8px_rgba(147,197,114,0.6)]"
        />
      </motion.div>

      {/* Frosted Liquid Glass Surface clipped to the animated Liquid Notch shape */}
      <motion.div
        className={`${styles.notchSurface} relative w-full h-full flex items-stretch`}
        style={{
          paddingLeft: `${DOCK_PAD_X}px`,
          paddingRight: `${DOCK_PAD_X}px`,
          clipPath: clipPathStyle,
        }}
      >
        {NAV_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const isActive = showOrb && orbIconIdx === idx;
          const isCurrent = activeId === item.id;

          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-label={item.label}
              onClick={(e) => handleNavClick(e, item.id)}
              aria-current={isCurrent ? 'page' : undefined}
              className="relative z-10 flex-1 flex items-center justify-center transition-colors duration-200 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#93C572] rounded-xl text-zinc-400/80 hover:text-zinc-200"
            >
              <Icon
                size={16}
                strokeWidth={1.8}
                className={`shrink-0 transition-all duration-200 ${isActive ? 'opacity-0 scale-75 -translate-y-2' : 'opacity-100 scale-100'
                  }`}
              />
            </a>
          );
        })}
      </motion.div>

      {/* Specular Glass Border Stroke tracing the exact curved Liquid Notch contour */}
      <svg
        aria-hidden="true"
        width={dockW}
        height={DOCK_HEIGHT}
        viewBox={`0 0 ${dockW} ${DOCK_HEIGHT}`}
        className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-visible"
      >
        <defs>
          <linearGradient id="liquid-notch-rim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255, 255, 255, 0.36)" />
            <stop offset="38%" stopColor="rgba(255, 255, 255, 0.08)" />
            <stop offset="68%" stopColor="rgba(147, 197, 114, 0.16)" />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0.24)" />
          </linearGradient>
        </defs>
        <motion.path
          d={strokePathD}
          fill="none"
          stroke="url(#liquid-notch-rim)"
          strokeWidth={1.1}
        />
      </svg>
    </nav>
  );
}
