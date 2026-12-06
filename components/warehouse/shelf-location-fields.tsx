"use client";

import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Shelf = { id: string; name: string; bins: { id: string; name: string }[] };

export function ShelfLocationFields({ warehouseId, value, onChange, disabled = false }: { warehouseId: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [shelfId, setShelfId] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!warehouseId) return;
    const controller = new AbortController();
    fetch(`/api/shelves?warehouseId=${encodeURIComponent(warehouseId)}`, { signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(json => { setShelves(json.data); setError(""); })
      .catch(() => { if (!controller.signal.aborted) { setShelves([]); setError("Không tải được danh sách kệ."); } });
    return () => controller.abort();
  }, [warehouseId]);
  const currentShelf = shelves.find(shelf => shelf.bins.some(bin => bin.id === value));
  const selectedShelf = currentShelf?.id || shelfId;
  const bins = shelves.find(shelf => shelf.id === selectedShelf)?.bins || [];
  return <div className="grid gap-3 sm:grid-cols-2">
    <div className="space-y-1"><label className="text-sm font-medium">Kệ</label><Select disabled={disabled} value={selectedShelf || "none"} onValueChange={id => { setShelfId(id === "none" ? "" : id); onChange(""); }}><SelectTrigger><SelectValue placeholder="Chọn kệ" /></SelectTrigger><SelectContent><SelectItem value="none">Không chọn kệ</SelectItem>{shelves.map(shelf => <SelectItem key={shelf.id} value={shelf.id}>{shelf.name}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-1"><label className="text-sm font-medium">Ngăn</label><Select disabled={disabled || !selectedShelf} value={value || "none"} onValueChange={id => onChange(id === "none" ? "" : id)}><SelectTrigger><SelectValue placeholder="Chọn ngăn" /></SelectTrigger><SelectContent><SelectItem value="none">Không chọn ngăn</SelectItem>{bins.map(bin => <SelectItem key={bin.id} value={bin.id}>{bin.name}</SelectItem>)}</SelectContent></Select></div>
    {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
  </div>;
}
