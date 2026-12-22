/** @type {import('next').NextConfig} */
const nextConfig = {
  // Compiler options
  reactStrictMode: true,
  productionBrowserSourceMaps: false,

  // Image optimization
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'www.transparenttextures.com',
      },
      {
        protocol: 'https',
        hostname: '*.cloudfront.net',
      },
    ],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000, // 1 year
  },

  // Compression
  compress: true,

  // PoweredBy header removal
  poweredByHeader: false,

  // Build optimization
  onDemandEntries: {
    maxInactiveAge: 60 * 1000,
    pagesBufferLength: 5,
  },

  // Environment variables
  env: {
    APP_VERSION: process.env.npm_package_version || '1.0.0',
    BUILD_TIME: new Date().toISOString(),
  },

  // Redirects
  async redirects() {
    const legacy = {
      '/dashboard/ca': '/ca/dashboard',
      '/dashboard/customer': '/portal/dashboard',
      '/dashboard/business': '/portal/dashboard',
      '/dashboard/clients/new': '/ca/clients/add',
      '/dashboard/tasks/new': '/tasks/new',
      '/dashboard/invoices/new': '/ca/invoices/create',
      '/dashboard/settings/organization': '/ca/settings',
      '/dashboard/expenses': '/expenses',
      '/dashboard/time-tracking': '/time',
      '/dashboard/support': '/ca/support',
      '/portal/tasks': '/client/tasks',
      '/portal/support': '/client/support',
      '/client/ca': '/client/my-ca',
      '/privacy': '/privacy-policy',
      '/updates': '/features',
      '/unauthorized': '/system/access-denied',
      '/firm/setup': '/ca/onboarding',
    };
    return [
      ...Object.entries(legacy).map(([source, destination]) => ({
        source, destination, permanent: false,
      })),
      {
        source: '/dashboard/:section(clients|documents|tasks|invoices|settings|appointments|compliance|notifications|messages|analytics)',
        destination: '/ca/:section',
        permanent: false,
      },
      {
        source: '/dashboard/:section(clients|documents|tasks|invoices|settings|appointments|compliance|notifications|messages|analytics)/:path+',
        destination: '/ca/:section/:path+',
        permanent: false,
      },
      {
        source: '/app',
        destination: '/dashboard',
        permanent: true,
      },
    ];
  },

  // Headers for security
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
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(), microphone=(), camera=()',
          },
        ],
      },
      ...['/client/calls/:path*', '/ca/calls/:path*'].map((source) => ({
        source,
        headers: [{ key: 'Permissions-Policy', value: 'geolocation=(), microphone=(self), camera=(self), display-capture=(self)' }],
      })),
    ];
  },

  // Experimental features (minimal config for stability)
  experimental: {
    cpus: 1,
  },
  serverExternalPackages: [
    '@sentry/nextjs',
    '@opentelemetry/api',
    '@opentelemetry/instrumentation',
    '@opentelemetry/sdk-node',
    'bullmq',
    'ioredis',
  ],

  // Skip type checks during build (TypeScript already checked)
  typescript: {
    ignoreBuildErrors: false,
  },

};

export default nextConfig;
