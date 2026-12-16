import { useCallback, useEffect, useState } from "react";

import { fetchWithSession } from "@/lib/fetch-with-session";
import { InventoryItem, InventoryLocation, LocationBreadcrumb } from "@/lib/types/inventory";

async function loadInto<T>(url: string, store: (data: T) => void) {
  const response = await fetchWithSession(url);
  if (response.ok) store(await response.json());
}

export function useLocationData(id: string) {
  const [subLocations, setSubLocations] = useState<InventoryLocation[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [path, setPath] = useState<LocationBreadcrumb[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadInto(`/api/inventory/locations?parentId=${id}`, setSubLocations),
        loadInto(`/api/inventory/items?locationId=${id}`, setItems),
        loadInto(`/api/inventory/locations/${id}/path`, setPath),
      ]);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // Loading data on mount: the state it sets is what shows the spinner.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData();
  }, [fetchData]);

  return {
    subLocations,
    items,
    path,
    loading,
    fetchData,
  };
}
