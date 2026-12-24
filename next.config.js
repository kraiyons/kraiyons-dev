/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Plain static files in out/. Redirects live with each host:
  // public/_redirects (Cloudflare Pages) and vercel.json (Vercel).
  output: 'export',
};

export default nextConfig;
