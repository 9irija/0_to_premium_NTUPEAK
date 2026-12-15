import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/rbac";
import { ROLE_HOME } from "@/lib/auth/config";

export default async function Home() {
  const user = await currentUser();
  redirect(user ? ROLE_HOME[user.role] : "/login");
}
