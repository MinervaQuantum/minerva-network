import { redirect } from "next/navigation";

// A PQ account is an address; its panel lives on the address page.
export default async function AccountRedirect({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  redirect(`/address/${address.toLowerCase()}`);
}
