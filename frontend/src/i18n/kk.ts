import type { DeepPartial } from "./types";
import type { Messages } from "./ru";

/** Kazakh stub — missing keys fall back to Russian. */
export const kk: DeepPartial<Messages> = {
  common: { loading: "Жүктелуде…", retry: "Қайталау", search: "Іздеу" },
  kind: { historical: "факт", forecast: "болжам", scenario: "сценарий" },
  risk: { low: "Төмен", medium: "Орташа", high: "Жоғары" },
  nav: {
    sectionMain: "Талдау", sectionAction: "Әрекеттер", sectionQuality: "Бақылау",
    overview: "Шолу", outlets: "Сауда нүктелері", products: "Тауарлар", forecast: "Болжам зертханасы",
    recommendations: "Ұсыныстар орталығы", simulator: "What-if симулятор", risk: "Тәуекелдерді басқару",
    model: "Модель", supervisors: "Супервайзерлер", language: "Тіл",
  },
  topbar: { searchPlaceholder: "Нүктені ID бойынша табу…" },
};
