/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Server Actions are enabled by default in Next 15; raise body limit for uploads.
    serverActions: {
      bodySizeLimit: "15mb",
    },
  },
};

export default nextConfig;
