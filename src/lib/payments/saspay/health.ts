import {
  listBalances,
  listPayinRates,
  listTransactionAttempts,
  listTransactions,
  saspayConfigured,
  type SasPayBalance,
  type SasPayTransaction,
} from "@/lib/payments/saspay/client";

export type SasPayHealthRow = {
  id: string;
  country: string;
  network: string;
  amount: string;
  currency: string;
  status: string;
  description: string;
  error: string;
  attemptStatus: string;
  createdAt: string;
};

export type SasPayHealth = {
  configured: boolean;
  reachable: boolean;
  error: string | null;
  checkedAt: string;
  successCount: number;
  failedCount: number;
  pendingCount: number;
  lastError: { message: string; network: string; at: string } | null;
  rows: SasPayHealthRow[];
  balances: Pick<
    SasPayBalance,
    "country" | "currency" | "available_amount" | "pending_amount" | "is_frozen"
  >[];
  payinNetworks: number;
  payoutNetworks: number;
  xofNetworks: { country: string; code: string; name: string }[];
};

function latestAttempts(attempts: Awaited<ReturnType<typeof listTransactionAttempts>>) {
  const map = new Map<string, (typeof attempts)[number]>();
  for (const attempt of attempts) {
    const current = map.get(attempt.transaction);
    if (!current || String(attempt.created_at ?? "") > String(current.created_at ?? "")) {
      map.set(attempt.transaction, attempt);
    }
  }
  return map;
}

function errorOfAttempt(attempt: { status?: string; error_message?: string } | undefined): string {
  if (!attempt) return "";
  if (attempt.error_message?.trim()) return attempt.error_message.trim();
  if (attempt.status === "SUCCESS" || attempt.status === "PENDING") return "";
  return attempt.status ?? "";
}

/**
 * Photographie de la passerelle SasPay, lue directement chez eux.
 *
 * Elle sert à distinguer un bug Pashove d'un refus opérateur : la console
 * d'administration voit le motif exact, la date et le réseau concerné.
 */
export async function saspayHealth(): Promise<SasPayHealth> {
  const checkedAt = new Date().toISOString();

  if (!saspayConfigured()) {
    return {
      configured: false,
      reachable: false,
      error: "SASPAY_API_KEY absente",
      checkedAt,
      successCount: 0,
      failedCount: 0,
      pendingCount: 0,
      lastError: null,
      rows: [],
      balances: [],
      payinNetworks: 0,
      payoutNetworks: 0,
      xofNetworks: [],
    };
  }

  const [transactionsResult, attemptsResult, balancesResult, ratesResult] =
    await Promise.allSettled([
      listTransactions(50),
      listTransactionAttempts(100),
      listBalances(),
      listPayinRates(),
    ]);

  if (transactionsResult.status === "rejected") {
    return {
      configured: true,
      reachable: false,
      error:
        transactionsResult.reason instanceof Error
          ? transactionsResult.reason.message
          : "SasPay injoignable",
      checkedAt,
      successCount: 0,
      failedCount: 0,
      pendingCount: 0,
      lastError: null,
      rows: [],
      balances: [],
      payinNetworks: 0,
      payoutNetworks: 0,
      xofNetworks: [],
    };
  }

  const transactions: SasPayTransaction[] = transactionsResult.value;
  const attempts =
    attemptsResult.status === "fulfilled" ? latestAttempts(attemptsResult.value) : new Map();
  const balances = balancesResult.status === "fulfilled" ? balancesResult.value : [];
  const rates = ratesResult.status === "fulfilled" ? ratesResult.value : [];

  const rows: SasPayHealthRow[] = transactions.map((transaction) => {
    const attempt = attempts.get(transaction.id);
    return {
      id: transaction.id,
      country: transaction.country_code ?? "",
      network: transaction.network_code ?? "",
      amount: transaction.requested_amount ?? "",
      currency: transaction.currency ?? "",
      status: String(transaction.status ?? "").toUpperCase(),
      description: transaction.description ?? "",
      error: errorOfAttempt(attempt),
      attemptStatus: attempt?.status ?? "",
      createdAt: transaction.created_at ?? "",
    };
  });

  const successCount = rows.filter((row) => row.status === "SUCCESS").length;
  const failedCount = rows.filter((row) => row.status === "FAILED").length;
  const pendingCount = rows.filter((row) => row.status === "PENDING").length;

  const lastFailure = rows.find(
    (row) => row.status === "FAILED" && row.error,
  );

  const xofNetworks = rates
    .filter(
      (rate) =>
        rate.payin?.available !== false &&
        ["XOF", "XAF"].includes(rate.currency?.toUpperCase() ?? ""),
    )
    .map((rate) => ({
      country: rate.country_code,
      code: rate.network_code,
      name: rate.network_name,
    }))
    .sort((a, b) => `${a.country}${a.name}`.localeCompare(`${b.country}${b.name}`));

  return {
    configured: true,
    reachable: true,
    error: null,
    checkedAt,
    successCount,
    failedCount,
    pendingCount,
    lastError: lastFailure
      ? {
          message: lastFailure.error,
          network: `${lastFailure.country} · ${lastFailure.network}`,
          at: lastFailure.createdAt,
        }
      : null,
    rows: rows.slice(0, 12),
    balances: balances
      .filter((balance) => ["XOF", "XAF"].includes(balance.currency?.toUpperCase() ?? ""))
      .map((balance) => ({
        country: balance.country,
        currency: balance.currency,
        available_amount: balance.available_amount,
        pending_amount: balance.pending_amount,
        is_frozen: balance.is_frozen,
      })),
    payinNetworks: rates.filter((rate) => rate.payin?.available !== false).length,
    payoutNetworks: rates.filter((rate) => rate.payout?.available !== false).length,
    xofNetworks,
  };
}
