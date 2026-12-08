export interface Place { name: string; lat: number; lon: number; weight: number; kind: "apotek" | "faskes"; on: boolean; addr?: string }
export interface Benchmark { id: string; name: string; lat: number; lon: number; trxPerDay: number; atv: number }
export interface Scenario3<T> { pess: T; mod: T; opt: T }
export interface Inputs {
  scheme: "franchise" | "sendiri"; siteName: string; siteLat: number; siteLon: number; radiusKm: number;
  benchmarks: Benchmark[];
  gm: number; feePct: number; fixedCost: number; rentMonthly: number; imputedRents: number[];
  hasDoctor: boolean; brand: Scenario3<number>; dokter: Scenario3<number>;
  ramp: number[];
  // daya beli
  spendSite: number; spendRef: number; umkSite: number; umkRef: number; optimisSesRatio: number;
  elast: number; cityBoost: number; localShare: number; commuterElast: number; trxElast: number;
  // opsional trafik
  lhr: number | null;
  betas: number[];
  places: Place[];
}
export interface ScenarioResult {
  trxDay: number; atv: number; omzetMonth: number; profitMonth: number; bepTrxDay: number; year1Profit: number; fSes: number;
}
export interface Results {
  K: { id: string; name: string; k: number; kMin: number; kMax: number; base: number }[];
  scen: Scenario3<ScenarioResult>;
  dataRange: { low: number; high: number };
  bepModTrxDay: number; bepOmzetMonth: number; feeIncomeMonth: Scenario3<number>;
  verdict: { level: "LAYAK" | "BERSYARAT" | "TIPIS" | "BELUM LAYAK"; text: string };
  sensitivity: { gm: number; elast: number; bepTrxDay: number; profitMonth: number }[];
  rentTable: { rent: number; bepTrxDay: number }[];
  counts: { apotek1: number; apotek2: number; faskes2: number; nearest: { name: string; km: number }[]; nearestFaskes: { name: string; km: number }[] };
  captureNeeded: { scen: string; pct: number }[] | null;
  warnings: string[];
}
