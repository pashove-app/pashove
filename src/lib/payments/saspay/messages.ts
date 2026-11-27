import type { SasPayError } from "@/lib/payments/saspay/client";

export type SasPayFailureCode =
  | "operator_refused"
  | "network_unavailable"
  | "insufficient_funds"
  | "invalid_phone"
  | "otp_required"
  | "otp_invalid"
  | "conflict"
  | "timeout"
  | "unreachable"
  | "currency"
  | "unknown";

export type SasPayFailure = {
  code: SasPayFailureCode;
  /** Message brut de la passerelle, conservé pour l'assistance. */
  detail: string;
  /** Message lisible pour le marchand ou le client. */
  message: string;
};

function classify(text: string, status: number): SasPayFailureCode {
  if (/refus[ée].*op[ée]rateur|op[ée]rateur.*refus|declin(ed|e)|operator.*(refus|declin)/i.test(text)) {
    return "operator_refused";
  }
  if (/pas disponible pour ce compte|not available for (this|the) account|no_route|network_unavailable/i.test(text)) {
    return "network_unavailable";
  }
  if (/solde|insufficient|funds|balance/i.test(text)) {
    return "insufficient_funds";
  }
  if (/otp.*(invalid|incorrect|failed)|code.*incorrect/i.test(text)) {
    return "otp_invalid";
  }
  if (/otp/i.test(text)) {
    return "otp_required";
  }
  if (/num[ée]ro|msisdn|phone|invalid_customer|invalid.*customer/i.test(text)) {
    return "invalid_phone";
  }
  if (/currency|devise|country.*mismatch/i.test(text)) {
    return "currency";
  }
  if (/idempot|duplicate|conflict|409/.test(text)) {
    return "conflict";
  }
  if (status === 0 && /timeout/i.test(text)) return "timeout";
  if (status === 0 || status >= 500) return "unreachable";
  return "unknown";
}

const MESSAGES: Record<SasPayFailureCode, string> = {
  operator_refused:
    "L’opérateur a refusé la demande. Vérifie que le compte Mobile Money est actif et dispose du montant, puis réessaie.",
  network_unavailable:
    "Ce réseau Mobile Money n’est pas disponible pour cette boutique. Choisis un autre moyen de paiement.",
  insufficient_funds: "Solde insuffisant sur ce compte Mobile Money.",
  invalid_phone:
    "Le numéro Mobile Money est invalide ou n’est pas reconnu par l’opérateur.",
  otp_required: "Un code de confirmation est requis par l’opérateur.",
  otp_invalid: "Le code de confirmation est incorrect ou a expiré.",
  conflict: "Une demande identique est déjà en cours. Attends quelques minutes puis réessaie.",
  timeout: "La passerelle n’a pas répondu à temps. Vérifie le statut avant de réessayer.",
  unreachable: "La passerelle de paiement est momentanément injoignable.",
  currency: "La devise ne correspond pas au pays du paiement.",
  unknown: "La passerelle a refusé le paiement.",
};

/**
 * Traduit un refus SasPay en code exploitable par l'interface, sans exposer
 * le corps brut de la passerelle.
 */
export function saspayFailure(error: SasPayError): SasPayFailure {
  const text = `${error.code} ${error.message} ${error.transactionStatus ?? ""}`.toLowerCase();
  const code = classify(text, error.status);
  const detail = error.message.trim();
  const message =
    code === "unknown" && detail
      ? `La passerelle a refusé le paiement : ${detail.slice(0, 180)}`
      : MESSAGES[code];

  return {
    code,
    detail: detail.slice(0, 500),
    message,
  };
}

/** Message marchand à partir d'un refus SasPay. */
export function saspayUserMessage(error: SasPayError): string {
  return saspayFailure(error).message;
}
