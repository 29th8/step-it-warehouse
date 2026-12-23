import { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function isStaff() {
  const session = await getServerSession(authOptions);
  return session?.user?.role === "ADMIN" || session?.user?.role === "USER";
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await isStaff()) return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return NextResponse.json({ error: "Tên nhà cung cấp không hợp lệ." }, { status: 400 });
  try {
    const supplier = await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'warehouse:suppliers'}))`;
      if (await tx.supplier.findFirst({ where: { id: { not: id }, name: { equals: name, mode: "insensitive" } }, select: { id: true } })) return null;
      return tx.supplier.update({ where: { id }, data: { name } });
    });
    if (!supplier) return NextResponse.json({ error: "Nhà cung cấp đã tồn tại." }, { status: 409 });
    return NextResponse.json({ data: supplier });
  }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "Nhà cung cấp đã tồn tại." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return NextResponse.json({ error: "Không tìm thấy nhà cung cấp." }, { status: 404 });
    return NextResponse.json({ error: "Không thể cập nhật nhà cung cấp." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await isStaff()) return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  const { id } = await params;
  try { await prisma.supplier.delete({ where: { id } }); return NextResponse.json({ message: "Đã xóa nhà cung cấp." }); }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return NextResponse.json({ error: "Nhà cung cấp đang gắn với thiết bị, không thể xóa." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return NextResponse.json({ error: "Không tìm thấy nhà cung cấp." }, { status: 404 });
    return NextResponse.json({ error: "Không thể xóa nhà cung cấp." }, { status: 500 });
  }
}
