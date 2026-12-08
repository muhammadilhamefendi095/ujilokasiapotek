"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULTS } from "@/lib/defaults";
import { compute } from "@/lib/model";
import { hav, parseLatLon } from "@/lib/geo";
import { parseMargin, parseRealisasi, type RealisasiSummary } from "@/lib/excel";
import type { Inputs, Place } from "@/lib/types";
import Results, { jt, n0, type Quality } from "@/components/Results";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div className="map" /> });
const KEY = "uji-lokasi-v1";
type Tag = "data" | "asumsi";

function Help({ children }: { children: React.ReactNode }) {
  const [o, setO] = useState(false);
  return (<><button type="button" className="help" aria-label="Penjelasan" onClick={() => setO(!o)}>?</button>{o && <div className="helpbox">{children}</div>}</>);
}
function Field({ label, tag, help, hint, children }: { label: string; tag?: Tag; help?: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (<div><label>{label} {tag && <span className={`tag ${tag}`}>{tag === "data" ? "DATA" : "ASUMSI"}</span>}{help && <Help>{help}</Help>}</label>{children}{hint && <div className="mute">{hint}</div>}</div>);
}
function Num(p: { label: string; value: number; onChange: (v: number) => void; step?: string; tag?: Tag; help?: React.ReactNode; hint?: string; unit?: string }) {
  return (<Field label={p.label} tag={p.tag} help={p.help} hint={p.hint}><div className="row" style={{ flexWrap: "nowrap" }}>
    <input type="number" inputMode="decimal" step={p.step ?? "any"} value={Number.isFinite(p.value) ? p.value : ""} onChange={(e) => p.onChange(e.target.value === "" ? NaN : parseFloat(e.target.value))} />{p.unit && <span className="mute" style={{ whiteSpace: "nowrap" }}>{p.unit}</span>}</div></Field>);
}
function Rp(p: { label: string; value: number; onChange: (v: number) => void; tag?: Tag; help?: React.ReactNode; hint?: string }) {
  const f = (v: number) => (Number.isFinite(v) ? v.toLocaleString("id-ID") : "");
  return (<Field label={p.label} tag={p.tag} help={p.help} hint={p.hint ?? (Number.isFinite(p.value) && p.value >= 1e6 ? `= Rp${jt(p.value)} juta` : undefined)}>
    <div className="row" style={{ flexWrap: "nowrap" }}><span className="mute">Rp</span><input inputMode="numeric" value={f(p.value)} onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); p.onChange(d === "" ? 0 : parseInt(d, 10)); }} /></div></Field>);
}
function Coord({ label, lat, lon, onChange }: { label: string; lat: number; lon: number; onChange: (la: number, lo: number) => void }) {
  const [t, setT] = useState(`${lat}, ${lon}`); const [bad, setBad] = useState(false);
  useEffect(() => { setT(`${lat}, ${lon}`); setBad(false); }, [lat, lon]);
  return (<Field label={label} help={<>Di Google Maps: klik kanan titik lokasi, lalu klik angka koordinat paling atas (akan tersalin), dan tempel di sini. Contoh: <code>-7.8719, 110.3514</code></>}>
    <input value={t} placeholder="-7.8719, 110.3514" onChange={(e) => { setT(e.target.value); const p = parseLatLon(e.target.value); setBad(!p); if (p) onChange(p[0], p[1]); }} />
    {bad && <span className="neg" style={{ fontSize: 12 }}>Format belum dikenali. Tempel dua angka dipisah koma.</span>}</Field>);
}

const STEPS = [
  { id: "lokasi", t: "Lokasi calon", s: "Di mana outlet akan dibuka" },
  { id: "outlet", t: "Outlet acuan", s: "Outlet Anda yang sudah jalan" },
  { id: "biaya", t: "Biaya & skema", s: "Margin, fee, sewa" },
  { id: "sekitar", t: "Sekitar lokasi", s: "Apotek dan faskes terdekat" },
  { id: "asumsi", t: "Asumsi", s: "Dokter, daya beli (opsional)" },
  { id: "hasil", t: "Hasil", s: "Layak atau tidak" },
];

export default function Page() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS);
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [real, setReal] = useState<Record<string, RealisasiSummary[]>>({});
  const [upErr, setUpErr] = useState<Record<string, string>>({});
  const [marginFrom, setMarginFrom] = useState(""); const [intro, setIntro] = useState(true);
  const loaded = useRef(false);
  useEffect(() => { try { const s = localStorage.getItem(KEY); if (s) setInp({ ...DEFAULTS, ...JSON.parse(s) }); if (localStorage.getItem("uji-intro") === "1") setIntro(false); } catch {} loaded.current = true; }, []);
  useEffect(() => { if (!loaded.current) return; try { localStorage.setItem(KEY, JSON.stringify(inp)); } catch {} }, [inp]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [step]);
  const set = <K extends keyof Inputs>(k: K, v: Inputs[K]) => setInp((p) => ({ ...p, [k]: v }));
  const out = useMemo(() => { try { return { r: compute(inp), err: "" }; } catch (e: any) { return { r: null, err: String(e.message ?? e) }; } }, [inp]);

  async function fetchOSM() {
    setBusy(true); setMsg("Mengambil data dari OpenStreetMap, mohon tunggu hingga 30 detik...");
    try {
      const centers = [{ lat: inp.siteLat, lon: inp.siteLon }, ...inp.benchmarks.map((b) => ({ lat: b.lat, lon: b.lon }))];
      const r = await fetch("/api/sekitar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ centers, radiusKm: inp.radiusKm * 2 }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
      const places: Place[] = j.places.map((p: any) => ({ ...p, weight: 1, on: true }));
      set("places", places); setMsg(`Ditemukan ${places.filter((p) => p.kind === "apotek").length} apotek dan ${places.filter((p) => p.kind === "faskes").length} fasilitas kesehatan. Data OpenStreetMap sering belum lengkap: tambahkan apotek yang Anda tahu.`);
    } catch (e: any) { setMsg("Gagal mengambil data: " + e.message + ". Coba lagi sebentar lagi, atau muat data Google / isi manual."); } finally { setBusy(false); }
  }
  async function loadGoogle() {
    const [a, f] = await Promise.all([fetch("/data/google_apotek_2026-12-01.json").then((r) => r.json()), fetch("/data/google_faskes_2026-12-01.json").then((r) => r.json())]);
    set("places", [
      ...a.map((p: any) => ({ name: p.name, lat: p.lat, lon: p.lon, weight: +(1 + Math.log10(1 + (p.n ?? 0))).toFixed(2), kind: "apotek", on: true, addr: p.addr })),
      ...f.map((p: any) => ({ name: p.name, lat: p.lat, lon: p.lon, weight: 1, kind: "faskes", on: true, addr: p.addr }))] as Place[]);
    setMsg("Data Google 1 Des 2026 dimuat (khusus area Sewon–Sleman). Untuk lokasi lain, gunakan OpenStreetMap.");
  }
  async function onRealisasi(id: string, files: FileList | null) {
    if (!files?.length) return;
    setUpErr((e) => ({ ...e, [id]: "" }));
    try {
      const sums: RealisasiSummary[] = [];
      for (const f of Array.from(files)) sums.push(parseRealisasi(await f.arrayBuffer(), f.name));
      setReal((p) => ({ ...p, [id]: sums }));
      const days = sums.reduce((a, s) => a + s.days, 0), trx = sums.reduce((a, s) => a + s.trx, 0), om = sums.reduce((a, s) => a + s.omzet, 0);
      setInp((p) => ({ ...p, benchmarks: p.benchmarks.map((b) => (b.id === id ? { ...b, trxPerDay: +(trx / days).toFixed(1), atv: Math.round(om / trx) } : b)) }));
      setMsg(`Laporan dibaca: ${sums.map((s) => `${s.label} (${(s.trx / s.days).toFixed(1)} trx/hari)`).join(", ")}. Angka sudah diperbarui.`);
    } catch (e: any) { setUpErr((x) => ({ ...x, [id]: "Gagal membaca file: " + e.message })); setMsg("Gagal membaca Excel: " + e.message); }
  }
  async function onMargin(files: FileList | null) {
    if (!files?.length) return;
    try { const m = parseMargin(await files[0].arrayBuffer(), files[0].name); set("gm", +m.gm.toFixed(4)); setMarginFrom(files[0].name); setMsg(`Margin kotor ${(m.gm * 100).toFixed(2)}% dibaca dari ${files[0].name} (penjualan Rp${(m.sales / 1e6).toFixed(1)} jt, ${m.items} item).`); }
    catch (e: any) { setMsg("Gagal membaca Excel margin: " + e.message); }
  }
  function saveJson() { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(inp, null, 2)], { type: "application/json" })); a.download = `uji-lokasi-${inp.siteName.replace(/\W+/g, "_").slice(0, 30)}.json`; a.click(); }
  async function loadJson(files: FileList | null) { if (!files?.length) return; try { setInp({ ...DEFAULTS, ...JSON.parse(await files[0].text()) }); setMsg("Skenario dimuat."); } catch { setMsg("Berkas JSON tidak valid."); } }
  async function logout() { await fetch("/api/logout", { method: "POST" }); window.location.href = "/login"; }
  function pickScheme(s: "franchise" | "sendiri") { setInp((p) => ({ ...p, scheme: s, feePct: s === "franchise" ? 0.02 : 0, rentMonthly: s === "franchise" ? 0 : p.rentMonthly })); }

  const site: [number, number] = [inp.siteLat, inp.siteLon];
  const placesView = inp.places.map((p, i) => ({ p, i, d: hav(site, [p.lat, p.lon]) })).sort((a, b) => a.d - b.d).slice(0, 30);
  const updPlace = (i: number, patch: Partial<Place>) => set("places", inp.places.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const [np, setNp] = useState({ name: "", coord: "", kind: "apotek" as "apotek" | "faskes" });
  const r = out.r;
  const quality: Quality = [
    { ok: inp.benchmarks.every((b) => real[b.id]), text: inp.benchmarks.every((b) => real[b.id]) ? "Volume outlet acuan dibaca dari laporan Excel Anda." : "Volume outlet acuan masih angka bawaan (belum mengunggah laporan REALISASI sesi ini)." },
    { ok: !!marginFrom, text: marginFrom ? `Margin kotor dari ${marginFrom}.` : "Margin kotor masih angka bawaan (12,9% dari Pandowo Okt 2026, satu outlet satu bulan)." },
    { ok: inp.places.length > 0, text: inp.places.length ? `${inp.places.filter((p) => p.kind === "apotek").length} apotek dan ${inp.places.filter((p) => p.kind === "faskes").length} faskes di daftar sekitar.` : "Daftar apotek sekitar kosong: persaingan belum dihitung." },
    { ok: false, text: "Pengali merek, dokter, ramp-up, dan elastisitas daya beli adalah asumsi, belum terbukti oleh data." },
    { ok: false, text: "Biaya tetap hanya yang Anda isi; biaya lain (pajak, perawatan, dll.) belum tentu ada di dalamnya." },
  ];
  const status = (id: string): { c: string; t: string } => {
    if (id === "outlet") return inp.benchmarks.every((b) => real[b.id]) ? { c: "ok", t: "Excel" } : { c: "warn", t: "bawaan" };
    if (id === "biaya") return marginFrom ? { c: "ok", t: "Excel" } : { c: "warn", t: "bawaan" };
    if (id === "sekitar") return inp.places.length ? { c: "ok", t: `${inp.places.length} data` } : { c: "warn", t: "kosong" };
    if (id === "hasil") return r ? { c: "", t: r.verdict.level } : { c: "warn", t: "!" };
    return { c: "", t: "" };
  };
  const go = (d: number) => setStep((s) => Math.min(STEPS.length - 1, Math.max(0, s + d)));
  const vcls = r ? (r.verdict.level === "BELUM LAYAK" ? "BELUM" : r.verdict.level) : "";

  return (
    <main>
      <div className="top"><div><h1>Uji Lokasi Outlet Apotek Pratama</h1><div className="mute">Isi data langkah demi langkah. Hasil di bagian atas selalu ikut berubah.</div></div>
        <div className="row noprint"><button className="ghost" onClick={saveJson}>Simpan</button>
          <label className="btn ghost" style={{ margin: 0 }}>Muat<input type="file" accept=".json" hidden onChange={(e) => loadJson(e.target.files)} /></label>
          <button className="ghost" onClick={() => window.print()}>Cetak</button><button className="ghost" onClick={() => { setInp(DEFAULTS); setReal({}); setMarginFrom(""); setStep(0); }}>Reset</button><button className="ghost" onClick={logout}>Keluar</button></div></div>

      {intro && <div className="card noprint" style={{ background: "var(--pale)" }}><b>Cara pakai singkat</b>
        <ol style={{ margin: "6px 0 8px 18px", padding: 0 }}><li>Masukkan koordinat calon lokasi (langkah 1).</li><li>Unggah laporan Excel outlet Anda yang sudah berjalan (langkah 2 dan 3), atau pakai angka bawaan.</li><li>Ambil data apotek sekitar (langkah 4).</li><li>Lihat kesimpulan di langkah 6, atau di ringkasan yang menempel di atas.</li></ol>
        <button className="ghost" onClick={() => { setIntro(false); try { localStorage.setItem("uji-intro", "1"); } catch {} }}>Mengerti, sembunyikan</button></div>}

      {r && <div className="sticky noprint">{inp.places.some((p) => p.kind === "apotek" && p.on) ? <span className={`pill ${vcls}`}>{r.verdict.level}</span> : <span className="pill BELUM" title="Daftar apotek sekitar kosong, persaingan belum dihitung">DATA SEKITAR KOSONG</span>}
        <div><span className="k">Titik impas</span><span className="v">{n0(r.bepModTrxDay)} trx/hari</span></div>
        <div><span className="k">Proyeksi matang</span><span className="v">{n0(r.scen.pess.trxDay)}–{n0(r.scen.opt.trxDay)} trx/hari</span></div>
        <div><span className="k">Laba skenario tengah</span><span className={`v ${r.scen.mod.profitMonth < 0 ? "neg" : ""}`}>Rp{jt(r.scen.mod.profitMonth)} jt/bln</span></div></div>}
      {msg && <div className="warn noprint" role="status">{msg}</div>}

      <div className="layout">
        <nav className="steps noprint" aria-label="Langkah">{STEPS.map((s, i) => { const st = status(s.id); return (
          <button key={s.id} className={`step ${i === step ? "active" : ""}`} onClick={() => setStep(i)}><span className="n">{i + 1}</span><span><b>{s.t}</b><small>{s.s}</small></span>{st.t && <span className={`badge ${st.c}`}>{st.t}</span>}</button>); })}</nav>

        <div>
          {step === 0 && <section className="card"><h2>1. Calon lokasi</h2>
            <div className="grid"><Field label="Nama lokasi"><input value={inp.siteName} onChange={(e) => set("siteName", e.target.value)} /></Field>
              <Coord label="Koordinat calon lokasi" lat={inp.siteLat} lon={inp.siteLon} onChange={(a, b) => setInp((p) => ({ ...p, siteLat: a, siteLon: b }))} />
              <Field label="Radius area pelanggan" help="Jarak dari toko yang dianggap area pelanggan. Hasil sensitif terhadap pilihan ini: coba 1,5 / 2 / 3 km dan lihat perubahannya."><select value={inp.radiusKm} onChange={(e) => set("radiusKm", +e.target.value)}>{[1, 1.5, 2, 3].map((x) => <option key={x} value={x}>{x} km</option>)}</select></Field></div>
            <p className="mute">Titik merah = calon lokasi, biru = outlet acuan, oranye = apotek, hijau = fasilitas kesehatan. Lingkaran: 1 km dan 2 km.</p>
            <MapView inp={inp} /></section>}

          {step === 1 && <section className="card"><h2>2. Outlet acuan <span className="tag data">DATA</span></h2>
            <p className="mute">Outlet milik Anda yang sudah berjalan menjadi patokan volume. Unggah laporan REALISASI bulanan (boleh banyak bulan sekaligus) supaya angkanya terisi otomatis.</p>
            {inp.benchmarks.map((b, i) => { const upd = (patch: Partial<typeof b>) => set("benchmarks", inp.benchmarks.map((x, k) => (k === i ? { ...x, ...patch } : x)));
              return (<div key={b.id} className="card" style={{ background: "var(--pale)" }}>
                <div className="grid"><Field label="Nama outlet"><input value={b.name} onChange={(e) => upd({ name: e.target.value })} /></Field>
                  <Coord label="Koordinat outlet" lat={b.lat} lon={b.lon} onChange={(a, o) => upd({ lat: a, lon: o })} /></div>
                <div className="drop" style={{ margin: "10px 0" }}><label className="btn" style={{ margin: 0 }}>Pilih laporan REALISASI (.xlsx)<input type="file" accept=".xlsx" multiple hidden onChange={(e) => { const f = e.target.files; onRealisasi(b.id, f).finally(() => { e.target.value = ""; }); }} /></label>
                  {real[b.id] ? <span className="chip ok">✓ {real[b.id].map((s) => `${s.label}: ${s.days} hari`).join(" · ")}</span> : <span className="chip warn">Belum diunggah, memakai angka di bawah</span>}</div>
                {upErr[b.id] && <div className="warn" role="alert">{upErr[b.id]}</div>}
                <div className="grid"><Num label="Transaksi per hari" value={b.trxPerDay} onChange={(v) => upd({ trxPerDay: v })} help="Rata-rata jumlah struk per hari. Terisi otomatis dari laporan yang diunggah." />
                  <Rp label="Rata-rata belanja per transaksi" value={b.atv} onChange={(v) => upd({ atv: v })} help="Omzet dibagi jumlah transaksi (ATV, atau basket size)." /></div>
                {inp.benchmarks.length > 1 && <button className="danger" style={{ marginTop: 8 }} onClick={() => set("benchmarks", inp.benchmarks.filter((_, k) => k !== i))}>Hapus outlet ini</button>}</div>); })}
            <button className="ghost" onClick={() => set("benchmarks", [...inp.benchmarks, { id: "b" + Date.now(), name: "Outlet acuan baru", lat: inp.siteLat, lon: inp.siteLon, trxPerDay: 100, atv: 47000 }])}>+ Tambah outlet acuan</button></section>}

          {step === 2 && <section className="card"><h2>3. Biaya dan skema kerja sama</h2>
            <label>Skema</label><div className="seg"><label className={inp.scheme === "franchise" ? "on" : ""}><input type="radio" checked={inp.scheme === "franchise"} onChange={() => pickScheme("franchise")} />Franchise: bangunan milik mitra, tanpa sewa, ada fee 2% ke Apotek Pratama</label>
              <label className={inp.scheme === "sendiri" ? "on" : ""}><input type="radio" checked={inp.scheme === "sendiri"} onChange={() => pickScheme("sendiri")} />Outlet milik sendiri: tanpa fee, bisa ada sewa</label></div>
            <div className="grid" style={{ marginTop: 12 }}>
              <Num label="Margin kotor" unit="%" tag="data" value={+(inp.gm * 100).toFixed(2)} onChange={(v) => set("gm", v / 100)} help="Untung kotor dari tiap penjualan setelah dikurangi harga pokok (HPP). Unggah file mutasi persediaan di bawah agar dihitung otomatis." hint={marginFrom ? `Dari ${marginFrom}` : "Angka bawaan: Pandowo Okt 2026"} />
              <Num label="Fee franchise" unit="% omzet" tag="data" value={+(inp.feePct * 100).toFixed(2)} onChange={(v) => set("feePct", v / 100)} />
              <Rp label="Biaya tetap per bulan" tag="data" value={inp.fixedCost} onChange={(v) => set("fixedCost", v)} help="Biaya yang tetap ada berapa pun penjualannya: gaji, BPJS, listrik, internet, dan lainnya. Bawaan Rp14,7 jt = rata-rata gaji+BPJS+listrik+internet outlet Anda; tambahkan biaya lain yang ada." />
              <Rp label="Sewa tunai per bulan" value={inp.rentMonthly} onChange={(v) => set("rentMonthly", v)} help="Isi 0 bila bangunan milik mitra." /></div>
            <div className="drop" style={{ marginTop: 12 }}><label className="btn" style={{ margin: 0 }}>Hitung margin dari Excel</label><span className="mute">Pilih file mutasi persediaan yang punya kolom PENJUALAN, HPP, MARGIN</span><label className="btn ghost" style={{ margin: 0 }}>Pilih file<input type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files; onMargin(f).finally(() => { e.target.value = ""; }); }} /></label></div>
            <p className="mute">Margin dari satu bulan dan satu outlet belum tentu mewakili semua outlet. Makin banyak data, makin akurat.</p></section>}

          {step === 3 && <section className="card"><h2>4. Apotek dan fasilitas kesehatan sekitar</h2>
            <div className="row noprint"><button disabled={busy} onClick={fetchOSM}>{busy ? "Mengambil..." : "Ambil dari OpenStreetMap"}</button><button className="ghost" onClick={loadGoogle}>Muat data Google (Sewon–Sleman)</button><button className="ghost" onClick={() => set("places", [])}>Kosongkan</button></div>
            {r && <div className="row" style={{ margin: "10px 0" }}><span className="chip">Apotek ≤ 1 km: <b>{r.counts.apotek1}</b></span><span className="chip">Apotek ≤ {inp.radiusKm} km: <b>{r.counts.apotek2}</b></span><span className="chip">Faskes ≤ 2 km: <b>{r.counts.faskes2}</b></span></div>}
            <MapView inp={inp} />
            <p className="mute">Daftar OpenStreetMap di Indonesia sering belum lengkap. Matikan centang yang bukan apotek sungguhan, dan tambahkan yang belum ada di bawah. Bobot 1 = ukuran biasa, naikkan untuk apotek besar atau ramai.</p>
            <details open={inp.places.length > 0 && inp.places.length <= 12}><summary>Daftar ({inp.places.length}) — 30 terdekat ditampilkan</summary><div className="scroll"><table><thead><tr><th>Nama</th><th>Jenis</th><th>Jarak</th><th>Bobot</th><th>Pakai</th><th></th></tr></thead><tbody>
              {placesView.map(({ p, i, d }) => (<tr key={i}><td>{p.name}</td><td style={{ textAlign: "right" }}>{p.kind}</td><td>{d.toFixed(2)} km</td><td style={{ width: 80 }}>{p.kind === "apotek" ? <input type="number" step="0.1" value={p.weight} onChange={(e) => updPlace(i, { weight: parseFloat(e.target.value) || 1 })} /> : "-"}</td>
                <td><input type="checkbox" checked={p.on} onChange={(e) => updPlace(i, { on: e.target.checked })} /></td><td><button className="danger" onClick={() => set("places", inp.places.filter((_, k) => k !== i))}>×</button></td></tr>))}
              {!placesView.length && <tr><td colSpan={6} className="mute">Belum ada data. Klik salah satu tombol di atas.</td></tr>}</tbody></table></div></details>
            <h3>Tambah manual</h3><div className="row noprint"><input style={{ maxWidth: 220 }} placeholder="Nama" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} /><input style={{ maxWidth: 240 }} placeholder="lat, lon" value={np.coord} onChange={(e) => setNp({ ...np, coord: e.target.value })} />
              <select style={{ maxWidth: 120 }} value={np.kind} onChange={(e) => setNp({ ...np, kind: e.target.value as any })}><option value="apotek">apotek</option><option value="faskes">faskes</option></select>
              <button className="ghost" onClick={() => { const c = parseLatLon(np.coord); if (!c || !np.name) return setMsg("Isi nama dan koordinat yang valid."); set("places", [...inp.places, { name: np.name, lat: c[0], lon: c[1], weight: 1, kind: np.kind, on: true }]); setNp({ name: "", coord: "", kind: np.kind }); }}>Tambah</button></div></section>}

          {step === 4 && <section className="card"><h2>5. Asumsi dan daya beli <span className="tag asumsi">ASUMSI</span></h2>
            <p className="mute">Bagian ini opsional. Nilai bawaan sudah masuk akal untuk dicoba; ubah bila Anda punya dasar.</p>
            <label style={{ fontSize: 15, color: "var(--ink)" }}><input type="checkbox" checked={inp.hasDoctor} onChange={(e) => set("hasDoctor", e.target.checked)} /> Ada atau direncanakan praktik dokter di lokasi <Help>Praktik dokter menambah resep. Bila dicentang, skenario tengah dan optimis mendapat tambahan 8–12% volume (asumsi). Bila tidak, tambahan itu 0.</Help></label>
            <h3>Pengali (angka di bawah 1 = lebih rendah dari acuan)</h3>
            <div className="grid">{(["pess", "mod", "opt"] as const).map((s) => <Num key={"b" + s} label={`Merek baru, ${{ pess: "pesimis", mod: "tengah", opt: "optimis" }[s]}`} tag="asumsi" step="0.01" value={inp.brand[s]} onChange={(v) => set("brand", { ...inp.brand, [s]: v })} help="Outlet baru biasanya belum sekuat outlet lama yang sudah dikenal." />)}
              {(["pess", "mod", "opt"] as const).map((s) => <Num key={"d" + s} label={`Efek dokter, ${{ pess: "pesimis", mod: "tengah", opt: "optimis" }[s]}`} tag="asumsi" step="0.01" value={inp.dokter[s]} onChange={(v) => set("dokter", { ...inp.dokter, [s]: v })} />)}</div>
            <h3>Daya beli wilayah <span className="tag data">DATA</span></h3>
            <p className="mute">Dipakai untuk menyesuaikan rata-rata belanja. Bawaan: Bantul dibanding Sleman (BPS 2025, UMK 2026).</p>
            <div className="grid"><Rp label="Pengeluaran per kapita lokasi" value={inp.spendSite} onChange={(v) => set("spendSite", v)} /><Rp label="Pengeluaran per kapita acuan" value={inp.spendRef} onChange={(v) => set("spendRef", v)} /><Rp label="UMK lokasi" value={inp.umkSite} onChange={(v) => set("umkSite", v)} /><Rp label="UMK acuan" value={inp.umkRef} onChange={(v) => set("umkRef", v)} /></div>
            <details><summary>Pengaturan lanjutan</summary><div className="grid">
              <Num label="Elastisitas belanja terhadap daya beli" tag="asumsi" step="0.05" value={inp.elast} onChange={(v) => set("elast", v)} help="0 = belanja tidak terpengaruh daya beli, 1 = berubah sebanding. Bawaan 0,5." />
              <Num label="Rasio daya beli skenario optimis" tag="asumsi" step="0.01" value={inp.optimisSesRatio} onChange={(v) => set("optimisSesRatio", v)} />
              <Num label="Koreksi dekat kota" tag="asumsi" step="0.01" value={inp.cityBoost} onChange={(v) => set("cityBoost", v)} />
              <Num label="Porsi pembeli lokal (0–1)" tag="asumsi" step="0.05" value={inp.localShare} onChange={(v) => set("localShare", v)} />
              <Num label="Bobot elastisitas pelintas" tag="asumsi" step="0.05" value={inp.commuterElast} onChange={(v) => set("commuterElast", v)} />
              <Num label="Pengaruh daya beli ke jumlah transaksi" tag="asumsi" step="0.05" value={inp.trxElast} onChange={(v) => set("trxElast", v)} />
              <Num label="Lalu lintas harian jalan (LHR), opsional" unit="kendaraan" value={inp.lhr ?? NaN} onChange={(v) => set("lhr", Number.isFinite(v) ? v : null)} help="Hanya untuk uji kewajaran: berapa persen pelintas yang harus mampir. Tidak mengubah proyeksi." /></div></details></section>}

          {step === 5 && <section className="card"><h2>6. Hasil</h2>
            <div className="card noprint" style={{ background: "var(--pale)", margin: "0 0 12px" }}><b>Uji cepat</b> <span className="mute">— geser dan lihat hasil langsung berubah</span>
              <div className="grid" style={{ marginTop: 8 }}>
                <div><label>Margin kotor: {(inp.gm * 100).toFixed(1)}%</label><input type="range" min="0.08" max="0.3" step="0.005" value={inp.gm} onChange={(e) => set("gm", +e.target.value)} /></div>
                <div><label>Sewa/bulan: Rp{jt(inp.rentMonthly)} jt</label><input type="range" min="0" max="15000000" step="500000" value={inp.rentMonthly} onChange={(e) => set("rentMonthly", +e.target.value)} /></div>
                <div><label>Radius: {inp.radiusKm} km</label><input type="range" min="1" max="3" step="0.5" value={inp.radiusKm} onChange={(e) => set("radiusKm", +e.target.value)} /></div>
                <div><label><input type="checkbox" checked={inp.hasDoctor} onChange={(e) => set("hasDoctor", e.target.checked)} /> Ada praktik dokter</label></div></div></div>
            {r ? <Results inp={inp} r={r} quality={quality} /> : <div className="warn">{out.err}</div>}
            <p className="mute">Rumus: volume = trx acuan × K (persaingan) × merek × dokter; omzet = trx × belanja × 30; laba = omzet × (margin − fee) − biaya tetap − sewa. Parameter berlabel ASUMSI belum terbukti; ganti dengan data nyata begitu tersedia (mis. belanja dan margin outlet baru 1–2 bulan pertama).</p></section>}

          <div className="navbtns noprint"><button className="ghost" disabled={step === 0} onClick={() => go(-1)}>← Sebelumnya</button>{step < STEPS.length - 1 ? <button onClick={() => go(1)}>Berikutnya: {STEPS[step + 1].t} →</button> : <span />}</div>
        </div>
      </div>
    </main>
  );
}
