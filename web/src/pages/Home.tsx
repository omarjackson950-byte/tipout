import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Receipt } from "../components/Receipt";
import { friendlyError, readShift } from "../lib/chain";
import { contractReady, deployed } from "../lib/config";
import { sampleReceipt, shiftReceipt, type ReceiptModel } from "../lib/view";

export function Home() {
  const [model, setModel] = useState<ReceiptModel>(sampleReceipt());
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!contractReady || deployed.exampleShiftId < 1) return;
    let cancelled = false;
    readShift(deployed.exampleShiftId)
      .then((shift) => {
        if (cancelled) return;
        setModel(
          shiftReceipt(
            shift,
            "Read from the TipOut contract on Stellar testnet. The words are generated from those numbers.",
          ),
        );
        setLive(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setModel({
          ...sampleReceipt(),
          sourceNote: `Could not reach testnet (${friendlyError(error)}). Showing the sample math instead.`,
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="home">
      <section className="intro">
        <p className="kicker light">For the close</p>
        <h1>The tip pool, written down and paid out.</h1>
        <p className="lede">
          A manager enters the shift, the weights, and the hours. A Soroban contract holds the pool and pays each share in testnet USDC. Everyone can read how their number was made.
        </p>
        <h2>Why this matters</h2>
        <p>
          The person closing a small bar is still in the building, with a phone, a jar, and a list of who got cut. The
          weights are whatever that house already uses. The argument is the leftover cent, and the cash that goes out
          late.
        </p>
        <p>
          TipOut is that close, written down. The contract holds the pool. Each person can read the fraction, the
          rounding, and the exact units.
        </p>
        <div className="actions">
          <Link className="button" to="/shift/new">
            Run a shift
          </Link>
          <Link className="button ghost" to={live ? `/shift/${deployed.exampleShiftId}` : "/guide"}>
            {live ? "Open the example" : "How to run it"}
          </Link>
        </div>
      </section>
      <Receipt model={model} />
    </div>
  );
}
