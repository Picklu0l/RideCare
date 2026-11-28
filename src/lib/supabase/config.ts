export function isSupabaseConfigured(): boolean {
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    return false;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && anon && url.startsWith("http"));
}
