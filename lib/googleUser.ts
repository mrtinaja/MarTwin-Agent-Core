import { getServerSession } from "next-auth";
import { google } from "googleapis";
import { authOptions } from "@/lib/auth";

// Cliente de Google Drive con la sesión del usuario que hace el pedido
// (cada uno entra con su propia cuenta de Google; nada de tokens fijos del servidor).

export class GoogleNotSignedInError extends Error {
  constructor() {
    super("Entrá con Google para usar Drive, Docs, Gmail y Calendar.");
    this.name = "GoogleNotSignedInError";
  }
}

export async function getUserGoogleAuth() {
  const session = (await getServerSession(authOptions)) as
    | { accessToken?: string; user?: { email?: string | null } }
    | null;

  if (!session?.accessToken) {
    throw new GoogleNotSignedInError();
  }

  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: session.accessToken });

  return { auth, email: session.user?.email || "sin-email" };
}

export async function getUserDriveClient() {
  const { auth, email } = await getUserGoogleAuth();
  return { drive: google.drive({ version: "v3", auth }), email };
}

// Acepta el ID suelto o el link de la carpeta de Drive y devuelve el ID.
export function driveFolderIdFrom(value: string) {
  const text = (value || "").trim();
  const match = /folders\/([A-Za-z0-9_-]+)/.exec(text) || /[?&]id=([A-Za-z0-9_-]+)/.exec(text);
  return match ? match[1] : text;
}
