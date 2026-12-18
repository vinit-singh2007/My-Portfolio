'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import FooterWordmark from './FooterWordmark';

export default function Footer() {
  const shouldReduceMotion = useReducedMotion();

  const getTransition = (delayMs: number) => ({
    duration: shouldReduceMotion ? 0 : 0.8,
    delay: shouldReduceMotion ? 0 : delayMs / 1000,
    ease: [0.2, 0.8, 0.2, 1] as const,
  });

  return (
    <footer className="w-full border-t border-white/[0.08] bg-[#0a0a0a] px-6 sm:px-12 lg:px-20 pt-5 sm:pt-6 pb-28 md:pb-5 relative z-10">
      <div className="w-full mx-auto">
        {/* 1. Giant Cursive Wordmark */}
        <motion.div
          initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={getTransition(0)}
        >
          <FooterWordmark />
        </motion.div>

        {/* 2. Bottom Bar: Copyright */}
        <motion.div
          initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={getTransition(110)}
          className="pt-3 pb-1 flex items-center justify-center w-full"
        >
          <span className="text-[12px] text-[#6b6b78] font-normal text-center">
            &copy; {new Date().getFullYear()} AxeVin • Vinit Singh. All rights reserved.
          </span>
        </motion.div>
      </div>
    </footer>
  );
}
