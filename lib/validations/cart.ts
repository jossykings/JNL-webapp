import { z } from "zod";

export const cartItemsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      qty: z.coerce.number(),
    })
  ),
});