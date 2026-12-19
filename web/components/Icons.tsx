import { createElement } from "react";
import {
  ArrowDownLeft, ArrowLeftRight, ArrowRight, Baby, Banknote, Beer, Bike, BookOpen, Briefcase, Bus, Cake,
  CalendarDays, Car, CarTaxiFront, ChartColumn, ChartPie, ChevronDown as LChevronDown, ChevronLeft as LChevronLeft,
  ChevronRight as LChevronRight, Church, Cigarette, CloudOff as LCloudOff, Coffee, Coins, CreditCard, Delete, Dog,
  Droplet, Dumbbell, Film, Fish, Flame, Fuel, Funnel as LFunnel, Gamepad2, Gem, Gift, Glasses, GraduationCap, HandCoins,
  HandHeart, HeartPulse, Hotel, House, KeyRound, Landmark, Laptop, List, MapPin, Moon as LMoon, MoonStar, Motorbike,
  Music, Package, PartyPopper, Pencil, Percent, Phone, PiggyBank, Pill, Pizza, Plane, Plug, Plus as LPlus, Receipt,
  RefreshCw, Scissors, Search as LSearch, Shapes, Shirt, ShieldCheck, ShoppingBag, SlidersHorizontal, Smartphone, Smile,
  Sparkles, Sprout, SquareParking, Star, Stethoscope, Store, Sun as LSun, Tag, TentTree, Ticket, TrainFront, Trash2,
  TrendingUp, Trophy, Truck, Tv, Users, Utensils, Wallet, WashingMachine, Wifi, Wrench, X, Zap,
  type LucideIcon,
} from "lucide-react";

type Opt = { size?: number; strokeWidth?: number };

function wrap(I: LucideIcon, size: number, strokeWidth = 2) {
  const C = ({ size: s = size, strokeWidth: w = strokeWidth }: Opt = {}) => (
    <I size={s} strokeWidth={w} aria-hidden="true" style={{ flex: "none" }} />
  );
  C.displayName = I.displayName;
  return C;
}

export type IconChoice = { key: string; Icon: LucideIcon };
export type IconGroup = { key: "food" | "transport" | "home" | "life" | "fun" | "money"; icons: IconChoice[] };

// What the category icon picker offers. Keys are what the API stores in categories.icon.
export const iconGroups: IconGroup[] = [
  { key: "food", icons: [
    { key: "utensils", Icon: Utensils },
    { key: "coffee", Icon: Coffee },
    { key: "pizza", Icon: Pizza },
    { key: "cake", Icon: Cake },
    { key: "beer", Icon: Beer },
    { key: "shopping-bag", Icon: ShoppingBag },
    { key: "store", Icon: Store },
    { key: "shirt", Icon: Shirt },
    { key: "package", Icon: Package },
    { key: "gem", Icon: Gem },
    { key: "cigarette", Icon: Cigarette },
  ] },
  { key: "transport", icons: [
    { key: "fuel", Icon: Fuel },
    { key: "motorbike", Icon: Motorbike },
    { key: "car", Icon: Car },
    { key: "car-taxi-front", Icon: CarTaxiFront },
    { key: "bus", Icon: Bus },
    { key: "train-front", Icon: TrainFront },
    { key: "plane", Icon: Plane },
    { key: "bike", Icon: Bike },
    { key: "square-parking", Icon: SquareParking },
    { key: "truck", Icon: Truck },
  ] },
  { key: "home", icons: [
    { key: "house", Icon: House },
    { key: "key-round", Icon: KeyRound },
    { key: "receipt", Icon: Receipt },
    { key: "zap", Icon: Zap },
    { key: "droplet", Icon: Droplet },
    { key: "flame", Icon: Flame },
    { key: "wifi", Icon: Wifi },
    { key: "phone", Icon: Phone },
    { key: "washing-machine", Icon: WashingMachine },
    { key: "wrench", Icon: Wrench },
    { key: "plug", Icon: Plug },
  ] },
  { key: "life", icons: [
    { key: "heart-pulse", Icon: HeartPulse },
    { key: "stethoscope", Icon: Stethoscope },
    { key: "pill", Icon: Pill },
    { key: "glasses", Icon: Glasses },
    { key: "dumbbell", Icon: Dumbbell },
    { key: "scissors", Icon: Scissors },
    { key: "users", Icon: Users },
    { key: "baby", Icon: Baby },
    { key: "dog", Icon: Dog },
    { key: "fish", Icon: Fish },
    { key: "graduation-cap", Icon: GraduationCap },
    { key: "book-open", Icon: BookOpen },
    { key: "church", Icon: Church },
    { key: "moon-star", Icon: MoonStar },
    { key: "hand-heart", Icon: HandHeart },
  ] },
  { key: "fun", icons: [
    { key: "party-popper", Icon: PartyPopper },
    { key: "smile", Icon: Smile },
    { key: "film", Icon: Film },
    { key: "music", Icon: Music },
    { key: "gamepad-2", Icon: Gamepad2 },
    { key: "tv", Icon: Tv },
    { key: "ticket", Icon: Ticket },
    { key: "tent-tree", Icon: TentTree },
    { key: "hotel", Icon: Hotel },
    { key: "map-pin", Icon: MapPin },
    { key: "gift", Icon: Gift },
  ] },
  { key: "money", icons: [
    { key: "banknote", Icon: Banknote },
    { key: "briefcase", Icon: Briefcase },
    { key: "laptop", Icon: Laptop },
    { key: "star", Icon: Star },
    { key: "trophy", Icon: Trophy },
    { key: "trending-up", Icon: TrendingUp },
    { key: "coins", Icon: Coins },
    { key: "hand-coins", Icon: HandCoins },
    { key: "piggy-bank", Icon: PiggyBank },
    { key: "percent", Icon: Percent },
    { key: "shield-check", Icon: ShieldCheck },
    { key: "arrow-down-left", Icon: ArrowDownLeft },
    { key: "sprout", Icon: Sprout },
    { key: "sparkles", Icon: Sparkles },
    { key: "tag", Icon: Tag },
    { key: "shapes", Icon: Shapes },
  ] },
];

const legacy: Record<string, LucideIcon> = {
  food: Utensils, fuel: Fuel, transfer: ArrowLeftRight, shop: ShoppingBag, fee: Percent, laundry: WashingMachine,
  bill: Receipt, fun: PartyPopper, health: HeartPulse, family: Users, book: GraduationCap, home: House,
  adjust: SlidersHorizontal, salary: Banknote, bonus: Star, in: ArrowDownLeft, opening: ArrowRight,
  cash: Banknote, bank: Landmark, ewallet: Smartphone, savings: PiggyBank, card: CreditCard, loan: HandCoins,
};

const byKey: Record<string, LucideIcon> = { ...legacy };
for (const g of iconGroups) for (const i of g.icons) byKey[i.key] = i.Icon;

// Seeded categories use the old short names (food, bill); both those and picker keys resolve here.
export function iconFor(name: string | null | undefined): LucideIcon {
  return (name && byKey[name]) || Shapes;
}

export function Glyph({ name, size = 18 }: { name: string | null | undefined; size?: number }) {
  return createElement(iconFor(name), { size, strokeWidth: 2.2, "aria-hidden": true, style: { flex: "none" } });
}

export const Plus = wrap(LPlus, 28, 2.6);
export const Close = wrap(X, 16, 2.4);
export const ChevronLeft = wrap(LChevronLeft, 20, 2.4);
export const ChevronRight = wrap(LChevronRight, 20, 2.4);
export const ChevronDown = wrap(LChevronDown, 14, 2.6);
export const Backspace = wrap(Delete, 24);
export const Search = wrap(LSearch, 21);
export const Sun = wrap(LSun, 21);
export const Moon = wrap(LMoon, 21);
export const Sliders = wrap(SlidersHorizontal, 18);
export const Edit = wrap(Pencil, 16);
export const Trash = wrap(Trash2, 16);

export const NavList = wrap(List, 21);
export const NavBudget = wrap(ChartPie, 21);
export const NavWallet = wrap(Wallet, 21);
export const NavBills = wrap(CalendarDays, 21);
export const NavSavings = wrap(PiggyBank, 21);
export const NavReport = wrap(ChartColumn, 21);
export const CloudOff = wrap(LCloudOff, 15, 2.4);
export const Sync = wrap(RefreshCw, 15, 2.4);
export const Funnel = wrap(LFunnel, 18);
