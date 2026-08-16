type OnlinePaymentFormProps = {
  action: (formData: FormData) => void | Promise<void>;
  dueId: string;
  remaining: number;
  returnPath: string;
  submitLabel: string;
  minAmount?: number;
  variant?: "primary" | "secondary";
  extraFields?: Record<string, string>;
};

/** Champ montant prérempli = reste ; min 100 ; max = reste. */
export function OnlinePaymentForm({
  action,
  dueId,
  remaining,
  returnPath,
  submitLabel,
  minAmount = 100,
  variant = "primary",
  extraFields,
}: OnlinePaymentFormProps) {
  const buttonClass =
    variant === "primary"
      ? "rounded-full bg-green-800 px-6 py-2.5 text-sm font-medium text-white hover:bg-green-700"
      : "rounded-full border border-green-800 px-6 py-2.5 text-sm font-medium text-green-900 hover:bg-green-50";

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="due_id" value={dueId} />
      <input type="hidden" name="return_path" value={returnPath} />
      {extraFields &&
        Object.entries(extraFields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
      <label className="flex flex-col gap-1 text-xs text-green-800">
        Montant (FCFA)
        <input
          type="number"
          name="amount"
          required
          min={minAmount}
          max={Math.floor(remaining)}
          step={1}
          defaultValue={Math.floor(remaining)}
          className="w-36 rounded-lg border border-green-300 px-3 py-2 text-sm text-green-900"
        />
      </label>
      <button type="submit" className={buttonClass}>
        {submitLabel}
      </button>
      <p className="basis-full text-xs text-green-700">
        Minimum {minAmount.toLocaleString("fr-CI")} FCFA · maximum = reste dû.
      </p>
    </form>
  );
}
