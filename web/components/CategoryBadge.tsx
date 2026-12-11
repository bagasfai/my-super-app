import { Glyph } from "./Icons";

export const swatch = (color: string | null | undefined) => `var(--${color ?? "ube"})`;

export function Badge({ color, icon }: { color: string | null | undefined; icon: string }) {
  return (
    <div className="row-badge" style={{ background: swatch(color) }}>
      <Glyph name={icon} />
    </div>
  );
}
