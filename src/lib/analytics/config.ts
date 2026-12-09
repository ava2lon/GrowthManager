export const ANALYTICS_EVENT_MAX_METADATA_BYTES = 8 * 1024;
export const ANALYTICS_EVENT_MAX_METADATA_DEPTH = 5;
export const ANALYTICS_EVENT_MAX_METADATA_KEYS = 100;
export const ANALYTICS_BATCH_MAX_SIZE = 500;
export const ANALYTICS_BATCH_MAX_WAIT_MS = 5000;

export const DEFAULT_ATTRIBUTION_WINDOW_DAYS = 90;
export const DEFAULT_TIME_DECAY_HALF_LIFE_DAYS = 7;
export const DEFAULT_POSITION_BASED_FIRST_WEIGHT = 0.4;
export const DEFAULT_POSITION_BASED_LAST_WEIGHT = 0.4;
export const DEFAULT_POSITION_BASED_MIDDLE_WEIGHT = 0.2;

export const SUPPORTED_CURRENCIES = [
  "USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF", "CNY", "INR", "BRL",
  "MXN", "SGD", "HKD", "NOK", "SEK", "DKK", "PLN", "CZK", "HUF", "ILS",
  "NZD", "ZAR", "TRY", "AED", "SAR", "THB", "MYR", "PHP", "IDR", "VND",
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const CHANNEL_MAPPING: Record<string, string> = {
  organic: "Organic Search",
  paid: "Paid Search",
  email: "Email",
  social: "Social Media",
  referral: "Referral",
  direct: "Direct",
  affiliate: "Affiliate",
  display: "Display Advertising",
  video: "Video Advertising",
  audio: "Audio Advertising",
  sms: "SMS",
  push: "Push Notification",
  organic_social: "Organic Social",
  paid_social: "Paid Social",
};

export const MEDIUM_MAPPING: Record<string, string> = {
  cpc: "Cost Per Click",
  cpm: "Cost Per Mille",
  cpa: "Cost Per Acquisition",
  cpl: "Cost Per Lead",
  email: "Email",
  social: "Social",
  referral: "Referral",
  organic: "Organic",
  direct: "Direct",
  banner: "Banner Ad",
  video: "Video Ad",
  native: "Native Ad",
  affiliate: "Affiliate",
  sms: "SMS",
  push: "Push",
};

export function normalizeChannel(channel?: string | null): string | null {
  if (!channel) return null;
  const normalized = channel.toLowerCase().trim();
  return CHANNEL_MAPPING[normalized] || channel;
}

export function normalizeMedium(medium?: string | null): string | null {
  if (!medium) return null;
  const normalized = medium.toLowerCase().trim();
  return MEDIUM_MAPPING[normalized] || medium;
}

export function inferChannelFromUtm(utmSource?: string | null, utmMedium?: string | null): string | null {
  const source = (utmSource || "").toLowerCase();
  const medium = (utmMedium || "").toLowerCase();
  
  if (medium === "cpc" || medium === "ppc" || medium === "paid") {
    if (source.includes("google") || source.includes("bing") || source.includes("yahoo")) return "Paid Search";
    if (source.includes("facebook") || source.includes("instagram") || source.includes("linkedin") || 
        source.includes("twitter") || source.includes("x.com") || source.includes("tiktok") || 
        source.includes("pinterest") || source.includes("snapchat")) return "Paid Social";
    if (source.includes("display") || source.includes("banner")) return "Display Advertising";
    return "Paid Advertising";
  }
  
  if (medium === "email") return "Email";
  if (medium === "social" || medium === "organic_social") return "Organic Social";
  if (medium === "referral") return "Referral";
  if (medium === "organic" || (source === "google" && !medium)) return "Organic Search";
  if (medium === "direct" || (source === "direct" && !medium)) return "Direct";
  if (medium === "affiliate") return "Affiliate";
  if (medium === "sms") return "SMS";
  if (medium === "push") return "Push Notification";
  
  return null;
}
