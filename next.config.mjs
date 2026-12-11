/** @type {import('next').NextConfig} */
const nextConfig = {
  // Strict Mode double-invokes effects in dev, which would start the GSAP/Lenis/WebGL
  // choreography twice. The original pages run their scripts exactly once.
  reactStrictMode: false,
  // lets a phone on the same Wi-Fi open the dev server (the UPI chapter's scan-to-pay demo)
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*'],
};

export default nextConfig;
