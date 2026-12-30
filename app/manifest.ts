import type { MetadataRoute } from 'next';
// Ícone na tela inicial do celular: timão do 2º GMAR em fundo azul, "LIVROS SERVIÇO" em branco.
export default function manifest(): MetadataRoute.Manifest {
 return {
  name: 'Livros de Serviço | 2º GMAR',
  short_name: 'Livros Serviço',
  description: 'Livros de serviço do 2º Grupamento Marítimo — Barra da Tijuca.',
  start_url: '/',
  display: 'standalone',
  background_color: '#0d182b',
  theme_color: '#172b46',
  icons: [
   {src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
   {src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
   {src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
  ],
 };
}
