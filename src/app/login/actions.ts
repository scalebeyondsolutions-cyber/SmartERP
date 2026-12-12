"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginIdentityToEmail } from "@/lib/auth-identity";

export type LoginState = {
  error?: string;
};

export async function signIn(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const identity = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identity || !password) {
    return { error: "Enter your email or username and password." };
  }

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ) {
    return { error: "Authentication is not configured. Contact your administrator." };
  }

  const rememberMe = formData.get("remember") === "on";
  const supabase = await createSupabaseServerClient({ rememberMe });
  const { error } = await supabase.auth.signInWithPassword({
    email: loginIdentityToEmail(identity),
    password,
  });

  if (error) {
    return { error: "Unable to sign in with those credentials." };
  }

  const cookieStore = await cookies();
  cookieStore.set("smarterp-remember", rememberMe ? "1" : "0", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(rememberMe ? { maxAge: 400 * 24 * 60 * 60 } : {}),
  });

  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error("Unable to sign out. Please try again.");
  }
  const cookieStore = await cookies();
  cookieStore.delete("smarterp-remember");
  redirect("/login");
}
