import { withAuth } from "next-auth/middleware";
import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";

export default async function middleware(req, event) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    console.error("FATAL: NEXTAUTH_SECRET is not defined in environment.");
    return new NextResponse("Server configuration error: Authentication secret missing", { status: 500 });
  }
  const token = await getToken({ req, secret });
  const isAuth = !!token;
  const isAuthPage = req.nextUrl.pathname.startsWith("/login");
  const isMemberRole = token?.roleName === "MEMBER";
  const isStaffRole = token?.roleName === "STAFF";
  const isMentorRole = token?.roleName === "MENTOR" || (token?.roleName || "").toUpperCase().includes("MENTOR");
  const isAdminRole = token?.roleName === "SUPER_ADMIN" || token?.roleName === "ADMIN";

  if (isAuthPage) {
    if (isAuth) {
      if (isMemberRole) {
        return NextResponse.redirect(new URL("/member", req.url));
      } else if (isStaffRole) {
        return NextResponse.redirect(new URL("/officer", req.url));
      } else if (isMentorRole) {
        return NextResponse.redirect(new URL("/submissions", req.url));
      }
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
    return NextResponse.next();
  }

  if (isAuth) {
    // Redirect MEMBERs trying to access non-member protected routes (like /dashboard) to /member
    if (isMemberRole && !req.nextUrl.pathname.startsWith("/member")) {
      return NextResponse.redirect(new URL("/member", req.url));
    }
    // Redirect STAFFs trying to access non-staff protected routes to /officer
    if (isStaffRole && !req.nextUrl.pathname.startsWith("/officer")) {
      return NextResponse.redirect(new URL("/officer", req.url));
    }
    // Redirect SUPER_ADMINs trying to access /member or /officer to /dashboard
    if (isAdminRole && (req.nextUrl.pathname.startsWith("/member") || req.nextUrl.pathname.startsWith("/officer"))) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
  }

  const authMiddleware = withAuth({
    secret,
    callbacks: {
      authorized: ({ token }) => !!token,
    },
  });

  return authMiddleware(req, event);
}

export const config = {
  // Only routes that REQUIRE authentication are listed here.
  // Public routes (/articles, /about, /merchandise, etc.) must NOT appear here.
  matcher: [
    "/dashboard",
    "/dashboard/:path*",
    "/roles/:path*",
    "/users/:path*",
    "/departments/:path*",
    "/groups/:path*",
    "/groups",
    "/merch/:path*",
    "/settings/:path*",
    // Operational modules
    "/content/:path*",
    "/forms/:path*",
    "/partners/:path*",
    "/literature/:path*",
    "/ppt/:path*",
    "/module-progress/:path*",
    "/module-progress",
    "/quiz/:path*",
    "/tasks/:path*",
    "/tasks",
    "/submissions/:path*",
    "/submissions",
    "/leaderboard/:path*",
    "/attendance/:path*",
    "/events-admin/:path*",
    "/tts/:path*",
    "/tts",
    "/tts-logs/:path*",
    "/tts-logs",
    "/tts_logs/:path*",
    "/tts_logs",
    "/member",
    "/member/:path*",
    "/officer",
    "/officer/:path*",
  ],
};

