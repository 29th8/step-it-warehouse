import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = 20;
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          ownerCompanyId: true,
          isActive: true,
          createdAt: true,
        },
      }),
      prisma.user.count(),
    ]);

    return NextResponse.json({ data: users, total, page, limit });
  } catch (error: any) {
    console.error("GET USERS ERROR:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const currentUser = session?.user as any;

    if (!currentUser || currentUser.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized. Admin only." }, { status: 403 });
    }

    const { username, password, name, role, ownerCompanyId } = await req.json();

    if (!username || !password || !name || !role) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (!["ADMIN", "USER", "CUSTOMER"].includes(role)) return NextResponse.json({ error: "Vai trò không hợp lệ." }, { status: 400 });
    if (role === "CUSTOMER" && (typeof ownerCompanyId !== "string" || !await prisma.ownerCompany.findUnique({ where: { id: ownerCompanyId } }))) return NextResponse.json({ error: "Vui lòng chọn chủ sở hữu hợp lệ." }, { status: 400 });

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    // Check if username already exists
    const existingUser = await prisma.user.findUnique({
      where: { username },
    });

    if (existingUser) {
      return NextResponse.json({ error: "Username already exists" }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { username, passwordHash, name, role, ownerCompanyId: role === "CUSTOMER" ? ownerCompanyId : null },
      });

      await tx.stockMovement.create({
        data: {
          type: "CREATE_USER",
          note: `Tạo tài khoản người dùng: ${username}`,
          userId: currentUser.id,
          targetUserId: user.id,
        },
      });

      return user;
    });

    const { passwordHash: _, ...userWithoutPassword } = newUser;
    return NextResponse.json(userWithoutPassword, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
