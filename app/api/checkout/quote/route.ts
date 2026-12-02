import { NextRequest, NextResponse } from "next/server";
import { getCheckoutConfig } from "@/lib/dal/checkout-config";
import { quote } from "@/lib/orders/pricing";
import { quoteRequestSchema } from "@/lib/validations/checkout";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = quoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid quote request" }, { status: 400 });
  }

  const config = await getCheckoutConfig();
  const result = await quote(parsed.data, config);

  return NextResponse.json(result);
}