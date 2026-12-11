import { Dock } from "@/components/Dock";
import { Providers } from "../providers";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      {children}
      <Dock />
    </Providers>
  );
}
