import { useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import {
  friendlyError,
  fundWithFriendbot,
  openUsdcTrustline,
  randomAccount,
} from "../lib/chain";
import { shorten } from "../lib/config";
import { useHouse } from "../lib/wallet";

export function AccountBar() {
  const { house, save, forget } = useHouse();
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  if (!house) {
    return (
      <section className="sheet account">
        <h2>House account</h2>
        <p>
          Paste a testnet secret, or make one here. It stays in this browser tab and is never sent to a TipOut server.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            try {
              const keypair = Keypair.fromSecret(secret.trim());
              save({ publicKey: keypair.publicKey(), secret: keypair.secret() });
              setSecret("");
              setMessage("Saved in this tab.");
            } catch {
              setMessage("That is not a Stellar secret key.");
            }
          }}
        >
          <label>
            Testnet secret key
            <input
              type="password"
              autoComplete="off"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              placeholder="S…"
            />
          </label>
          <button type="submit" className="button">
            Use this key
          </button>
        </form>
        <div className="row">
          <button
            type="button"
            className="button ghost"
            onClick={() => {
              save(randomAccount());
              setMessage("New key saved in this tab. Fund it before you pay a shift.");
            }}
          >
            Make a key
          </button>
        </div>
        {message ? <p className="message">{message}</p> : null}
      </section>
    );
  }

  return (
    <section className="sheet account">
      <h2>House account</h2>
      <p className="addr">{shorten(house.publicKey)}</p>
      <div className="row">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await fundWithFriendbot(house.publicKey);
              return "Friendbot sent testnet XLM. Next, open a USDC trustline, then use the Circle faucet.";
            })
          }
        >
          Fund with Friendbot
        </button>
        <button
          type="button"
          className="button ghost"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const hash = await openUsdcTrustline(house.secret);
              return `USDC trustline is open. ${hash.slice(0, 8)}…`;
            })
          }
        >
          Trust USDC
        </button>
        <button type="button" className="button ghost" onClick={forget}>
          Forget key
        </button>
      </div>
      {message ? <p className="message">{message}</p> : null}
    </section>
  );
}
