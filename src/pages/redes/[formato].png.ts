// /redes/posteo.png, /redes/historia.png y /redes/agenda.png: las imágenes del día, regeneradas en cada publicación.
import type { APIRoute, GetStaticPaths } from 'astro';
import { generarImagen, type Formato } from '../../lib/imagen-redes';

export const getStaticPaths: GetStaticPaths = () => [{ params: { formato: 'posteo' } }, { params: { formato: 'historia' } }, { params: { formato: 'agenda' } }];

export const GET: APIRoute = async ({ params }) =>
  new Response(new Uint8Array(await generarImagen(params.formato as Formato)), { headers: { 'Content-Type': 'image/png' } });
