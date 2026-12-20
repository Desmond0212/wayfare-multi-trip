import { useQuery, useQueryClient } from "@tanstack/react-query";

export interface Me {
  user: {
    id: string;
    name: string;
    email: string | null;
    avatarUrl: string | null;
    provider: "google" | "dev";
  };
  prefs: { homeCurrency: string };
}

export type TripRole = "owner" | "editor" | "viewer";

export interface TripSummary {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  role: TripRole;
  memberCount: number;
  countries: string[];
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", ...init });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new HttpError(response.status, body.error ?? "request-failed");
  return body as T;
}

const noRetryOn401 = (count: number, error: unknown) =>
  !(error instanceof HttpError && error.status < 500) && count < 2;

/** The signed-in user; `null` when signed out. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await apiFetch<Me>("/api/me");
      } catch (error) {
        if (error instanceof HttpError && error.status === 401) return null;
        throw error;
      }
    },
    retry: noRetryOn401,
    staleTime: 60_000,
  });
}

export function useTrips(enabled: boolean) {
  return useQuery({
    queryKey: ["trips"],
    queryFn: async () => (await apiFetch<{ trips: TripSummary[] }>("/api/trips")).trips,
    enabled,
    retry: noRetryOn401,
  });
}

export function useAuthOptions() {
  return useQuery({
    queryKey: ["auth-options"],
    queryFn: () => apiFetch<{ google: boolean; dev: boolean }>("/api/auth/options"),
    staleTime: Infinity,
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return async () => {
    await apiFetch("/api/auth/signout", { method: "POST" });
    queryClient.clear();
  };
}
