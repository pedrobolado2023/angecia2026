/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['pdfkit'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'photos.hotelbeds.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.worldota.net',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              "frame-ancestors 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net https://sdk.mercadopago.com https://http2.mlstatic.com https://static.cloudflareinsights.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "img-src 'self' data: blob: https://photos.hotelbeds.com https://cdn.worldota.net https://images.unsplash.com https://www.facebook.com https://*.mercadopago.com https://*.mlstatic.com",
              "connect-src 'self' https://api.mercadopago.com https://sdk.mercadopago.com https://events.mercadopago.com https://www.facebook.com https://connect.facebook.net https://graph.facebook.com https://cloudflareinsights.com https://viacep.com.br",
              "frame-src 'self' https://www.mercadopago.com.br https://*.mercadopago.com https://*.mercadolibre.com",
            ].join('; '),
          },
        ],
      },
    ];
  },
  async rewrites() {
    const backendUrl = process.env.BACKEND_API_URL?.replace(/\/$/, "");
    return [
      { source: "/resultados", destination: "/" },
      ...(backendUrl ? [{
        source: "/api/v1/:path*",
        destination: `${backendUrl}/api/v1/:path*`,
      }] : []),
    ];
  },
};

export default nextConfig;
