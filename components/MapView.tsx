"use client";
import { MapContainer, TileLayer, CircleMarker, Circle, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { Inputs } from "@/lib/types";
import { hav } from "@/lib/geo";

export default function MapView({ inp }: { inp: Inputs }) {
  const c: [number, number] = [inp.siteLat, inp.siteLon];
  return (
    <div className="map"><MapContainer center={c} zoom={14} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
      <TileLayer attribution='&copy; OpenStreetMap' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {[1, 2].map((k) => <Circle key={k} center={c} radius={k * 1000} pathOptions={{ color: k === 1 ? "#d62728" : "#ff7f0e", fill: false, weight: 2 }} />)}
      <CircleMarker center={c} radius={10} pathOptions={{ color: "#c8553d", fillColor: "#c8553d", fillOpacity: 0.9 }}><Tooltip>{inp.siteName}</Tooltip></CircleMarker>
      {inp.benchmarks.map((b) => hav(c, [b.lat, b.lon]) < 8 && <CircleMarker key={b.id} center={[b.lat, b.lon]} radius={8} pathOptions={{ color: "#1f5fbf", fillColor: "#1f5fbf", fillOpacity: 0.9 }}><Tooltip>{b.name}</Tooltip></CircleMarker>)}
      {inp.places.filter((p) => p.on && hav(c, [p.lat, p.lon]) <= 4).map((p, i) => (
        <CircleMarker key={i} center={[p.lat, p.lon]} radius={5} pathOptions={{ color: "#222", weight: 1, fillColor: p.kind === "apotek" ? "#f2a541" : "#2f8f5b", fillOpacity: 0.9 }}>
          <Tooltip>{p.name} · {hav(c, [p.lat, p.lon]).toFixed(2)} km</Tooltip></CircleMarker>))}
    </MapContainer></div>
  );
}
