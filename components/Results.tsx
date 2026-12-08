"use client";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Inputs, Results as R } from "@/lib/types";

const jt = (v: number) => (isFinite(v) ? (v / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) : "-");
const n0 = (v: number) => (isFinite(v) ? Math.round(v).toLocaleString("id-ID") : "-");
const names = { pess: "Pesimis", mod: "Moderat", opt: "Optimis" } as const;
const cls = (v: number) => (v < 0 ? "neg" : "");

export default function Results({ inp, r }: { inp: Inputs; r: R }) {
  const S = ["pess", "mod", "opt"] as const;
  const months = Array.from({ length: 12 }, (_, i) => ({ bulan: i + 1, ...Object.fromEntries(S.map((s) => [names[s], +(r.scen[s].trxDay * inp.ramp[i]).toFixed(1)])) }));
  const bar = S.map((s) => ({ skenario: names[s], "Transaksi/hari": +r.scen[s].trxDay.toFixed(1), "Titik impas": +r.scen[s].bepTrxDay.toFixed(1) }));
  const vcls = r.verdict.level === "BELUM LAYAK" ? "BELUM" : r.verdict.level;
  return (
    <>
      <div className={`verdict ${vcls}`}><div style={{ fontSize: 13, opacity: 0.9 }}>Vonis aturan sederhana</div><div style={{ fontSize: 26, fontWeight: 700 }}>{r.verdict.level}</div><div>{r.verdict.text}</div>
        <div style={{ fontSize: 13, marginTop: 6, opacity: 0.9 }}>Berdasarkan perbandingan transaksi proyeksi dengan titik impas. Bukan jaminan; kualitas hasil mengikuti kualitas masukan.</div></div>
      {r.warnings.map((w, i) => <div className="warn" key={i}>{w}</div>)}

      <div className="grid" style={{ marginTop: 12 }}>
        <div className="stat"><span className="mute">Titik impas (moderat)</span><b>{n0(r.bepModTrxDay)} trx/hari</b><span className="mute">omzet impas Rp{jt(r.bepOmzetMonth)} jt/bln</span></div>
        <div className="stat"><span className="mute">Proyeksi matang</span><b>{n0(r.scen.pess.trxDay)}–{n0(r.scen.opt.trxDay)} trx/hari</b><span className="mute">moderat {n0(r.scen.mod.trxDay)}</span></div>
        <div className="stat"><span className="mute">Apotek pesaing</span><b>{r.counts.apotek1} / {r.counts.apotek2}</b><span className="mute">dalam 1 km / {inp.radiusKm} km · faskes {r.counts.faskes2}</span></div>
      </div>

      <h3>Tiga skenario (setelah outlet matang)</h3>
      <div className="scroll"><table><thead><tr><th></th>{S.map((s) => <th key={s}>{names[s]}</th>)}</tr></thead><tbody>
        <tr><td>Transaksi per hari</td>{S.map((s) => <td key={s}>{n0(r.scen[s].trxDay)}</td>)}</tr>
        <tr><td>Rata-rata belanja (ATV), Rp</td>{S.map((s) => <td key={s}>{n0(r.scen[s].atv)}</td>)}</tr>
        <tr><td>Omzet per bulan, Rp jt</td>{S.map((s) => <td key={s}>{jt(r.scen[s].omzetMonth)}</td>)}</tr>
        <tr><td>Laba operasional per bulan, Rp jt</td>{S.map((s) => <td key={s} className={cls(r.scen[s].profitMonth)}><b>{jt(r.scen[s].profitMonth)}</b></td>)}</tr>
        <tr><td>Titik impas, trx/hari</td>{S.map((s) => <td key={s}>{n0(r.scen[s].bepTrxDay)}</td>)}</tr>
        <tr><td>Laba tahun pertama (ramp-up), Rp jt</td>{S.map((s) => <td key={s} className={cls(r.scen[s].year1Profit)}>{jt(r.scen[s].year1Profit)}</td>)}</tr>
        <tr><td>Fee untuk franchisor per bulan, Rp jt</td>{S.map((s) => <td key={s}>{jt(r.feeIncomeMonth[s])}</td>)}</tr>
        <tr><td>Faktor daya beli efektif</td>{S.map((s) => <td key={s}>{r.scen[s].fSes.toFixed(2)}</td>)}</tr>
      </tbody></table></div>
      <p className="mute">Laba sebelum biaya yang belum dimasukkan (hanya biaya tetap yang Anda isi) dan sebelum modal persediaan/renovasi.</p>

      <div className="grid"><div style={{ height: 260 }}><ResponsiveContainer><BarChart data={bar}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="skenario" /><YAxis /><Tooltip /><Legend /><Bar dataKey="Transaksi/hari" fill="#0e7c86" /><Bar dataKey="Titik impas" fill="#c8553d" /></BarChart></ResponsiveContainer></div>
        <div style={{ height: 260 }}><ResponsiveContainer><LineChart data={months}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="bulan" /><YAxis /><Tooltip /><Legend />{S.map((s, i) => <Line key={s} type="monotone" dataKey={names[s]} stroke={["#c8553d", "#0e7c86", "#2f8f5b"][i]} dot />)}<ReferenceLine y={r.bepModTrxDay} stroke="#999" strokeDasharray="4 4" label="impas" /></LineChart></ResponsiveContainer></div></div>

      <h3>Faktor persaingan K per outlet pembanding <span className="tag google">HUFF</span></h3>
      <div className="scroll"><table><thead><tr><th>Pembanding</th><th>K (median)</th><th>rentang</th><th>trx acuan × K</th></tr></thead><tbody>
        {r.K.map((k) => <tr key={k.id}><td>{k.name}</td><td>{k.k.toFixed(2)}</td><td>{k.kMin.toFixed(2)}–{k.kMax.toFixed(2)}</td><td>{n0(k.base)}</td></tr>)}</tbody></table></div>
      <p className="mute">K &lt; 1 berarti lokasi baru lebih padat pesaing daripada outlet pembanding. Daftar apotek dari OpenStreetMap biasanya kurang lengkap dibanding Google; hasil K mengikuti kelengkapan data.</p>

      <h3>Titik impas jika bangunan dihitung sebagai biaya kesempatan</h3>
      <div className="scroll"><table><thead><tr><th>Sewa setara, Rp jt/bln</th><th>Titik impas, trx/hari</th></tr></thead><tbody>{r.rentTable.map((x) => <tr key={x.rent}><td>{jt(x.rent)}</td><td>{n0(x.bepTrxDay)}</td></tr>)}</tbody></table></div>

      <h3>Sensitivitas margin kotor × elastisitas daya beli (skenario moderat)</h3>
      <div className="scroll"><table><thead><tr><th>Margin kotor</th><th>Elastisitas</th><th>Titik impas, trx/hari</th><th>Laba/bln, Rp jt</th></tr></thead><tbody>
        {r.sensitivity.map((x, i) => <tr key={i}><td>{(x.gm * 100).toFixed(1)}%</td><td>{x.elast}</td><td>{n0(x.bepTrxDay)}</td><td className={cls(x.profitMonth)}>{jt(x.profitMonth)}</td></tr>)}</tbody></table></div>

      <h3>Sekitar lokasi</h3>
      <div className="grid"><div><b>Apotek terdekat</b><ul>{r.counts.nearest.map((p, i) => <li key={i}>{p.name} · {p.km.toFixed(2)} km</li>)}</ul></div>
        <div><b>Fasilitas kesehatan terdekat</b><ul>{r.counts.nearestFaskes.length ? r.counts.nearestFaskes.map((p, i) => <li key={i}>{p.name} · {p.km.toFixed(2)} km</li>) : <li>belum ada data</li>}</ul></div></div>
      {r.captureNeeded && <p className="mute">Persentase pelintas (lajur terdekat, jam buka, LHR {n0(inp.lhr!)}) yang harus mampir: {r.captureNeeded.map((c) => `${names[c.scen as "pess"]} ${c.pct.toFixed(2)}%`).join(" · ")}. Ini uji kewajaran, tidak masuk ke hitungan proyeksi.</p>}
    </>
  );
}
