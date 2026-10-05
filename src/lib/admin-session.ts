import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOGIN_ATTEMPT_COOKIE, SESSION_COOKIE } from "@/lib/session";
import { wordpressRequest } from "@/lib/wordpress";

export type AdminUser = { id: number; name: string; email: string; role: "administrator" };

export async function currentAdmin(): Promise<AdminUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try { return await wordpressRequest<AdminUser>("me", { token }); }
  catch { return null; }
}

export async function requireAdmin() {
  const user = await currentAdmin();
  if (user) return user;
  if (!(await cookies()).get(LOGIN_ATTEMPT_COOKIE)) redirect("/api/auth/start");
  redirect("/login?error=session");
}
