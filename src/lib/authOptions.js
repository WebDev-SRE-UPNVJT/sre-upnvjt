import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { user, role, department, division } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { recordLoginAttempt } from "@/lib/loginLogger";

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        rememberMe: { label: "Remember Me", type: "text" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Missing email or password");
        }

        let nextHeaders = null;
        try {
          const { headers } = await import("next/headers");
          nextHeaders = await headers();
        } catch (e) {
          // Headers not available in this scope, will fallback to req.headers
        }

        const foundUser = await db.query.user.findFirst({
          where: eq(user.email, credentials.email),
          with: {
            role: true,
            department: true,
            division: true
          }
        });

        if (!foundUser) {
          await recordLoginAttempt({
            credentials,
            user: null,
            status: "FAILED",
            failureReason: "USER_NOT_FOUND",
            req,
            nextHeaders,
          });
          throw new Error("No user found with this email");
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password,
          foundUser.password
        );

        if (!isPasswordValid) {
          await recordLoginAttempt({
            credentials,
            user: {
              id: foundUser.id.toString(),
              name: foundUser.name,
              email: foundUser.email,
              roleName: foundUser.role?.name,
            },
            status: "FAILED",
            failureReason: "INVALID_PASSWORD",
            req,
            nextHeaders,
          });
          throw new Error("Invalid password");
        }

        if (!foundUser.isActive) {
          await recordLoginAttempt({
            credentials,
            user: {
              id: foundUser.id.toString(),
              name: foundUser.name,
              email: foundUser.email,
              roleName: foundUser.role?.name,
            },
            status: "FAILED",
            failureReason: "ACCOUNT_INACTIVE",
            req,
            nextHeaders,
          });
          throw new Error("This account is inactive");
        }

        const authUser = {
          id: foundUser.id.toString(),
          name: foundUser.name,
          email: foundUser.email,
          roleName: foundUser.role?.name,
          permissions: foundUser.role?.permissions,
          departmentId: foundUser.departmentId,
          departmentCode: foundUser.department?.code,
          departmentName: foundUser.department?.name,
          divisionId: foundUser.divisionId,
          divisionName: foundUser.division?.name,
          positionName: foundUser.positionName,
          rememberMe: credentials?.rememberMe === "true" || credentials?.rememberMe === true,
        };

        await recordLoginAttempt({
          credentials,
          user: authUser,
          status: "SUCCESS",
          failureReason: null,
          req,
          nextHeaders,
        });

        return authUser;
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 1 Hari (24 Jam)
    updateAge: 60 * 60,    // Refresh token per 1 jam saat ada aktivitas aktif
  },
  jwt: {
    maxAge: 24 * 60 * 60, // 1 Hari (24 Jam)
  },
  callbacks: {
    async jwt({ token, user: authUser, trigger, session }) {
      if (authUser) {
        token.id = authUser.id;
        token.name = authUser.name;
        token.email = authUser.email;
        token.roleName = authUser.roleName;
        token.permissions = authUser.permissions;
        token.departmentId = authUser.departmentId;
        token.departmentCode = authUser.departmentCode;
        token.departmentName = authUser.departmentName;
        token.divisionId = authUser.divisionId;
        token.divisionName = authUser.divisionName;
        token.positionName = authUser.positionName;
      }
      if (trigger === "update" && session?.name) {
        token.name = session.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.id;
        session.user.name = token.name;
        session.user.email = token.email; // explicitly preserve email
        session.user.roleName = token.roleName;
        session.user.permissions = token.permissions;
        session.user.departmentId = token.departmentId;
        session.user.departmentCode = token.departmentCode;
        session.user.departmentName = token.departmentName;
        session.user.divisionId = token.divisionId;
        session.user.divisionName = token.divisionName;
        session.user.positionName = token.positionName;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      // Allows relative callback URLs
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      // Allows callback URLs on the same origin
      try {
        if (new URL(url).origin === baseUrl) return url;
      } catch (e) {}
      return baseUrl + "/dashboard";
    },
  },
  pages: {
    signIn: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET || "fallback_secret_for_dev_only",
};
