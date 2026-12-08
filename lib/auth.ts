// Autentikasi sederhana: satu kata sandi tim, cookie bertanda tangan HMAC. Berjalan di Edge (middleware) dan Node.
export const COOKIE = "uji_lokasi_auth";
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmac(msg: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
function safeEq(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function makeToken(secret: string, days = 7) { const exp = Date.now() + days * 864e5; return `${exp}.${await hmac(String(exp), secret)}`; }
export async function verifyToken(token: string | undefined, secret: string | undefined) {
  if (!token || !secret) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEq(sig, await hmac(exp, secret));
}
export async function passwordOk(input: string, expected: string, secret: string) { return safeEq(await hmac(input, secret), await hmac(expected, secret)); }
