import { describe, expect, it } from "vitest";
import { validateImageFile } from "./cloudinary";

describe("validateImageFile", () => {
  it("accepts a normal image file", () => {
    expect(validateImageFile({ type: "image/png", size: 1024 })).toBeNull();
  });

  it("rejects a non-image file", () => {
    expect(validateImageFile({ type: "application/pdf", size: 1024 })).toBe(
      "Only image files can be uploaded"
    );
  });

  it("rejects a file over 5MB", () => {
    expect(validateImageFile({ type: "image/png", size: 6 * 1024 * 1024 })).toBe(
      "Image must be 5MB or smaller"
    );
  });

  it("accepts a file exactly at the 5MB boundary", () => {
    expect(validateImageFile({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toBeNull();
  });
});