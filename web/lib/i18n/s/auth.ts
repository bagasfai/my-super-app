import { pair } from "../pair";

export const auth = pair(
  {
    signIn: "Sign in", register: "Create account",
    signInLead: "Pick up today's money notes.",
    registerLead: "One account for all your money notes. Basic categories are set up for you.",
    nickname: "Nickname", email: "Email", password: "Password",
    toRegister: "No account yet? Sign up", toSignIn: "Already have an account? Sign in",
  },
  {
    signIn: "Masuk", register: "Buat akun",
    signInLead: "Lanjut catat uang hari ini.",
    registerLead: "Satu akun buat semua catatan uangmu. Kategori dasar langsung disiapkan.",
    nickname: "Nama panggilan", email: "Email", password: "Password",
    toRegister: "Belum punya akun? Daftar", toSignIn: "Sudah punya akun? Masuk",
  },
);

export const lang = pair(
  { label: "Language", en: "English", id: "Bahasa Indonesia" },
  { label: "Bahasa", en: "English", id: "Bahasa Indonesia" },
);
