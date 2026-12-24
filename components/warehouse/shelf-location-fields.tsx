"use client";

import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Shelf = { id: string; name: string; bins: { id: string; name: string }[] };

export function ShelfLocationFields({ warehouseId, value, onChange, onPendingChange, disabled = false }: { warehouseId: string; value: string; onChange: (value: string) => void; onPendingChange?: (pending: boolean) => void; disabled?: boolean }) {
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [shelfId, setShelfId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!warehouseId) return;
    const controller = new AbortController();
    fetch(`/api/shelves?warehouseId=${encodeURIComponent(warehouseId)}`, { signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(json => { if (!Array.isArray(json.data)) throw new Error(); setShelves(json.data); setError(""); })
      .catch(() => { if (!controller.signal.aborted) { setShelves([]); setError("Không tải được danh sách kệ."); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [warehouseId, reload]);
  const currentShelf = shelves.find(shelf => shelf.bins.some(bin => bin.id === value));
  const selectedShelf = currentShelf?.id || shelfId;
  const bins = shelves.find(shelf => shelf.id === selectedShelf)?.bins || [];
  if (loading) return <p className="text-sm text-slate-500">Đang tải danh sách kệ và ngăn...</p>;
  if (error) return <p role="alert" className="text-sm text-red-700">{error} <button type="button" className="underline" onClick={() => { setLoading(true); setReload(n => n + 1); }}>Thử lại</button></p>;
  if (value && !currentShelf) return <p role="alert" className="text-sm text-red-700">Không tìm thấy ngăn đã lưu trong kho này. Vị trí hiện tại vẫn được giữ; hãy tải lại trang hoặc kiểm tra dữ liệu kho.</p>;
  return <div className="grid gap-3 sm:grid-cols-2">
    <div className="space-y-1"><label className="text-sm font-medium">Kệ</label><Select disabled={disabled} value={selectedShelf || "none"} onValueChange={id => { setShelfId(id === "none" ? "" : id); onPendingChange?.(id !== "none"); onChange(""); }}><SelectTrigger><SelectValue placeholder="Chọn kệ" /></SelectTrigger><SelectContent><SelectItem value="none">Không chọn kệ</SelectItem>{shelves.map(shelf => <SelectItem key={shelf.id} value={shelf.id}>{shelf.name}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-1"><label className="text-sm font-medium">Ngăn</label><Select disabled={disabled || !selectedShelf} value={value || "none"} onValueChange={id => { onPendingChange?.(id === "none" && !!selectedShelf); onChange(id === "none" ? "" : id); }}><SelectTrigger><SelectValue placeholder="Chọn ngăn" /></SelectTrigger><SelectContent><SelectItem value="none">Không chọn ngăn</SelectItem>{bins.map(bin => <SelectItem key={bin.id} value={bin.id}>{bin.name}</SelectItem>)}</SelectContent></Select></div>
    {!disabled && selectedShelf && !value && <p className="text-sm text-amber-700 sm:col-span-2">Chọn ngăn để lưu vị trí trong kệ, hoặc chọn không chọn kệ.</p>}
  </div>;
}
