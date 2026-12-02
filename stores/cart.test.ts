import { describe, expect, it, beforeEach } from "vitest";
import { useCartStore, selectCartQty } from "./cart";

describe("useCartStore", () => {
  beforeEach(() => {
    useCartStore.setState({ items: [] });
  });

  it("adds a new product as qty 1", () => {
    useCartStore.getState().add("p1", 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 1 }]);
  });

  it("increments an existing line on repeated add", () => {
    useCartStore.getState().add("p1", 10);
    useCartStore.getState().add("p1", 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 2 }]);
  });

  it("caps add at the provided max quantity", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 10 }] });
    useCartStore.getState().add("p1", 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 10 }]);
  });

  it("clamps setQty to [1, maxQty]", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 5 }] });
    useCartStore.getState().setQty("p1", 0, 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 1 }]);
    useCartStore.getState().setQty("p1", 999, 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 10 }]);
  });

  it("removes a line", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 1 }, { id: "p2", qty: 1 }] });
    useCartStore.getState().remove("p1");
    expect(useCartStore.getState().items).toEqual([{ id: "p2", qty: 1 }]);
  });

  it("clears all lines", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 1 }] });
    useCartStore.getState().clear();
    expect(useCartStore.getState().items).toEqual([]);
  });

  it("selectCartQty sums quantities across lines", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 2 }, { id: "p2", qty: 3 }] });
    expect(selectCartQty(useCartStore.getState())).toBe(5);
  });
});