"use client";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
export default function MemberSignOutButton() {
  const router = useRouter();
  return <button type="button" onClick={async () => { await authClient.signOut(); router.replace("/login"); router.refresh(); }} className="text-xs text-[var(--fpct-member-signout-link)] underline underline-offset-4">Toka kwenye akaunti / Sign out</button>;
}
