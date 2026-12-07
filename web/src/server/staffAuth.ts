import { getPayload } from "payload";
import config from "../payload.config";
import { DomainError } from "./errors";

const staffRoles = new Set(["owner", "staff"]);

export async function requireStaffActor(request: Request): Promise<string> {
  const authorization = request.headers.get("authorization")?.trim();
  const cookie = request.headers.get("cookie") ?? "";
  const hasSession = Boolean(authorization) || /(?:^|;\s*)payload-token=/.test(cookie);
  if (!hasSession) {
    throw new DomainError("AUTH", "Sign in as staff or the owner.");
  }

  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: request.headers });
  const role = user && "role" in user ? user.role : undefined;
  if (!user?.email || typeof role !== "string" || !staffRoles.has(role)) {
    throw new DomainError("AUTH", "Sign in as staff or the owner.");
  }
  return user.email;
}
