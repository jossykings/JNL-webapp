import { describe, expect, it, afterEach } from "vitest";
import { prisma } from "../prisma";
import { listAdminProducts, upsertAdminProduct, deleteAdminProduct } from "./admin-products";

describe("admin products DAL", () => {
  let createdId: string | null = null;

  afterEach(async () => {
    if (createdId) {
      await prisma.product.deleteMany({ where: { id: createdId } });
      createdId = null;
    }
  });

  it("creates a product with every field", async () => {
    const product = await upsertAdminProduct({
      sku: `ADMIN-PROD-TEST-${Date.now()}`,
      name: "Admin Product Test",
      category: "Test",
      priceCents: 1999,
      icon: "wrench",
      description: "A test product",
      stock: 5,
      weightKg: 2.5,
      active: true,
      image: "",
    });
    createdId = product.id;
    expect(product.name).toBe("Admin Product Test");
    expect(product.weightKg).toBe(2.5);
  });

  it("lists every product, including inactive ones", async () => {
    const product = await upsertAdminProduct({
      sku: `ADMIN-PROD-INACTIVE-${Date.now()}`,
      name: "Inactive Admin Product",
      category: "Test",
      priceCents: 500,
      icon: "box",
      description: "",
      stock: 0,
      weightKg: 1,
      active: false,
      image: "",
    });
    createdId = product.id;
    const products = await listAdminProducts();
    expect(products.map((p) => p.id)).toContain(product.id);
  });

  it("does not reset sku, weightKg, or active when editing with a partial payload", async () => {
    const created = await upsertAdminProduct({
      sku: `ADMIN-PROD-PARTIAL-${Date.now()}`,
      name: "Partial Edit Test",
      category: "Test",
      priceCents: 1000,
      icon: "box",
      description: "",
      stock: 10,
      weightKg: 3.2,
      active: true,
      image: "",
    });
    createdId = created.id;

    // Simulate an edit form that only ever submits name/price/category/icon/
    // description/stock/image -- the exact data-loss bug being fixed.
    const edited = await upsertAdminProduct({
      id: created.id,
      name: "Partial Edit Test (renamed)",
      category: "Test",
      priceCents: 1200,
      icon: "box",
      description: "Updated",
      stock: 8,
      image: "",
    });

    expect(edited.sku).toBe(created.sku);
    expect(edited.weightKg).toBe(3.2);
    expect(edited.active).toBe(true);
    expect(edited.name).toBe("Partial Edit Test (renamed)");
    expect(edited.priceCents).toBe(1200);
  });

  it("deletes a product", async () => {
    const product = await upsertAdminProduct({
      sku: `ADMIN-PROD-DELETE-${Date.now()}`,
      name: "Delete Test",
      category: "Test",
      priceCents: 100,
      icon: "box",
      description: "",
      stock: 1,
      weightKg: 1,
      active: true,
      image: "",
    });
    await deleteAdminProduct(product.id);
    const products = await listAdminProducts();
    expect(products.map((p) => p.id)).not.toContain(product.id);
    createdId = null;
  });
});