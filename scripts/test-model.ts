import { readFileSync } from "fs";
import { compute } from "../lib/model";
import { DEFAULTS } from "../lib/defaults";
const ph = JSON.parse(readFileSync("public/data/google_apotek_2026-12-01.json", "utf8"));
const he = JSON.parse(readFileSync("public/data/google_faskes_2026-12-01.json", "utf8"));
const places = [
  ...ph.map((p: any) => ({ name: p.name, lat: p.lat, lon: p.lon, weight: 1 + Math.log10(1 + (p.n ?? 0)), kind: "apotek", on: true })),
  ...he.map((p: any) => ({ name: p.name, lat: p.lat, lon: p.lon, weight: 1, kind: "faskes", on: true })),
];
const r = compute({ ...DEFAULTS, places: places as any });
console.log("K", r.K.map((k) => `${k.name}: ${k.k.toFixed(3)} (${k.kMin.toFixed(2)}-${k.kMax.toFixed(2)}) base ${k.base.toFixed(2)}`));
console.log("trx/hari pess/mod/opt", r.scen.pess.trxDay.toFixed(2), r.scen.mod.trxDay.toFixed(2), r.scen.opt.trxDay.toFixed(2), "(notebook: 66.45 / 118.40 / 179.82)");
console.log("laba/bln", r.scen.pess.profitMonth / 1e6, r.scen.mod.profitMonth / 1e6, r.scen.opt.profitMonth / 1e6, "(notebook: -6.42 / 1.77 / 13.42)");
console.log("BEP mod trx/hari", r.bepModTrxDay.toFixed(1), "omzet", (r.bepOmzetMonth / 1e6).toFixed(1), "(notebook: 106 / 135)");
console.log("y1", r.scen.pess.year1Profit / 1e6, r.scen.mod.year1Profit / 1e6, r.scen.opt.year1Profit / 1e6, "(notebook -109 / -43 / +51)");
console.log("rent", r.rentTable.map((x) => `${x.rent / 1e6}jt:${x.bepTrxDay.toFixed(0)}`).join(" "), "(notebook 106/127/142/163)");
console.log("counts", r.counts.apotek1, r.counts.apotek2, r.counts.faskes2, r.verdict.level);
