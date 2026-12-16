import { createTRPCReact } from "@trpc/react-query";
import type { AppRouter } from "../../../server/routers";

export const trpc = createTRPCReact<AppRouter>();

export type RouterOutputs = import("@trpc/server").inferRouterOutputs<AppRouter>;
