
import {
  Package,
  Wrench,
  HardHat,
  Plug,
  Box,
  Zap,
  Shield,
  Settings as SettingsIcon,
  Building2,
  Ruler,
  Cog,
  Cpu,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  package: Package,
  wrench: Wrench,
  "hard-hat": HardHat,
  plug: Plug,
  box: Box,
  bolt: Zap,
  shield: Shield,
  cog: SettingsIcon,
  building: Building2,
  ruler: Ruler,
  screw: Cog,
  processor: Cpu,
};

export function ProductIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICON_MAP[icon] ?? Package;
  return <Icon className={className} />;
}