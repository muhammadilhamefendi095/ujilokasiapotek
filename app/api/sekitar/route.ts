import { NextRequest, NextResponse } from "next/server";

// Mengambil apotek dan fasilitas kesehatan dari OpenStreetMap (Overpass API) di sekitar beberapa titik.
const ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { centers?: { lat: number; lon: number }[]; radiusKm?: number } | null;
  const centers = (body?.centers ?? []).filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lon)).slice(0, 6);
  const rad = Math.min(8, Math.max(0.5, Number(body?.radiusKm ?? 4))) * 1000;
  if (!centers.length) return NextResponse.json({ error: "Titik tidak valid." }, { status: 400 });
  const around = (c: { lat: number; lon: number }) => `(around:${Math.round(rad)},${c.lat},${c.lon})`;
  const parts = centers.flatMap((c) => [
    `nwr["amenity"="pharmacy"]${around(c)};`, `nwr["healthcare"="pharmacy"]${around(c)};`,
    `nwr["amenity"~"^(clinic|hospital|doctors)$"]${around(c)};`, `nwr["healthcare"~"^(clinic|hospital|doctor|centre)$"]${around(c)};`,
  ]);
  const q = `[out:json][timeout:25];(${parts.join("")});out center tags;`;
  let lastErr = "";
  for (const url of ENDPOINTS) {
    try {
      const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(26000) });
      if (!r.ok) { lastErr = `${url} -> ${r.status}`; continue; }
      const j = await r.json() as { elements: any[] };
      const seen = new Set<string>(); const out: any[] = [];
      for (const e of j.elements) {
        const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (lat == null || lon == null) continue;
        const t = e.tags ?? {}; const pharm = t.amenity === "pharmacy" || t.healthcare === "pharmacy";
        const key = `${e.type}${e.id}`; if (seen.has(key)) continue; seen.add(key);
        out.push({ name: t.name || (pharm ? "Apotek (tanpa nama)" : "Faskes (tanpa nama)"), lat, lon, kind: pharm ? "apotek" : "faskes", addr: [t["addr:street"], t["addr:suburb"]].filter(Boolean).join(", ") });
      }
      return NextResponse.json({ places: out, source: "OpenStreetMap (Overpass)" });
    } catch (e: any) { lastErr = String(e?.message ?? e); }
  }
  return NextResponse.json({ error: "Overpass tidak dapat dihubungi: " + lastErr }, { status: 502 });
}
