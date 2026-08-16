import "server-only";

import { getAppBaseUrl } from "@/lib/urls";

export type PaydunyaMode = "test" | "live";

export type CreateInvoiceParams = {
  amount: number;
  description: string;
  /** Référence métier interne (custom_data.reference) — générée avant l'appel. */
  clientReference: string;
  customData?: Record<string, string>;
  callbackUrl: string;
  returnUrl: string;
  cancelUrl: string;
};

export type CreateInvoiceSuccess = {
  success: true;
  token: string;
  invoiceUrl: string;
};

export type CreateInvoiceFailure = {
  success: false;
  error: string;
  /** `unknown` = timeout/réseau (ne pas marquer le paiement comme échoué métier). */
  outcome: "failed" | "unknown";
};

export type CreateInvoiceResult = CreateInvoiceSuccess | CreateInvoiceFailure;

export type ConfirmInvoiceResult = {
  status: string;
  responseCode: string | null;
  responseText: string | null;
  invoice: Record<string, unknown> | null;
  customer: Record<string, unknown> | null;
  customData: Record<string, unknown> | null;
  outcome: "received" | "unknown" | "failed";
};

type PaydunyaConfig = {
  mode: PaydunyaMode;
  baseUrl: string;
  masterKey: string;
  privateKey: string;
  publicKey: string;
  token: string;
  timeoutMs: number;
};

function readConfig(): PaydunyaConfig | null {
  const mode: PaydunyaMode =
    process.env.PAYDUNYA_MODE === "live" ? "live" : "test";
  const masterKey = process.env.PAYDUNYA_MASTER_KEY?.trim() ?? "";
  const privateKey = process.env.PAYDUNYA_PRIVATE_KEY?.trim() ?? "";
  const publicKey = process.env.PAYDUNYA_PUBLIC_KEY?.trim() ?? "";
  const token = process.env.PAYDUNYA_TOKEN?.trim() ?? "";

  if (!masterKey || !privateKey || !publicKey || !token) {
    return null;
  }

  return {
    mode,
    baseUrl:
      mode === "live"
        ? "https://app.paydunya.com/api/v1"
        : "https://app.paydunya.com/sandbox-api/v1",
    masterKey,
    privateKey,
    publicKey,
    token,
    timeoutMs: Math.max(
      1000,
      Number(process.env.PAYDUNYA_TIMEOUT_MS ?? 15000) || 15000,
    ),
  };
}

function headers(config: PaydunyaConfig): HeadersInit {
  return {
    "Content-Type": "application/json",
    "PAYDUNYA-MASTER-KEY": config.masterKey,
    "PAYDUNYA-PRIVATE-KEY": config.privateKey,
    "PAYDUNYA-PUBLIC-KEY": config.publicKey,
    "PAYDUNYA-TOKEN": config.token,
  };
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (typeof DOMException !== "undefined" &&
      error instanceof DOMException &&
      error.name === "AbortError")
  );
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Crée une facture checkout PayDunya.
 * Le montant doit être le brut demandé (frais absorbés par le club).
 */
export async function createPaydunyaInvoice(
  params: CreateInvoiceParams,
): Promise<CreateInvoiceResult> {
  const config = readConfig();
  if (!config) {
    return {
      success: false,
      error: "paydunya_misconfigured",
      outcome: "failed",
    };
  }

  const amount = Math.round(params.amount);
  if (!Number.isFinite(amount) || amount < 100) {
    return {
      success: false,
      error: "invalid_amount",
      outcome: "failed",
    };
  }

  const body = {
    invoice: {
      total_amount: amount,
      description: params.description,
    },
    store: {
      name: process.env.PAYDUNYA_STORE_NAME ?? "SAFFLE FF Académie CI",
      tagline: process.env.PAYDUNYA_STORE_TAGLINE ?? "Cotisations du club",
      website_url: getAppBaseUrl(),
    },
    custom_data: {
      reference: params.clientReference,
      source: "saffle-fc-academie",
      ...(params.customData ?? {}),
    },
    actions: {
      callback_url: params.callbackUrl,
      return_url: params.returnUrl,
      cancel_url: params.cancelUrl,
    },
  };

  try {
    const response = await fetchWithTimeout(
      `${config.baseUrl}/checkout-invoice/create`,
      {
        method: "POST",
        headers: headers(config),
        body: JSON.stringify(body),
      },
      config.timeoutMs,
    );

    const data = (await response.json()) as {
      response_code?: string;
      response_text?: string;
      token?: string;
      invoice_url?: string;
    };

    if (response.ok && data.response_code === "00" && data.token) {
      const invoiceUrl = data.response_text ?? data.invoice_url ?? "";
      if (!invoiceUrl) {
        return {
          success: false,
          error: "missing_invoice_url",
          outcome: "failed",
        };
      }
      return {
        success: true,
        token: data.token,
        invoiceUrl,
      };
    }

    return {
      success: false,
      error: data.response_text ?? "paydunya_create_failed",
      outcome: "failed",
    };
  } catch (error) {
    if (isAbortError(error)) {
      return {
        success: false,
        error: "paydunya_timeout",
        outcome: "unknown",
      };
    }
    return {
      success: false,
      error: "paydunya_network_error",
      outcome: "unknown",
    };
  }
}

/**
 * Re-vérifie une facture auprès de PayDunya (seule source de vérité pour l'IPN).
 */
export async function confirmPaydunyaInvoice(
  token: string,
): Promise<ConfirmInvoiceResult> {
  const config = readConfig();
  if (!config) {
    return {
      status: "error",
      responseCode: null,
      responseText: "paydunya_misconfigured",
      invoice: null,
      customer: null,
      customData: null,
      outcome: "failed",
    };
  }

  const trimmed = token.trim();
  if (!trimmed) {
    return {
      status: "error",
      responseCode: null,
      responseText: "token_missing",
      invoice: null,
      customer: null,
      customData: null,
      outcome: "failed",
    };
  }

  try {
    const response = await fetchWithTimeout(
      `${config.baseUrl}/checkout-invoice/confirm/${encodeURIComponent(trimmed)}`,
      {
        method: "GET",
        headers: headers(config),
      },
      config.timeoutMs,
    );

    const data = (await response.json()) as {
      status?: string;
      response_code?: string;
      response_text?: string;
      invoice?: Record<string, unknown>;
      customer?: Record<string, unknown>;
      custom_data?: Record<string, unknown>;
    };

    return {
      status: data.status ?? "unknown",
      responseCode: data.response_code ?? null,
      responseText: data.response_text ?? null,
      invoice: data.invoice ?? null,
      customer: data.customer ?? null,
      customData: data.custom_data ?? null,
      outcome: data.status ? "received" : "unknown",
    };
  } catch (error) {
    if (isAbortError(error)) {
      return {
        status: "unknown",
        responseCode: null,
        responseText: "paydunya_timeout",
        invoice: null,
        customer: null,
        customData: null,
        outcome: "unknown",
      };
    }
    return {
      status: "unknown",
      responseCode: null,
      responseText: "paydunya_network_error",
      invoice: null,
      customer: null,
      customData: null,
      outcome: "unknown",
    };
  }
}

export function getPaydunyaIpnUrl(): string {
  return `${getAppBaseUrl()}/api/paydunya/ipn`;
}
