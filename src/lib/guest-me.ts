import type { Me } from "@/lib/api-client";
import { essentialsFor } from "@/lib/countries";

/** The money of the country this device is set to, since a guest has no settings to ask. */
function deviceCurrency(): string {
  try {
    const region = new Intl.Locale(navigator.language).region;
    return (region && essentialsFor(region)?.currency) || "USD";
  } catch {
    return "USD";
  }
}

/** Stands in for the signed-in person on the screens a guest can open. */
export function guestMe(): Me {
  return {
    user: { id: "guest", name: "Guest", email: null, avatarUrl: null, provider: "google" },
    prefs: { homeCurrency: deviceCurrency() },
  };
}
