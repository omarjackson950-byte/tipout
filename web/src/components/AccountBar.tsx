import { useEffect, useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import {
  claimDemoUsdc,
  friendlyError,
  fundWithFriendbot,
  openUsdcTrustline,
  randomAccount,
  readUsdc,
} from "../lib/chain";
import { deployed, shorten } from "../lib/config";
import { useHouse } from "../lib/wallet";

type Ready = { funded: boolean; trusts: boolean; balance: string };

export function AccountBar() {
  const { house, save, forget } = useHouse();
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"ok" | "plain">("plain");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<Ready | null>(null);

  useEffect(() => {
    if (!house) {
      setReady(null);
      return;
    }
    let cancelled = false;
    readUsdc(house.publicKey)
      .then((next) => {
        if (!cancelled) setReady(next);
      })
      .catch(() => {
        if (!cancelled) setReady(null);
      });
    return () => {
      cancelled = true;
    };
  }, [house, message]);

  async function prepare(existing: { publicKey: string; secret: string } | null) {
    const signer = existing ?? randomAccount();
    if (!existing) save(signer);
    setBusy(true);
    setTone("ok");
    setMessage("");
    try {
      setMessage("Funding the account with Friendbot…");
      await fundWithFriendbot(signer.publicKey);
      setMessage("Opening a USDC trustline…");
      await openUsdcTrustline(signer.secret);
      setMessage("Claiming 5 testnet USDC from TipOut's faucet…");
      const hash = await claimDemoUsdc(signer);
      const status = await readUsdc(signer.publicKey);
      setReady(status);
      setTone("ok");
      setMessage(`Ready. This account holds about ${status.balance} USDC. Claim ${hash.slice(0, 8)}…`);
    } catch (error) {
      const text = friendlyError(error);
      if (/already claimed/i.test(text)) {
        const status = await readUsdc(signer.publicKey);
        setReady(status);
        setTone("ok");
        setMessage(`This account already has its faucet USDC (${status.balance}).`);
      } else {
        setTone("plain");
        setMessage(text);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sheet account">
      <h2>House account</h2>
      <p>
        One button creates a testnet key, asks Friendbot for XLM, opens a USDC trustline, and claims 5 Circle testnet
        USDC. The key stays in this browser tab. TipOut has no server to send it to.
      </p>
      {house ? (
        <>
          <p className="addr">{shorten(house.publicKey)}</p>
          <ol className="checks">
            <li className="done">Key saved in this tab</li>
            <li className={ready?.funded ? "done" : ""}>Friendbot XLM</li>
            <li className={ready?.trusts ? "done" : ""}>USDC trustline</li>
            <li className={ready && Number(ready.balance) > 0 ? "done" : ""}>
              Testnet USDC {ready ? `(${ready.balance})` : ""}
            </li>
          </ol>
        </>
      ) : null}
      {!(ready && Number(ready.balance) > 0) ? (
        <button type="button" className="button" disabled={busy} onClick={() => void prepare(house)}>
          {busy ? "Setting up…" : house ? "Finish setup" : "Create a key and get 5 USDC"}
        </button>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const keypair = Keypair.fromSecret(secret.trim());
            save({ publicKey: keypair.publicKey(), secret: keypair.secret() });
            setSecret("");
            setTone("ok");
            setMessage("Saved in this tab. Finish setup to fund it.");
          } catch {
            setTone("plain");
            setMessage("That is not a Stellar secret key.");
          }
        }}
      >
        <label>
          Or paste a testnet secret
          <input
            type="password"
            autoComplete="off"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            placeholder="S…"
          />
        </label>
        <button type="submit" className="button ghost">
          Use this key
        </button>
      </form>
      {house ? (
        <button type="button" className="button ghost" onClick={forget}>
          Forget key
        </button>
      ) : null}
      <p className="note">
        Circle's own faucet at{" "}
        <a href={deployed.faucetUrl}>faucet.circle.com</a> also sends this USDC, and it asks you to solve a CAPTCHA
        (20 USDC, then a two-hour wait). If TipOut's faucet is empty, use that page with Stellar Testnet selected, or
        run <code>npx @sozu/faucet@0.2.0 claim YOUR_ADDRESS</code> after the trustline exists. The tokens are Circle
        testnet USDC either way. They have no value.
      </p>
      {message ? <p className={tone === "ok" ? "message ok" : "message"}>{message}</p> : null}
    </section>
  );
}
