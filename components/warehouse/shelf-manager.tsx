"use client";

import { useCallback, useEffect, useState } from "react";
import { Layers, MoreHorizontal, Pencil, Plus, Server, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AssetTable, type AssetTableRow } from "@/components/inventory/asset-table";
import { makeShelfBinNames, shelfBinKey } from "@/lib/shelf-bin-range";

type Bin = { id: string; name: string; _count: { assets: number } };
type Shelf = { id: string; name: string; bins: Bin[] };
type Form = { kind: "shelf" | "bin"; id?: string; shelfId?: string; name: string };

export function ShelfManager({ warehouseId }: { warehouseId: string }) {
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [batch, setBatch] = useState<{ shelf: Shelf; prefix: string; start: string; end: string; width: string } | null>(null);
  const [selected, setSelected] = useState<{ shelf: string; bin: Bin } | null>(null);
  const [activeShelfId, setActiveShelfId] = useState<string | null>(null);
  const [assets, setAssets] = useState<AssetTableRow[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  let preview: string[] = [];
  let batchError = "";
  if (batch) {
    try { preview = makeShelfBinNames(batch.prefix, Number(batch.start), Number(batch.end), Number(batch.width)); }
    catch (e) { batchError = e instanceof Error ? e.message : "Dữ liệu không hợp lệ."; }
  }
  const existingNames = new Set(batch?.shelf.bins.map(bin => shelfBinKey(bin.name)));
  const activeShelf = shelves.find(shelf => shelf.id === activeShelfId);
  const sortedBins = [...(activeShelf?.bins || [])].sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true, sensitivity: "base" }));
  const loadShelves = useCallback(async () => {
    try {
      const response = await fetch(`/api/shelves?warehouseId=${encodeURIComponent(warehouseId)}`);
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không tải được kệ.");
      setShelves(json.data); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Không tải được kệ."); }
  }, [warehouseId]);
  useEffect(() => { void loadShelves(); }, [loadShelves]);
  const loadAssets = useCallback(async () => {
    if (!selected) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/assets?shelfBinId=${encodeURIComponent(selected.bin.id)}&rootOnly=true&page=${page}&pageSize=20`);
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không tải được thiết bị.");
      setAssets(json.data); setPages(Math.max(1, json.totalPages));
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không tải được thiết bị."); }
    finally { setLoading(false); }
  }, [selected, page]);
  useEffect(() => { void loadAssets(); }, [loadAssets]);
  const save = async () => {
    if (!form || !form.name.trim()) return;
    setSaving(true);
    const url = form.id ? (form.kind === "shelf" ? `/api/shelves/${form.id}` : `/api/shelf-bins/${form.id}`) : (form.kind === "shelf" ? "/api/shelves" : `/api/shelves/${form.shelfId}/bins`);
    try {
      const response = await fetch(url, { method: form.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: form.name.trim(), warehouseId }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không thể lưu.");
      setForm(null); await loadShelves(); toast.success("Đã lưu.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không thể lưu."); }
    finally { setSaving(false); }
  };
  const remove = async (kind: "shelf" | "bin", id: string, name: string) => {
    if (!window.confirm(`Xóa ${kind === "shelf" ? "kệ" : "ngăn"} ${name}?`)) return;
    try {
      const response = await fetch(kind === "shelf" ? `/api/shelves/${id}` : `/api/shelf-bins/${id}`, { method: "DELETE" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không thể xóa.");
      if (selected?.bin.id === id || (kind === "shelf" && activeShelfId === id)) setSelected(null);
      if (kind === "shelf" && activeShelfId === id) setActiveShelfId(null);
      await loadShelves(); toast.success("Đã xóa.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không thể xóa."); }
  };
  const saveBatch = async () => {
    if (!batch || batchError || saving) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/shelves/${batch.shelf.id}/bins/batch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefix: batch.prefix, start: Number(batch.start), end: Number(batch.end), width: Number(batch.width) }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không thể tạo ngăn.");
      setBatch(null); await loadShelves(); toast.success(`Đã tạo ${json.created} ngăn; bỏ qua ${json.skipped} ngăn đã tồn tại.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Không thể tạo ngăn."); }
    finally { setSaving(false); }
  };
  const menu = (label: string, items: { label: string; icon: React.ReactNode; action: () => void; destructive?: boolean }[]) => <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" title={label} aria-label={label}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="z-50 bg-white">{items.map(item => <DropdownMenuItem key={item.label} onSelect={item.action} className={item.destructive ? "cursor-pointer gap-2 text-red-600 focus:bg-red-50 focus:text-red-700" : "cursor-pointer gap-2"}>{item.icon}{item.label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
  return <section className="space-y-3 border-t border-slate-200 pt-5">
    <div><h2 className="text-lg font-bold text-slate-900">Kệ và ngăn</h2><p className="text-sm text-slate-500">{shelves.length} kệ</p></div>
    <div className="flex justify-end"><Button size="sm" className="w-full bg-blue-600 text-white shadow-sm hover:bg-blue-700 sm:w-auto" onClick={() => setForm({ kind: "shelf", name: "" })}><Plus className="h-4 w-4" /> Thêm kệ</Button></div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
      <Table><TableHeader className="bg-slate-50/70"><TableRow><TableHead>Tên kệ</TableHead><TableHead className="text-center">Số ngăn</TableHead><TableHead className="text-center">Số thiết bị</TableHead><TableHead className="w-20 text-right">Hành động</TableHead></TableRow></TableHeader><TableBody>
        {shelves.length === 0 ? <TableRow><TableCell colSpan={4} className="py-8 text-center italic text-slate-400">Chưa có kệ trong kho này.</TableCell></TableRow> : shelves.map(shelf => <TableRow key={shelf.id} className={activeShelfId === shelf.id ? "bg-blue-50/40" : "hover:bg-slate-50/50"}><TableCell><button type="button" className="break-words text-left font-medium text-blue-600 hover:underline" aria-expanded={activeShelfId === shelf.id} onClick={() => { setActiveShelfId(activeShelfId === shelf.id ? null : shelf.id); setSelected(null); }}>{shelf.name}</button></TableCell><TableCell className="text-center"><Badge variant="secondary" className="bg-slate-100 text-slate-700"><Layers className="mr-1.5 h-3 w-3 text-slate-500" />{shelf.bins.length}</Badge></TableCell><TableCell className="text-center"><Badge variant="secondary" className="bg-slate-100 text-slate-700"><Server className="mr-1.5 h-3 w-3 text-slate-500" />{shelf.bins.reduce((total, bin) => total + bin._count.assets, 0)}</Badge></TableCell><TableCell className="text-right">{menu(`Thao tác kệ ${shelf.name}`, [{ label: "Thêm ngăn", icon: <Plus className="h-4 w-4" />, action: () => setForm({ kind: "bin", shelfId: shelf.id, name: "" }) }, { label: "Tạo nhiều ngăn", icon: <Layers className="h-4 w-4" />, action: () => setBatch({ shelf, prefix: "", start: "1", end: "10", width: "1" }) }, { label: "Đổi tên", icon: <Pencil className="h-4 w-4" />, action: () => setForm({ kind: "shelf", id: shelf.id, name: shelf.name }) }, { label: "Xóa", icon: <Trash2 className="h-4 w-4" />, action: () => void remove("shelf", shelf.id, shelf.name), destructive: true }])}</TableCell></TableRow>)}
      </TableBody></Table>
    </div>
    {activeShelf && <div className="space-y-3 pt-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-slate-900">Ngăn trong {activeShelf.name}</h3><p className="text-sm text-slate-500">{activeShelf.bins.length} ngăn</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setBatch({ shelf: activeShelf, prefix: "", start: "1", end: "10", width: "1" })}><Layers className="h-4 w-4" /> Tạo nhiều ngăn</Button><Button size="sm" onClick={() => setForm({ kind: "bin", shelfId: activeShelf.id, name: "" })}><Plus className="h-4 w-4" /> Thêm ngăn</Button></div></div><div className="overflow-hidden rounded-lg border bg-white shadow-sm"><Table><TableHeader className="bg-slate-50/70"><TableRow><TableHead>Tên ngăn</TableHead><TableHead className="text-center">Số thiết bị</TableHead><TableHead className="w-20 text-right">Hành động</TableHead></TableRow></TableHeader><TableBody>{sortedBins.length === 0 ? <TableRow><TableCell colSpan={3} className="py-8 text-center italic text-slate-400">Chưa có ngăn trong kệ này.</TableCell></TableRow> : sortedBins.map(bin => <TableRow key={bin.id} className={selected?.bin.id === bin.id ? "bg-blue-50/40" : "hover:bg-slate-50/50"}><TableCell><button type="button" className="break-words text-left font-medium text-blue-600 hover:underline" onClick={() => { setSelected({ shelf: activeShelf.name, bin }); setPage(1); setAssets([]); }}>{bin.name}</button></TableCell><TableCell className="text-center"><Badge variant="secondary" className="bg-slate-100 text-slate-700"><Server className="mr-1.5 h-3 w-3 text-slate-500" />{bin._count.assets}</Badge></TableCell><TableCell className="text-right">{menu(`Thao tác ngăn ${bin.name}`, [{ label: "Đổi tên", icon: <Pencil className="h-4 w-4" />, action: () => setForm({ kind: "bin", id: bin.id, name: bin.name }) }, { label: "Xóa", icon: <Trash2 className="h-4 w-4" />, action: () => void remove("bin", bin.id, bin.name), destructive: true }])}</TableCell></TableRow>)}</TableBody></Table></div></div>}
    {selected && <div className="space-y-3"><div className="flex items-center justify-between"><h3 className="font-semibold">{selected.shelf} / {selected.bin.name}</h3><Button variant="ghost" size="sm" onClick={() => setSelected(null)}>Đóng</Button></div><AssetTable data={assets} loading={loading} onRefresh={() => { void loadAssets(); void loadShelves(); }} />{pages > 1 && <div className="flex items-center justify-end gap-3"><Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>Trước</Button><span className="text-sm">Trang {page} / {pages}</span><Button variant="outline" size="sm" disabled={page >= pages || loading} onClick={() => setPage(p => p + 1)}>Sau</Button></div>}</div>}
    <Dialog open={!!form} onOpenChange={open => { if (!open) setForm(null); }}><DialogContent><DialogHeader><DialogTitle>{form?.id ? "Đổi tên" : "Thêm"} {form?.kind === "shelf" ? "kệ" : "ngăn"}</DialogTitle></DialogHeader><form onSubmit={event => { event.preventDefault(); void save(); }} className="space-y-4"><label className="block text-sm font-medium" htmlFor="shelf-name">Tên {form?.kind === "shelf" ? "kệ" : "ngăn"}</label><Input id="shelf-name" autoFocus maxLength={100} required value={form?.name || ""} onChange={event => setForm(current => current ? { ...current, name: event.target.value } : null)} /><DialogFooter><Button type="button" variant="outline" onClick={() => setForm(null)}>Hủy</Button><Button disabled={saving} type="submit">Lưu</Button></DialogFooter></form></DialogContent></Dialog>
    <Dialog open={!!batch} onOpenChange={open => { if (!open && !saving) setBatch(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Tạo nhiều ngăn: {batch?.shelf.name}</DialogTitle></DialogHeader>{batch && <form className="space-y-4" onSubmit={event => { event.preventDefault(); void saveBatch(); }}><div className="grid grid-cols-2 gap-3"><div className="space-y-1"><label htmlFor="bin-prefix" className="text-sm font-medium">Tiền tố</label><Input id="bin-prefix" placeholder="Ví dụ: A" maxLength={94} value={batch.prefix} onChange={event => setBatch({ ...batch, prefix: event.target.value })} /></div><div className="space-y-1"><label htmlFor="bin-width" className="text-sm font-medium">Số chữ số</label><Input id="bin-width" type="number" min={1} max={6} required value={batch.width} onChange={event => setBatch({ ...batch, width: event.target.value })} /></div><div className="space-y-1"><label htmlFor="bin-start" className="text-sm font-medium">Từ số</label><Input id="bin-start" type="number" min={1} max={999999} required value={batch.start} onChange={event => setBatch({ ...batch, start: event.target.value })} /></div><div className="space-y-1"><label htmlFor="bin-end" className="text-sm font-medium">Đến số</label><Input id="bin-end" type="number" min={1} max={999999} required value={batch.end} onChange={event => setBatch({ ...batch, end: event.target.value })} /></div></div>{batchError ? <p role="alert" className="text-sm text-red-700">{batchError}</p> : <div><p className="mb-2 text-sm font-medium">Xem trước: {preview.length} ngăn, {preview.filter(name => existingNames.has(shelfBinKey(name))).length} đã tồn tại</p><div className="max-h-40 overflow-y-auto rounded-md border p-2 text-sm leading-7">{preview.map(name => <span key={name} className={`mr-2 inline-block ${existingNames.has(shelfBinKey(name)) ? "text-amber-700 line-through" : "text-slate-800"}`}>{name}</span>)}</div></div>}<DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={() => setBatch(null)}>Hủy</Button><Button type="submit" disabled={saving || !!batchError}>Tạo ngăn</Button></DialogFooter></form>}</DialogContent></Dialog>
  </section>;
}
