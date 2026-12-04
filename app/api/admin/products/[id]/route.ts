import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { upsertAdminProduct, deleteAdminProduct, getAdminProduct } from "@/lib/dal/admin-products";
import { productUpsertSchema } from "@/lib/validations/admin-products";
import { logAudit } from "@/lib/audit";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const existing = await getAdminProduct(id);
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = productUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid product update" }, { status: 422 });
  }

  const product = await upsertAdminProduct({ ...parsed.data, id });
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

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const existing = await getAdminProduct(id);
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  await deleteAdminProduct(id);
  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "products.deleted",
    target: "product",
    targetId: id,
  });
  return NextResponse.json({ ok: true });
}