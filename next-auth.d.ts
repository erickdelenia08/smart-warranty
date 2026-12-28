import { DefaultSession } from "next-auth";
import "next-auth/jwt";

type AppRole = "DEVELOPER" | "TEKNISI";

declare module "next-auth" {
  interface User {
    role: AppRole;
  }

  interface Session {
    user: {
      id: string;
      role: AppRole;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: AppRole;
  }
}