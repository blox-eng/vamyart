import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { studioUserId } from "@/lib/studio-access";

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — IMPORTANT: do not add logic between createServerClient and getUser.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLoginPage = request.nextUrl.pathname === "/login";
  const isArtist = studioUserId(user) !== null;

  if (!isArtist && !isLoginPage) {
    const login = new URL("/login", request.url);
    if (user) login.searchParams.set("denied", "1");
    return NextResponse.redirect(login);
  }

  if (isArtist && isLoginPage) {
    return NextResponse.redirect(new URL("/auctions", request.url));
  }

  return supabaseResponse;
}

export const config = {
  // Skip Next.js internals, static files, and API routes (tRPC handles its own auth)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/|\\.netlify/).*)"],
};
