import { Hero } from "./sections/Hero";
import { Technology } from "./sections/Technology";
import { AccountSequence } from "./sections/AccountSequence";
import { LiveNetwork } from "./sections/LiveNetwork";
import { WalletSection } from "./sections/WalletSection";
import { TokenSection } from "./sections/TokenSection";
import { Participate } from "./sections/Participate";

export default function Page() {
  return (
    <>
      <Hero />
      <Technology />
      <AccountSequence />
      <LiveNetwork />
      <WalletSection />
      <TokenSection />
      <Participate />
    </>
  );
}
