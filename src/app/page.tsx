import { redirect } from "next/navigation";
import { DashboardApp } from "@/components/DashboardApp";
import { getSessionFromCookies } from "@/lib/auth";

export default async function HomePage() {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }
  return <DashboardApp username={session.user} />;
}
