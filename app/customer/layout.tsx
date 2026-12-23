"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { ChevronDown, ChevronLeft, ChevronRight, KeyRound, LayoutDashboard, LogOut, Server } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const links = [{ href: "/customer", label: "Dashboard", icon: LayoutDashboard }, { href: "/customer/assets", label: "Thiết bị", icon: Server }];

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const { data: session } = useSession();
  const displayName = session?.user?.name || "Khách hàng";
  const avatarLetter = Array.from(displayName.trim())[0]?.toLocaleUpperCase("vi") || "K";
  const changePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(""); setPasswordSuccess("");
    if (newPassword !== confirmation) { setPasswordError("Xác nhận mật khẩu mới chưa khớp."); return; }
    setSaving(true);
    try {
      const response = await fetch("/api/profile/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword, newPassword }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không thể đổi mật khẩu.");
      setCurrentPassword(""); setNewPassword(""); setConfirmation(""); setPasswordSuccess("Đã đổi mật khẩu thành công.");
    } catch (error) { setPasswordError(error instanceof Error ? error.message : "Không thể đổi mật khẩu."); }
    finally { setSaving(false); }
  };
  return <div className="min-h-screen bg-slate-50 md:flex">
    <aside className={`relative border-b border-slate-200 bg-white md:min-h-screen md:shrink-0 md:border-b-0 md:border-r ${collapsed ? "md:w-16" : "md:w-60"}`}>
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-3"><Image src="/step-logo.png" alt="STEP IT" width={38} height={38} className="shrink-0 rounded-md" /><span className={`text-lg font-bold text-slate-900 ${collapsed ? "md:hidden" : ""}`}>Step-IT</span></div>
      <button type="button" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"} aria-expanded={!collapsed} title={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"} className="absolute -right-3 top-12 z-10 hidden h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 md:flex">{collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}</button>
      <nav aria-label="Điều hướng khách hàng" className="flex gap-1 p-2 md:flex-col">{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} title={label} aria-label={label} aria-current={pathname === href ? "page" : undefined} className={`flex min-h-11 flex-1 items-center gap-3 rounded-md px-3 text-sm font-medium md:flex-none ${collapsed ? "md:justify-center md:px-0" : ""} ${pathname === href ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50"}`}><Icon className="h-5 w-5 shrink-0" /><span className={collapsed ? "md:hidden" : ""}>{label}</span></Link>)}</nav>
    </aside>
    <div className="min-w-0 flex-1"><header className="flex h-16 items-center justify-end border-b border-slate-200 bg-white px-3 sm:px-6"><DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="Menu tài khoản" title={displayName} className="flex max-w-full items-center gap-3 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors hover:border-slate-200 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{avatarLetter}</span><span className="min-w-0 max-w-[min(55vw,240px)]"><span className="block truncate text-sm font-semibold text-slate-800">{displayName}</span><span className="block text-xs text-slate-500">Khách hàng</span></span><ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-2rem)] border-slate-200 bg-white"><DropdownMenuLabel className="px-3 py-2 font-normal"><span className="block break-words text-sm font-semibold text-slate-900">{displayName}</span>{session?.user?.username && <span className="mt-1 block break-all text-xs text-slate-500">{session.user.username}</span>}</DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem className="cursor-pointer gap-2 px-3 py-2" onSelect={() => setPasswordOpen(true)}><KeyRound className="h-4 w-4 text-slate-500" /> Đổi mật khẩu</DropdownMenuItem><DropdownMenuItem className="cursor-pointer gap-2 px-3 py-2 text-red-600 focus:bg-red-50 focus:text-red-700" onSelect={() => signOut({ callbackUrl: "/login" })}><LogOut className="h-4 w-4" /> Đăng xuất</DropdownMenuItem></DropdownMenuContent></DropdownMenu></header>{children}</div>
    <Dialog open={passwordOpen} onOpenChange={open => { if (saving) return; setPasswordOpen(open); if (!open) { setCurrentPassword(""); setNewPassword(""); setConfirmation(""); setPasswordError(""); setPasswordSuccess(""); } }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Đổi mật khẩu</DialogTitle></DialogHeader><form onSubmit={changePassword} className="space-y-4"><div className="space-y-2"><label htmlFor="customer-current-password" className="text-sm font-medium">Mật khẩu hiện tại</label><Input id="customer-current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /></div><div className="space-y-2"><label htmlFor="customer-new-password" className="text-sm font-medium">Mật khẩu mới</label><Input id="customer-new-password" type="password" autoComplete="new-password" minLength={6} required value={newPassword} onChange={event => setNewPassword(event.target.value)} /></div><div className="space-y-2"><label htmlFor="customer-confirm-password" className="text-sm font-medium">Xác nhận mật khẩu mới</label><Input id="customer-confirm-password" type="password" autoComplete="new-password" minLength={6} required value={confirmation} onChange={event => setConfirmation(event.target.value)} /></div>{passwordError && <p role="alert" className="text-sm text-red-700">{passwordError}</p>}{passwordSuccess && <p role="status" className="text-sm text-green-700">{passwordSuccess}</p>}<DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={() => { setPasswordOpen(false); setCurrentPassword(""); setNewPassword(""); setConfirmation(""); setPasswordError(""); setPasswordSuccess(""); }}>Đóng</Button><Button type="submit" disabled={saving}><KeyRound className="h-4 w-4" />{saving ? "Đang đổi..." : "Đổi mật khẩu"}</Button></DialogFooter></form></DialogContent></Dialog>
  </div>;
}
