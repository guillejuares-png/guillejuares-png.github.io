// robots.txt: mientras SITIO.indexable sea false, pide a los buscadores que no indexen el sitio.
import type { APIRoute } from 'astro';
import { SITIO } from '../config';

export const GET: APIRoute = () =>
  new Response(SITIO.indexable ? 'User-agent: *\nAllow: /\n' : 'User-agent: *\nDisallow: /\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
