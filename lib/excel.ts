import * as XLSX from "xlsx";

export interface RealisasiSummary { file: string; days: number; trx: number; omzet: number; label: string }
export interface MarginSummary { file: string; sales: number; hpp: number; margin: number; gm: number; items: number }

const num = (v: unknown): number | null => (typeof v === "number" && isFinite(v) ? v : null);

/** Laporan REALISASI: baris dari 6, kolom B=tanggal, C=shift (pagi/siang), F=jumlah transaksi, H=omzet. */
export function parseRealisasi(buf: ArrayBuffer, file: string): RealisasiSummary {
  const wb = XLSX.read(buf, { type: "array" });
  // Ada beberapa sheet bernama mirip (mis. "REALISASI IFL"). Utamakan nama persis "REALISASI", lalu coba yang lain.
  const cands = wb.SheetNames.filter((n) => n.toUpperCase().includes("REALISASI")).sort((a, b) => Number(b.trim().toUpperCase() === "REALISASI") - Number(a.trim().toUpperCase() === "REALISASI"));
  if (!cands.length) throw new Error(`${file}: tidak ada sheet "REALISASI" (sheet yang ada: ${wb.SheetNames.join(", ")}). Pastikan ini laporan REALISASI, bukan Cashflow atau laporan lain.`);
  for (const name of cands) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null });
    const dates = new Set<string>(); let trx = 0, omzet = 0, last = "";
    for (let i = 5; i < rows.length; i++) {
      const r = rows[i]; if (!r) continue;
      if (r[1] !== null && r[1] !== undefined && r[1] !== "") last = String(r[1]);   // sel tanggal digabung: isi ke bawah
      const shift = String(r[2] ?? "").trim().toLowerCase();
      const t = num(r[5]), o = num(r[7]);
      if ((shift === "pagi" || shift === "siang") && t !== null && o !== null && t > 0) { trx += t; omzet += o; dates.add(last); }
    }
    if (dates.size) {
      const head = rows.slice(0, 4).flat().filter(Boolean).join(" ");
      const m = head.match(/PERIODE\s+([A-Z]+\s+\d{4})/i);
      return { file, days: dates.size, trx, omzet, label: m ? m[1] : file };
    }
  }
  throw new Error(`${file}: sheet ${cands.join(", ")} tidak berisi baris shift pagi/siang dengan transaksi.`);
}

/** Laporan mutasi persediaan dengan kolom PENJUALAN, HPP, MARGIN (nilai rupiah). */
export function parseMargin(buf: ArrayBuffer, file: string): MarginSummary {
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null });
  let hdr = -1, cS = -1, cH = -1, cM = -1;
  for (let i = 0; i < Math.min(15, rows.length) && hdr < 0; i++) {
    const r = rows[i] || [];
    const f = (t: string) => r.findIndex((c) => String(c ?? "").trim().toUpperCase() === t);
    const s = f("PENJUALAN"), h = f("HPP"), m = f("MARGIN");
    if (s >= 0 && h >= 0 && m >= 0) { hdr = i; cS = s; cH = h; cM = m; }
  }
  if (hdr < 0) throw new Error(`${file}: kolom PENJUALAN, HPP, dan MARGIN tidak ditemukan.`);
  let sales = 0, hpp = 0, margin = 0, items = 0;
  for (let i = hdr + 1; i < rows.length; i++) {
    const r = rows[i]; if (!r || !r[0] || /total/i.test(String(r[0]))) continue;
    const s = num(r[cS]), h = num(r[cH]), m = num(r[cM]);
    if (s !== null && h !== null && m !== null) { sales += s; hpp += h; margin += m; items++; }
  }
  if (sales <= 0) throw new Error(`${file}: total penjualan nol.`);
  return { file, sales, hpp, margin, gm: margin / sales, items };
}
