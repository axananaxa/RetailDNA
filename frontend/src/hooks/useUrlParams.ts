import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/** Read/write a flat set of string params in the URL query (replace, no history spam). */
export function useUrlParams() {
  const [sp, setSp] = useSearchParams();
  const get = useCallback((k: string, fallback = "") => sp.get(k) ?? fallback, [sp]);
  const set = useCallback(
    (patch: Record<string, string | number | null | undefined>, opts: { resetPage?: boolean; push?: boolean } = {}) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(patch).forEach(([k, v]) => {
            if (v === undefined || v === null || v === "") next.delete(k);
            else next.set(k, String(v));
          });
          if (opts.resetPage) next.delete("page");
          return next;
        },
        { replace: !opts.push },
      );
    },
    [setSp],
  );
  const clear = useCallback((keep: string[] = []) => {
    setSp(
      (prev) => {
        const next = new URLSearchParams();
        keep.forEach((k) => {
          const v = prev.get(k);
          if (v) next.set(k, v);
        });
        return next;
      },
      { replace: true },
    );
  }, [setSp]);
  return { params: sp, get, set, clear };
}
