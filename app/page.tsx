"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULTS } from "@/lib/defaults";
import { compute } from "@/lib/model";
import { hav, parseLatLon } from "@/lib/geo";
import { parseMargin, parseRealisasi, type RealisasiSummary } from "@/lib/excel";
import type { Inputs, Place } from "@/lib/types";
import Results from "@/components/Results";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div className="map" /> });
const KEY = "uji-lokasi-v1";

function Num({ label, value, onChange, step = "any", suffix, tag }: { label: string; value: number; onChange: (v: number) => void; step?: string; suffix?: string; tag?: "data" | "asumsi" }) {
  return (<div><label>{label} {tag && <span className={`tag ${tag}`}>{tag.toUpperCase()}</span>}{suffix ? ` (${suffix})` : ""}</label>
    <input type="number" step={step} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.value === "" ? NaN : parseFloat(e.target.value))} /></div>);
}
function Coord({ label, lat, lon, onChange }: { label: string; lat: number; lon: number; onChange: (la: number, lo: number) => void }) {
  const [t, setT] = useState(`${lat}, ${lon}`); const [bad, setBad] = useState(false);
  useEffect(() => setT(`${lat}, ${lon}`), [lat, lon]);
  return (<div><label>{label} (tempel "lat, lon" dari Google Maps)</label>
    <input value={t} onChange={(e) => { setT(e.target.value); const p = parseLatLon(e.target.value); setBad(!p); if (p) onChange(p[0], p[1]); }} />
    {bad && <span className="neg" style={{ fontSize: 12 }}>Format koordinat tidak dikenali</span>}</div>);
}

export default function Page() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [real, setReal] = useState<Record<string, RealisasiSummary[]>>({});
  const loaded = useRef(false);
  useEffect(() => { try { const s = localStorage.getItem(KEY); if (s) setInp({ ...DEFAULTS, ...JSON.parse(s) }); } catch {} loaded.current = true; }, []);
  useEffect(() => { if (!loaded.current) return; try { localStorage.setItem(KEY, JSON.stringify(inp)); } catch {} }, [inp]);
  const set = <K extends keyof Inputs>(k: K, v: Inputs[K]) => setInp((p) => ({ ...p, [k]: v }));
  const out = useMemo(() => { try { return { r: compute(inp), err: "" }; } catch (e: any) { return { r: null, err: String(e.message ?? e) }; } }, [inp]);

  async function fetchOSM() {
    setBusy(true); setMsg("Mengambil data OpenStreetMap...");
    try {
      const centers = [{ lat: inp.siteLat, lon: inp.siteLon }, ...inp.benchmarks.map((b) => ({ lat: b.lat, lon: b.lon }))];
      const r = await fetch("/api/sekitar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ centers, radiusKm: inp.radiusKm * 2 }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
      const places: Place[] = j.places.map((p: any) => ({ ...p, weight: 1, on: true }));
      set("places", places); setMsg(`${places.filter((p) => p.kind === "apotek").length} apotek dan ${places.filter((p) => p.kind === "faskes").length} fasilitas kesehatan dari OpenStreetMap. Periksa daftar; tambahkan yang belum tercatat.`);
    } catch (e: any) { setMsg("Gagal: " + e.message + ". Anda bisa memuat data Google atau mengisi manual."); } finally { setBusy(false); }
  }
  async function loadGoogle() {
    const [a, f] = await Promise.all([fetch("/data/google_apotek_2026-12-01.json").then((r) => r.json()), fetch("/data/google_faskes_2026-12-01.json").then((r) => r.json())]);
    const places: Place[] = [
      ...a.map((p: any) => ({ name: p.name, lat: p.lat, lon: p.lon, weight: +(1 + Math.log10(1 + (p.n ?? 0))).toFixed(2), kind: "apotek", on: true, addr: p.addr })),
      ...f.map((p: any) => ({ name: p.name, lat: p.lat, lon: p.lon, weight: 1, kind: "faskes", on: true, addr: p.addr })),
    ];
    set("places", places); setMsg("Dimuat: data Google Places 1 Des 2026 (area Sewon–Sleman). Bobot apotek = 1 + log10(1 + jumlah ulasan).");
  }
  async function onRealisasi(id: string, files: FileList | null) {
    if (!files?.length) return;
    try {
      const sums: RealisasiSummary[] = [];
      for (const f of Array.from(files)) sums.push(parseRealisasi(await f.arrayBuffer(), f.name));
      setReal((p) => ({ ...p, [id]: sums }));
      const days = sums.reduce((a, s) => a + s.days, 0), trx = sums.reduce((a, s) => a + s.trx, 0), om = sums.reduce((a, s) => a + s.omzet, 0);
      set("benchmarks", inp.benchmarks.map((b) => (b.id === id ? { ...b, trxPerDay: +(trx / days).toFixed(1), atv: Math.round(om / trx) } : b)));
      setMsg(`Realisasi dibaca: ${sums.map((s) => `${s.label} (${(s.trx / s.days).toFixed(1)} trx/hari)`).join(", ")}`);
    } catch (e: any) { setMsg("Gagal membaca Excel: " + e.message); }
  }
  async function onMargin(files: FileList | null) {
    if (!files?.length) return;
    try { const m = parseMargin(await files[0].arrayBuffer(), files[0].name); set("gm", +m.gm.toFixed(4)); setMsg(`Margin kotor dari ${files[0].name}: ${(m.gm * 100).toFixed(2)}% (penjualan Rp${(m.sales / 1e6).toFixed(1)} jt, ${m.items} item). Pastikan file ini outlet yang mewakili.`); }
    catch (e: any) { setMsg("Gagal membaca Excel margin: " + e.message); }
  }
  function saveJson() { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(inp, null, 2)], { type: "application/json" })); a.download = `uji-lokasi-${inp.siteName.replace(/\W+/g, "_").slice(0, 30)}.json`; a.click(); }
  async function loadJson(files: FileList | null) { if (!files?.length) return; try { setInp({ ...DEFAULTS, ...JSON.parse(await files[0].text()) }); setMsg("Skenario dimuat."); } catch { setMsg("Berkas JSON tidak valid."); } }
  async function logout() { await fetch("/api/logout", { method: "POST" }); window.location.href = "/login"; }

  const site: [number, number] = [inp.siteLat, inp.siteLon];
  const placesView = inp.places.map((p, i) => ({ p, i, d: hav(site, [p.lat, p.lon]) })).sort((a, b) => a.d - b.d).slice(0, 40);
  const updPlace = (i: number, patch: Partial<Place>) => set("places", inp.places.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const [np, setNp] = useState({ name: "", coord: "", kind: "apotek" as "apotek" | "faskes" });

  return (
    <main>
      <div className="top"><div><h1>Uji Lokasi Outlet Apotek Pratama</h1><div className="mute">Evaluasi calon lokasi franchise atau outlet baru. Semua hitungan berjalan di browser; data tidak disimpan di server.</div></div>
        <div className="row noprint"><button className="ghost" onClick={saveJson}>Simpan skenario</button>
          <label className="btn ghost" style={{ margin: 0 }}>Muat skenario<input type="file" accept=".json" hidden onChange={(e) => loadJson(e.target.files)} /></label>
          <button className="ghost" onClick={() => window.print()}>Cetak</button><button className="ghost" onClick={() => { setInp(DEFAULTS); setReal({}); }}>Reset</button><button className="ghost" onClick={logout}>Keluar</button></div></div>
      {msg && <div className="warn noprint">{msg}</div>}

      <section className="card"><h2>1. Calon lokasi</h2>
        <div className="grid"><div><label>Nama lokasi</label><input value={inp.siteName} onChange={(e) => set("siteName", e.target.value)} /></div>
          <Coord label="Koordinat calon" lat={inp.siteLat} lon={inp.siteLon} onChange={(a, b) => setInp((p) => ({ ...p, siteLat: a, siteLon: b }))} />
          <div><label>Radius area permintaan</label><select value={inp.radiusKm} onChange={(e) => set("radiusKm", +e.target.value)}>{[1, 1.5, 2, 3].map((r) => <option key={r} value={r}>{r} km</option>)}</select></div></div>
        <p className="mute">Radius memengaruhi faktor persaingan K. Hasil sensitif terhadap radius: coba beberapa nilai.</p>
        <MapView inp={inp} /></section>

      <section className="card"><h2>2. Outlet pembanding <span className="tag data">DATA</span></h2>
        <p className="mute">Outlet milik Anda yang sudah berjalan, dipakai sebagai acuan volume. Unggah laporan REALISASI (boleh beberapa bulan sekaligus) atau isi manual.</p>
        {inp.benchmarks.map((b, i) => (<div key={b.id} className="card" style={{ background: "var(--pale)" }}><div className="grid">
          <div><label>Nama</label><input value={b.name} onChange={(e) => set("benchmarks", inp.benchmarks.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} /></div>
          <Coord label="Koordinat" lat={b.lat} lon={b.lon} onChange={(a, o) => set("benchmarks", inp.benchmarks.map((x, k) => (k === i ? { ...x, lat: a, lon: o } : x)))} />
          <Num label="Transaksi per hari" value={b.trxPerDay} onChange={(v) => set("benchmarks", inp.benchmarks.map((x, k) => (k === i ? { ...x, trxPerDay: v } : x)))} />
          <Num label="Rata-rata belanja ATV" suffix="Rp" value={b.atv} onChange={(v) => set("benchmarks", inp.benchmarks.map((x, k) => (k === i ? { ...x, atv: v } : x)))} /></div>
          <div className="row noprint" style={{ marginTop: 8 }}><label className="btn ghost" style={{ margin: 0 }}>Unggah REALISASI (.xlsx)<input type="file" accept=".xlsx" multiple hidden onChange={(e) => onRealisasi(b.id, e.target.files)} /></label>
            {inp.benchmarks.length > 1 && <button className="danger" onClick={() => set("benchmarks", inp.benchmarks.filter((_, k) => k !== i))}>Hapus</button>}
            {real[b.id] && <span className="mute">{real[b.id].map((s) => `${s.label}: ${s.days} hari, ${s.trx} trx`).join(" · ")}</span>}</div></div>))}
        <button className="ghost noprint" onClick={() => set("benchmarks", [...inp.benchmarks, { id: "b" + Date.now(), name: "Outlet baru", lat: inp.siteLat, lon: inp.siteLon, trxPerDay: 100, atv: 47000 }])}>+ Tambah pembanding</button></section>

      <section className="card"><h2>3. Margin, biaya, dan skema franchise</h2><div className="grid">
        <Num label="Margin kotor (%)" tag="data" value={+(inp.gm * 100).toFixed(2)} onChange={(v) => set("gm", v / 100)} />
        <Num label="Fee franchisor (% omzet)" tag="data" value={+(inp.feePct * 100).toFixed(2)} onChange={(v) => set("feePct", v / 100)} />
        <Num label="Biaya tetap per bulan" suffix="Rp" tag="data" value={inp.fixedCost} onChange={(v) => set("fixedCost", v)} />
        <Num label="Sewa tunai per bulan" suffix="Rp, 0 jika bangunan milik mitra" value={inp.rentMonthly} onChange={(v) => set("rentMonthly", v)} /></div>
        <div className="row noprint" style={{ marginTop: 8 }}><label className="btn ghost" style={{ margin: 0 }}>Hitung margin dari Excel (mutasi persediaan: PENJUALAN/HPP/MARGIN)<input type="file" accept=".xlsx" hidden onChange={(e) => onMargin(e.target.files)} /></label></div>
        <p className="mute">Biaya tetap default Rp14,7 jt = rata-rata gaji + BPJS + listrik + internet outlet Anda (Sep–Okt 2026). Tambahkan biaya lain bila ada. Margin default 12,9% = Pandowo Okt 2026 (satu outlet, satu bulan).</p></section>

      <section className="card"><h2>4. Apotek dan fasilitas kesehatan sekitar</h2>
        <div className="row noprint"><button disabled={busy} onClick={fetchOSM}>Ambil dari OpenStreetMap</button><button className="ghost" onClick={loadGoogle}>Muat data Google 1 Des 2026 (Sewon–Sleman)</button><button className="ghost" onClick={() => set("places", [])}>Kosongkan</button></div>
        <p className="mute">OpenStreetMap gratis tetapi cakupan apotek di Indonesia belum lengkap; tambahkan manual yang Anda tahu. Bobot apotek 1 = sama; naikkan untuk apotek besar/ramai.</p>
        <div className="scroll"><table><thead><tr><th>Nama</th><th>Jenis</th><th>Jarak</th><th>Bobot</th><th>Pakai</th><th></th></tr></thead><tbody>
          {placesView.map(({ p, i, d }) => (<tr key={i}><td>{p.name}</td><td style={{ textAlign: "right" }}>{p.kind}</td><td>{d.toFixed(2)} km</td>
            <td style={{ width: 80 }}>{p.kind === "apotek" ? <input type="number" step="0.1" value={p.weight} onChange={(e) => updPlace(i, { weight: parseFloat(e.target.value) || 1 })} /> : "-"}</td>
            <td><input type="checkbox" checked={p.on} onChange={(e) => updPlace(i, { on: e.target.checked })} /></td>
            <td><button className="danger" onClick={() => set("places", inp.places.filter((_, k) => k !== i))}>×</button></td></tr>))}
          {!placesView.length && <tr><td colSpan={6} className="mute">Belum ada data.</td></tr>}</tbody></table></div>
        {inp.places.length > 40 && <p className="mute">Menampilkan 40 terdekat dari {inp.places.length}; semuanya tetap dihitung.</p>}
        <div className="row noprint" style={{ marginTop: 8 }}><input style={{ maxWidth: 220 }} placeholder="Nama" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
          <input style={{ maxWidth: 240 }} placeholder="lat, lon" value={np.coord} onChange={(e) => setNp({ ...np, coord: e.target.value })} />
          <select style={{ maxWidth: 120 }} value={np.kind} onChange={(e) => setNp({ ...np, kind: e.target.value as any })}><option value="apotek">apotek</option><option value="faskes">faskes</option></select>
          <button className="ghost" onClick={() => { const c = parseLatLon(np.coord); if (!c || !np.name) return setMsg("Isi nama dan koordinat yang valid."); set("places", [...inp.places, { name: np.name, lat: c[0], lon: c[1], weight: 1, kind: np.kind, on: true }]); setNp({ name: "", coord: "", kind: np.kind }); }}>Tambah</button></div></section>

      <section className="card"><h2>5. Asumsi dan daya beli</h2>
        <label><input type="checkbox" checked={inp.hasDoctor} onChange={(e) => set("hasDoctor", e.target.checked)} /> Ada atau direncanakan praktik dokter di lokasi <span className="tag asumsi">ASUMSI</span></label>
        <div className="grid" style={{ marginTop: 8 }}>
          {(["pess", "mod", "opt"] as const).map((s) => <Num key={"b" + s} label={`Pengali merek, ${s}`} tag="asumsi" step="0.01" value={inp.brand[s]} onChange={(v) => set("brand", { ...inp.brand, [s]: v })} />)}
          {(["pess", "mod", "opt"] as const).map((s) => <Num key={"d" + s} label={`Pengali dokter, ${s}`} tag="asumsi" step="0.01" value={inp.dokter[s]} onChange={(v) => set("dokter", { ...inp.dokter, [s]: v })} />)}</div>
        <h3>Daya beli wilayah (data kabupaten) <span className="tag data">DATA</span></h3>
        <div className="grid"><Num label="Pengeluaran per kapita lokasi" suffix="Rp/bln" value={inp.spendSite} onChange={(v) => set("spendSite", v)} /><Num label="Pengeluaran per kapita acuan" suffix="Rp/bln" value={inp.spendRef} onChange={(v) => set("spendRef", v)} />
          <Num label="UMK lokasi" suffix="Rp" value={inp.umkSite} onChange={(v) => set("umkSite", v)} /><Num label="UMK acuan" suffix="Rp" value={inp.umkRef} onChange={(v) => set("umkRef", v)} />
          <Num label="Rasio daya beli skenario optimis" tag="asumsi" step="0.01" value={inp.optimisSesRatio} onChange={(v) => set("optimisSesRatio", v)} /></div>
        <details><summary>Parameter lanjutan (dari model tim)</summary><div className="grid">
          <Num label="Elastisitas ATV" tag="asumsi" step="0.05" value={inp.elast} onChange={(v) => set("elast", v)} />
          <Num label="Koreksi dekat kota" tag="asumsi" step="0.01" value={inp.cityBoost} onChange={(v) => set("cityBoost", v)} />
          <Num label="Porsi pembeli lokal (0–1)" tag="asumsi" step="0.05" value={inp.localShare} onChange={(v) => set("localShare", v)} />
          <Num label="Bobot elastisitas pelintas" tag="asumsi" step="0.05" value={inp.commuterElast} onChange={(v) => set("commuterElast", v)} />
          <Num label="Pengaruh daya beli ke jumlah transaksi" tag="asumsi" step="0.05" value={inp.trxElast} onChange={(v) => set("trxElast", v)} />
          <Num label="LHR jalan (opsional)" suffix="kendaraan/hari" value={inp.lhr ?? NaN} onChange={(v) => set("lhr", Number.isFinite(v) ? v : null)} /></div>
          <p className="mute">Default memakai daya beli hanya untuk ATV (pengaruh ke jumlah transaksi 0) dan semua pembeli dianggap lokal, sama dengan notebook. Ubah bila Anda punya dasar data.</p></details></section>

      <section className="card"><h2>6. Hasil</h2>{out.r ? <Results inp={inp} r={out.r} /> : <div className="warn">{out.err}</div>}</section>
      <p className="mute">Rumus: volume = trx acuan × K (Huff) × merek × dokter; omzet = trx × ATV × 30; laba = omzet × (margin − fee) − biaya tetap − sewa. Parameter berlabel ASUMSI belum terbukti dengan data; ganti begitu ada data nyata (mis. ATV dan margin outlet baru 1–2 bulan pertama).</p>
    </main>
  );
}
