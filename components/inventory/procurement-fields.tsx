"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { calculateWarrantyExpiry } from "@/lib/procurement";

export type ProcurementForm = { supplierId: string; purchaseDate: string; purchasePrice: string; warrantyMonths: string; warrantyExpiry: string };
type Supplier = { id: string; name: string };

export function ProcurementFields({ value, onChange }: { value: ProcurementForm; onChange: (next: ProcurementForm) => void }) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [manualExpiry, setManualExpiry] = useState(() => {
    if (!value.warrantyExpiry) return false;
    try { return !value.purchaseDate || value.warrantyMonths === "" || calculateWarrantyExpiry(value.purchaseDate, Number(value.warrantyMonths)) !== value.warrantyExpiry; }
    catch { return true; }
  });
  const load = async () => {
    const response = await fetch("/api/suppliers");
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || "Không tải được nhà cung cấp.");
    setSuppliers(json.data);
  };
  useEffect(() => { void load().catch(error => toast.error(error.message)); }, []);
  const updateDates = (next: ProcurementForm) => {
    if (!manualExpiry) {
      try { next.warrantyExpiry = next.purchaseDate && next.warrantyMonths !== "" ? calculateWarrantyExpiry(next.purchaseDate, Number(next.warrantyMonths)) : ""; }
      catch { next.warrantyExpiry = ""; }
    }
    onChange(next);
  };
  const saveSupplier = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(editing ? `/api/suppliers/${encodeURIComponent(value.supplierId)}` : "/api/suppliers", { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không thể lưu nhà cung cấp.");
      await load(); onChange({ ...value, supplierId: json.data.id }); setName(""); setEditing(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Không thể lưu nhà cung cấp."); }
    finally { setBusy(false); }
  };
  const deleteSupplier = async () => {
    const selected = suppliers.find(item => item.id === value.supplierId);
    if (!selected || !window.confirm(`Xóa nhà cung cấp ${selected.name}?`)) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/suppliers/${encodeURIComponent(selected.id)}`, { method: "DELETE" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không thể xóa nhà cung cấp.");
      await load(); onChange({ ...value, supplierId: "" }); setName(""); setEditing(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Không thể xóa nhà cung cấp."); }
    finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-md border border-slate-200 bg-slate-50/50 p-4 [&_input]:font-normal [&_label]:text-slate-700"><h3 className="text-sm font-semibold text-slate-800">Thông tin mua hàng và bảo hành</h3><div className="space-y-2"><label className="text-sm font-medium">Nhà cung cấp</label><div className="flex gap-2"><Select value={value.supplierId || "__none__"} onValueChange={id => { onChange({ ...value, supplierId: id === "__none__" ? "" : id }); setEditing(false); setName(""); }}><SelectTrigger className="min-w-0 flex-1 bg-white"><SelectValue placeholder="Chọn nhà cung cấp" /></SelectTrigger><SelectContent><SelectItem value="__none__">Chưa chọn</SelectItem>{suppliers.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select><Button type="button" variant="outline" size="icon" title="Đổi tên nhà cung cấp" aria-label="Đổi tên nhà cung cấp" disabled={!value.supplierId || busy} onClick={() => { setEditing(true); setName(suppliers.find(item => item.id === value.supplierId)?.name || ""); }}><Pencil className="h-4 w-4" /></Button><Button type="button" variant="outline" size="icon" title="Xóa nhà cung cấp" aria-label="Xóa nhà cung cấp" disabled={!value.supplierId || busy} onClick={() => void deleteSupplier()}><Trash2 className="h-4 w-4" /></Button></div><div className="flex gap-2"><Input aria-label={editing ? "Tên nhà cung cấp mới" : "Tên nhà cung cấp"} placeholder={editing ? "Tên mới" : "Thêm nhà cung cấp"} value={name} onChange={event => setName(event.target.value)} maxLength={100} className="bg-white" /><Button type="button" variant="outline" disabled={busy || !name.trim()} onClick={() => void saveSupplier()}><Plus className="h-4 w-4" />{editing ? "Lưu tên" : "Thêm"}</Button>{editing && <Button type="button" variant="ghost" onClick={() => { setEditing(false); setName(""); }}>Hủy</Button>}</div></div><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm font-medium">Ngày mua<Input type="date" value={value.purchaseDate} onChange={event => updateDates({ ...value, purchaseDate: event.target.value })} className="bg-white" /></label><label className="space-y-1 text-sm font-medium">Giá mua (VND)<Input type="number" min="0" step="0.01" value={value.purchasePrice} onChange={event => onChange({ ...value, purchasePrice: event.target.value })} className="bg-white" /></label><label className="space-y-1 text-sm font-medium">Bảo hành (tháng)<Input type="number" min="0" max="1200" step="1" value={value.warrantyMonths} onChange={event => updateDates({ ...value, warrantyMonths: event.target.value })} className="bg-white" /></label><label className="space-y-1 text-sm font-medium">Ngày hết hạn bảo hành<Input type="date" value={value.warrantyExpiry} onChange={event => { setManualExpiry(Boolean(event.target.value)); onChange({ ...value, warrantyExpiry: event.target.value }); }} className="bg-white" /></label></div></section>;
}
