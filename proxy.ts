import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { Role } from './generated/prisma/enums';
import { auth } from './auth';


export const roleDashboards: Record<Role, string> = {
    DEVELOPER: "/dashboard",
    TEKNISI: "/dashboard/reports",
};

export const protectedRoutes: Record<string, Role[]> = {
    "/dashboard/units": ["DEVELOPER"],
    "/dashboard/iot": ["DEVELOPER"],
    "/dashboard/reports": ["DEVELOPER", "TEKNISI"],
    "/dashboard": ["DEVELOPER", "TEKNISI"],
};

export function getAllowedRoles(pathname: string): Role[] | undefined {
    const matchedRoute = Object.keys(protectedRoutes)
        .sort((a, b) => b.length - a.length)
        .find(
            (route) =>
                pathname === route || pathname.startsWith(`${route}/`)
        );

    return matchedRoute ? protectedRoutes[matchedRoute] : undefined;
}


// This function can be marked `async` if using `await` inside
export async function proxy(req: NextRequest) {
    const session = await auth()
    const { nextUrl } = req;
    const isLoggedIn = !!session?.user;
    const role = session?.user?.role as Role | undefined;
    const pathname = nextUrl.pathname;

    const isHomeRoute = pathname === "/";
    const isLoginRoute = pathname === "/login";
    // Rute publik khusus hasil scan QR penghuni (/u/[qrToken])
    const isPublicQrRoute = pathname.startsWith("/u/");

    // ==========================================
    // RUTE QR PENGHUNI (SELALU TERBUKA)
    // ==========================================
    // Baik penghuni (belum login) maupun developer (sudah login saat tes)
    // tetap bisa membuka halaman unit hasil scan QR.
    if (isPublicQrRoute) {
        return NextResponse.next();
    }

    // ==========================================
    // USER BELUM LOGIN
    // ==========================================
    if (!isLoggedIn) {
        if (isLoginRoute) {
            return NextResponse.next();
        }
        // Isolasi penghuni: jika perangkat sudah terhubung ke unit rumahnya (sw_last_unit_token),
        // akses ke halaman lain (/, /dashboard, dll.) selalu dikembalikan ke halaman rumahnya sendiri.
        const lastUnitToken = req.cookies.get("sw_last_unit_token")?.value;
        if (lastUnitToken) {
            return NextResponse.redirect(new URL(`/u/${lastUnitToken}`, nextUrl));
        }
        return NextResponse.redirect(new URL("/login", nextUrl));
    }

    // ==========================================
    // USER SUDAH LOGIN
    // ==========================================
    const validRoles: Role[] = ["DEVELOPER", "TEKNISI"];

    if (!role || !validRoles.includes(role)) {
        return NextResponse.redirect(new URL("/login", nextUrl));
    }

    const userDashboard = roleDashboards[role];

    if (isHomeRoute || isLoginRoute) {
        return NextResponse.redirect(new URL(userDashboard, nextUrl));
    }

    // ==========================================
    // RBAC
    // ==========================================
    const allowedRoles = getAllowedRoles(pathname);

    if (!allowedRoles) {
        return NextResponse.next();
    }

    if (!allowedRoles.includes(role)) {
        return NextResponse.redirect(new URL(userDashboard, nextUrl));
    }

    return NextResponse.next();

}

// Alternatively, you can use a default export:
// export default function proxy(request: NextRequest) { ... }

export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|favicon.ico|manifest\\.json|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
}