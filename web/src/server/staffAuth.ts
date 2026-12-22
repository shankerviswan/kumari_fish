import { getPayload } from "payload";
import config from "../payload.config";
import { DomainError } from "./errors";

const staffRoles = new Set(["owner", "staff"]);

export type StaffUser = {
  email: string;
  role: string;
};

export async function readStaffUser(reqHeaders: Headers): Promise<StaffUser | null> {
  const authorization = reqHeaders.get("authorization")?.trim();
  const cookie = reqHeaders.get("cookie") ?? "";
  const hasSession = Boolean(authorization) || /(?:^|;\s*)payload-token=/.test(cookie);
  if (!hasSession) {
    return null;
  }

  try {
    const payload = await getPayload({ config });
    const { user } = await payload.auth({ headers: reqHeaders });
    const role = user && "role" in user ? user.role : undefined;
    if (!user?.email || typeof role !== "string" || !staffRoles.has(role)) {
      return null;
    }
    return { email: user.email, role };
  } catch {
    return null;
  }
}

export async function requireStaffActor(request: Request): Promise<string> {
  const staff = await readStaffUser(request.headers);
  if (!staff) {
    throw new DomainError("AUTH", "Sign in as staff or the owner.");
  }
  return staff.email;
}
