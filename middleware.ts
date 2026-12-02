import { NextRequest, NextResponse } from "next/server";
import { verifyCustomerSession, verifyStaffSession } from "@/lib/auth/session";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/account")) {
    const token = request.cookies.get("jnl_session")?.value;
    const payload = token ? await verifyCustomerSession(token) : null;
    if (!payload) {
      const url = new URL("/login", request.url);
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
  }

  if (pathname.startsWith("/checkout")) {
    const token = request.cookies.get("jnl_session")?.value;
    const payload = token ? await verifyCustomerSession(token) : null;
    if (!payload) {
      const url = new URL("/register", request.url);
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
  }

  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const token = request.cookies.get("jnl_staff_session")?.value;
    const payload = token ? await verifyStaffSession(token) : null;
    if (!payload) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/checkout/:path*"],
};