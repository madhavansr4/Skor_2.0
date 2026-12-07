import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

function normalizeSupabaseUrl(raw?: string) {
  if (!raw) return "";
  const cleaned = raw.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
  if (!cleaned || cleaned.includes("YOUR_PROJECT_REF")) return "";
  const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withProtocol);
    return parsed.origin;
  } catch {
    return "";
  }
}

function normalizeSupabaseKey(raw?: string) {
  if (!raw) return "";
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned || cleaned.includes("YOUR_SUPABASE_")) return "";
  return cleaned;
}

const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseKey = normalizeSupabaseKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

// Supabase is optional for local development; demo mode works without credentials.
export function getSupabase() {
  if (!supabaseUrl || !supabaseKey) return null;
  if (!client) client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return client;
}

export function getSupabaseHost() {
  if (!supabaseUrl) return "";
  try {
    return new URL(supabaseUrl).host;
  } catch {
    return supabaseUrl;
  }
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);