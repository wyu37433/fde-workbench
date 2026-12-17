export default {
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  images: { unoptimized: true },
  distDir: process.env.BUILD_DIR || '.next',
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ['better-sqlite3', 'postgres', '@libsql/client', 'xlsx'],
  devIndicators: false,
  poweredByHeader: false,
  experimental: { cpus: 3 },
}
