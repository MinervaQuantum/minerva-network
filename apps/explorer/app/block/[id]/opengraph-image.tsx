import { OG_SIZE, ogCard } from "@/lib/og";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Minerva block";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const title = /^\d+$/.test(id) ? `Block #${Number(id).toLocaleString("en-US")}` : id.toLowerCase();
  return ogCard({ eyebrow: "Block", title, sub: "Minerva testnet · chain 77138" });
}
