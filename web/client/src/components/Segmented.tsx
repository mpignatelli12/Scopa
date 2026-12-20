/** A row of mutually exclusive options (like iOS's segmented control). */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; detail?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="segmented" disabled={disabled}>
      <legend>{label}</legend>
      <div className="segmented__options">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            className={o.value === value ? 'is-active' : ''}
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            <span>{o.label}</span>
            {o.detail && <small>{o.detail}</small>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
