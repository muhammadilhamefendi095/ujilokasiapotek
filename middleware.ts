import { NextRequest, NextResponse } from "next/server";
import { COOKIE, verifyToken } from "./lib/auth";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") return NextResponse.next();
  if (!process.env.APP_PASSWORD || !process.env.AUTH_SECRET) {
    return new NextResponse("APP_PASSWORD dan AUTH_SECRET belum diatur di environment variable.", { status: 503 });
  }
  if (await verifyToken(req.cookies.get(COOKIE)?.value, process.env.AUTH_SECRET)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return new NextResponse("Unauthorized", { status: 401 });
  const url = req.nextUrl.clone(); url.pathname = "/login"; url.search = "";
  return NextResponse.redirect(url);
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|data/).*)"] };
