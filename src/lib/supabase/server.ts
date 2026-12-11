import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createSupabaseServerClient({
  rememberMe = true,
}: {
  rememberMe?: boolean;
} = {}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase environment variables are not configured.");
  }

  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          if (rememberMe) {
            cookieStore.set(name, value, options);
          } else {
            const { maxAge, expires, ...sessionOptions } = options;
            cookieStore.set(name, value, sessionOptions);
          }
        }
      },
    },
  });
}
