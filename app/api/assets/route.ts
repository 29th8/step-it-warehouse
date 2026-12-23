import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { checkRackOverlap } from "@/lib/rack-utils"; // Đảm bảo bạn đã tạo file này
import { getProductRackUnitHeight } from "@/lib/product-u-height";
import { componentSlotType, getSlotNames } from "@/lib/server-slots";
import { parseDateOnly, parseProcurementInput } from "@/lib/procurement";

function serializeAsset(asset: any): any {
  const product = asset.product
    ? {
      ...asset.product,
      category: asset.product.productCategory?.code || "",
      categoryName: asset.product.productCategory?.name || asset.product.productCategory?.code || "",
    }
    : asset.product;

  return {
    ...asset,
    product,
    parent: asset.parent ? serializeAsset(asset.parent) : asset.parent,
  };
}

function buildJsonExactAttributeFilter(key: string, value: string) {
  const trimmedValue = value.trim();
  const numericValue = Number(trimmedValue);

  if (trimmedValue !== "" && Number.isFinite(numericValue)) {
    return {
      OR: [
        { attributes: { path: [key], equals: trimmedValue } },
        { attributes: { path: [key], equals: numericValue } },
      ],
    };
  }

  return { attributes: { path: [key], equals: trimmedValue } };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    if (searchParams.get("attributeValues") === "true") {
      const category = searchParams.get("category");
      const attributeKey = searchParams.get("attributeKey");
      if (!category || !attributeKey || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(attributeKey)) {
        return NextResponse.json({ error: "Tham số thuộc tính không hợp lệ." }, { status: 400 });
      }

      const products = await prisma.product.findMany({
        where: {
          productCategory: {
            OR: [{ id: category }, { code: category.toUpperCase() }],
          },
        },
        select: { attributes: true },
      });

      const values = new Map<string, string>();
      for (const product of products) {
        const attributes = product.attributes && typeof product.attributes === "object" && !Array.isArray(product.attributes)
          ? product.attributes as Record<string, unknown>
          : null;
        const rawValue = attributes?.[attributeKey];
        if (typeof rawValue !== "string" && typeof rawValue !== "number") continue;

        const value = String(rawValue).trim();
        if (!value) continue;
        const normalizedValue = value.toLocaleLowerCase("vi");
        if (!values.has(normalizedValue)) values.set(normalizedValue, value);
      }

      return NextResponse.json({
        data: Array.from(values.values()).sort((a, b) =>
          a.localeCompare(b, "vi", { numeric: true, sensitivity: "base" })
        ),
      });
    }

    if (type === "available_components") {
      const components = await prisma.asset.findMany({
        where: {
          parentId: null,
          status: "IN_STOCK",
          product: {
            productCategory: { isMain: false }
          }
        },
        include: {
          product: { include: { productCategory: true } }
        },
        orderBy: { product: { name: 'asc' } }
      });
      return NextResponse.json(components.map(serializeAsset));
    }

    if (type === "available_for_rental") {
      const assets = await prisma.asset.findMany({
        where: {
          status: "IN_STOCK",
          parentId: null,
          deletedAt: null
        },
        include: {
          product: { include: { productCategory: true } }
        },
        orderBy: {
          product: { name: "asc" }
        }
      });
      return NextResponse.json(assets.map(serializeAsset));
    }

    // =============================================
    // DYNAMIC FILTER BUILDER
    // =============================================
    const category = searchParams.get("category");
    const vendor = searchParams.get("vendor");
    const generation = searchParams.get("generation");
    const capacity = searchParams.get("capacity");
    const storageInterface = searchParams.get("interface");
    const attrType = searchParams.get("attrType");
    const series = searchParams.get("series");
    const exactAttributeFilters = Array.from(searchParams.entries())
      .filter(([key, value]) => key.startsWith("attr_") && value)
      .map(([key, value]) => ({ key: key.slice(5), value }));
    const containsAttributeFilters = Array.from(searchParams.entries())
      .filter(([key, value]) => key.startsWith("attrLike_") && value)
      .map(([key, value]) => ({ key: key.slice(9), value }));
    const q = searchParams.get("search");
    const limit = searchParams.get("take");
    const isComponent = searchParams.get("component");
    const tabFilter = searchParams.get("tabFilter"); // "main" | "component"

    const whereClause: any = { deletedAt: null };

    // Component mode: only loose, in-stock parts (assembly screen)
    if (isComponent === "true") {
      whereClause.parentId = null;
      whereClause.status = "IN_STOCK";
      if (!category) whereClause.product = { productCategory: { isMain: false } };
    }

    // Tab filter: dùng OR thay vì in để tránh lỗi enum filter trên một số môi trường
    if (tabFilter && !category) {
      if (tabFilter === "main") {
        whereClause.product = { productCategory: { isMain: true } };
      } else if (tabFilter === "component") {
        whereClause.product = { productCategory: { isMain: false } };
      }
    }

    // Warehouse filter
    const warehouseId = searchParams.get("warehouseId");
    if (warehouseId) whereClause.warehouseId = warehouseId;
    const supplierId = searchParams.get("supplierId");
    if (supplierId) whereClause.supplierId = supplierId;
    const dateFrom = searchParams.get("purchaseDateFrom");
    const dateTo = searchParams.get("purchaseDateTo");
    if (dateFrom || dateTo) {
      try {
        const from = dateFrom ? parseDateOnly(dateFrom) : null;
        const to = dateTo ? parseDateOnly(dateTo) : null;
        if (from && to && from > to) throw new Error("Khoảng ngày mua không hợp lệ.");
        whereClause.purchaseDate = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
      } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Ngày mua không hợp lệ." }, { status: 400 }); }
    }
    const shelfBinId = searchParams.get("shelfBinId");
    if (shelfBinId) whereClause.shelfBinId = shelfBinId;
    if (searchParams.get("rootOnly") === "true") whereClause.parentId = null;

    // Parent filter (lấy linh kiện con của một server)
    const parentId = searchParams.get("parentId");
    if (parentId) whereClause.parentId = parentId;

    // Full-text search
    if (q) {
      whereClause.OR = [
        { serialNumber: { contains: q, mode: "insensitive" } },
        { product: { name: { contains: q, mode: "insensitive" } } },
        { product: { modelNumber: { contains: q, mode: "insensitive" } } }
      ];
    }

    // Status filter (chỉ apply khi user chọn cụ thể, không filter mặc định)
    const statusFilter = searchParams.get("status");
    if (statusFilter && statusFilter !== "ALL") {
      if (statusFilter === "WAREHOUSE_STOCK" || statusFilter === "IN_STOCK") {
        if (!whereClause.AND) whereClause.AND = [];
        whereClause.AND.push({
          OR: [
            { status: "IN_STOCK", parentId: null },
            { status: "IN_STOCK", parent: { status: "IN_STOCK" } },
            { status: "INSTALLED", parent: { status: "IN_STOCK" } },
          ],
        });
      } else if (statusFilter === "AVAILABLE_STOCK") {
        whereClause.status = "IN_STOCK";
        whereClause.parentId = null;
      } else if (statusFilter === "NEEDS_ATTENTION") {
        whereClause.status = { in: ["MAINTENANCE", "FAULTY"] };
      } else {
        whereClause.status = statusFilter;
      }
    }

    // Owner filter
    const ownerFilter = searchParams.get("owner");
    if (ownerFilter) {
      whereClause.owner = { contains: ownerFilter, mode: "insensitive" };
    }

    // Product-level filters (category, vendor, JSON attributes)
    if (category || vendor || generation || capacity || storageInterface || attrType || series || exactAttributeFilters.length > 0 || containsAttributeFilters.length > 0) {
      if (!whereClause.product) whereClause.product = {};
      if (!whereClause.product.AND) whereClause.product.AND = [];

      if (category) {
        whereClause.product.productCategory = {
          OR: [{ id: category }, { code: category.toUpperCase() }],
        };
      }
      if (vendor) whereClause.product.vendor = vendor;

      if (generation) whereClause.product.AND.push({ attributes: { path: ["generation"], equals: generation } });
      if (capacity) whereClause.product.AND.push({ attributes: { path: ["capacity"], string_contains: capacity } });
      if (storageInterface) whereClause.product.AND.push({ attributes: { path: ["interface"], equals: storageInterface } });
      if (attrType) whereClause.product.AND.push({ attributes: { path: ["type"], equals: attrType } });
      if (series) whereClause.product.AND.push({ attributes: { path: ["series"], equals: series } });
      for (const filter of exactAttributeFilters) {
        whereClause.product.AND.push(buildJsonExactAttributeFilter(filter.key, filter.value));
      }
      for (const filter of containsAttributeFilters) {
        whereClause.product.AND.push({ attributes: { path: [filter.key], string_contains: filter.value } });
      }

      if (whereClause.product.AND.length === 0) {
        delete whereClause.product.AND;
      }
    }

    if (searchParams.get("categoryCounts") === "true") {
      const groupedAssets = await prisma.asset.groupBy({
        by: ["productId"],
        where: whereClause,
        _count: { _all: true },
      });
      const products = await prisma.product.findMany({
        where: { id: { in: groupedAssets.map((item) => item.productId) } },
        include: { productCategory: true },
      });
      const categoryByProductId = new Map(products.map((product) => [product.id, product.productCategory?.code || ""]));
      const counts = groupedAssets.reduce<Record<string, number>>((acc, item) => {
        const categoryCode = categoryByProductId.get(item.productId);
        if (!categoryCode) return acc;
        acc[categoryCode] = (acc[categoryCode] || 0) + item._count._all;
        return acc;
      }, {});

      return NextResponse.json({ data: counts });
    }

    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "0"); // 0 = no pagination

    const [assets, total] = await prisma.$transaction([
      prisma.asset.findMany({
        where: whereClause,
        include: {
          product: { include: { productCategory: true } }, warehouse: true, rack: true, shelfBin: { include: { shelf: true } },
          parent: { include: { product: { include: { productCategory: true } } } }
        },
        orderBy: { createdAt: "desc" },
        take: pageSize > 0 ? pageSize : (limit ? parseInt(limit) : undefined),
        skip: pageSize > 0 ? (page - 1) * pageSize : 0,
      }),
      prisma.asset.count({ where: whereClause }),
    ]);

    if (pageSize > 0) {
      return NextResponse.json({ data: assets.map(serializeAsset), total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
    }
    return NextResponse.json(assets.map(serializeAsset));

  } catch (error) {
    console.error("GET Assets Error:", error);
    return NextResponse.json({ error: "Lỗi tải dữ liệu" }, { status: 500 });
  }
}

// ============================================================================
// 2. POST: TẠO THIẾT BỊ MỚI (ĐÃ HỢP NHẤT LOGIC MULTI-U)
// ============================================================================
export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const sessionIdentifier = session?.user?.name || (session?.user as any)?.username;

    if (!sessionIdentifier) {
      return NextResponse.json({ error: "Unauthorized. Vui lòng đăng nhập!" }, { status: 401 });
    }

    const currentUser = await prisma.user.findFirst({
      where: { OR: [{ username: sessionIdentifier }, { name: sessionIdentifier }] }
    });

    if (!currentUser) return NextResponse.json({ error: "Tài khoản không tồn tại." }, { status: 404 });
    const userId = currentUser.id;

    const data = await req.json();
    let procurement: ReturnType<typeof parseProcurementInput>;
    try { procurement = parseProcurementInput(data); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Thông tin mua hàng không hợp lệ." }, { status: 400 }); }
    if (procurement.supplierId && !await prisma.supplier.findUnique({ where: { id: procurement.supplierId }, select: { id: true } })) return NextResponse.json({ error: "Nhà cung cấp không tồn tại." }, { status: 400 });

    if (!data.serialNumber || data.serialNumber.trim() === "") {
      return NextResponse.json({ error: "Serial Number không được để trống." }, { status: 400 });
    }

    const cleanSN = data.serialNumber.trim().toUpperCase();

    const selectedProduct = data.productId
      ? await prisma.product.findUnique({
        where: { id: data.productId },
        include: { productCategory: true },
      })
      : null;

    if (!selectedProduct) {
      return NextResponse.json({ error: "Vui lòng chọn sản phẩm hợp lệ." }, { status: 400 });
    }

    const productUHeight = getProductRackUnitHeight(selectedProduct);
    const selectedProductIsMain = selectedProduct.productCategory?.isMain === true;
    const submittedRackUnit = data.rackUnit !== undefined && data.rackUnit !== null && data.rackUnit !== ""
      ? parseInt(data.rackUnit)
      : null;

    if (submittedRackUnit !== null && (!Number.isInteger(submittedRackUnit) || submittedRackUnit < 1)) {
      return NextResponse.json({
        error: "Vị trí U phải là số nguyên lớn hơn hoặc bằng 1."
      }, { status: 400 });
    }

    // 1. KIỂM TRA TRÙNG LẶP SERIAL NUMBER
    const existingAsset = await prisma.asset.findUnique({
      where: { serialNumber: cleanSN }
    });

    if (existingAsset) {
      return NextResponse.json(
        { error: `Serial Number '${cleanSN}' đã tồn tại trong hệ thống.` },
        { status: 409 }
      );
    }

    // ------------------------------------------------------------------------
    // 2. KIỂM TRA TRÙNG LẶP VỊ TRÍ TRÊN RACK (CHỈ CHO DATACENTER)
    // ------------------------------------------------------------------------
    if (selectedProductIsMain && data.rackId && data.rackId !== "none" && submittedRackUnit) {
      const rack = await prisma.rack.findUnique({
        where: { id: data.rackId },
        include: {
          assets: { select: { id: true, rackUnit: true, uHeight: true } }
        }
      });

      if (!rack) {
        return NextResponse.json({ error: "Tủ Rack không tồn tại." }, { status: 404 });
      }

      // Chỉ validate vị trí U cho Rack DATACENTER
      if (rack.type === "DATACENTER" && rack.totalUnits) {
        const newHeight = productUHeight;
        const newUnit = submittedRackUnit;

        // Validate vượt quá chiều cao tủ
        if (newUnit + newHeight - 1 > rack.totalUnits) {
          return NextResponse.json({
            error: `Vị trí vượt quá chiều cao tủ rack (${rack.totalUnits}U)`
          }, { status: 400 });
        }

        // Validate trùng lặp vị trí với thiết bị khác
        const isOverlap = checkRackOverlap(
          newUnit,
          newHeight,
          rack.assets
        );

        if (isOverlap) {
          return NextResponse.json({
            error: "Vị trí U này đang bị chiếm bởi thiết bị khác trong tủ."
          }, { status: 409 });
        }
      }
    }
    // ------------------------------------------------------------------------

    if (data.parentId && selectedProduct?.productCategory?.isMain === true) {
      return NextResponse.json(
        { error: "Thiết bị chính như server/switch/router không thể lắp vào thiết bị cha. Chỉ linh kiện mới được gắn vào server." },
        { status: 400 }
      );
    }

    let parentAsset: any = null;
    if (data.parentId) {
      parentAsset = await prisma.asset.findUnique({
        where: { id: data.parentId },
        include: {
          product: { include: { productCategory: true } },
          components: { select: { id: true, installSlotType: true, installSlotName: true } },
        },
      });
      if (!parentAsset) {
        return NextResponse.json({ error: "Không tìm thấy thiết bị cha." }, { status: 404 });
      }
      if (parentAsset.status !== "IN_STOCK") {
        return NextResponse.json({ error: "Chỉ được lắp linh kiện vào server đang ở trạng thái Trong kho." }, { status: 400 });
      }

      const requiredSlotType = componentSlotType({ product: { category: selectedProduct.productCategory?.code, attributes: selectedProduct.attributes } });
      if (requiredSlotType) {
        const installSlotType = data.installSlotType === "BAY" ? "DRIVE_BAY" : data.installSlotType;
        const installSlotName = data.installSlotName ? String(data.installSlotName).trim() : "";
        if (installSlotType !== requiredSlotType || !installSlotName) {
          return NextResponse.json(
            { error: `${selectedProduct.productCategory?.code === "MEMORY" ? "RAM" : "Ổ cứng"} bắt buộc chọn ${requiredSlotType === "DIMM" ? "DIMM slot" : "Bay ổ cứng"} khi lắp vào server.` },
            { status: 400 }
          );
        }

        const validSlots = getSlotNames(parentAsset.product, requiredSlotType);
        if (!validSlots.includes(installSlotName)) {
          return NextResponse.json({ error: `${installSlotName} không tồn tại trên server cha.` }, { status: 400 });
        }

        const slotInUse = parentAsset.components.some((component: any) =>
          component.installSlotType === requiredSlotType && component.installSlotName === installSlotName
        );
        if (slotInUse) {
          return NextResponse.json({ error: `${installSlotName} đã được sử dụng trên server cha.` }, { status: 409 });
        }
      }
    }

    const selectedBinId = parentAsset?.shelfBinId || (!parentAsset && data.shelfBinId ? data.shelfBinId : null);
    if (!parentAsset && selectedBinId) {
      const bin = await prisma.shelfBin.findUnique({ where: { id: selectedBinId }, include: { shelf: true } });
      if (!bin || bin.shelf.warehouseId !== data.warehouseId) return NextResponse.json({ error: "Ngăn không thuộc kho đã chọn." }, { status: 400 });
      if (data.rackId && data.rackId !== "none") return NextResponse.json({ error: "Không thể chọn đồng thời tủ và ngăn kệ." }, { status: 400 });
    }

    // 3. THỰC THI GIAO DỊCH TẠO ASSET
    const newAsset = await prisma.$transaction(async (tx) => {
      const createData: any = {
        serialNumber: cleanSN,
        status: parentAsset ? "INSTALLED" : (data.status || "IN_STOCK"),
        uHeight: productUHeight,
      };
      if (procurement.supplierId) createData.supplier = { connect: { id: procurement.supplierId } };
      if (procurement.purchaseDate !== undefined) createData.purchaseDate = procurement.purchaseDate;
      if (procurement.purchasePrice !== undefined) createData.purchasePrice = procurement.purchasePrice;
      if (procurement.warrantyMonths !== undefined) createData.warrantyMonths = procurement.warrantyMonths;
      if (procurement.warrantyExpiry !== undefined) createData.warrantyExpiry = procurement.warrantyExpiry;

      if (data.notes) createData.notes = data.notes;
      if (data.owner !== undefined) {
        const ownerName = typeof data.owner === "string" ? data.owner.trim() : "";
        createData.owner = ownerName || null;
        if (ownerName) {
          const ownerCompany = await tx.ownerCompany.upsert({ where: { name: ownerName }, create: { name: ownerName }, update: {} });
          createData.ownerCompany = { connect: { id: ownerCompany.id } };
        }
      }
      if (data.productId) createData.product = { connect: { id: data.productId } };
      if (selectedBinId) createData.shelfBin = { connect: { id: selectedBinId } };
      if (parentAsset) {
        createData.warehouse = { connect: { id: parentAsset.warehouseId } };
      } else if (data.warehouseId) {
        createData.warehouse = { connect: { id: data.warehouseId } };
      }

      if (parentAsset) {
        if (parentAsset.rackId) createData.rack = { connect: { id: parentAsset.rackId } };
      } else if (data.rackId && data.rackId !== "none") {
        createData.rack = { connect: { id: data.rackId } };
        if (selectedProductIsMain && submittedRackUnit) {
          createData.rackUnit = submittedRackUnit;
        }
      }

      if (data.parentId) {
        createData.parent = { connect: { id: data.parentId } };
        const requiredSlotType = componentSlotType({ product: { category: selectedProduct.productCategory?.code, attributes: selectedProduct.attributes } });
        if (requiredSlotType) {
          createData.installSlotType = requiredSlotType;
          createData.installSlotName = String(data.installSlotName).trim();
        }
      }

      const asset = await tx.asset.create({
        data: createData,
      });

      await tx.stockMovement.create({
        data: {
          type: "IMPORT",
          note: `Nhập mới thiết bị: ${cleanSN}.${selectedProductIsMain ? ` Chiều cao: ${createData.uHeight}U.` : ""}`,
          asset: { connect: { id: asset.id } },
          user: { connect: { id: userId } }
        },
      });

      return asset;
    });

    return NextResponse.json(newAsset, { status: 201 });

  } catch (error: any) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: "Serial Number này đã tồn tại (Lỗi trùng lặp)." },
        { status: 409 }
      );
    }

    console.error("POST Asset Error:", error);
    return NextResponse.json({ error: "Lỗi hệ thống khi tạo thiết bị." }, { status: 500 });
  }
}
