import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** Animates a number from its previous value to the new one. */
export function useCountUp(target: number | null | undefined, duration = 0.8): number | null {
  const reduce = useReducedMotion();
  const [value, setValue] = useState<number | null>(typeof target === "number" ? (reduce ? target : 0) : null);
  const prev = useRef<number>(0);
  useEffect(() => {
    if (typeof target !== "number" || !Number.isFinite(target)) {
      setValue(null);
      return;
    }
    if (reduce) {
      setValue(target);
      prev.current = target;
      return;
    }
    const controls = animate(prev.current, target, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setValue(v),
    });
    prev.current = target;
    return () => controls.stop();
  }, [target, duration, reduce]);
  return value;
}
