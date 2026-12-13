// Lista de cuentas de Google que pueden entrar a MarTwin.
// Se configura con la variable de entorno ALLOWED_EMAILS (separadas por coma).
// Si la variable está vacía, nadie puede entrar: la app no queda abierta por descuido.

export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedEmail(email?: string | null): boolean {
  if (!email) return false;
  return allowedEmails().includes(email.trim().toLowerCase());
}
