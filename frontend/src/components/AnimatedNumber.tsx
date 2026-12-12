import { useCountUp } from "@/hooks/useCountUp";

export function AnimatedNumber({ value, format, className }: { value: number | null | undefined; format: (n: number) => string; className?: string }) {
  const v = useCountUp(value);
  return <span className={className}>{v === null ? "—" : format(v)}</span>;
}
