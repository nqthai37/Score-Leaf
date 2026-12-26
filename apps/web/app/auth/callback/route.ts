import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { afterSignInPath, safeReturnPath } from "@/lib/auth-navigation";

const reset = "/settings/reset-password";
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
};

function redirect(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
  return response;
}

function failure(request: NextRequest, next: string, code?: string) {
  const signin = code === "otp_expired" ? "expired" : code === "pkce_code_verifier_not_found" ? "browser" : "error";
  console.warn("Email callback failed", { reason: code?.match(/^[a-z_]{1,60}$/)?.[0] ?? "invalid_link" });
  return redirect(request, "/login?" + new URLSearchParams({ signin, next }));
}

function destination(params: URLSearchParams) {
  const target = params.get("redirect_to");
  if (target) {
    try {
      return safeReturnPath(new URL(target).searchParams.get("next"));
    } catch {
      return "/dashboard";
    }
  }
  return safeReturnPath(params.get("next"));
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function page(title: string, content: string) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} | ScoreLeaf</title><style>
    body{font:17px/1.55 system-ui;background:#f5f8f2;color:#183f30;margin:0;padding:9vh 5vw}
    main{max-width:440px;margin:auto;padding:32px;background:white;border:1px solid #d3e1d4;border-radius:20px}
    h1{font-size:28px;line-height:1.2}button,a{display:inline-block;background:#176144;color:white;padding:12px 20px;font:inherit;border:0;border-radius:10px;cursor:pointer;text-decoration:none}
    </style></head><body><main><strong>ScoreLeaf</strong><h1>${title}</h1>${content}</main></body></html>`, {
    // Keep Origin on same-site form POSTs without sending the URL's token in Referer.
    headers: { ...headers, "Referrer-Policy": "strict-origin", "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'" },
  });
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = params.get("type");
  const next = type === "recovery" ? reset : destination(params);
  const hash = params.get("token_hash");
  // Mail scanners can visit a link before the learner does. Only POST consumes it.
  if (hash && (type === "signup" || type === "recovery" || type === "magiclink")) {
    const title = type === "recovery" ? "Reset your password" : type === "signup" ? "Confirm your email" : "Sign in to ScoreLeaf";
    return page(title, `<p>Continue only if you requested this email. This will sign you in on this device.</p>
      <form method="post" action="/auth/callback">
      <input type="hidden" name="type" value="${type}">
      <input type="hidden" name="token_hash" value="${escapeHtml(hash)}">
      <input type="hidden" name="next" value="${escapeHtml(next)}">
      <button type="submit">${title}</button></form>`);
  }
  const code = params.get("code");
  if (!code) return failure(request, next, params.get("error_code") ?? undefined);
  const supabase = await createClient();
  const flowId = params.get("sb_flow_id");
  const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error) return failure(request, next, error.code);
  return redirect(request, "redirectType" in data && data.redirectType === "recovery" ? reset : afterSignInPath(next));
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new Response(null, { status: 403, headers });
  const form = await request.formData();
  const type = form.get("type");
  const hash = form.get("token_hash");
  const next = type === "recovery" ? reset : afterSignInPath(form.get("next"));
  if (typeof hash !== "string" || !hash || (type !== "signup" && type !== "magiclink" && type !== "recovery")) {
    return failure(request, next);
  }
  const supabase = await createClient();
  const { error, data } = await supabase.auth.verifyOtp({
    token_hash: hash, type,
  });
  if (error || !data.session) return failure(request, next, error?.code);
  if (type === "signup") return page("Email confirmed", `<p>You are signed in. You can also sign in with your password on another device.</p><a href="${escapeHtml(next)}">Continue to practice</a>`);
  return redirect(request, next);
}
