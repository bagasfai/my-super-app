"use client";

import { promptInstall, useInstall } from "@/lib/install";
import { useT } from "@/lib/i18n";

export function InstallCard() {
  const t = useT();
  const state = useInstall();
  if (state === "installed") return null;
  return (
    <section aria-labelledby="h-install" style={{ marginTop: 22 }}>
      <div className="quick-head">
        <h2 id="h-install">{t.install.title}</h2>
      </div>
      <p className="set-note">
        {t.install.note}
      </p>
      <div className="empty install-card">
        {/* eslint-disable-next-line @next/next/no-img-element -- a 44px static icon, no optimising needed */}
        <img src="/icon-192.png" alt="" width={44} height={44} />
        {state === "prompt" && (
          <>
            <p>Super App</p>
            <button onClick={promptInstall}>{t.install.button}</button>
          </>
        )}
        {state === "ios" && <p>{t.install.ios}</p>}
        {state === "manual" && <p>{t.install.manual}</p>}
      </div>
    </section>
  );
}
