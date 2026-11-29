import type { SupabaseClient } from "@supabase/supabase-js";

export async function verifyRideCareOwner(supabase: SupabaseClient): Promise<boolean> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return false;

  const { data: isOwner, error: rpcError } = await supabase.rpc("is_ridecare_owner");
  if (!rpcError && typeof isOwner === "boolean") {
    return isOwner;
  }

  const { data: cfg } = await supabase
    .from("owner_config")
    .select("owner_id")
    .eq("owner_id", user.id)
    .maybeSingle();

  return Boolean(cfg);
}
