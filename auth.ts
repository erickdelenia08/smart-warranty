import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import prisma from "./lib/prisma";

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7, // Sesi aktif 7 hari
  },
  // adapter: PrismaAdapter(prisma),
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;

        if (!email || !password) return null;

        const user = await prisma.user.findUnique({
          where: { email: email.toLowerCase().trim() },
        });

        if (!user) return null;

        const isPasswordValid = await bcrypt.compare(
          password,
          user.passwordHash
        );

        if (!isPasswordValid) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async redirect({ url, baseUrl }) {
      let safeBase = baseUrl;
      if (process.env.VERCEL === "1" && safeBase.includes("localhost")) {
        const prodHost =
          process.env.AUTH_URL ||
          process.env.NEXT_PUBLIC_APP_URL ||
          (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : "");
        if (prodHost) {
          safeBase = prodHost.replace(/\/$/, "");
        }
      }

      if (url.startsWith("/")) {
        return `${safeBase}${url}`;
      }
      try {
        const target = new URL(url);
        const base = new URL(safeBase);
        if (target.origin === base.origin) {
          return target.toString();
        }
      } catch {
        // fallback ke safeBase
      }
      return safeBase;
    },
    async jwt({ token, user }) {
      // Saat pertama kali login, simpan id & role ke token JWT
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      // Teruskan id & role ke object session agar terbaca di proxy.ts & komponen
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as "DEVELOPER" | "TEKNISI";
      }
      return session;
    },
  },
});