import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AccountBar } from "../components/AccountBar";
import { QrCard } from "../components/QrCard";
import { Receipt } from "../components/Receipt";
import { cancelShift, friendlyError, readShift, settle, type ChainShift } from "../lib/chain";
import { contractReady, deployed, expertAccount, expertContract, expertTx, tipUrl } from "../lib/config";
import { shiftReceipt } from "../lib/view";
import { useHouse } from "../lib/wallet";

export function ShiftPage() {
  const params = useParams();
  const [search] = useSearchParams();
  const id = Number(params.id);
  const you = search.get("as") ?? undefined;
  const { house } = useHouse();
  const [shift, setShift] = useState<ChainShift | null>(null);
  const [error, setError] = useState("");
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

  async function act(kind: "settle" | "cancel") {
    if (!house || !shift) return;
    setBusy(true);
    setError("");
    try {
      if (kind === "settle") await settle(house, shift.id);
      else await cancelShift(house, shift.id);
      setShift(await readShift(shift.id));
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!contractReady) {
    return <p className="page source">This build does not have a contract id yet.</p>;
  }
  if (!Number.isInteger(id) || id < 1) {
    return <p className="page source">That shift id is not valid.</p>;
  }

  const recorded = id === deployed.exampleShiftId ? deployed.transactions : {};

  return (
    <div className="page">
      {error ? (
        <p className="message" role="alert">
          {error}
        </p>
      ) : null}
      {shift ? (
        <Receipt
          model={shiftReceipt(shift, "Numbers come from the contract. The sentences are written from those numbers.")}
          you={you}
        />
      ) : (
        <p className="source">{error ? "" : "Loading the shift…"}</p>
      )}
      {shift?.status === 1 ? <QrCard url={tipUrl(shift.id)} /> : null}
      {shift?.status === 1 ? (
        <section className="sheet">
          <h2>Close it</h2>
          <p>Paying out sends each share. Cancelling returns the whole escrow to the house account.</p>
          <AccountBar />
          <div className="row">
            <button type="button" className="button" disabled={busy || !house} onClick={() => void act("settle")}>
              Pay everyone
            </button>
            <button type="button" className="button ghost" disabled={busy || !house} onClick={() => void act("cancel")}>
              Cancel and refund
            </button>
          </div>
        </section>
      ) : null}
      <section className="links">
        <a href={expertContract(deployed.contractId)}>Contract on Stellar Expert</a>
        {shift?.members.map((member) => (
          <a key={member.account} href={expertAccount(member.account)}>
            {member.role} on Stellar Expert
          </a>
        ))}
        {Object.entries(recorded).map(([name, hash]) =>
          hash ? (
            <a key={name} href={expertTx(hash)}>
              {name} transaction
            </a>
          ) : null,
        )}
        <Link to={`/shift/${id}/tip`}>Tip page</Link>
      </section>
    </div>
  );
}
