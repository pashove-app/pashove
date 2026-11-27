import { Icon, icons } from "@/components/ui/primitives";
import type { SasPayHealth } from "@/lib/payments/saspay/health";

function badge(ok: boolean): string {
  return ok
    ? "border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-700 dark:text-emerald-300"
    : "border-red-400/25 bg-red-400/[0.06] text-red-600 dark:text-red-400";
}

function statusTone(status: string): string {
  if (status === "SUCCESS") return "text-emerald-600 dark:text-emerald-400";
  if (status === "FAILED" || status === "CANCELLED") return "text-red-600 dark:text-red-400";
  return "text-amber-600 dark:text-amber-400";
}

function dateLabel(value: string): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

/**
 * Diagnostic SasPay côté plateforme.
 *
 * Objectif : ne jamais afficher « paiement impossible » sans dire pourquoi.
 * Les refus opérateur sont visibles ici, avec le réseau et l'horodatage.
 */
export function SasPayHealthCard({ health }: { health: SasPayHealth }) {
  return (
    <section className="mt-6 rounded-3xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-faint">
            Passerelle live
          </p>
          <h2 className="mt-1 flex items-center gap-2 text-[1.125rem] font-medium text-fg">
            <Icon path={icons.bolt} className="h-4 w-4 text-accent" strokeWidth={1.8} />
            Santé SasPay
          </h2>
          <p className="mt-1 text-[0.75rem] text-subtle">
            Dernière lecture : {dateLabel(health.checkedAt)}
          </p>
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-[0.625rem] font-semibold uppercase tracking-wide ${badge(health.reachable)}`}>
          {!health.configured
            ? "Clé absente"
            : health.reachable
              ? "API joignable"
              : "API injoignable"}
        </span>
      </div>

      {!health.reachable ? (
        <p className="mt-4 rounded-2xl border border-red-400/25 bg-red-400/[0.06] px-4 py-3 text-[0.8125rem] text-red-600 dark:text-red-400">
          {health.error ?? "SasPay ne répond pas."}
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Réussis" value={health.successCount} tone="text-emerald-600 dark:text-emerald-400" />
            <Stat label="Échoués" value={health.failedCount} tone="text-red-600 dark:text-red-400" />
            <Stat label="En attente" value={health.pendingCount} tone="text-amber-600 dark:text-amber-400" />
            <Stat label="Réseaux payin" value={health.payinNetworks} tone="text-fg" />
          </div>

          {health.lastError ? (
            <div className="mt-4 rounded-2xl border border-red-400/25 bg-red-400/[0.06] px-4 py-3">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-red-600 dark:text-red-400">
                Dernier refus opérateur
              </p>
              <p className="mt-1 text-[0.875rem] font-medium text-fg">
                {health.lastError.message}
              </p>
              <p className="mt-0.5 text-[0.6875rem] text-subtle">
                {health.lastError.network} · {dateLabel(health.lastError.at)}
              </p>
            </div>
          ) : null}

          <div className="mt-4 overflow-hidden rounded-2xl border border-border">
            <table className="w-full text-[0.75rem]">
              <thead>
                <tr className="border-b border-border bg-bg-soft/60 text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-faint">
                  <th className="px-3 py-2 text-start">Réseau</th>
                  <th className="px-3 py-2 text-start">Montant</th>
                  <th className="px-3 py-2 text-start">Statut</th>
                  <th className="hidden px-3 py-2 text-start sm:table-cell">Motif</th>
                  <th className="px-3 py-2 text-end">Date</th>
                </tr>
              </thead>
              <tbody>
                {health.rows.map((row) => (
                  <tr key={row.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">
                      <p className="font-medium text-fg">{row.network || "—"}</p>
                      <p className="text-[0.625rem] text-faint">{row.country}</p>
                    </td>
                    <td className="px-3 py-2 tabular-nums text-body">
                      {row.amount ? `${row.amount} ${row.currency}` : "—"}
                    </td>
                    <td className={`px-3 py-2 font-medium ${statusTone(row.status)}`}>
                      {row.status || "—"}
                    </td>
                    <td className="hidden max-w-[16rem] px-3 py-2 text-subtle sm:table-cell">
                      {row.error || "—"}
                    </td>
                    <td className="px-3 py-2 text-end text-[0.6875rem] text-faint">
                      {dateLabel(row.createdAt)}
                    </td>
                  </tr>
                ))}
                {health.rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-subtle">
                      Aucune transaction récente.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <details className="mt-3">
            <summary className="cursor-pointer text-[0.75rem] font-medium text-accent">
              Réseaux XOF/XAF disponibles ({health.xofNetworks.length})
            </summary>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {health.xofNetworks.map((network) => (
                <span
                  key={`${network.country}-${network.code}`}
                  className="rounded-full border border-border px-2 py-0.5 text-[0.625rem] text-subtle"
                >
                  {network.country} · {network.name}
                </span>
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-bg-soft/40 px-3 py-2.5">
      <p className="text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-faint">
        {label}
      </p>
      <p className={`mt-0.5 text-[1.25rem] font-medium tabular-nums ${tone}`}>
        {value}
      </p>
    </div>
  );
}
