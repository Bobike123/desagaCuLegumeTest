import { redirect } from '@sveltejs/kit';

// Orders are the daily task, so /admin lands there (there is no dashboard).
export function load() {
  throw redirect(307, '/admin/comenzi');
}
