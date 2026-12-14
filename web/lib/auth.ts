import { type NextAuthOptions, getServerSession } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { getConnection, saveConnection } from './db';
import { GOOGLE_SCOPES } from './scopes';

export const authConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.NEXTAUTH_SECRET && process.env.DATABASE_URL && process.env.CREDENTIAL_ENCRYPTION_KEY);
export const authOptions: NextAuthOptions = {
  providers: authConfigured ? [GoogleProvider({
    clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    authorization: { params: { scope: GOOGLE_SCOPES, access_type: 'offline', prompt: 'select_account consent' } }
  })] : [],
  session: { strategy: 'jwt', maxAge: 7 * 24 * 3600 },
  secret: process.env.NEXTAUTH_SECRET,
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== 'google' || !profile || !('email_verified' in profile) || !profile.email_verified) return false;
      const owner = 'google:' + account.providerAccountId;
      if (account.access_token) {
        const previous = await getConnection(owner, 'google');
        const old = previous ? JSON.parse(previous.secret) : {};
        await saveConnection(owner, 'google', JSON.stringify({ access: account.access_token, refresh: account.refresh_token || old.refresh, expires: account.expires_at, scope: account.scope }), 'oauth');
      }
      return true;
    },
    async jwt({ token, account }) { if (account) token.sub = 'google:' + account.providerAccountId; return token; },
    async session({ session, token }) { return { ...session, user: { ...session.user, id: token.sub } }; }
  }
};
export async function ownerId() {
  if (!authConfigured) return undefined;
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id;
}
