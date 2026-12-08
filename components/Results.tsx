"use client";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Inputs, Results as R } from "@/lib/types";

export const jt = (v: number) => (isFinite(v) ? (v / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) : "-");
export const n0 = (v: number) => (isFinite(v) ? Math.round(v).toLocaleString("id-ID") : "-");
const names = { pess: "Pesimis", mod: "Moderat", opt: "Optimis" } as const;
const desc = { pess: "Persaingan menekan, merek belum dikenal", mod: "Kondisi tengah", opt: "Volume mendekati outlet terbaik" } as const;
const cls = (v: number) => (v < 0 ? "neg" : "");
export type Quality = { ok: boolean; text: string }[];

export default function Results({ inp, r, quality }: { inp: Inputs; r: R; quality: Quality }) {
  const S = ["pess", "mod", "opt"] as const;
  const months = Array.from({ length: 12 }, (_, i) => ({ bulan: i + 1, ...Object.fromEntries(S.map((s) => [names[s], +(r.scen[s].trxDay * inp.ramp[i]).toFixed(1)])) }));
  const bar = S.map((s) => ({ skenario: names[s], "Transaksi/hari": +r.scen[s].trxDay.toFixed(1), "Titik impas": +r.scen[s].bepTrxDay.toFixed(1) }));
  const vcls = r.verdict.level === "BELUM LAYAK" ? "BELUM" : r.verdict.level;
  const sc = r.scen;
  return (
    <>
      <div className={`verdict ${vcls}`}><div style={{ fontSize: 13, opacity: 0.9 }}>Kesimpulan otomatis</div><div style={{ fontSize: 28, fontWeight: 800 }}>{r.verdict.level}</div><div>{r.verdict.text}</div></div>
      <div className="plain">Agar balik modal operasional, outlet ini butuh sekitar <b>{n0(r.bepModTrxDay)} transaksi per hari</b> (omzet ± Rp{jt(r.bepOmzetMonth)} jt per bulan). Proyeksi saat sudah matang: <b>{n0(sc.pess.trxDay)}–{n0(sc.opt.trxDay)} transaksi per hari</b>, skenario tengah {n0(sc.mod.trxDay)}. Di radius {inp.radiusKm} km ada <b>{r.counts.apotek2} apotek lain</b> ({r.counts.apotek1} di antaranya dalam 1 km) dan {r.counts.faskes2} fasilitas kesehatan.</div>
      {r.warnings.map((w, i) => <div className="warn" key={i}>{w}</div>)}

      <h3>Tiga skenario setelah outlet matang</h3>
      <div className="scen">{S.map((s) => { const pct = Math.min(100, (sc[s].trxDay / (sc[s].bepTrxDay * 1.6)) * 100), above = sc[s].trxDay >= sc[s].bepTrxDay;
        return (<div className="scard" key={s}><b>{names[s]}</b><div className="mute">{desc[s]}</div>
          <div className="big" style={{ marginTop: 6 }}>{n0(sc[s].trxDay)} <span style={{ fontSize: 14, fontWeight: 500 }}>trx/hari</span></div>
          <div className="bar" title="Transaksi dibanding titik impas"><i className={above ? "" : "low"} style={{ width: `${pct}%` }} /></div>
          <div className="mute">{above ? "Di atas" : "Di bawah"} titik impas ({n0(sc[s].bepTrxDay)} trx/hari)</div>
          <div style={{ marginTop: 8 }}>Laba operasional: <b className={cls(sc[s].profitMonth)}>Rp{jt(sc[s].profitMonth)} jt/bln</b></div>
          <div className="mute">Omzet Rp{jt(sc[s].omzetMonth)} jt · belanja rata-rata Rp{n0(sc[s].atv)}</div>
          <div className="mute">Tahun pertama: <span className={cls(sc[s].year1Profit)}>Rp{jt(sc[s].year1Profit)} jt</span> · fee franchisor Rp{jt(r.feeIncomeMonth[s])} jt/bln</div></div>); })}</div>
      <p className="mute">Laba dihitung hanya dengan biaya yang Anda isi dan belum termasuk modal persediaan atau renovasi.</p>

      <h3>Seberapa lengkap datanya?</h3>
      <ul className="check">{quality.map((q, i) => <li key={i}>{q.ok ? "✅" : "⚠️"} {q.text}</li>)}</ul>

      <div className="grid"><div style={{ height: 260 }}><ResponsiveContainer><BarChart data={bar}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="skenario" /><YAxis /><Tooltip /><Legend /><Bar dataKey="Transaksi/hari" fill="#0e7c86" /><Bar dataKey="Titik impas" fill="#c8553d" /></BarChart></ResponsiveContainer></div>
        <div style={{ height: 260 }}><ResponsiveContainer><LineChart data={months}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="bulan" label={{ value: "bulan sejak buka", position: "insideBottom", offset: -2, fontSize: 11 }} /><YAxis /><Tooltip /><Legend />{S.map((s, i) => <Line key={s} type="monotone" dataKey={names[s]} stroke={["#c8553d", "#0e7c86", "#2f8f5b"][i]} dot />)}<ReferenceLine y={r.bepModTrxDay} stroke="#999" strokeDasharray="4 4" label="impas" /></LineChart></ResponsiveContainer></div></div>

      <details><summary>Faktor persaingan per outlet acuan (model Huff)</summary>
        <div className="scroll"><table><thead><tr><th>Outlet acuan</th><th>K</th><th>rentang</th><th>trx acuan × K</th></tr></thead><tbody>{r.K.map((k) => <tr key={k.id}><td>{k.name}</td><td>{k.k.toFixed(2)}</td><td>{k.kMin.toFixed(2)}–{k.kMax.toFixed(2)}</td><td>{n0(k.base)}</td></tr>)}</tbody></table></div>
        <p className="mute">K di bawah 1 berarti lokasi baru lebih padat pesaing daripada outlet acuan. Data dari OpenStreetMap biasanya kurang lengkap, sehingga K bisa terlalu longgar.</p></details>
      <details><summary>Jika bangunan dihitung sebagai biaya kesempatan</summary>
        <div className="scroll"><table><thead><tr><th>Sewa setara (Rp jt/bln)</th><th>Titik impas (trx/hari)</th></tr></thead><tbody>{r.rentTable.map((x) => <tr key={x.rent}><td>{jt(x.rent)}</td><td>{n0(x.bepTrxDay)}</td></tr>)}</tbody></table></div></details>
      <details><summary>Sensitivitas margin kotor × elastisitas daya beli (skenario tengah)</summary>
        <div className="scroll"><table><thead><tr><th>Margin kotor</th><th>Elastisitas</th><th>Titik impas</th><th>Laba/bln (Rp jt)</th></tr></thead><tbody>{r.sensitivity.map((x, i) => <tr key={i}><td>{(x.gm * 100).toFixed(1)}%</td><td>{x.elast}</td><td>{n0(x.bepTrxDay)}</td><td className={cls(x.profitMonth)}>{jt(x.profitMonth)}</td></tr>)}</tbody></table></div></details>
      <details><summary>Apotek dan fasilitas kesehatan terdekat</summary>
        <div className="grid"><div><b>Apotek</b><ul>{r.counts.nearest.map((p, i) => <li key={i}>{p.name} · {p.km.toFixed(2)} km</li>)}</ul></div>
          <div><b>Fasilitas kesehatan</b><ul>{r.counts.nearestFaskes.length ? r.counts.nearestFaskes.map((p, i) => <li key={i}>{p.name} · {p.km.toFixed(2)} km</li>) : <li>belum ada data</li>}</ul></div></div></details>
      {r.captureNeeded && <p className="mute">Uji kewajaran trafik (LHR {n0(inp.lhr!)}): persentase pelintas di lajur terdekat yang harus mampir: {r.captureNeeded.map((c) => `${names[c.scen as "pess"]} ${c.pct.toFixed(2)}%`).join(" · ")}. Tidak masuk hitungan proyeksi.</p>}
    </>
  );
}
