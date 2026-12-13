import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/services/api";
import type { CommercialBlock } from "@/types/commercial";
import type { OutletQuery, RiskKind, SimulateRequest } from "@/types/api";

const LONG = 10 * 60_000; // artifacts are static between pipeline runs

export const qk = {
  health: ["health"] as const,
  meta: ["meta"] as const,
  overview: ["overview"] as const,
  outlets: (q: OutletQuery) => ["outlets", q] as const,
  outletFilters: ["outlets", "filters"] as const,
  outlet: (id: string) => ["outlet", id] as const,
  products: ["products"] as const,
  product: (id: string) => ["product", id] as const,
  forecast: (o: string, s: string) => ["forecast", o, s] as const,
  reps: ["reps"] as const,
  rep: (id: string) => ["rep", id] as const,
  risk: (kind: RiskKind, page: number, size: number) => ["risk", kind, page, size] as const,
  model: ["model"] as const,
  supervisors: ["supervisors"] as const,
  supervisor: (id: string) => ["supervisor", id] as const,
};

export const useHealth = () =>
  useQuery({ queryKey: qk.health, queryFn: ({ signal }) => api.health(signal), refetchInterval: 30_000, retry: 0, staleTime: 15_000 });
export const useMeta = () => useQuery({ queryKey: qk.meta, queryFn: ({ signal }) => api.meta(signal), staleTime: LONG });
export const useOverview = () => useQuery({ queryKey: qk.overview, queryFn: ({ signal }) => api.overview(signal), staleTime: LONG });

export const useOutlets = (q: OutletQuery) =>
  useQuery({ queryKey: qk.outlets(q), queryFn: ({ signal }) => api.outlets(q, signal), staleTime: LONG, placeholderData: keepPreviousData });
export const useOutletFilters = () =>
  useQuery({ queryKey: qk.outletFilters, queryFn: ({ signal }) => api.outletFilters(signal), staleTime: LONG });
export const useOutlet = (id: string | undefined) =>
  useQuery({ queryKey: qk.outlet(id ?? ""), queryFn: ({ signal }) => api.outlet(id!, signal), enabled: !!id, staleTime: LONG });

export const useProducts = () => useQuery({ queryKey: qk.products, queryFn: ({ signal }) => api.products(signal), staleTime: LONG });
export const useProduct = (id: string | undefined) =>
  useQuery({ queryKey: qk.product(id ?? ""), queryFn: ({ signal }) => api.product(id!, signal), enabled: !!id, staleTime: LONG });

export const useForecast = (outletId: string | undefined, skuId: string | undefined) =>
  useQuery({
    queryKey: qk.forecast(outletId ?? "", skuId ?? ""),
    queryFn: ({ signal }) => api.forecast(outletId!, skuId!, signal),
    enabled: !!outletId && !!skuId,
    staleTime: LONG,
    // No placeholder: a forecast of the previous outlet/SKU must never be shown for the new pair.
  });

export const useSimulate = () => useMutation({ mutationFn: (body: SimulateRequest) => api.simulate(body) });

export const useReps = () => useQuery({ queryKey: qk.reps, queryFn: ({ signal }) => api.reps(signal), staleTime: LONG });
export const useRep = (id: string | undefined) =>
  useQuery({ queryKey: qk.rep(id ?? ""), queryFn: ({ signal }) => api.rep(id!, signal), enabled: !!id, staleTime: LONG });

/**
 * Risk list. Previous data is kept only while paging inside the SAME category —
 * switching the category never shows the old category's rows (skeleton instead).
 */
export const useRisk = (kind: RiskKind, page: number, pageSize: number) =>
  useQuery({
    queryKey: qk.risk(kind, page, pageSize),
    queryFn: ({ signal }) => api.risk({ kind, page, page_size: pageSize }, signal),
    staleTime: LONG,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === kind ? prev : undefined),
  });

export const useModel = (enabled = true) => useQuery({ queryKey: qk.model, queryFn: ({ signal }) => api.model(signal), staleTime: LONG, enabled });
export const useSupervisors = () => useQuery({ queryKey: qk.supervisors, queryFn: ({ signal }) => api.supervisors(signal), staleTime: LONG });
export const useSupervisor = (id: string | undefined) =>
  useQuery({ queryKey: qk.supervisor(id ?? ""), queryFn: ({ signal }) => api.supervisor(id!, signal), enabled: !!id, staleTime: LONG });

/* ---------- Commercial blocks v1.5 ---------- */

/**
 * A commercial block is shown only if the endpoint exists AND available=true AND data != null.
 * HTTP 404 (backend without the module) is not an error for the UI — the block is simply hidden.
 */
const commercialQuery = <T,>(key: string, fn: (signal?: AbortSignal) => Promise<CommercialBlock<T>>) => ({
  queryKey: ["commercial", key],
  queryFn: async ({ signal }: { signal?: AbortSignal }) => {
    try {
      return await fn(signal);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  staleTime: LONG,
  retry: (n: number, e: unknown) => !(e instanceof ApiError && e.status < 500) && n < 1,
});
export const useReplay = () => useQuery(commercialQuery("replay", api.replay));
export const useDnsQuality = () => useQuery(commercialQuery("dns-quality", api.dnsQuality));
export const useIntervalsQuality = () => useQuery(commercialQuery("intervals-quality", api.intervalsQuality));
export const useSeason = () => useQuery(commercialQuery("season", api.season));
export const useFrontier = (enabled = true) => useQuery({ ...commercialQuery("frontier", api.frontier), enabled });
/** Usable block data or null (hidden). */
export const blockData = <T,>(b: CommercialBlock<T> | null | undefined): T | null => (b && b.available && b.data ? b.data : null);
/** /api/commercial index; null when the backend has no commercial module (HTTP 404). */
export const useCommercialIndex = () =>
  useQuery({
    queryKey: ["commercial", "index"],
    queryFn: async ({ signal }) => {
      try {
        return await api.commercial(signal);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    staleTime: LONG,
    retry: false,
  });
