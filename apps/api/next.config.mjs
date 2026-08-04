/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 本機 Windows 用 .next-dev，避免 .next/trace 被鎖檔；Vercel 必須用預設 .next
  ...(process.env.VERCEL ? {} : { distDir: '.next-dev' })
}

export default nextConfig
