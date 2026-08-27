/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
