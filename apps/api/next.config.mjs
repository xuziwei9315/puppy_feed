import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js'

/**
 * 開發伺服器用 .next-dev，build / start 用預設的 .next（Vercel 也必須用 .next）。
 * 兩者分開，才不會在 Windows 上互搶 .next/trace，或 build 時把正在跑的 dev server 弄壞。
 * @param {string} phase
 * @returns {import('next').NextConfig}
 */
export default function nextConfig(phase) {
  return {
    reactStrictMode: true,
    ...(phase === PHASE_DEVELOPMENT_SERVER && !process.env.VERCEL ? { distDir: '.next-dev' } : {})
  }
}
