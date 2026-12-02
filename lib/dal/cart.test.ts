import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { getCartForUser, replaceCartForUser, mergeCartForUser } from "./cart";

describe("cart DAL", () => {
  let userId: string;
  let activeProductId: string;
  let inactiveProductId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Cart Test User",
        email: `cart-dal-test-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const active = await prisma.product.create({
      data: {
        sku: `CART-TEST-ACTIVE-${Date.now()}`,
        name: "Active Test Product",
        category: "Test",
        priceCents: 1000,
        stock: 50,
        active: true,
      },
    });
    activeProductId = active.id;

    const inactive = await prisma.product.create({
      data: {
        sku: `CART-TEST-INACTIVE-${Date.now()}`,
        name: "Inactive Test Product",
        category: "Test",
        priceCents: 500,
        stock: 10,
        active: false,
      },
    });
    inactiveProductId = inactive.id;
  });

  afterAll(async () => {
    await prisma.cartItem.deleteMany({ where: { cart: { userId } } });
    await prisma.cart.deleteMany({ where: { userId } });
    await prisma.product.deleteMany({ where: { id: { in: [activeProductId, inactiveProductId] } } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("returns an empty array for a user with no cart yet", async () => {
    expect(await getCartForUser(userId)).toEqual([]);
  });

  it("replaces the cart and drops inactive products", async () => {
    const items = await replaceCartForUser(userId, [
      { id: activeProductId, qty: 2 },
      { id: inactiveProductId, qty: 1 },
    ]);
    expect(items).toEqual([{ id: activeProductId, qty: 2 }]);
    expect(await getCartForUser(userId)).toEqual([{ id: activeProductId, qty: 2 }]);
  });

  it("clamps quantity to the 1-99 range", async () => {
    const items = await replaceCartForUser(userId, [{ id: activeProductId, qty: 500 }]);
    expect(items).toEqual([{ id: activeProductId, qty: 99 }]);
  });

  it("drops duplicate ids, keeping the first occurrence", async () => {
    const items = await replaceCartForUser(userId, [
      { id: activeProductId, qty: 3 },
      { id: activeProductId, qty: 7 },
    ]);
    expect(items).toEqual([{ id: activeProductId, qty: 3 }]);
  });

  it("merges guest items by adding quantities, capped at 99", async () => {
    await replaceCartForUser(userId, [{ id: activeProductId, qty: 50 }]);
    const merged = await mergeCartForUser(userId, [{ id: activeProductId, qty: 60 }]);
    expect(merged).toEqual([{ id: activeProductId, qty: 99 }]);
  });
});