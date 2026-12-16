import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  HardstopConsole,
  type PlateAvailability,
} from "@/components/HardstopConsole";

function checkPlateAvailability(): PlateAvailability {
  const platesDir = path.join(process.cwd(), "public", "plates");
  const exists = (filename: string) =>
    fs.existsSync(path.join(platesDir, filename));

  return {
    hero: exists("hero-vault.webp"),
    orderCap: exists("plate-01-order-cap.webp"),
    lossBreaker: exists("plate-02-loss-breaker.webp"),
    allowlist: exists("plate-03-allowlist.webp"),
  };
}

export default function HomePage() {
  const plateAvailability = checkPlateAvailability();
  return <HardstopConsole plateAvailability={plateAvailability} />;
}
