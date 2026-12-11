import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { userFromRequest } from "../auth/session";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: User | null = null;
  try {
    user = await userFromRequest(opts.req);
  } catch (error) {
    // Sign-in is optional for public procedures; a database outage must not break them.
    console.error("[Auth] Could not read session:", (error as Error).message);
    user = null;
  }
  return { req: opts.req, res: opts.res, user };
}
