type CheckoutParams = {
  amount: number;
  clientReference: string;
  successUrl: string;
  errorUrl: string;
};

type CheckoutResult = {
  sessionId: string;
  launchUrl: string;
};

// Lien marchand Wave statique du club (Saffle FF Académie CI), utilisé en
// solution transitoire tant que WAVE_API_KEY (clé Business, sessions
// dynamiques avec redirection automatique) n'est pas configurée. Ce lien
// encaisse réellement — seule la redirection success_url/error_url est
// absente : la confirmation reste manuelle côté staff (déjà le flux existant).
const WAVE_STATIC_MERCHANT_LINK = "https://pay.wave.com/m/M_ci_zhtwEyug04vc/c/ci/";

export async function createWaveCheckout(
  params: CheckoutParams,
): Promise<CheckoutResult> {
  const apiKey = process.env.WAVE_API_KEY;
  const amount = String(Math.round(params.amount));

  if (!apiKey) {
    return {
      sessionId: `manual-${params.clientReference}`,
      launchUrl: `${WAVE_STATIC_MERCHANT_LINK}?amount=${amount}`,
    };
  }

  const response = await fetch("https://api.wave.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount,
      currency: "XOF",
      client_reference: params.clientReference,
      success_url: params.successUrl,
      error_url: params.errorUrl,
    }),
  });

  if (!response.ok) {
    throw new Error("wave_checkout_failed");
  }

  const data = (await response.json()) as {
    id: string;
    wave_launch_url: string;
  };

  return {
    sessionId: data.id,
    launchUrl: data.wave_launch_url,
  };
}

export function getAppBaseUrl() {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}
