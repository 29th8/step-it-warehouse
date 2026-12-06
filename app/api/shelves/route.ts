import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const warehouseId = new URL(request.url).searchParams.get("warehouseId");
  if (!warehouseId) return NextResponse.json({ error: "Thiếu kho." }, { status: 400 });
  const shelves = await prisma.shelf.findMany({
    where: { warehouseId }, orderBy: { name: "asc" },
    include: { bins: { orderBy: { name: "asc" }, include: { _count: { select: { assets: { where: { deletedAt: null, parentId: null } } } } } } },
  });
  return NextResponse.json({ data: shelves });
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const warehouseId = typeof body?.warehouseId === "string" ? body.warehouseId : "";
  if (!name || name.length > 100 || !warehouseId) return NextResponse.json({ error: "Tên kệ và kho không hợp lệ." }, { status: 400 });
  try {
    if (!await prisma.warehouse.findUnique({ where: { id: warehouseId }, select: { id: true } })) return NextResponse.json({ error: "Không tìm thấy kho." }, { status: 404 });
    const shelf = await prisma.shelf.create({ data: { name, warehouseId } });
    return NextResponse.json({ data: shelf }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "Tên kệ đã tồn tại trong kho." }, { status: 409 });
    console.error("Create shelf error", error);
    return NextResponse.json({ error: "Không thể tạo kệ." }, { status: 500 });
  }
}
