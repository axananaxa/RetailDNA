/**
 * Display labels for CLOSED enumerations that the API sends in Russian
 * (product groups, outlet types, locality types, DNA labels, potential-category labels).
 *
 * Exact-match only: an unknown value (e.g. a new type added by the backend) is shown as sent —
 * there is no word-by-word replacement. Free texts from the API (reasons, explanations, messages,
 * product names) are never translated on the client.
 */
import { translate, type TKey } from "./index";
import { formatLang } from "@/utils/format";

type Kind = "group" | "type" | "locality" | "dna" | "category";

const IDS: Record<Kind, Record<string, string>> = {
  group: {
    "Импульс": "impulse",
    "Шоколад плиточный": "chocolate",
    "Напитки и энергетики": "drinks",
    "Снеки": "snacks",
    "Корма для животных": "petfood",
  },
  type: {
    "магазин у дома": "convenience",
    "продуктовый": "grocery",
    "супермаркет": "supermarket",
    "сеть": "chain",
    "АЗС": "gas",
    "киоск": "kiosk",
    "кафе": "cafe",
  },
  locality: { "город": "city", "пригород": "suburb", "село": "village" },
  dna: { "выше типичного": "above", "как у похожих": "typical", "ниже типичного": "below" },
  category: {
    "Очень высокий": "veryHigh",
    "Высокий": "high",
    "Выше среднего": "aboveAvg",
    "Ниже среднего": "belowAvg",
    "Низкий": "low",
    "Минимальный": "minimal",
    "Ключевые клиенты (сети)": "ka",
  },
};

export function dataLabel(kind: Kind, value: string | null | undefined): string {
  if (!value) return value ?? "";
  const id = IDS[kind][value];
  return id ? translate(formatLang(), `data.${kind}.${id}` as TKey) : value;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export const dlGroup = (v: string | null | undefined) => dataLabel("group", v);
export const dlType = (v: string | null | undefined) => cap(dataLabel("type", v));
export const dlLocality = (v: string | null | undefined) => dataLabel("locality", v);
export const dlDna = (v: string | null | undefined) => dataLabel("dna", v);
export const dlCategory = (v: string | null | undefined) => dataLabel("category", v);

/**
 * Labels that the API sends together with a STABLE ID (model `name`, feature `feature`).
 * Models: RU shows the API label as sent; KK/EN use the dictionary entry for that ID.
 * Features: the dictionary is used in every language (incl. RU), because several ML labels say
 * "продажи" while the data are shipments (CLAUDE.md rule). Unknown IDs fall back to the API label.
 */
function byId(kind: "model" | "feature", id: string | null | undefined, apiLabel: string | null | undefined): string {
  const fallback = apiLabel || id || "";
  if (!id || (kind === "model" && formatLang() === "ru")) return fallback;
  const key = `data.${kind}.${id}` as TKey;
  const v = translate(formatLang(), key);
  return v === key ? fallback : v;
}
export const dlModel = (name: string | null | undefined, apiLabel: string | null | undefined) => byId("model", name, apiLabel);
export const dlFeature = (feature: string | null | undefined, apiLabel: string | null | undefined) => byId("feature", feature, apiLabel);

/** Forecast driver titles: a fixed set from ml/recommendations/explain.py, matched by exact text (no ID in the API). */
const DRIVER_IDS: Record<string, string> = {
  "Товар в точках этого типа": "type_sku",
  "Масштаб точки": "outlet_scale",
  "Интерес точки к группе товара": "group_affinity",
  "Похожие точки": "similar",
  "Прошлые новые постановки": "intro",
  "Длина истории точки": "history",
};
export function dlDriver(label: string | null | undefined): string {
  if (!label) return label ?? "";
  const id = DRIVER_IDS[label];
  return id && formatLang() !== "ru" ? translate(formatLang(), `data.driver.${id}` as TKey) : label;
}
