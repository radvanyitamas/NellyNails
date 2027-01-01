import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ cookies }) => {
  cookies.set('admin_auth', '', {
    path: '/',
    maxAge: 0,
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'strict'
  });
  return new Response(null, { status: 204 });
};
