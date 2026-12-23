import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import ExcelJS from "exceljs";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getProductRackUnitHeight } from "@/lib/product-u-height";
import { componentSlotType, getSlotNames, validateComponentCompatibility } from "@/lib/server-slots";
import { checkRackOverlap } from "@/lib/rack-utils";
import { parseProcurementInput } from "@/lib/procurement";

const HEADER_ALIASES: Record<string, string[]> = {
    serialNumber: ["Số serial", "SerialNumber", "Serial Number", "SN"],
    productModel: ["Mã sản phẩm", "ProductModel", "Product Model", "Model"],
    warehouseName: ["Tên kho", "WarehouseName", "Warehouse Name", "Kho"],
    rackName: ["Tên rack", "RackName", "Rack Name", "Rack"],
    rackUnit: ["Vị trí U", "RackUnit", "Rack Unit", "U"],
    uHeight: ["Chiều cao U", "UHeight", "U Height"],
    status: ["Trạng thái", "Status"],
    parentSerial: ["Serial thiết bị cha", "ParentSerial", "Parent Serial", "Serial server cha"],
    installSlotType: ["Loại slot", "SlotType", "InstallSlotType", "Loại DIMM/Bay"],
    installSlotName: ["Tên slot DIMM/Bay", "SlotName", "InstallSlotName", "DIMM/Bay"],
    notes: ["Ghi chú", "Notes", "Note"],
    owner: ["Chủ sở hữu", "Owner"],
    supplier: ["Nhà cung cấp", "NCC", "Supplier"],
    purchaseDate: ["Ngày mua", "PurchaseDate"],
    purchasePrice: ["Giá mua (VND)", "Giá mua", "PurchasePrice"],
    warrantyMonths: ["Bảo hành (tháng)", "WarrantyMonths"],
    warrantyExpiry: ["Ngày hết hạn bảo hành", "WarrantyExpiry"],
};

function readCell(row: Record<string, any>, field: keyof typeof HEADER_ALIASES) {
    for (const header of HEADER_ALIASES[field]) {
        const value = row[header];
        if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
    }
    return "";
}

function normalizeSlotType(value: string) {
    const normalized = value.trim().toUpperCase();
    if (!normalized) return null;
    if (normalized === "DIMM" || normalized === "RAM") return "DIMM";
    if (["BAY", "DRIVE_BAY", "DRIVE BAY", "Ổ CỨNG", "O CUNG"].includes(normalized)) return "DRIVE_BAY";
    return normalized;
}

export async function POST(req: Request) {
    try {
        // 1. Auth check
        const session = await getServerSession(authOptions);
        const sessionUserId = session?.user?.id;
        if (!sessionUserId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const currentUser = await prisma.user.findFirst({
            where: { id: sessionUserId, isActive: true }
        });
        if (!currentUser) return NextResponse.json({ error: "User not found" }, { status: 404 });
        const userId = currentUser.id;

        // 2. Parse FormData
        const formData = await req.formData();
        const file = formData.get("file") as File;
        const isPreview = formData.get("preview") === "true"; // flag from frontend

        if (!file) {
            return NextResponse.json({ error: "Thiếu file Excel" }, { status: 400 });
        }

        // 3. Load Excel Workbook
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer as any);
        const worksheet = workbook.worksheets[0]; // Take first sheet

        if (!worksheet) {
            return NextResponse.json({ error: "File Excel rỗng" }, { status: 400 });
        }

        // 4. Extract data rows (assuming row 1 is header)
        const rawData: any[] = [];
        const headers: string[] = [];

        worksheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) {
                // Lấy header name mapping
                row.eachCell((cell, colNumber) => {
                    headers[colNumber] = cell.value ? cell.value.toString().trim() : "";
                });
            } else {
                const rowData: any = { _rowNum: rowNumber };
                row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                    const headerName = headers[colNumber];
                    if (headerName) {
                        // Extract text value precisely
                        let cellValue = cell.value;
                        if (cellValue && typeof cellValue === 'object' && 'richText' in cellValue) {
                            cellValue = (cellValue as any).richText.map((t: any) => t.text).join("");
                        } else if (cellValue && typeof cellValue === 'object' && 'hyperlink' in cellValue) {
                            cellValue = (cellValue as any).text;
                        }
                        rowData[headerName] = cellValue instanceof Date ? cellValue.toISOString().slice(0, 10) : cellValue == null ? null : cellValue.toString().trim();
                    }
                });
                rawData.push(rowData);
            }
        });

        // 5. Build Dictionaries for Validation (Products, Warehouses, Racks)
        const [products, warehouses, racks, suppliers] = await Promise.all([
            prisma.product.findMany({ select: { id: true, modelNumber: true, attributes: true, productCategory: { select: { code: true, isMain: true } } } }),
            prisma.warehouse.findMany({ select: { id: true, name: true } }),
            prisma.rack.findMany({ select: { id: true, name: true, warehouseId: true, totalUnits: true } }),
            prisma.supplier.findMany({ select: { id: true, name: true } })
        ]);

        // Lookup Maps for O(1) checking
        const productMap = new Map(products.map(p => [p.modelNumber.toLowerCase(), {
            id: p.id,
            uHeight: getProductRackUnitHeight(p),
            isMain: p.productCategory?.isMain === true,
            categoryCode: p.productCategory?.code || "",
            attributes: p.attributes,
        }]));
        const warehouseMap = new Map(warehouses.map(w => [w.name.toLowerCase(), w.id]));
        const supplierMap = new Map(suppliers.map(item => [item.name.toLocaleLowerCase("vi"), item.id]));
        const duplicateSuppliers = new Set<string>();
        const seenSuppliers = new Set<string>();
        for (const supplier of suppliers) { const key = supplier.name.toLocaleLowerCase("vi"); if (seenSuppliers.has(key)) duplicateSuppliers.add(key); seenSuppliers.add(key); }
        const rackMap = new Map(racks.map(r => [`${r.name.toLowerCase()}-${r.warehouseId}`, r]));
        const validStatuses = ["IN_STOCK", "INSTALLED", "DEPLOYED", "MAINTENANCE", "FAULTY"];

        // 6. Preview & Validation Loop
        const validRows: any[] = [];
        const invalidRows: any[] = [];
        const serialsInFile = new Set<string>(); // catch duplicates inside the file
        const slotsInFile = new Set<string>();
        const rackAssets = await prisma.asset.findMany({
            where: { rackId: { not: null }, rackUnit: { not: null }, deletedAt: null, parentId: null },
            select: { id: true, rackId: true, rackUnit: true, uHeight: true },
        });
        const occupiedRackUnits = new Map<string, typeof rackAssets>();
        for (const asset of rackAssets) {
            if (!asset.rackId) continue;
            const group = occupiedRackUnits.get(asset.rackId) || [];
            group.push(asset);
            occupiedRackUnits.set(asset.rackId, group);
        }
        const inputSerials = Array.from(new Set(rawData.map((row) => readCell(row, "serialNumber")).filter(Boolean)));
        const existingSerials = new Set<string>();
        for (let i = 0; i < inputSerials.length; i += 1000) {
            const existing = await prisma.asset.findMany({
                where: { serialNumber: { in: inputSerials.slice(i, i + 1000) } },
                select: { serialNumber: true },
            });
            existing.forEach((asset) => existingSerials.add(asset.serialNumber));
        }

        for (const row of rawData) {
            const serialNumber = readCell(row, "serialNumber");
            const model = readCell(row, "productModel");
            const whName = readCell(row, "warehouseName");
            const rkName = readCell(row, "rackName");
            const rackUnitStr = readCell(row, "rackUnit");
            const status = readCell(row, "status").toUpperCase() || "IN_STOCK";
            const parentSerial = readCell(row, "parentSerial");
            const installSlotTypeInput = readCell(row, "installSlotType");
            const installSlotName = readCell(row, "installSlotName");
            const owner = readCell(row, "owner") || null;

            const errors: string[] = [];
            const supplierName = readCell(row, "supplier");
            const supplierKey = supplierName.toLocaleLowerCase("vi");
            const supplierId = supplierName && !duplicateSuppliers.has(supplierKey) ? supplierMap.get(supplierKey) : undefined;
            if (supplierName && duplicateSuppliers.has(supplierKey)) errors.push(`Tên nhà cung cấp không duy nhất: ${supplierName}`);
            else if (supplierName && !supplierId) errors.push(`Không tìm thấy nhà cung cấp: ${supplierName}`);
            let procurement: ReturnType<typeof parseProcurementInput> = {};
            try {
                const warrantyExpiry = readCell(row, "warrantyExpiry");
                procurement = parseProcurementInput({ supplierId, purchaseDate: readCell(row, "purchaseDate"), purchasePrice: readCell(row, "purchasePrice"), warrantyMonths: readCell(row, "warrantyMonths"), ...(warrantyExpiry ? { warrantyExpiry } : {}) });
            } catch (error) { errors.push(error instanceof Error ? error.message : "Thông tin mua hàng không hợp lệ"); }

            // A. Serial Number rules
            if (!serialNumber) {
                errors.push("Missing SerialNumber");
            } else {
                if (serialsInFile.has(serialNumber)) {
                    errors.push(`Duplicate SerialNumber in file: ${serialNumber}`);
                }
                serialsInFile.add(serialNumber);
            }

            // Check DB existence if Serial provided
            if (serialNumber && existingSerials.has(serialNumber)) {
                errors.push(`SerialNumber already exists in system`);
            }

            // B. Product Model mapping
            let productId = null;
            let uHeight = 1;
            let productIsMain = false;
            let productCategoryCode = "";
            let productAttributes: any = {};
            if (!model) {
                errors.push("Missing ProductModel");
            } else {
                const product = productMap.get(model.toLowerCase());
                productId = product?.id || null;
                uHeight = product?.uHeight || 1;
                productIsMain = product?.isMain || false;
                productCategoryCode = product?.categoryCode || "";
                productAttributes = product?.attributes || {};
                if (!productId) errors.push(`ProductModel not found: ${model}`);
            }

            // C. Warehouse mapping
            let warehouseId = null;
            if (!whName) {
                errors.push("Missing WarehouseName");
            } else {
                warehouseId = warehouseMap.get(whName.toLowerCase());
                if (!warehouseId) errors.push(`WarehouseName not found: ${whName}`);
            }

            // D. Rack mapping (Optional)
            let rackId = null;
            const rackUnit = rackUnitStr ? Number(rackUnitStr) : null;
            if (rackUnitStr && (!Number.isInteger(rackUnit) || !rackUnit || rackUnit < 1)) {
                errors.push("Vị trí U phải là số nguyên dương.");
            }

            if (rkName) {
                if (!warehouseId) {
                    errors.push(`Cannot assign Rack without valid Warehouse`);
                } else {
                    const mappedRack = rackMap.get(`${rkName.toLowerCase()}-${warehouseId}`);
                    if (!mappedRack) {
                        errors.push(`RackName '${rkName}' not found in Warehouse '${whName}'`);
                    } else {
                        rackId = mappedRack.id;
                        // Check U limits (only for DATACENTER racks with totalUnits)
                        if (productIsMain && rackUnit && rackUnit < 1) {
                            errors.push(`RackUnit must be greater than or equal to 1`);
                        }
                        if (productIsMain && rackUnit && mappedRack.totalUnits && rackUnit + uHeight - 1 > mappedRack.totalUnits) {
                            errors.push(`RackUnit ${rackUnit} exceeds Rack limits (1-${mappedRack.totalUnits})`);
                        }
                        if (productIsMain && !parentSerial && rackUnit && Number.isInteger(rackUnit) && rackUnit > 0 && checkRackOverlap(rackUnit, uHeight, occupiedRackUnits.get(mappedRack.id) || [])) {
                            errors.push(`Vị trí U${rackUnit} đã bị thiết bị khác chiếm.`);
                        }
                    }
                }
            }

            // E. Status Validation
            if (!validStatuses.includes(status)) {
                errors.push(`Invalid Status: ${status}. Must be one of IN_STOCK, INSTALLED, DEPLOYED, MAINTENANCE, FAULTY`);
            }

            // F. Parent asset validation (Optional)
            let parentId = null;
            let installSlotType = normalizeSlotType(installSlotTypeInput);
            let normalizedInstallSlotName = installSlotName || null;
            if (parentSerial) {
                if (parentSerial === serialNumber) {
                    errors.push(`ParentSerial cannot be self referencing`);
                } else {
                    const parentAsset = await prisma.asset.findUnique({
                        where: { serialNumber: parentSerial },
                        include: { product: { include: { productCategory: true } } },
                    });
                    if (!parentAsset) {
                        errors.push(`ParentSerial not found in system: ${parentSerial}`);
                    } else {
                        parentId = parentAsset.id;
                        const requiredSlotType = componentSlotType({
                            product: {
                                category: productCategoryCode,
                                attributes: productAttributes,
                            },
                        });
                        if (requiredSlotType) {
                            if (!installSlotType || !normalizedInstallSlotName) {
                                errors.push(`RAM/ổ cứng có Serial thiết bị cha bắt buộc nhập Loại slot và Tên slot DIMM/Bay`);
                            } else if (installSlotType !== requiredSlotType) {
                                errors.push(`Loại slot không đúng. ${productCategoryCode} phải dùng ${requiredSlotType === "DIMM" ? "DIMM" : "BAY"}`);
                            } else {
                                const validSlots = getSlotNames(parentAsset.product, requiredSlotType);
                                if (validSlots.length === 0) {
                                    errors.push(`Server cha chưa khai báo số DIMM/Bay`);
                                } else if (!validSlots.includes(normalizedInstallSlotName)) {
                                    errors.push(`Tên slot '${normalizedInstallSlotName}' không tồn tại trên server cha`);
                                } else {
                                    const slotKey = `${parentAsset.id}:${installSlotType}:${normalizedInstallSlotName}`;
                                    if (slotsInFile.has(slotKey)) {
                                        errors.push(`Slot ${normalizedInstallSlotName} bị trùng trong file import`);
                                    }
                                    const occupiedSlot = await prisma.asset.findFirst({
                                        where: {
                                            parentId: parentAsset.id,
                                            installSlotType,
                                            installSlotName: normalizedInstallSlotName,
                                        },
                                        select: { serialNumber: true },
                                    });
                                    if (occupiedSlot) {
                                        errors.push(`Slot ${normalizedInstallSlotName} đã được dùng bởi ${occupiedSlot.serialNumber}`);
                                    }
                                    slotsInFile.add(slotKey);
                                }
                            }

                            const compatibilityError = validateComponentCompatibility(
                                {
                                    category: parentAsset.product.productCategory?.code,
                                    attributes: parentAsset.product.attributes,
                                },
                                {
                                    category: productCategoryCode,
                                    attributes: productAttributes,
                                },
                            );
                            if (compatibilityError) errors.push(compatibilityError);
                        } else {
                            installSlotType = null;
                            normalizedInstallSlotName = null;
                        }
                    }
                }
            } else if (installSlotType || normalizedInstallSlotName) {
                errors.push(`Chỉ nhập Loại slot/Tên slot DIMM/Bay khi có Serial thiết bị cha`);
            }

            // Outcome
            if (errors.length > 0) {
                invalidRows.push({
                    row: row["_rowNum"],
                    serialNumber: serialNumber || "UNKNOWN",
                    error: errors.join(" | "),
                    originalData: Object.fromEntries(Object.entries(row).filter(([key]) => key !== "_rowNum")),
                });
            } else {
                if (rackId && rackUnit && productIsMain && !parentId) {
                    const group = occupiedRackUnits.get(rackId) || [];
                    group.push({ id: `import-${row["_rowNum"]}`, rackId, rackUnit, uHeight });
                    occupiedRackUnits.set(rackId, group);
                }
                validRows.push({
                    row: row["_rowNum"],
                    serialNumber,
                    productId,
                    warehouseId,
                    rackId,
                    rackUnit: productIsMain ? rackUnit : null,
                    uHeight,
                    status,
                    parentId,
                    installSlotType,
                    installSlotName: normalizedInstallSlotName,
                    owner,
                    procurement,
                    notes: readCell(row, "notes") || "",
                    originalData: Object.fromEntries(Object.entries(row).filter(([key]) => key !== "_rowNum"))
                });
            }
        }

        // 7. Render Preview Response OR Execute Import
        if (isPreview) {
            return NextResponse.json({
                totalProcessed: rawData.length,
                validCount: validRows.length,
                invalidCount: invalidRows.length,
                validRows,    // Array of parsed database-ready objects
                invalidRows,  // Array of formatting errors
            });
        }

        // 8. EXECUTE IMPORT TIER (Chunking / Batch Insert)
        if (validRows.length === 0) {
            return NextResponse.json({ error: "Không có dòng dữ liệu hợp lệ nào để Import" }, { status: 400 });
        }

        // Process in chunks to prevent memory/transaction timeouts
        const CHUNK_SIZE = 20;
        let successCount = 0;
        const failedImportRows: any[] = [...invalidRows]; // keep track of previously failed

        for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
            const chunk = validRows.slice(i, i + CHUNK_SIZE);

            const results = await Promise.allSettled(
                chunk.map(async (vh) => {
                    // We use Promise.allSettled inside chunk to isolated failure per asset if unforeseen DB constraints fail
                    const createData: any = {
                        serialNumber: vh.serialNumber,
                        status: vh.status as any,
                        notes: vh.notes,
                        owner: vh.owner || null,
                        uHeight: vh.uHeight,
                        product: { connect: { id: vh.productId } },
                        warehouse: { connect: { id: vh.warehouseId } },
                    };
                    if (vh.procurement?.supplierId) createData.supplier = { connect: { id: vh.procurement.supplierId } };
                    if (vh.procurement?.purchaseDate) createData.purchaseDate = new Date(vh.procurement.purchaseDate);
                    if (vh.procurement?.purchasePrice != null) createData.purchasePrice = vh.procurement.purchasePrice;
                    if (vh.procurement?.warrantyMonths != null) createData.warrantyMonths = vh.procurement.warrantyMonths;
                    if (vh.procurement?.warrantyExpiry) createData.warrantyExpiry = new Date(vh.procurement.warrantyExpiry);

                    if (vh.rackId) {
                        createData.rack = { connect: { id: vh.rackId } };
                        if (vh.rackUnit) createData.rackUnit = vh.rackUnit;
                    }
                    if (vh.parentId) {
                        createData.parent = { connect: { id: vh.parentId } };
                        if (vh.installSlotType && vh.installSlotName) {
                            createData.installSlotType = vh.installSlotType;
                            createData.installSlotName = vh.installSlotName;
                        }
                    }

                    return prisma.$transaction(async (tx) => {
                        if (typeof vh.owner === "string" && vh.owner.trim()) {
                            const name = vh.owner.trim();
                            const company = await tx.ownerCompany.upsert({ where: { name }, create: { name }, update: {} });
                            createData.owner = name;
                            createData.ownerCompany = { connect: { id: company.id } };
                        }
                        const newA = await tx.asset.create({ data: createData });

                        await tx.stockMovement.create({
                            data: {
                                type: "IMPORT",
                                note: "Import hàng loạt từ Excel",
                                asset: { connect: { id: newA.id } },
                                user: { connect: { id: userId } }
                            }
                        });
                        return newA;
                    });
                })
            );

            // Analyze chunk results
            results.forEach((res, idx) => {
                if (res.status === "fulfilled") {
                    successCount++;
                } else {
                    failedImportRows.push({
                        row: chunk[idx].row,
                        serialNumber: chunk[idx].serialNumber,
                        error: `Lỗi import DB: ${res.reason.message || res.reason}`,
                        originalData: chunk[idx].originalData,
                    });
                }
            });
        }

        return NextResponse.json({
            successCount,
            failedRows: failedImportRows
        });

    } catch (error) {
        console.error("Import Assets Error:", error);
        return NextResponse.json({ error: "Lỗi xử lý file Import" }, { status: 500 });
    }
}
