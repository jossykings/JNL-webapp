import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { listAdminProducts, upsertAdminProduct } from "@/lib/dal/admin-products";
import { productUpsertSchema } from "@/lib/validations/admin-products";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const products = await listAdminProducts();
  return NextResponse.json({ products });
}

export async function POST(request: NextRequest) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const parsed = productUpsertSchema.safeParse(body);
  if (!parsed.success || !parsed.data.name || parsed.data.priceCents === undefined) {
    return NextResponse.json({ error: "Name and a valid price are required" }, { status: 422 });
  }
  if (!parsed.data.sku) {
    return NextResponse.json({ error: "SKU is required" }, { status: 422 });
  }

  const product = await upsertAdminProduct(parsed.data);
  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "products.saved",
    target: "product",
    targetId: product.id,
  });
  return NextResponse.json({ product });
}