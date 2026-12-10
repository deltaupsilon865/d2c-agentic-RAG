import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/** Passcode gate for the deployed demo (APP_PASSCODE). Disabled when the env var is empty (local dev). */
export function proxy(request: NextRequest) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) return NextResponse.next();
  if (request.cookies.get("app_pass")?.value === expected) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|api/login|_next/static|_next/image|favicon.ico).*)"],
};
