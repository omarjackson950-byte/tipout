import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { HouseSigner } from "./chain";

const STORAGE = "tipout.house";

type WalletValue = {
  house: HouseSigner | null;
  save: (house: HouseSigner) => void;
  forget: () => void;
};

const WalletContext = createContext<WalletValue | null>(null);

function readHouse(): HouseSigner | null {
  try {
    const raw = sessionStorage.getItem(STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HouseSigner>;
    if (!parsed.publicKey || !parsed.secret) return null;
    return { publicKey: parsed.publicKey, secret: parsed.secret };
  } catch {
    return null;
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [house, setHouse] = useState<HouseSigner | null>(() => readHouse());
  const value = useMemo<WalletValue>(
    () => ({
      house,
      save(next) {
        sessionStorage.setItem(STORAGE, JSON.stringify(next));
        setHouse(next);
      },
      forget() {
        sessionStorage.removeItem(STORAGE);
        setHouse(null);
      },
    }),
    [house],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useHouse(): WalletValue {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useHouse must be used inside WalletProvider");
  return value;
}
