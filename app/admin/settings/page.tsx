"use client";

import { useEffect, useState } from "react";
import { SettingsForm } from "@/components/admin/settings-form";
import type { AdminSettingsView } from "@/lib/dal/admin-settings";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSettingsView | null>(null);

  async function load() {
    const res = await fetch("/api/admin/settings");
    const data = await res.json();
    setSettings(data.settings);
  }

  useEffect(() => {
    // Fetches the settings row from the server on mount -- there's nothing
    // to derive locally, this is synchronizing with an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  if (!settings) {
    return <p className="text-sm text-jnl-muted">Loading settings...</p>;
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Settings</h2>
      <SettingsForm settings={settings} onSaved={setSettings} />
    </div>
  );
}