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
  { id: 'home',     label: 'Home',     icon: Home },
  { id: 'about',    label: 'About',    icon: User },
  { id: 'projects', label: 'Projects', icon: Briefcase },
  { id: 'blog',     label: 'Blog',     icon: BookOpen },
  { id: 'contact',  label: 'Contact',  icon: Mail },
];

const SECTION_OFFSETS: Record<string, number> = {
  about:    0,
  projects: -24,
  blog:     -72,
  contact:  -72,
};

const DOCK_HEIGHT = 44;
const DOCK_RADIUS = 17;
const DOCK_PAD_X  = 12;
const ORB_SIZE    = 30;

function getCenterX(idx: number, width: number): number {
  const trackW = Math.max(120, width - DOCK_PAD_X * 2);
  const slotW  = trackW / NAV_ITEMS.length;
  return DOCK_PAD_X + (idx + 0.5) * slotW;
}

function buildNotchPath(idx: number, width: number, inset = 0, depthFactor = 1): string {
  const w    = Math.max(200, width);
  const h    = DOCK_HEIGHT;
  const r    = DOCK_RADIUS - inset;
  const yTop = inset;
  const yBot = h - inset;
  const xL   = inset;
  const xR   = w - inset;

  const cx         = getCenterX(idx, w);
  const frac       = Math.min(0.5, Math.abs(idx - Math.round(idx)));
  const notchDepth = (19.5 - frac * 10.5) * Math.max(0, Math.min(1, depthFactor));
  const nd         = yTop + notchDepth;
  const maxL       = Math.max(14, cx - (DOCK_RADIUS + 1));
  const maxR       = Math.max(14, w - (DOCK_RADIUS + 1) - cx);
  const nw         = Math.min(20.5, maxL, maxR);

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

export default function MobileNavbar() {
  const pathname           = usePathname();
  const isBlog             = pathname?.startsWith('/blog') || pathname !== '/';
  const shouldReduceMotion = useReducedMotion();

  const [activeId, setActiveId]         = useState<string | null>(null);
  const [isDragging, setIsDragging]     = useState<boolean>(false);
  const [orbIconIdx, setOrbIconIdx]     = useState<number>(0);
  const [dockW, setDockW]               = useState<number>(304);
  const [isNavVisible, setIsNavVisible] = useState<boolean>(true);

  const navRef               = useRef<HTMLElement | null>(null);
  const pointerDownX         = useRef<number>(0);
  const isPointerDown        = useRef<boolean>(false);
  const didDragRef           = useRef<boolean>(false);
  const prevShowOrbRef       = useRef<boolean>(false);
  const prevScrollYRef       = useRef<number>(0);
  const anchorScrollYRef     = useRef<number>(0);
  const suppressHideUntilRef = useRef<number>(0);

  const targetIdxMv   = useMotionValue(0);
  const targetDepthMv = useMotionValue(0);
  const widthMv       = useMotionValue(304);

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

  // Smart Scroll: hide dock downward on scroll down, reveal on scroll up
  useEffect(() => {
    if (isBlog) return;

    const initialY = Math.max(0, window.scrollY);
    prevScrollYRef.current = initialY;
    anchorScrollYRef.current = initialY;

    const handleScroll = () => {
      const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const currentScrollY =
        maxScrollY > 0
          ? Math.min(Math.max(0, window.scrollY), maxScrollY)
          : Math.max(0, window.scrollY);
      const prevY = prevScrollYRef.current;

      if (currentScrollY <= 40) {
        setIsNavVisible(true);
        anchorScrollYRef.current = currentScrollY;
      } else if (isPointerDown.current || Date.now() < suppressHideUntilRef.current) {
        setIsNavVisible(true);
        anchorScrollYRef.current = currentScrollY;
      } else {
        const frameDelta = currentScrollY - prevY;
        if (
          (frameDelta > 0 && anchorScrollYRef.current > prevY) ||
          (frameDelta < 0 && anchorScrollYRef.current < prevY)
        ) {
          anchorScrollYRef.current = prevY;
        }

        const deltaFromAnchor = currentScrollY - anchorScrollYRef.current;
        if (deltaFromAnchor > 8) {
          setIsNavVisible(false);
          anchorScrollYRef.current = currentScrollY;
        } else if (deltaFromAnchor < -8) {
          setIsNavVisible(true);
          anchorScrollYRef.current = currentScrollY;
        }
      }

      prevScrollYRef.current = currentScrollY;
    };

    const handleUserScrollIntent = (e: Event) => {
      if (navRef.current && e.target instanceof Node && navRef.current.contains(e.target)) {
        return;
      }
      suppressHideUntilRef.current = 0;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('touchstart', handleUserScrollIntent, { passive: true });
    window.addEventListener('wheel', handleUserScrollIntent, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchstart', handleUserScrollIntent);
      window.removeEventListener('wheel', handleUserScrollIntent);
    };
  }, [isBlog]);

  // Sync clicked icon into Framer Motion orb/notch springs (never moved by page scroll)
  const rawIdx    = activeId ? NAV_ITEMS.findIndex((item) => item.id === activeId) : -1;
  const activeIdx = rawIdx >= 0 ? rawIdx : 0;
  const showOrb   = activeId !== null || isDragging;

  useEffect(() => {
    const wasVisible = prevShowOrbRef.current;
    prevShowOrbRef.current = showOrb;

    if (showOrb) {
      if (!isPointerDown.current || !didDragRef.current) {
        if (!wasVisible && rawIdx >= 0) {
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

  const navigateToSection = useCallback((id: string) => {
    setActiveId(id);
    setIsNavVisible(true);
    suppressHideUntilRef.current = Date.now() + 900;

    const reduced  = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';

    if (id === 'home') {
      window.scrollTo({ top: 0, behavior });
      return;
    }

    const el = document.getElementById(id);
    if (el) {
      const offset    = SECTION_OFFSETS[id] ?? 70;
      const absTop    = el.getBoundingClientRect().top + window.scrollY;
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
    const rect   = nav.getBoundingClientRect();
    const trackW = Math.max(120, rect.width - DOCK_PAD_X * 2);
    const slotW  = trackW / NAV_ITEMS.length;
    const raw    = (clientX - rect.left - DOCK_PAD_X - slotW * 0.5) / slotW;
    return Math.max(0, Math.min(NAV_ITEMS.length - 1, raw));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    isPointerDown.current = true;
    didDragRef.current    = false;
    pointerDownX.current  = e.clientX;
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
      if (target) navigateToSection(target.id);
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
      className={`${styles.dockShadowWrap} fixed inset-x-0 mx-auto z-50 md:hidden select-none touch-none ${
        isNavVisible ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{
        bottom: 'calc(6px + env(safe-area-inset-bottom, 0px))',
        width: 'min(86vw, 304px)',
        height: `${DOCK_HEIGHT}px`,
        transform: isNavVisible
          ? 'translate3d(0, 0, 0)'
          : 'translate3d(0, calc(100% + 56px + env(safe-area-inset-bottom, 0px)), 0)',
        transition: shouldReduceMotion
          ? 'none'
          : 'transform 0.38s cubic-bezier(0.16, 1, 0.3, 1)',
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
          const Icon      = item.icon;
          const isActive  = showOrb && orbIconIdx === idx;
          const isCurrent = activeId === item.id;

          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-label={item.label}
              tabIndex={isNavVisible ? undefined : -1}
              onClick={(e) => handleNavClick(e, item.id)}
              aria-current={isCurrent ? 'page' : undefined}
              className="relative z-10 flex-1 flex items-center justify-center transition-colors duration-200 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#93C572] rounded-xl text-zinc-400/80 hover:text-zinc-200"
            >
              <Icon
                size={16}
                strokeWidth={1.8}
                className={`shrink-0 transition-all duration-200 ${
                  isActive ? 'opacity-0 scale-75 -translate-y-2' : 'opacity-100 scale-100'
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
