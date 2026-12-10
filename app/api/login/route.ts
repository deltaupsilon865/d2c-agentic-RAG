import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const form = await req.formData();
  const pass = String(form.get("passcode") ?? "");
  const next = String(form.get("next") ?? "/");
  const expected = process.env.APP_PASSCODE;
  const dest = new URL(next.startsWith("/") ? next : "/", req.url);
  if (!expected || pass !== expected) return NextResponse.redirect(new URL(`/login?error=1&next=${encodeURIComponent(next)}`, req.url), 303);
  const res = NextResponse.redirect(dest, 303);
  res.cookies.set("app_pass", expected, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 7, path: "/" });
  return res;
}
