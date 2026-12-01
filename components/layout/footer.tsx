import { getSettingsForHeader } from "@/lib/dal/settings";

export async function Footer() {
  const settings = await getSettingsForHeader();

  return (
    <footer className="border-t border-[var(--color-jnl-line)] bg-[var(--color-jnl-navy)] text-white">
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm">
        <p className="font-semibold">{settings.name}</p>
        <p className="mt-2 text-[var(--color-jnl-muted)]">
          © {new Date().getFullYear()} {settings.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
