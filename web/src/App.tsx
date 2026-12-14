import { HashRouter, Route, Routes } from "react-router-dom";
import { Shell } from "./components/Shell";
import { WalletProvider } from "./lib/wallet";
import { Guide } from "./pages/Guide";
import { Home } from "./pages/Home";
import { Lookup } from "./pages/Lookup";
import { NewShift } from "./pages/NewShift";
import { ShiftPage } from "./pages/ShiftPage";
import { TipPage } from "./pages/TipPage";

export function App() {
  return (
    <WalletProvider>
      <HashRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/shift/new" element={<NewShift />} />
            <Route path="/shift/:id" element={<ShiftPage />} />
            <Route path="/shift/:id/tip" element={<TipPage />} />
            <Route path="/lookup" element={<Lookup />} />
            <Route path="/guide" element={<Guide />} />
          </Routes>
        </Shell>
      </HashRouter>
    </WalletProvider>
  );
}
