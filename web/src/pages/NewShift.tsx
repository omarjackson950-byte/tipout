import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StrKey } from "@stellar/stellar-sdk";
import { AccountBar } from "../components/AccountBar";
import { Receipt } from "../components/Receipt";
import {
  createShift,
  deposit,
  friendlyError,
  makeStaffAddress,
  settle,
} from "../lib/chain";
import { contractReady, deployed } from "../lib/config";
import { parseDollars, parseHours, parseWeight } from "../lib/money";
import { blankPerson, examplePeople, ROLE_PRESETS, type DraftPerson } from "../lib/roles";
import { splitPool } from "../lib/split";
import type { ReceiptModel } from "../lib/view";
import { useHouse } from "../lib/wallet";

function validAddress(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value);
}

export function NewShift() {
  const navigate = useNavigate();
  const { house } = useHouse();
  const [label, setLabel] = useState("Friday close");
  const [amount, setAmount] = useState("4.00");
  const [people, setPeople] = useState<DraftPerson[]>(() => examplePeople());
  const [keepOpen, setKeepOpen] = useState(false);
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState<string | null>(null);

  function update(key: string, patch: Partial<DraftPerson>) {
    setPeople((current) => current.map((person) => (person.key === key ? { ...person, ...patch } : person)));
  }

  const preview = useMemo(() => buildPreview(label, amount, people), [label, amount, people]);

  async function pay() {
    if (!house) {
      setError("Add a house account before paying the shift.");
      return;
    }
    if (!contractReady) {
      setError("This build has no contract id yet.");
      return;
    }
    const pool = parseDollars(amount);
    const members = people.flatMap((person) => {
      const weight = parseWeight(person.weight);
      const hours = parseHours(person.hours);
      if (weight === null || hours === null || !validAddress(person.account.trim())) return [];
      return [
        {
          account: person.account.trim(),
          name: person.name.trim() || person.role.trim(),
          role: person.role.trim(),
          weight,
          hours,
        },
      ];
    });
    if (!pool || pool <= 0n || members.length !== people.length || label.trim().length === 0) {
      setError("Check the name, the amount, and every address, weight, and hours field.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setPhase("Creating the shift…");
      const created = await createShift(house, label.trim(), members);
      setPhase("Depositing the pool…");
      await deposit(house, created.id, pool);
      if (!keepOpen) {
        setPhase("Paying each share…");
        await settle(house, created.id);
      }
      navigate(`/shift/${created.id}`);
    } catch (caught) {
      setError(friendlyError(caught));
      setPhase("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <section className="sheet editor">
        <h1>Run a shift</h1>
        <p>Weights are whatever this house already uses. TipOut records them and pays that split.</p>
        <label>
          Shift name
          <input value={label} maxLength={40} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label>
          Pool, in testnet USDC
          <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <p className="note">
          The in-app faucet sends 5 USDC, once. 4.00 fits in that claim and still shows the leftover base unit.
        </p>
        {people.map((person, index) => (
          <fieldset key={person.key}>
            <legend>Person {index + 1}</legend>
            <label>
              Name
              <input
                value={person.name}
                maxLength={32}
                onChange={(event) => update(person.key, { name: event.target.value })}
              />
            </label>
            <label>
              Role
              <select
                value={person.role}
                onChange={(event) => {
                  const preset = ROLE_PRESETS.find((entry) => entry.role === event.target.value);
                  update(person.key, {
                    role: event.target.value,
                    weight: preset ? String(preset.weight) : person.weight,
                  });
                }}
              >
                {ROLE_PRESETS.map((preset) => (
                  <option key={preset.role}>{preset.role}</option>
                ))}
              </select>
            </label>
            <div className="pair">
              <label>
                Weight
                <input
                  inputMode="numeric"
                  value={person.weight}
                  onChange={(event) => update(person.key, { weight: event.target.value })}
                />
              </label>
              <label>
                Hours
                <input
                  inputMode="decimal"
                  value={person.hours}
                  onChange={(event) => update(person.key, { hours: event.target.value })}
                />
              </label>
            </div>
            <label>
              Stellar address
              <input
                value={person.account}
                spellCheck={false}
                onChange={(event) => update(person.key, { account: event.target.value.trim() })}
                placeholder="G…"
              />
            </label>
            <div className="row">
              <button
                type="button"
                className="button ghost"
                disabled={making === person.key}
                onClick={() => {
                  setMaking(person.key);
                  setError("");
                  makeStaffAddress()
                    .then((account) => update(person.key, { account }))
                    .catch((caught: unknown) => setError(friendlyError(caught)))
                    .finally(() => setMaking(null));
                }}
              >
                {making === person.key ? "Creating address…" : "Make a testnet address"}
              </button>
              {people.length > 1 ? (
                <button
                  type="button"
                  className="button ghost"
                  onClick={() => setPeople((current) => current.filter((entry) => entry.key !== person.key))}
                >
                  Remove
                </button>
              ) : null}
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          className="button ghost"
          onClick={() => setPeople((current) => [...current, blankPerson("Host", "5")])}
          disabled={people.length >= 20}
        >
          Add a person
        </button>
        {deployed.exampleAccounts.length > 0 ? (
          <button
            type="button"
            className="button ghost"
            onClick={() =>
              setPeople((current) =>
                current.map((person, index) => ({
                  ...person,
                  account: deployed.exampleAccounts[index] ?? person.account,
                })),
              )
            }
          >
            Use the example addresses
          </button>
        ) : null}
        <label className="check">
          <input
            type="checkbox"
            checked={keepOpen}
            onChange={(event) => setKeepOpen(event.target.checked)}
          />
          Leave the pool open for a QR tip before paying out
        </label>
        {error ? (
          <p className="message" role="alert">
            {error}
          </p>
        ) : null}
        {phase ? <p className="message">{phase}</p> : null}
        <button type="button" className="button" disabled={busy} onClick={() => void pay()}>
          {busy ? "Working…" : keepOpen ? "Open the pool" : "Pay the shift"}
        </button>
      </section>
      <AccountBar />
      {preview ? <Receipt model={preview} /> : <p className="source">Enter hours to preview the split.</p>}
    </div>
  );
}

function buildPreview(label: string, amount: string, people: DraftPerson[]): ReceiptModel | null {
  const pool = parseDollars(amount);
  if (pool === null) return null;
  const parsed = people.map((person) => {
    const weight = parseWeight(person.weight);
    const hours = parseHours(person.hours);
    if (weight === null || hours === null || person.role.trim().length === 0) return null;
    return { person, weight, hours };
  });
  if (parsed.some((entry) => entry === null)) return null;
  const ready = parsed.flatMap((entry) => (entry ? [entry] : []));
  const points = ready.map((entry) => BigInt(entry.weight) * BigInt(entry.hours));
  if (points.every((entry) => entry === 0n)) return null;
  let shares: bigint[];
  try {
    shares = splitPool(pool, points);
  } catch {
    return null;
  }
  return {
    label,
    status: "draft",
    pool,
    deposits: [{ label: "House count", amount: pool }],
    lines: ready.map((entry, index) => ({
      account: validAddress(entry.person.account) ? entry.person.account : undefined,
      name: entry.person.name,
      role: entry.person.role,
      weight: entry.weight,
      hoursHundredths: entry.hours,
      points: points[index] ?? 0n,
      amount: shares[index] ?? 0n,
    })),
    sourceNote: "Preview only. The contract computes this same split when you pay.",
  };
}
