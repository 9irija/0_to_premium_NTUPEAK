import type { Metadata } from "next";
import "./globals.css";
import { currentUser } from "@/lib/auth/rbac";
import { DemoBanner } from "@/components/shell/demo-banner";
import { Tour } from "@/components/shell/tour";

export const metadata: Metadata = {
  title: "0 to Premium · AI Flight Simulator for fresher onboarding",
  description:
    "Evidence-based readiness for freshers: AI client simulations, evidence packs and Time to First Accepted Deliverable.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const demo = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const user = demo ? await currentUser() : null;
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {demo && <DemoBanner role={user?.role ?? null} />}
        {children}
        {demo && <Tour role={user?.role ?? null} />}
      </body>
    </html>
  );
}
