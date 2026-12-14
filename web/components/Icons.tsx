import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, strokeWidth = 2.2, children, ...rest }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

const paths: Record<string, React.ReactNode> = {
  food: <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7" />,
  fuel: <path d="M3 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18M3 22h12M3 10h12M15 13h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3" />,
  transfer: <path d="M17 3l4 4-4 4M21 7H7M7 21l-4-4 4-4M3 17h14" />,
  shop: <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0" />,
  fee: <><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>,
  laundry: <><rect x="4" y="2" width="16" height="20" rx="2" /><circle cx="12" cy="13" r="5" /><path d="M8 6h.01M11 6h.01" /></>,
  bill: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  fun: <><circle cx="12" cy="12" r="10" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" /></>,
  health: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z" />,
  family: <><circle cx="9" cy="7" r="4" /><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M21 21v-2a4 4 0 0 0-3-3.9" /></>,
  book: <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />,
  home: <path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10" />,
  adjust: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  salary: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></>,
  bonus: <path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z" />,
  in: <path d="M12 5v14M5 12l7 7 7-7" />,
  opening: <path d="M5 12h14M12 5l7 7-7 7" />,
  cash: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>,
  bank: <path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10l10-7 10 7z" />,
  ewallet: <><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  savings: <path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5zM2 9v1a2 2 0 0 0 2 2" />,
  card: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>,
  loan: <><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
};

export function Glyph({ name, size = 18 }: { name: string; size?: number }) {
  return <Svg size={size}>{paths[name] ?? <circle cx="12" cy="12" r="4" />}</Svg>;
}

export const Plus = ({ size = 28 }: { size?: number }) => <Svg size={size} strokeWidth={2.6}><path d="M12 5v14M5 12h14" /></Svg>;
export const Close = () => <Svg size={16} strokeWidth={2.4}><path d="M18 6 6 18M6 6l12 12" /></Svg>;
export const ChevronLeft = ({ size = 20 }: { size?: number }) => <Svg size={size} strokeWidth={2.4}><path d="m15 18-6-6 6-6" /></Svg>;
export const ChevronRight = ({ size = 20 }: { size?: number }) => <Svg size={size} strokeWidth={2.4}><path d="m9 18 6-6-6-6" /></Svg>;
export const ChevronDown = () => <Svg size={14} strokeWidth={2.6} style={{ flex: "none" }}><path d="m6 9 6 6 6-6" /></Svg>;
export const Backspace = () => <Svg size={24} strokeWidth={2}><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" /><path d="m16 10-4 4m0-4 4 4" /></Svg>;
export const Search = () => <Svg size={21} strokeWidth={2}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>;
export const Sun = () => <Svg size={21} strokeWidth={2}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Svg>;
export const Moon = () => <Svg size={21} strokeWidth={2}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></Svg>;
export const Sliders = () => <Svg size={18} strokeWidth={2}><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></Svg>;

export const NavList = () => <Svg size={21} strokeWidth={2}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></Svg>;
export const NavBudget = () => <Svg size={21} strokeWidth={2}><path d="M21 12a9 9 0 1 1-9-9v9z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15z" /></Svg>;
export const NavWallet = () => <Svg size={21} strokeWidth={2}><path d="M20 7H5a2 2 0 0 1 0-4h13v4" /><path d="M3 5v14a2 2 0 0 0 2 2h15V7" /><path d="M16 14h.01" /></Svg>;
export const NavBills = () => <Svg size={21} strokeWidth={2}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></Svg>;
export const NavSavings = () => <Svg size={21} strokeWidth={2}><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5zM2 9v1a2 2 0 0 0 2 2" /></Svg>;
export const NavReport = () => <Svg size={21} strokeWidth={2}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>;
export const CloudOff = () => (
  <Svg size={15} strokeWidth={2.4}><path d="M2 2l20 20M5.8 5.9A6 6 0 0 0 7 18h10.5M20.7 15.6A4 4 0 0 0 17.5 9h-1A6 6 0 0 0 9.4 4.5" /></Svg>
);
export const Sync = () => (
  <Svg size={15} strokeWidth={2.4}><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M3 21v-5h5" /></Svg>
);
export const Funnel = () => <Svg size={18} strokeWidth={2}><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z" /></Svg>;
