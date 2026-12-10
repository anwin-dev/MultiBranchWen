/** @type {import('next').NextConfig} */
const nextConfig = {
  // Strict Mode double-invokes effects in dev, which would start the GSAP/Lenis/WebGL
  // choreography twice. The original pages run their scripts exactly once.
  reactStrictMode: false,
};

export default nextConfig;
