import { redirect } from '@sveltejs/kit';

// The page is /admin/security; the Romanian spelling used to 404.
export function load() {
  throw redirect(308, '/admin/security');
}
