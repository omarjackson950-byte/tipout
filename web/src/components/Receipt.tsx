import { centGapNote, explainShare } from "../lib/explain";
import { formatCents, formatExact } from "../lib/money";
import { shorten } from "../lib/config";
import { statusLabel, when, type ReceiptModel } from "../lib/view";

export function Receipt({
  model,
  you,
}: {
  model: ReceiptModel;
  you?: string;
}) {
  const gap = centGapNote(model.lines, model.pool);
  const paid = model.lines.reduce((sum, line) => sum + line.amount, 0n);
  return (
    <article className="receipt">
      <header className="receipt-head">
        <div>
          <p className="kicker">{statusLabel(model.status)}</p>
          <h2>{model.label || "Untitled shift"}</h2>
        </div>
        <p className="total">{formatCents(model.pool)}</p>
      </header>
      {model.openedAt ? <p className="when">Opened {when(model.openedAt)}</p> : null}
      {model.settledAt && model.status !== "funding" ? (
        <p className="when">Closed {when(model.settledAt)}</p>
      ) : null}
      {model.deposits.length > 0 ? (
        <ul className="money-list">
          {model.deposits.map((deposit) => (
            <li key={`${deposit.label}-${deposit.amount.toString()}`}>
              <span>{deposit.label}</span>
              <span>{formatExact(deposit.amount)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="exact-total">
        {model.status === "settled" ? "Exact total paid" : "Pool"} {formatExact(paid > 0n ? paid : model.pool)}
      </p>
      {gap ? <p className="callout">{gap}</p> : null}
      {model.status === "cancelled" ? (
        <p className="callout">
          This shift was cancelled. The escrow went back to the house account. Customer tips in the pool are not returned individually.
        </p>
      ) : null}
      <div className="shares">
        {model.lines.map((line, index) => {
          const voice = you && line.account === you ? "you" : "third";
          const explained = explainShare(index, model.lines, model.pool, voice);
          return (
            <details key={`${index}-${line.account ?? line.role}`} open>
              <summary>
                <span>
                  <strong>{line.name.trim() || line.role}</strong>
                  <small>
                    {line.role} · {explained.summary.split("·").slice(1).join("·").trim()}
                  </small>
                </span>
                <b>{formatCents(line.amount)}</b>
              </summary>
              {explained.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              <p className="note">{explained.contractNote}</p>
              {line.account ? <p className="addr">{shorten(line.account)}</p> : null}
            </details>
          );
        })}
      </div>
      {model.sourceNote ? <p className="source">{model.sourceNote}</p> : null}
    </article>
  );
}
