import { onMounted, onUnmounted, ref } from 'vue';

export const M3_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 30,
  mass: 0.9,
};

export const M3_SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 32,
  mass: 1,
};

export const M3_RUBBERBAND_ELASTIC = 0.22;

export const M3_MASK_INITIAL = {
  clipPath: 'inset(0 0 100% 0 round 24px)',
  opacity: 0.4,
};

export const M3_MASK_VISIBLE = {
  clipPath: 'inset(0 0 0% 0 round 24px)',
  opacity: 1,
};

export const M3_MASK_TRANSITION = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 30,
  duration: 0.42,
};

export const M3_STAGGER_STEP_S = 0.045; // 45ms top-to-bottom reveal

export function triggerHaptic(durationMs = 12): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(durationMs);
  }
}

export function useM3Motion() {
  const prefersReducedMotion = ref(false);
  let mediaQuery: MediaQueryList | null = null;

  const updateMotionPreference = () => {
    prefersReducedMotion.value = Boolean(mediaQuery?.matches);
  };

  onMounted(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      updateMotionPreference();
      mediaQuery.addEventListener('change', updateMotionPreference);
    }
  });

  onUnmounted(() => {
    mediaQuery?.removeEventListener('change', updateMotionPreference);
  });

  const spring = () =>
    prefersReducedMotion.value
      ? { duration: 0.01 }
      : M3_SPRING;

  const maskTransition = () =>
    prefersReducedMotion.value
      ? { duration: 0.01 }
      : M3_MASK_TRANSITION;

  const staggerDelay = (index: number) =>
    prefersReducedMotion.value ? 0 : index * M3_STAGGER_STEP_S;

  const pulseTarget = (el: HTMLElement | null) => {
    triggerHaptic(12);
    if (!el || prefersReducedMotion.value) return;
    el.classList.remove('pulse-confirm');
    void el.offsetWidth;
    el.classList.add('pulse-confirm');
  };

  return {
    prefersReducedMotion,
    spring,
    maskTransition,
    staggerDelay,
    pulseTarget,
    triggerHaptic,
    rubberbandElastic: M3_RUBBERBAND_ELASTIC,
  };
}
