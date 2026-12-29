import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LAST_UNIT_COOKIE } from "@/lib/unit-access";

export default async function Home() {
  const cookieStore = await cookies();
  const lastUnitToken = cookieStore.get(LAST_UNIT_COOKIE)?.value;

  if (lastUnitToken) {
    redirect(`/u/${lastUnitToken}`);
  }

  redirect("/login");
}
