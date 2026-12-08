import type { Inputs } from "./types";
// Nilai awal = analisis Jl. Parangtritis (Des 2026). Ganti lewat formulir.
export const DEFAULTS: Inputs = {
  scheme: "franchise", siteName: "Calon: Jl. Parangtritis (Gatak/Dadapan, Sewon)", siteLat: -7.871956, siteLon: 110.35143, radiusKm: 2,
  benchmarks: [
    { id: "pandowo", name: "Apotek Pratama Pandowo", lat: -7.709783, lon: 110.372594, trxPerDay: 114.5, atv: 47934 },
    { id: "cebongan", name: "Apotek Pratama Cebongan", lat: -7.730714, lon: 110.330221, trxPerDay: 173.9, atv: 46379 },
  ],
  gm: 0.129, feePct: 0.02, fixedCost: 14_700_000, rentMonthly: 0, imputedRents: [3_000_000, 5_000_000, 8_000_000],
  hasDoctor: true, brand: { pess: 0.8, mod: 0.9, opt: 1.0 }, dokter: { pess: 1.0, mod: 1.08, opt: 1.12 },
  ramp: [0.4, 0.4, 0.4, 0.6, 0.6, 0.6, 0.8, 0.8, 0.8, 0.9, 0.9, 0.9],
  spendSite: 1_956_180, spendRef: 2_871_906, umkSite: 2_509_001, umkRef: 2_624_387, optimisSesRatio: 1.0,
  elast: 0.5, cityBoost: 0, localShare: 1, commuterElast: 0.5, trxElast: 0,
  lhr: 74624, betas: [1.5, 2, 2.5], places: [],
};
