"use client";

import { Button } from "@/components/ui/button";
import { useServicesVisibility } from "./services-visibility";

export function ExploreServicesButton() {
  const { show } = useServicesVisibility();
  return (
    <Button type="button" variant="outline" onClick={show}>
      Explore our services
    </Button>
  );
}