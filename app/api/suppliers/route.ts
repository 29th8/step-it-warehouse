import { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function isStaff() {
  const session = await getServerSession(authOptions);
  return session?.user?.role === "ADMIN" || session?.user?.role === "USER";
}

export async function GET() {
  if (!await isStaff()) return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  return NextResponse.json({ data: await prisma.supplier.findMany({ orderBy: { name: "asc" } }) });
}

export async function POST(request: Request) {
  if (!await isStaff()) return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return NextResponse.json({ error: "Tên nhà cung cấp không hợp lệ." }, { status: 400 });
  try {
    const supplier = await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'warehouse:suppliers'}))`;
      if (await tx.supplier.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { id: true } })) return null;
      return tx.supplier.create({ data: { name } });
    });
    if (!supplier) return NextResponse.json({ error: "Nhà cung cấp đã tồn tại." }, { status: 409 });
    return NextResponse.json({ data: supplier }, { status: 201 });
  }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "Nhà cung cấp đã tồn tại." }, { status: 409 });
    console.error("Create supplier error", error);
    return NextResponse.json({ error: "Không thể tạo nhà cung cấp." }, { status: 500 });
  }
}
