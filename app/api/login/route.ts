import { NextRequest, NextResponse } from "next/server";
import { COOKIE, makeToken, passwordOk } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const pw = process.env.APP_PASSWORD, secret = process.env.AUTH_SECRET;
  if (!pw || !secret) return NextResponse.json({ error: "Server belum dikonfigurasi." }, { status: 503 });
  const { password } = await req.json().catch(() => ({ password: "" }));
  if (!(await passwordOk(String(password ?? ""), pw, secret))) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Kata sandi salah." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await makeToken(secret), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  return res;
}
