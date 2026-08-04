/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 避免 Windows 上 .next/trace 被鎖檔導致 EPERM
  distDir: '.next-dev'
}

export default nextConfig

