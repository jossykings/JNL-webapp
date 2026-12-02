"use client";

import { useForm } from "react-hook-form";
import { PROVINCES } from "@/lib/shipping";

export type AddressFormValues = {
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
};

export function AddressForm({
  defaultValues,
  onChange,
}: {
  defaultValues: AddressFormValues;
  onChange: (values: AddressFormValues) => void;
}) {
  const { register, getValues } = useForm<AddressFormValues>({ defaultValues });

  return (
    <form
      className="space-y-4 rounded-lg border border-jnl-line p-6"
      onChange={() => onChange(getValues())}
    >
      <h2 className="font-semibold">Contact & delivery</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <input
          placeholder="Full name"
          autoComplete="name"
          {...register("name")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
        <input
          type="email"
          placeholder="Email"
          autoComplete="email"
          {...register("email")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
        <input
          type="tel"
          placeholder="Phone"
          autoComplete="tel"
          {...register("phone")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
        <input
          placeholder="Street address"
          autoComplete="address-line1"
          {...register("street")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
        <input
          placeholder="City"
          autoComplete="address-level2"
          {...register("city")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
        <select
          {...register("province")}
          className="rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="">Province/territory</option>
          {PROVINCES.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <input
          placeholder="Postal code (M5V 3L9)"
          autoComplete="postal-code"
          maxLength={7}
          {...register("postalCode")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
      </div>
    </form>
  );
}