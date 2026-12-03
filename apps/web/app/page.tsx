import { Hero } from "./sections/Hero";
import { Technology } from "./sections/Technology";
import { AccountSequence } from "./sections/AccountSequence";
import { AuthorizationPath } from "./sections/AuthorizationPath";
import { CoreV1Preview } from "./sections/CoreV1Preview";
import { SpecSheet } from "./sections/SpecSheet";
import { WalletSection } from "./sections/WalletSection";
import { TokenSection } from "./sections/TokenSection";
import { SecurityCenter } from "./sections/SecurityCenter";
import { Participate } from "./sections/Participate";
import { Foundations } from "./sections/Foundations";

export default function Page() {
  return (
    <>
      <Hero />
      <Technology />
      <AccountSequence />
      <AuthorizationPath />
      <CoreV1Preview />
      <SpecSheet />
      <WalletSection />
      <TokenSection />
      <SecurityCenter />
      <Participate />
      <Foundations />
    </>
  );
}
