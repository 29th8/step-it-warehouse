"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, LoaderCircle, Settings2, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CUSTOMER_EXPORT_COLUMNS, type CustomerExportColumn } from "@/lib/customer-export-columns";

export function CustomerExportDialog({ filterParams, filteredCount, totalCount, categories, statuses }: { filterParams: URLSearchParams; filteredCount: number; totalCount: number; categories: string[]; statuses: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"filtered" | "all" | "custom">("filtered");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [columns, setColumns] = useState<CustomerExportColumn[]>(CUSTOMER_EXPORT_COLUMNS.map(column => column.key));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const exportFile = async () => {
    if (!columns.length) { setError("Vui lòng chọn ít nhất một cột."); return; }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams(scope === "filtered" ? filterParams : undefined);
      params.set("scope", scope); params.set("columns", columns.join(","));
      if (scope === "custom") { for (const value of selectedCategories) params.append("categories", value); for (const value of selectedStatuses) params.append("statuses", value); }
      const response = await fetch(`/api/customer/export?${params}`);
      if (!response.ok) { const data = await response.json().catch(() => null); throw new Error(data?.error || "Không thể xuất Excel."); }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = "thiet-bi.xlsx"; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      setOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể xuất Excel."); }
    finally { setLoading(false); }
  };
  const scopeOptions = [
    { value: "filtered" as const, title: "Theo bộ lọc hiện tại", description: `${filteredCount} thiết bị phù hợp` },
    { value: "all" as const, title: "Tất cả thiết bị của công ty", description: `${totalCount} thiết bị` },
    { value: "custom" as const, title: "Tùy chọn điều kiện xuất", description: "Chọn danh mục và trạng thái cần xuất" },
  ];
  const groups = [
    { label: "Danh mục", values: categories.map(value => ({ value, label: value })), selected: selectedCategories, set: setSelectedCategories },
    { label: "Trạng thái", values: Object.entries(statuses).map(([value, label]) => ({ value, label })), selected: selectedStatuses, set: setSelectedStatuses },
  ];
  const scopeDescription = scope === "filtered" ? `${filteredCount} thiết bị theo bộ lọc hiện tại` : scope === "all" ? `${totalCount} thiết bị của công ty` : `Điều kiện: ${selectedCategories.length || "tất cả"} danh mục, ${selectedStatuses.length || "tất cả"} trạng thái`;

  return (
    <Dialog open={open} onOpenChange={next => { if (!loading) { setOpen(next); if (!next) setError(""); } }}>
      <DialogTrigger asChild><Button variant="outline" className="h-10 w-full bg-white sm:ml-auto sm:w-auto"><Download className="h-4 w-4 text-green-600" /> Export</Button></DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl flex-col gap-0 overflow-hidden bg-white p-0">
        <DialogHeader className="shrink-0 border-b border-slate-100 px-5 py-4 pr-12 sm:px-6"><DialogTitle className="flex items-center gap-2 text-slate-900"><FileSpreadsheet className="h-5 w-5 text-green-600" /> Xuất Excel</DialogTitle><DialogDescription>Chọn phạm vi và các cột cần có trong file.</DialogDescription></DialogHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          <fieldset className="space-y-3"><legend className="text-sm font-bold text-slate-900">Phạm vi xuất</legend><div className="grid gap-2">{scopeOptions.map(option => <label key={option.value} className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${scope === option.value ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}><input type="radio" name="customer-export-scope" value={option.value} checked={scope === option.value} onChange={() => setScope(option.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" /><span className="min-w-0"><span className="block text-sm font-semibold text-slate-800">{option.title}</span><span className="block text-xs text-slate-500">{option.description}</span></span></label>)}</div></fieldset>
          {scope === "custom" && <section className="space-y-5 border-t border-slate-100 pt-5"><div><h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Tags className="h-4 w-4 text-blue-600" /> Điều kiện xuất</h3><p className="mt-1 text-xs text-slate-500">Không chọn trong một nhóm nghĩa là xuất tất cả giá trị của nhóm đó.</p></div>{groups.map(group => <fieldset key={group.label} className="space-y-2"><legend className="text-sm font-semibold text-slate-700">{group.label}</legend><div className="flex items-center justify-end gap-3"><button type="button" disabled={!group.values.length} onClick={() => group.set(group.selected.length === group.values.length ? [] : group.values.map(item => item.value))} className="text-xs font-medium text-blue-600 disabled:text-slate-300">{group.values.length > 0 && group.selected.length === group.values.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}</button></div><div className="grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">{group.values.map(item => <label key={item.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50"><Checkbox checked={group.selected.includes(item.value)} onCheckedChange={checked => group.set(checked === true ? [...group.selected, item.value] : group.selected.filter(value => value !== item.value))} /> <span className="break-words">{item.label}</span></label>)}</div></fieldset>)}</section>}
          <section className="space-y-3 border-t border-slate-100 pt-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Settings2 className="h-4 w-4 text-slate-500" /> Cột xuất</h3><span className="text-xs text-slate-500">{columns.length}/{CUSTOMER_EXPORT_COLUMNS.length} cột</span></div><label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><Checkbox checked={columns.length === CUSTOMER_EXPORT_COLUMNS.length} onCheckedChange={checked => setColumns(checked === true ? CUSTOMER_EXPORT_COLUMNS.map(column => column.key) : [])} /> Chọn tất cả</label><div className="grid gap-1 sm:grid-cols-2">{CUSTOMER_EXPORT_COLUMNS.map(column => <label key={column.key} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50"><Checkbox checked={columns.includes(column.key)} onCheckedChange={checked => setColumns(current => checked === true ? [...current, column.key] : current.filter(key => key !== column.key))} /> {column.label}</label>)}</div></section>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
        <DialogFooter className="shrink-0 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:px-6"><p className="mr-auto text-sm text-slate-500">{scopeDescription}</p><Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Hủy</Button><Button type="button" onClick={exportFile} disabled={loading || !columns.length} className="bg-green-600 text-white hover:bg-green-700">{loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{loading ? "Đang xuất..." : "Xuất Excel"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
