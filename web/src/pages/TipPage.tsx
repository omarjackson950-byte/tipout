import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AccountBar } from "../components/AccountBar";
import { QrCard } from "../components/QrCard";
import { deposit, friendlyError, readShift, type ChainShift } from "../lib/chain";
import { contractReady, tipUrl } from "../lib/config";
import { formatExact, parseDollars } from "../lib/money";
import { useHouse } from "../lib/wallet";

export function TipPage() {
  const params = useParams();
  const id = Number(params.id);
  const { house } = useHouse();
  const [shift, setShift] = useState<ChainShift | null>(null);
  const [amount, setAmount] = useState("2.00");
  const [error, setError] = useState("");
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!contractReady || !Number.isInteger(id) || id < 1) return;
    let cancelled = false;
    readShift(id)
      .then((next) => {
        if (!cancelled) setShift(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(friendlyError(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const open = shift?.status === 1;

  return (
    <div className="page">
      <section className="intro tight">
        <p className="kicker light">Add to the pool</p>
        <h1>{shift?.label || `Shift ${id}`}</h1>
        <p>
          {shift
            ? `The pool so far is ${formatExact(shift.pool)}. ${open ? "It is still open." : "It is closed."}`
            : "Loading the shift…"}
        </p>
      </section>
      {open ? <QrCard url={tipUrl(id)} /> : null}
      {open ? (
        <section className="sheet">
          <h2>Send testnet USDC</h2>
          <label>
            Amount
            <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </label>
          <AccountBar />
          <button
            type="button"
            className="button"
            disabled={busy || !house}
            onClick={() => {
              const parsed = parseDollars(amount);
              if (!house || !parsed || parsed <= 0n) {
                setError("Enter an amount and a house or customer account.");
                return;
              }
              setBusy(true);
              setError("");
              deposit(house, id, parsed)
                .then(async (nextHash) => {
                  setHash(nextHash);
                  setShift(await readShift(id));
                })
                .catch((caught: unknown) => setError(friendlyError(caught)))
                .finally(() => setBusy(false));
            }}
          >
            {busy ? "Sending…" : "Add to the pool"}
          </button>
          {hash ? <p className="message">Deposited. Transaction {hash.slice(0, 10)}…</p> : null}
        </section>
      ) : shift ? (
        <p className="source">
          This pool is closed. <Link to={`/shift/${id}`}>Read the payout.</Link>
        </p>
      ) : null}
      {error ? (
        <p className="message" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
