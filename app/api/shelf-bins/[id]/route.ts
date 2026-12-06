import { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { shelfBinKey } from "@/lib/shelf-bin-range";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getServerSession(authOptions))?.user?.id) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return NextResponse.json({ error: "Tên ngăn không hợp lệ." }, { status: 400 });
  try {
    const bin = await prisma.$transaction(async tx => {
      const current = await tx.shelfBin.findUnique({ where: { id }, select: { shelfId: true } });
      if (!current) return { missing: true as const };
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${current.shelfId}))`;
      const existing = await tx.shelfBin.findMany({ where: { shelfId: current.shelfId, id: { not: id } }, select: { name: true } });
      if (existing.some(item => shelfBinKey(item.name) === shelfBinKey(name))) return { duplicate: true as const };
      return { data: await tx.shelfBin.update({ where: { id }, data: { name } }) };
    });
    if ("missing" in bin) return NextResponse.json({ error: "Không tìm thấy ngăn." }, { status: 404 });
    if ("duplicate" in bin) return NextResponse.json({ error: "Ngăn tương đương đã tồn tại trong kệ (ví dụ A1 và A01)." }, { status: 409 });
    return NextResponse.json(bin);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "Tên ngăn đã tồn tại trong kệ." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return NextResponse.json({ error: "Không tìm thấy ngăn." }, { status: 404 });
    return NextResponse.json({ error: "Không thể cập nhật ngăn." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getServerSession(authOptions))?.user?.id) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const { id } = await params;
  try {
    await prisma.shelfBin.delete({ where: { id } });
    return NextResponse.json({ message: "Đã xóa ngăn." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return NextResponse.json({ error: "Ngăn còn thiết bị hoặc dữ liệu khôi phục, không thể xóa." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return NextResponse.json({ error: "Không tìm thấy ngăn." }, { status: 404 });
    return NextResponse.json({ error: "Không thể xóa ngăn." }, { status: 500 });
  }
}
