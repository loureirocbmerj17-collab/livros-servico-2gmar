import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SDK da Vercel Sandbox (consulta ao SisGeO) roda como dependência Node, sem empacotar.
  serverExternalPackages: ["@vercel/sandbox"],
};

export default nextConfig;
