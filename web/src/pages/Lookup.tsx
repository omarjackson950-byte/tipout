import { useState } from "react";
import { Link } from "react-router-dom";
import { StrKey } from "@stellar/stellar-sdk";
import { friendlyError, readShift, readStaffShifts } from "../lib/chain";
import { contractReady, shorten } from "../lib/config";
import { formatCents } from "../lib/money";

type Hit = { id: number; label: string; amount: bigint; role: string };

export function Lookup() {
  const [address, setAddress] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);

  async function search() {
    const account = address.trim();
    if (!StrKey.isValidEd25519PublicKey(account) && !StrKey.isValidContract(account)) {
      setError("Enter a Stellar account or contract address.");
      return;
    }
    setBusy(true);
    setError("");
    setSearched(true);
    try {
      const ids = await readStaffShifts(account);
      const shifts = await Promise.all(ids.map((id) => readShift(id)));
      setHits(
        shifts.map((shift) => {
          const line =
            shift.lines.find((entry) => entry.account === account) ??
            shift.members.find((entry) => entry.account === account);
          const amount = shift.lines.find((entry) => entry.account === account)?.amount ?? 0n;
          return {
            id: shift.id,
            label: shift.label,
            amount,
            role: line && "role" in line ? line.role : "",
          };
        }),
      );
    } catch (caught) {
      setHits([]);
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <section className="sheet">
        <h1>Look up a payout</h1>
        <p>Paste the address that was on the shift. The page explains that person’s share in plain language.</p>
        <label>
          Stellar address
          <input value={address} spellCheck={false} onChange={(event) => setAddress(event.target.value)} placeholder="G…" />
        </label>
        <button type="button" className="button" disabled={busy || !contractReady} onClick={() => void search()}>
          {busy ? "Looking…" : "Find shifts"}
        </button>
        {!contractReady ? <p className="message">This build has no contract id yet.</p> : null}
        {error ? (
          <p className="message" role="alert">
            {error}
          </p>
        ) : null}
      </section>
      {searched && hits.length === 0 && !error ? (
        <p className="source">No shifts for {shorten(address.trim())}.</p>
      ) : null}
      <ul className="hits">
        {hits.map((hit) => (
          <li key={hit.id}>
            <Link to={`/shift/${hit.id}?as=${encodeURIComponent(address.trim())}`}>
              <strong>{hit.label || `Shift ${hit.id}`}</strong>
              <span>
                {hit.role} · {formatCents(hit.amount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
