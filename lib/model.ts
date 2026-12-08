import { hav } from "./geo";
import type { Inputs, Place, Results, ScenarioResult, Scenario3 } from "./types";

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/** Huff: rata-rata share toko fokus di grid demand merata dalam radius R. Jarak minimum 0,2 km. */
export function huffShare(center: [number, number], comps: Place[], beta: number, R: number, step: number, weighted: boolean): number {
  const [la0, lo0] = center;
  const kl = 111.19, ko = 111.19 * Math.cos((la0 * Math.PI) / 180);
  const cs = comps.filter((p) => hav(center, [p.lat, p.lon]) >= 0.05).map((p) => ({ dx: (p.lon - lo0) * ko, dy: (p.lat - la0) * kl, A: weighted ? p.weight : 1 }));
  let sum = 0, n = 0;
  for (let x = -R; x <= R + 1e-9; x += step) for (let y = -R; y <= R + 1e-9; y += step) {
    if (x * x + y * y > R * R) continue;
    const uf = 1 / Math.max(Math.hypot(x, y), 0.2) ** beta;
    let uc = 0;
    for (const c of cs) uc += c.A / Math.max(Math.hypot(x - c.dx, y - c.dy), 0.2) ** beta;
    sum += uf / (uf + uc); n++;
  }
  return n ? sum / n : NaN;
}

/** Penyesuaian daya beli (dari kode tim): ATV dan jumlah transaksi. */
export function sesMultipliers(fRaw: number, p: Pick<Inputs, "elast" | "cityBoost" | "localShare" | "commuterElast" | "trxElast">) {
  const f = Math.min(1.3, Math.max(0.5, fRaw + p.cityBoost));
  const ls = Math.min(1, Math.max(0, p.localShare)), cs = 1 - ls;
  const atv = ls * f ** p.elast + cs * f ** (p.commuterElast * p.elast);
  const trx = ls * f ** (p.trxElast * p.elast) + cs;
  return { f, atv, trx };
}

export function compute(inp: Inputs): Results {
  const warnings: string[] = [];
  const site: [number, number] = [inp.siteLat, inp.siteLon];
  const apotek = inp.places.filter((p) => p.kind === "apotek" && p.on);
  const faskes = inp.places.filter((p) => p.kind === "faskes" && p.on);
  if (!apotek.length) warnings.push("Daftar apotek pesaing kosong: faktor persaingan K = 1 (tidak ada pengurangan). Ambil data sekitar dulu.");
  const R = inp.radiusKm, step = Math.max(0.05, R / 20);
  const weighted = apotek.some((p) => p.weight !== 1);
  const variants = weighted ? [false, true] : [false];

  // K per outlet pembanding = share lokasi baru / share outlet pembanding (median beta x varian)
  const siteShares: Record<string, number> = {};
  const K = inp.benchmarks.map((b) => {
    const ks: number[] = [];
    for (const beta of inp.betas) for (const w of variants) {
      const key = `${beta}-${w}`;
      if (siteShares[key] === undefined) siteShares[key] = huffShare(site, apotek, beta, R, step, w);
      const sb = huffShare([b.lat, b.lon], apotek, beta, R, step, w);
      ks.push(siteShares[key] / sb);
    }
    const k = apotek.length ? median(ks) : 1;
    return { id: b.id, name: b.name, k, kMin: apotek.length ? Math.min(...ks) : 1, kMax: apotek.length ? Math.max(...ks) : 1, base: b.trxPerDay * k };
  });
  if (!K.length) throw new Error("Minimal satu outlet pembanding.");
  const bases = K.map((x) => x.base), atvs = inp.benchmarks.map((b) => b.atv);
  const baseS: Scenario3<number> = { pess: Math.min(...bases), mod: mean(bases), opt: Math.max(...bases) };
  const atvS: Scenario3<number> = { pess: Math.min(...atvs), mod: mean(atvs), opt: Math.max(...atvs) };

  const rSpend = inp.spendRef > 0 ? inp.spendSite / inp.spendRef : 1, rUmk = inp.umkRef > 0 ? inp.umkSite / inp.umkRef : 1;
  const fRaw: Scenario3<number> = { pess: rSpend, mod: (rSpend + rUmk) / 2, opt: inp.optimisSesRatio };

  const net = inp.gm - inp.feePct;
  if (net <= 0) warnings.push("Margin kotor tidak lebih besar dari fee: titik impas tidak dapat dihitung.");
  const fixedTotal = inp.fixedCost + inp.rentMonthly;
  const row = (s: "pess" | "mod" | "opt"): ScenarioResult => {
    const m = sesMultipliers(fRaw[s], inp);
    const dok = inp.hasDoctor ? inp.dokter[s] : 1;
    const trx = baseS[s] * inp.brand[s] * dok * m.trx;
    const atv = atvS[s] * m.atv;
    const om = trx * atv * 30;
    const profit = om * net - fixedTotal;
    const y1 = inp.ramp.reduce((a, r) => a + om * r * net - fixedTotal, 0);
    return { trxDay: trx, atv, omzetMonth: om, profitMonth: profit, bepTrxDay: net > 0 ? fixedTotal / net / atv / 30 : NaN, year1Profit: y1, fSes: m.f };
  };
  const scen = { pess: row("pess"), mod: row("mod"), opt: row("opt") };
  const bepMod = scen.mod.bepTrxDay;
  const bepOmzet = net > 0 ? fixedTotal / net : NaN;

  // Sensitivitas GM x elastisitas (skenario moderat)
  const sensitivity: Results["sensitivity"] = [];
  for (const gm of [inp.gm, 0.15, 0.18, 0.22]) for (const el of [0.25, 0.5, 0.75]) {
    const m = sesMultipliers(fRaw.mod, { ...inp, elast: el });
    const trx = baseS.mod * inp.brand.mod * (inp.hasDoctor ? inp.dokter.mod : 1) * m.trx, atv = atvS.mod * m.atv;
    const n2 = gm - inp.feePct;
    sensitivity.push({ gm, elast: el, bepTrxDay: n2 > 0 ? fixedTotal / n2 / atv / 30 : NaN, profitMonth: trx * atv * 30 * n2 - fixedTotal });
  }
  const rentTable = [...new Set([inp.rentMonthly, ...inp.imputedRents])].sort((a, b) => a - b).map((r) => ({ rent: r, bepTrxDay: net > 0 ? (inp.fixedCost + r) / net / scen.mod.atv / 30 : NaN }));

  // jarak ke apotek dan faskes
  const dA = apotek.map((p) => ({ name: p.name, km: hav(site, [p.lat, p.lon]) })).filter((x) => x.km >= 0.05).sort((a, b) => a.km - b.km);
  const dF = faskes.map((p) => ({ name: p.name, km: hav(site, [p.lat, p.lon]) })).sort((a, b) => a.km - b.km);
  const counts = { apotek1: dA.filter((x) => x.km <= 1).length, apotek2: dA.filter((x) => x.km <= 2).length, faskes2: dF.filter((x) => x.km <= 2).length, nearest: dA.slice(0, 6), nearestFaskes: dF.slice(0, 4) };

  // butuh berapa persen pelintas (opsional, LHR dari pengguna)
  const captureNeeded = inp.lhr ? (["pess", "mod", "opt"] as const).map((s) => ({ scen: s, pct: (scen[s].trxDay / (inp.lhr! * 0.5 * 0.834)) * 100 })) : null;

  // vonis berbasis aturan sederhana
  const above = (["pess", "mod", "opt"] as const).filter((s) => scen[s].trxDay >= scen[s].bepTrxDay);
  let level: Results["verdict"]["level"], text: string;
  if (above.length === 3) { level = "LAYAK"; text = "Ketiga skenario berada di atas titik impas."; }
  else if (above.includes("mod") && scen.mod.trxDay >= 1.25 * scen.mod.bepTrxDay) { level = "BERSYARAT"; text = "Skenario moderat dan optimis di atas titik impas; pesimis di bawahnya. Syarat: volume harus mendekati skenario moderat."; }
  else if (above.includes("opt") || above.includes("mod")) { level = "TIPIS"; text = "Hanya skenario optimis yang di atas titik impas dengan selisih berarti; moderat hampir impas (selisih kurang dari 25%). Perlu strategi menaikkan volume dan margin."; }
  else { level = "BELUM LAYAK"; text = "Bahkan skenario optimis belum menutup biaya tetap pada parameter ini."; }

  const feeIncomeMonth = { pess: scen.pess.omzetMonth * inp.feePct, mod: scen.mod.omzetMonth * inp.feePct, opt: scen.opt.omzetMonth * inp.feePct };
  if (inp.benchmarks.length === 1) warnings.push("Hanya satu outlet pembanding: skenario pesimis/moderat/optimis hanya dibedakan oleh asumsi merek, dokter, dan daya beli.");
  if (inp.spendRef <= 0 || inp.umkRef <= 0) warnings.push("Data daya beli acuan belum diisi: faktor daya beli dianggap 1.");
  return { K, scen, dataRange: { low: baseS.pess, high: baseS.opt }, bepModTrxDay: bepMod, bepOmzetMonth: bepOmzet, feeIncomeMonth, verdict: { level, text }, sensitivity, rentTable, counts, captureNeeded, warnings };
}
