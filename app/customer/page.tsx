"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, CheckCircle, Package, PackageCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";

type Summary = { total: number; categories: Record<string, number>; statuses: Record<string, number>; trend: { date: string; count: number }[] };
const statusLabels: Record<string, string> = { IN_STOCK: "Trong kho", INSTALLED: "Đã lắp", DEPLOYED: "Đang sử dụng", RENTED: "Đang thuê", HANDED_OVER: "Đã bàn giao", MAINTENANCE: "Bảo trì", FAULTY: "Hỏng", DISPOSED: "Thanh lý", RESERVED: "Đã giữ" };

export default function CustomerDashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { const controller = new AbortController(); fetch("/api/customer/summary", { signal: controller.signal }).then(async response => { if (!response.ok) throw new Error("Không tải được tổng quan."); return response.json(); }).then(setSummary).catch(e => { if (!controller.signal.aborted) setError(e.message); }); return () => controller.abort(); }, []);
  const items = [
    { label: "Tổng thiết bị", value: summary?.total, icon: Package, color: "text-blue-600" },
    { label: "Trong kho", value: summary?.statuses.IN_STOCK, icon: CheckCircle, color: "text-green-600" },
    { label: "Đang sử dụng", value: summary?.statuses.DEPLOYED, icon: Activity, color: "text-blue-600" },
    { label: "Đang thuê", value: summary?.statuses.RENTED, icon: PackageCheck, color: "text-violet-600" },
    { label: "Cần xử lý", value: (summary?.statuses.FAULTY || 0) + (summary?.statuses.MAINTENANCE || 0), icon: AlertTriangle, color: "text-red-600" },
  ];
  const colors = ["#22c55e", "#3b82f6", "#8b5cf6", "#f59e0b", "#ef4444", "#06b6d4", "#f97316"];
  const statusData = Object.entries(summary?.statuses || {}).map(([key, value]) => ({ name: statusLabels[key] || key, value }));
  const categoryData = Object.entries(summary?.categories || {}).map(([name, value]) => ({ name, value }));
  return <main className="min-h-screen space-y-4 bg-slate-50 p-3 sm:p-4 md:space-y-6 md:p-6"><header><h1 className="text-xl font-bold text-slate-900 md:text-2xl">Hệ thống Kho IT - Step Co.</h1></header>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="grid gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-5">{items.map(({ label, value, icon: Icon, color }) => <Link key={label} href="/customer/assets"><Card className="transition-shadow hover:shadow-md"><CardHeader className="flex flex-row items-center justify-between px-4 pb-1 pt-4"><CardTitle className="text-xs font-medium text-slate-500">{label}</CardTitle><Icon className={`h-5 w-5 ${color}`} /></CardHeader><CardContent className="px-4 pb-4"><div className={`text-2xl font-bold ${color}`}>{summary ? value || 0 : "—"}</div></CardContent></Card></Link>)}</div><div className="grid gap-6 lg:grid-cols-3"><Card className="shadow-sm lg:col-span-2"><CardHeader className="pb-2"><CardTitle className="text-base font-bold">Thiết bị nhập kho 7 ngày gần nhất</CardTitle></CardHeader><CardContent><ResponsiveContainer width="100%" height={200}><BarChart data={summary?.trend || []} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}><XAxis dataKey="date" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></CardContent></Card><Card className="shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-base font-bold">Phân bổ trạng thái</CardTitle></CardHeader><CardContent><ResponsiveContainer width="100%" height={200}><PieChart><Pie data={statusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value">{statusData.map((entry, i) => <Cell key={entry.name} fill={colors[i % colors.length]} />)}</Pie><Tooltip /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer></CardContent></Card></div><div className="grid gap-6 lg:grid-cols-3"><Card className="shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-base font-bold">Phân bổ danh mục</CardTitle></CardHeader><CardContent><ResponsiveContainer width="100%" height={200}><BarChart data={categoryData} layout="vertical" margin={{ left: 30 }}><XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="name" width={60} tick={{ fontSize: 10 }} /><Tooltip /><Bar dataKey="value">{categoryData.map((entry, i) => <Cell key={entry.name} fill={colors[i % colors.length]} />)}</Bar></BarChart></ResponsiveContainer></CardContent></Card></div></main>;
}
