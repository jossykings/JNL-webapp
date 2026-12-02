import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { getCartForUser, replaceCartForUser, clearCartForUser } from "@/lib/dal/cart";
import { cartItemsSchema } from "@/lib/validations/cart";

export async function GET() {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const items = await getCartForUser(user.id);
  return NextResponse.json({ items });
}

export async function PUT(request: NextRequest) {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const body = await request.json().catch(() => null);
  const parsed = cartItemsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart items" }, { status: 400 });
  }
  const items = await replaceCartForUser(user.id, parsed.data.items);
  return NextResponse.json({ items });
}

export async function DELETE() {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  await clearCartForUser(user.id);
  return NextResponse.json({ items: [] });
}