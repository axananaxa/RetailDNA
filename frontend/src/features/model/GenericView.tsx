import { fmtBool, fmtMoney, fmtNumber, fmtPct } from "@/utils/format";
import { humanizeKey } from "@/utils/data";
import { useI18n, translate, type TKey } from "@/i18n";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

/**
 * Renders an arbitrary JSON object (data_quality, selection_bias, backtests …) robustly:
 * short scalars → metric tiles, long strings → paragraphs, maps of flat objects → tables,
 * arrays of objects → tables, string arrays → bullet lists, anything else recursively.
 * Labels come from the `keys.*` dictionary with a humanized fallback.
 */
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const isScalar = (v: unknown) => v === null || typeof v !== "object";
const isFlatObj = (v: unknown): v is Obj => isObj(v) && Object.values(v).every(isScalar);
const SHARE_HINT = /(share|rate|pct|percent|frac|coverage|within|wape)/i;
const MONEY_HINT = /(amount|_kzt$|utility)/i;

export function useKeyLabel() {
  const { lang } = useI18n();
  return (k: string) => {
    const key = `keys.${k}` as TKey;
    const s = translate(lang, key);
    return s === key ? humanizeKey(k) : s;
  };
}

export function formatScalar(key: string, v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return fmtBool(v);
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "—";
    if (SHARE_HINT.test(key) && Math.abs(v) <= 1) return fmtPct(v, 1);
    if (MONEY_HINT.test(key)) return fmtMoney(v);
    return Number.isInteger(v) ? fmtNumber(v) : fmtNumber(v, Math.abs(v) < 10 ? 3 : 1);
  }
  return String(v);
}

function RowsTable({ rows, rowKeyLabel }: { rows: { key?: string; data: Obj }[]; rowKeyLabel?: string }) {
  const label = useKeyLabel();
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r.data)))).slice(0, 9);
  const hasKey = rows.some((r) => r.key !== undefined);
  return (
    <div className="max-h-[380px] overflow-auto rounded-lg border border-line">
      <Table>
        <THead className="sticky top-0 z-[1] bg-canvas">
          <tr>
            {hasKey && <TH>{rowKeyLabel ?? ""}</TH>}
            {cols.map((c) => (
              <TH key={c} className="whitespace-normal">
                {label(c)}
              </TH>
            ))}
          </tr>
        </THead>
        <TBody>
          {rows.slice(0, 60).map((r, i) => (
            <TR key={r.key ?? i}>
              {hasKey && <TD className="font-medium">{label(r.key ?? "")}</TD>}
              {cols.map((c) => (
                <TD key={c} className={typeof r.data[c] === "number" ? "text-right tabular-nums" : ""}>
                  {isScalar(r.data[c]) ? formatScalar(c, r.data[c]) : <span className="text-[11px] text-ink-muted">{JSON.stringify(r.data[c])}</span>}
                </TD>
              ))}
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

export function GenericView({ data, depth = 0 }: { data: unknown; depth?: number }) {
  const label = useKeyLabel();
  if (data === null || data === undefined) return <div className="text-[12.5px] text-ink-muted">—</div>;
  if (Array.isArray(data)) {
    if (data.every(isScalar))
      return (
        <ul className="space-y-1">
          {data.map((x, i) => (
            <li key={i} className="flex gap-2 text-[12.5px] text-ink-soft">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-faint" />
              {String(x)}
            </li>
          ))}
        </ul>
      );
    return <RowsTable rows={data.filter(isObj).map((d) => ({ data: d }))} />;
  }
  if (!isObj(data)) return <div className="text-[13px] text-ink">{String(data)}</div>;

  const entries = Object.entries(data);
  const longText = entries.filter(([, v]) => typeof v === "string" && v.length > 48);
  const scalars = entries.filter(([, v]) => isScalar(v) && !(typeof v === "string" && v.length > 48));
  const flat = entries.filter(([, v]) => isFlatObj(v) && Object.keys(v as Obj).length > 0);
  const rest = entries.filter(([, v]) => !isScalar(v) && !(isFlatObj(v) && Object.keys(v as Obj).length > 0));
  const emptyObjs = entries.filter(([, v]) => isObj(v) && Object.keys(v).length === 0);

  return (
    <div className="space-y-4">
      {longText.map(([k, v]) => (
        <div key={k} className="rounded-lg bg-canvas p-3 text-[12.5px] leading-5 text-ink-soft">
          <span className="font-medium text-ink">{label(k)}: </span>
          {String(v)}
        </div>
      ))}
      {scalars.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
          {scalars.map(([k, v]) => (
            <div key={k} className="rounded-lg border border-line px-3 py-2">
              <div className="line-clamp-2 text-[11.5px] leading-4 text-ink-muted" title={k}>
                {label(k)}
              </div>
              <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-ink">{formatScalar(k, v)}</div>
            </div>
          ))}
        </div>
      )}
      {flat.length >= 2 ? (
        <RowsTable rows={flat.map(([k, v]) => ({ key: k, data: v as Obj }))} />
      ) : (
        flat.map(([k, v]) => (
          <div key={k}>
            <div className="mb-1.5 text-[12px] font-medium text-ink-soft">{label(k)}</div>
            <GenericView data={v} depth={depth + 1} />
          </div>
        ))
      )}
      {rest
        .filter(([k]) => !emptyObjs.some(([e]) => e === k))
        .map(([k, v]) => (
          <div key={k}>
            <div className={depth === 0 ? "mb-2 text-[12.5px] font-semibold text-ink" : "mb-1.5 text-[12px] font-medium text-ink-soft"}>{label(k)}</div>
            {depth > 3 ? <pre className="overflow-x-auto rounded bg-canvas p-2 text-[11px]">{JSON.stringify(v, null, 2)}</pre> : <GenericView data={v} depth={depth + 1} />}
          </div>
        ))}
    </div>
  );
}
