import { deployed, expertContract } from "../lib/config";

export function Guide() {
  return (
    <div className="page guide">
      <section className="intro tight">
        <p className="kicker light">How to run</p>
        <h1>A shift, from a phone.</h1>
        <p>
          TipOut is a testnet demo. The README in the repo is the full setup, including the contract id and the
          transaction hashes. This page is the short version.
        </p>
      </section>
      <ol className="steps">
        <li>
          <strong>Set up the house account in the app.</strong> On New shift, choose “Create a key and get 5 USDC”.
          That asks Friendbot for XLM, opens a USDC trustline, and claims 5 Circle testnet USDC from TipOut's faucet.
          No CAPTCHA.
        </li>
        <li>
          <strong>If that faucet is empty,</strong> use the{" "}
          <a href={deployed.faucetUrl}>Circle faucet</a>. Pick USDC and Stellar Testnet. Circle asks you to solve a
          CAPTCHA and then sends 20 USDC, with a two-hour wait before the same address can ask again. After a
          trustline exists you can also run <code>npx @sozu/faucet@0.2.0 claim YOUR_ADDRESS</code>.
        </li>
        <li>
          <strong>Give each coworker an address.</strong> “Make a testnet address” funds a new account and opens its
          USDC trustline. A payout fails for the whole shift if any recipient cannot hold USDC.
        </li>
        <li>
          <strong>Enter weights and hours.</strong> The starting weights are only a place to begin. Use the points the
          house already uses. Hours can have two decimals, up to 24.00.
        </li>
        <li>
          <strong>Pay the shift, or leave it open.</strong> An open pool shows a QR code. A second account can add
          USDC before the house pays everyone.
        </li>
      </ol>
      <section className="sheet">
        <h2>What the words are</h2>
        <p>
          Each explanation is written by a fixed template from the on-chain numbers. The same shift always produces
          the same sentences. There is no paid model and no API key.
        </p>
        <h2>Passkeys, later</h2>
        <p>
          Staff still use ordinary testnet addresses. A passkey wallet is possible on testnet without a paid relayer:
          Smart Account Kit can submit with <code>forceMethod: &quot;rpc&quot;</code>, and Launchtube is retired. A
          brand-new passkey account cannot pay its own fee, so the first deploy still needs a sponsor. Putting a
          relayer key in this static app would publish a secret. The contract already pays any Stellar address, so a
          passkey account can be added as a recipient when that sponsor path is in the product.
        </p>
        {deployed.contractId ? (
          <p>
            <a href={expertContract(deployed.contractId)}>View the contract</a>
          </p>
        ) : null}
      </section>
    </div>
  );
}
