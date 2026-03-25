/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ASSET_DIR = resolve(new URL("../assets/mockups", import.meta.url).pathname);

describe("mockup assets", () => {
  it.each([
    "tshirt-white-front.svg",
    "tshirt-white-back.svg",
    "tshirt-black-front.svg",
    "tshirt-black-back.svg",
  ])("includes %s at the exact 500x600 design-tool size", (fileName) => {
    const svg = readFileSync(resolve(ASSET_DIR, fileName), "utf8");

    expect(svg).toContain('width="500"');
    expect(svg).toContain('height="600"');
    expect(svg).toContain('viewBox="0 0 500 600"');
  });
});
