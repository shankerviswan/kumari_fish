import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname === "/ta" || pathname.startsWith("/ta/")) {
    const url = request.nextUrl.clone()
    url.pathname = pathname.replace(/^\/ta/, "/en")
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/ta", "/ta/:path*"],
}
