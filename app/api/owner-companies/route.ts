import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (session?.user?.role !== "ADMIN") return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  return NextResponse.json({ data: await prisma.ownerCompany.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) });
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (session?.user?.role !== "ADMIN") return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return NextResponse.json({ error: "Tên chủ sở hữu không hợp lệ." }, { status: 400 });
  try { return NextResponse.json({ data: await prisma.ownerCompany.create({ data: { name } }) }, { status: 201 }); }
  catch { return NextResponse.json({ error: "Không thể tạo chủ sở hữu hoặc tên đã tồn tại." }, { status: 409 }); }
}
