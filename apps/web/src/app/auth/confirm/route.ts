import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Email confirmation / magic link landing.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const supabase = await createClient();
  if (code) await supabase.auth.exchangeCodeForSession(code);
  else if (token_hash && type) await supabase.auth.verifyOtp({ type, token_hash });
  return NextResponse.redirect(`${origin}/dashboard`);
}
