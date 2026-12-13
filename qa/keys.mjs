import { fileURLToPath } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";
const FE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../frontend");
const { build } = createRequire(path.join(FE, "package.json"))("esbuild");
const load = async (l) => { const r = await build({ entryPoints: [path.join(FE, `src/i18n/${l}.ts`)], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent" }); return (await import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64"))); };
const flat = (o, p = "", r = {}) => { for (const [k, v] of Object.entries(o)) typeof v === "object" ? flat(v, p + k + ".", r) : (r[p + k] = v); return r; };
const pick = (m) => flat(Object.values(m).find((v) => v && typeof v === "object" && v.nav) ?? m.default);
const [ru, en, kk] = await Promise.all(["ru", "en", "kk"].map(load)).then((a) => a.map(pick));
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const K = Object.keys(ru);
for (const [n, d] of [["en", en], ["kk", kk]]) {
  const miss = K.filter((k) => !(k in d)), extra = Object.keys(d).filter((k) => !(k in ru));
  const bad = K.filter((k) => k in d && ph(ru[k]) !== ph(d[k]));
  const same = K.filter((k) => d[k] === ru[k] && /[а-яё]/i.test(ru[k]));
  if (miss.length || extra.length || bad.length) process.exitCode = 1;
  console.log(n, "keys", Object.keys(d).length, "missing", miss.length, "extra", extra.length, "placeholder mismatch", bad, "identical-cyrillic", same.length, same.map((k) => k + "=" + ru[k]).join(" | "));
}
console.log("ru keys", K.length, "with placeholders", K.filter((k) => ph(ru[k])).length);
