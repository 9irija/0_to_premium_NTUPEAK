import fs from "fs";
import path from "path";
import { parseScenario, type Scenario } from "./schema";

export const SCENARIO_DIR = path.join(process.cwd(), "scenarios");

/** Load and validate every scenario definition from /scenarios (used by the seed and tests). */
export function loadScenarioFiles(dir = SCENARIO_DIR): Scenario[] {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      try {
        return parseScenario(raw);
      } catch (err) {
        throw new Error(`Invalid scenario ${f}: ${(err as Error).message}`);
      }
    });
}
