import "server-only";

import { createClient } from "@/lib/supabase/server";

const CACHE_TTL_MS = 15_000;

type CacheEntry = { value: boolean; expiresAt: number };

const cache = new Map<string, CacheEntry>();

function parseBool(raw: string | null | undefined): boolean {
  return raw?.trim().toLowerCase() === "true";
}

export function invalidateAppSettingsCache(key?: string) {
  if (key) {
    cache.delete(key);
  } else {
    cache.clear();
  }
}

export async function getAppSettingBool(
  key: string,
  defaultValue = false,
): Promise<boolean> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (error) {
    // Table missing or RLS — safe default (feature off)
    cache.set(key, { value: defaultValue, expiresAt: now + CACHE_TTL_MS });
    return defaultValue;
  }

  const value = data ? parseBool(data.value) : defaultValue;
  cache.set(key, { value, expiresAt: now + CACHE_TTL_MS });
  return value;
}

export async function getPaydunyaEnabled(): Promise<boolean> {
  return getAppSettingBool("paydunya_enabled", false);
}

export async function getWaveDirectEnabled(): Promise<boolean> {
  return getAppSettingBool("wave_direct_enabled", false);
}
