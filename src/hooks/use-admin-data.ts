"use client";

import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import type { CardStatus } from "@/lib/profile/linkedin";
import { queryKeys } from "@/lib/query-keys";
import type { SafeUser } from "@/lib/auth";

export function useSessionQuery() {
  return useQuery<{ user: SafeUser }>({
    queryKey: ["session"],
    queryFn: () => apiClient.get("/api/auth/session"),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export interface ProfileSyncStatus {
  github: { enabled: boolean; status: string; message: string; syncedAt: string | null };
  cards: CardStatus[];
}

export function useProfileSyncQuery() {
  return useQuery<ProfileSyncStatus>({
    queryKey: queryKeys.profileSync(),
    queryFn: () => apiClient.get("/api/admin/profile-sync"),
    // Edits made on other admin pages must show up as soon as this one opens.
    staleTime: 0,
  });
}

type ProfileSyncAction = { action: "sync-github" } | { action: "confirm-cards"; keys: string[] };

export function useProfileSyncMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProfileSyncAction) =>
      apiClient.post<ProfileSyncStatus>("/api/admin/profile-sync", body),
    onSuccess: (data, body) => {
      qc.setQueryData(queryKeys.profileSync(), data);
      if (body.action === "confirm-cards") toast.success("Marked as updated");
      else if (data.github.status === "failed") toast.error(data.github.message);
      else toast.success(data.github.message);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

interface ResourceConfig<TFilters = unknown> {
  listUrl: string | ((filters?: TFilters) => string);
  detailUrl: (id: string) => string;
  listKey: (filters?: TFilters) => readonly unknown[];
  detailKey: (id: string) => readonly unknown[];
}

export function createResourceHooks<TList, TDetail, TFilters = unknown>(
  config: ResourceConfig<TFilters>,
) {
  function useList(filters?: TFilters, options?: Partial<UseQueryOptions<TList>>) {
    const url = typeof config.listUrl === "function" ? config.listUrl(filters) : config.listUrl;
    return useQuery<TList>({
      queryKey: config.listKey(filters),
      queryFn: () => apiClient.get<TList>(url),
      ...options,
    });
  }
  function useDetail(id: string | null | undefined, options?: Partial<UseQueryOptions<TDetail>>) {
    return useQuery<TDetail>({
      queryKey: config.detailKey(id ?? "__none__"),
      queryFn: () => apiClient.get<TDetail>(config.detailUrl(id as string)),
      enabled: !!id,
      ...options,
    });
  }
  return { useList, useDetail };
}
