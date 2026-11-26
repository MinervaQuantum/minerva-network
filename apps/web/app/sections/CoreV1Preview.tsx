import Link from "next/link";
import { CORE_V1, STATUS_ORDER } from "@/lib/evidence";
import { StatusChip } from "@/components/ui/StatusChip";
import { BUILD } from "@/lib/site";

export function CoreV1Preview() {
  return (
    <section id="core-v1" aria-labelledby="core-heading" className="rule">
      <div className="wrap section">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">Verification status</p>
            <h2 id="core-heading" className="mt-4 text-[clamp(28px,3.4vw,44px)]">
              Core v1: post-quantum account hardening
            </h2>
            <p className="mt-5 text-[14px] text-ink-2">
              Each verification area carries a status, the tests behind it and the scope those tests
              cover. Tested version {BUILD.node}, commit {BUILD.commit}, {BUILD.date}.
            </p>
            <Link href="/core-v1/" className="btn btn-outline arrow mt-8">
              Full evidence page
            </Link>
          </div>

          <div className="lg:col-span-8">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  <th className="eyebrow pb-3 font-normal">Area</th>
                  <th className="eyebrow pb-3 font-normal">Status</th>
                  <th className="eyebrow hidden pb-3 font-normal md:table-cell">Scope</th>
                </tr>
              </thead>
              <tbody>
                {CORE_V1.map((area) => (
                  <tr key={area.id} className="border-t border-line align-top">
                    <td className="py-3 pr-6">
                      <Link href={`/core-v1/#${area.id}`} className="font-display text-[15px]">
                        {area.area}
                      </Link>
                    </td>
                    <td className="py-3 pr-6">
                      <StatusChip status={area.status} />
                    </td>
                    <td className="hidden py-3 text-[13px] text-ink-2 md:table-cell">{area.scope}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mono mt-5 text-[12px] text-ink-2">
              Statuses: {STATUS_ORDER.join(" · ")}. No area is independently reviewed or multi-node
              verified yet.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
