import type { CSSProperties } from "react";
import { useT } from "@/lib/i18n";

type Size = { w?: number | string; h?: number; r?: number; style?: CSSProperties };

export function Bone({ w = "100%", h = 14, r = 7, style }: Size) {
  return <span className="bone" style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

// Wraps every placeholder so screen readers hear one "loading" instead of a pile of empty shapes.
export function Loading({ label, children }: { label?: string; children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="skel" role="status" aria-label={label ?? t.common.loading} aria-busy="true">
      {children}
    </div>
  );
}

export function SkelHero({ meter = true }: { meter?: boolean }) {
  return (
    <section className="skel-hero">
      <Bone w="46%" h={14} />
      <Bone w="72%" h={46} r={14} style={{ marginTop: 10 }} />
      {meter && (
        <div className="skel-meter">
          <Bone h={22} r={6} />
          <Bone w="64%" h={22} r={6} />
        </div>
      )}
    </section>
  );
}

const widths = ["62%", "48%", "70%", "54%", "66%", "44%", "58%", "50%"];

export function SkelRows({ n = 6, head = true }: { n?: number; head?: boolean }) {
  return (
    <div className="skel-rows">
      {head && <div className="skel-head"><Bone w={110} h={16} /><Bone w={70} h={13} /></div>}
      {Array.from({ length: n }, (_, i) => (
        <div className="skel-row" key={i}>
          <Bone w={38} h={38} r={12} />
          <div className="skel-row-body">
            <Bone w={widths[i % widths.length]} h={14} />
            <Bone w="34%" h={11} style={{ marginTop: 7 }} />
          </div>
          <Bone w={64} h={15} />
        </div>
      ))}
    </div>
  );
}

export function SkelCards({ n = 4, tall = false, head = true }: { n?: number; tall?: boolean; head?: boolean }) {
  return (
    <div className="skel-cards">
      {head && <div className="skel-head"><Bone w={120} h={16} /></div>}
      {Array.from({ length: n }, (_, i) => (
        <div className="skel-card" key={i} style={{ minHeight: tall ? 96 : 58 }}>
          <Bone w={widths[(i + 2) % widths.length]} h={14} />
          <Bone w="30%" h={11} style={{ marginTop: 8 }} />
          {tall && <Bone h={10} r={5} style={{ marginTop: 14 }} />}
        </div>
      ))}
    </div>
  );
}

const bars = [58, 82, 40, 96, 70, 50, 88];

export function SkelChart() {
  return (
    <section className="skel-chart" aria-hidden="true">
      <Bone w={130} h={16} />
      <div className="skel-bars">
        {bars.map((b, i) => <Bone key={i} h={b} r={6} style={{ alignSelf: "flex-end" }} />)}
      </div>
    </section>
  );
}

export function SkelChips({ n = 4 }: { n?: number }) {
  return (
    <div className="skel-chips">
      {Array.from({ length: n }, (_, i) => <Bone key={i} w={[74, 92, 64, 84][i % 4]} h={34} r={17} />)}
    </div>
  );
}
