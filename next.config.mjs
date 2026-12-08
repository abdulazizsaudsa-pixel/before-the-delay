/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: the whole application runs client-side with local seed data,
  // so it can be hosted on any static web server (no database, no API).
  output: process.env.STATIC_EXPORT === '1' ? 'export' : undefined,
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
