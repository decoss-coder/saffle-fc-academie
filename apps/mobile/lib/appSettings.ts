import type { SupabaseClient } from "@supabase/supabase-js";

function parseBool(raw: string | null | undefined): boolean {
  return raw?.trim().toLowerCase() === "true";
}

export async function fetchPaymentFlags(supabase: SupabaseClient): Promise<{
  paydunyaEnabled: boolean;
  waveDirectEnabled: boolean;
}> {
  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["paydunya_enabled", "wave_direct_enabled"]);

  const map = new Map((data ?? []).map((row) => [row.key, row.value]));
  return {
    paydunyaEnabled: parseBool(map.get("paydunya_enabled")),
    waveDirectEnabled: parseBool(map.get("wave_direct_enabled")),
  };
}
