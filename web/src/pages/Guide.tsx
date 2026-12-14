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
          <strong>Make a house account.</strong> On New shift, choose “Make a key”, then “Fund with Friendbot”, then
          “Trust USDC”.
        </li>
        <li>
          <strong>Get testnet USDC</strong> from the{" "}
          <a href={deployed.faucetUrl}>Circle faucet</a>. Pick Stellar, paste the public address, and request USDC.
          The faucet allows 20 USDC per address every two hours.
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
        <h2>What was left out</h2>
        <p>
          Passkey staff wallets were not included. Stellar’s Smart Account Kit needs a WebAuthn authenticator and an
          OpenZeppelin Channels relayer key. This demo pays any Stellar address, so a passkey account can be a
          recipient later without a contract change.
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
