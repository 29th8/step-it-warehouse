import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { shelfBinKey } from "@/lib/shelf-bin-range";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return NextResponse.json({ error: "Tên ngăn không hợp lệ." }, { status: 400 });
  try {
    if (!await prisma.shelf.findUnique({ where: { id }, select: { id: true } })) return NextResponse.json({ error: "Không tìm thấy kệ." }, { status: 404 });
    const bin = await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
      const existing = await tx.shelfBin.findMany({ where: { shelfId: id }, select: { name: true } });
      if (existing.some(item => shelfBinKey(item.name) === shelfBinKey(name))) return null;
      return tx.shelfBin.create({ data: { name, shelfId: id } });
    });
    if (!bin) return NextResponse.json({ error: "Ngăn tương đương đã tồn tại trong kệ (ví dụ A1 và A01)." }, { status: 409 });
    return NextResponse.json({ data: bin }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "Tên ngăn đã tồn tại trong kệ." }, { status: 409 });
    console.error("Create shelf bin error", error);
    return NextResponse.json({ error: "Không thể tạo ngăn." }, { status: 500 });
  }
}
