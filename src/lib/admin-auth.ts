export function isAdminAuthenticated(cookieValue: string | undefined): boolean {
  const adminPassword = import.meta.env.ADMIN_PASSWORD;
  return Boolean(adminPassword) && cookieValue === adminPassword;
}

export function unauthorizedResponse(): Response {
  return new Response(JSON.stringify({ error: 'Nincs jogosultság.' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' }
  });
}
