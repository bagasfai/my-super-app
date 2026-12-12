"use client";

import { promptInstall, useInstall } from "@/lib/install";

export function InstallCard() {
  const state = useInstall();
  if (state === "installed") return null;
  return (
    <section aria-labelledby="h-install" style={{ marginTop: 22 }}>
      <div className="quick-head">
        <h2 id="h-install">Pasang di layar utama</h2>
      </div>
      <p className="set-note">
        Terbuka seperti aplikasi biasa, dan tetap bisa dipakai mencatat waktu tidak ada sinyal. Transaksinya dikirim begitu tersambung lagi.
      </p>
      <div className="empty install-card">
        {/* eslint-disable-next-line @next/next/no-img-element -- a 44px static icon, no optimising needed */}
        <img src="/icon-192.png" alt="" width={44} height={44} />
        {state === "prompt" && (
          <>
            <p>Super App</p>
            <button onClick={promptInstall}>Pasang</button>
          </>
        )}
        {state === "ios" && <p>Di Safari, tekan tombol Bagikan, lalu pilih Tambah ke Layar Utama.</p>}
        {state === "manual" && <p>Buka menu browser, lalu pilih Pasang aplikasi atau Tambahkan ke layar utama.</p>}
      </div>
    </section>
  );
}
