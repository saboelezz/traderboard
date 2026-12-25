import { useQuery } from "@tanstack/react-query";
import { getJson } from "@/lib/get-json";

export function useIsAdmin() {
  const { data } = useQuery<{ admin: boolean }>({ queryKey: ["admin-me"], queryFn: () => getJson("/api/admin/me"), staleTime: 600_000, retry: false });
  return data?.admin === true;
}
