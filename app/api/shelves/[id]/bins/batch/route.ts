import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { makeShelfBinNames, shelfBinKey } from "@/lib/shelf-bin-range";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getServerSession(authOptions))?.user?.id) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  let names: string[];
  try { names = makeShelfBinNames(body?.prefix, body?.start, body?.end, body?.width); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Dữ liệu không hợp lệ." }, { status: 400 }); }
  try {
    if (!await prisma.shelf.findUnique({ where: { id }, select: { id: true } })) return NextResponse.json({ error: "Không tìm thấy kệ." }, { status: 404 });
    const result = await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
      const existing = await tx.shelfBin.findMany({ where: { shelfId: id }, select: { name: true } });
      const keys = new Set(existing.map(item => shelfBinKey(item.name)));
      const unique = names.filter(name => { const key = shelfBinKey(name); if (keys.has(key)) return false; keys.add(key); return true; });
      return tx.shelfBin.createMany({ data: unique.map(name => ({ name, shelfId: id })), skipDuplicates: true });
    });
    return NextResponse.json({ created: result.count, skipped: names.length - result.count });
  } catch (error) {
    console.error("Create shelf bins error", error);
    return NextResponse.json({ error: "Không thể tạo ngăn." }, { status: 500 });
  }
}
