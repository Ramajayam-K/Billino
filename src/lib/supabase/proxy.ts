import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/invoice-share/", "/auth/"];
const PUBLIC_EXACT = new Set(["/login", "/reset-password"]);

function isPublicPath(pathname: string) {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function loginRedirect(request: NextRequest, reason?: "inactive" | "membership") {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (next !== "/") url.searchParams.set("next", next);
  if (reason) url.searchParams.set("reason", reason);
  return url;
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const publicPath = isPublicPath(pathname);

  if (!user) {
    if (publicPath) return response;
    return NextResponse.redirect(loginRedirect(request));
  }

  if (pathname.startsWith("/auth/") || pathname === "/reset-password" || pathname.startsWith("/invoice-share/")) {
    return response;
  }

  const { data: activeMembership, error } = await supabase
    .from("shop_users")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Unable to validate Billnivo membership in proxy", error);
    if (publicPath) return response;
    return NextResponse.redirect(loginRedirect(request, "membership"));
  }

  if (!activeMembership) {
    const { data: anyMembership } = await supabase
      .from("shop_users")
      .select("id,is_active")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .limit(1)
      .maybeSingle();
    const reason = anyMembership && !anyMembership.is_active ? "inactive" : "membership";
    if (publicPath) return response;
    return NextResponse.redirect(loginRedirect(request, reason));
  }

  if (pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
