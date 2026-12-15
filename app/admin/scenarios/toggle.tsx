"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleScenarioAction } from "@/lib/actions/admin";

export function ToggleScenario({ slug, active }: { slug: string; active: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={active}
        disabled={pending}
        onChange={(e) =>
          start(async () => {
            await toggleScenarioAction(slug, e.target.checked);
            router.refresh();
          })
        }
      />
      {active ? "Active" : "Inactive"}
    </label>
  );
}
