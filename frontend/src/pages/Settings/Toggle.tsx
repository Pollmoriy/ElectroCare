interface Props {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/** Переключатель «включено / выключено» с подписью. Кликабельна вся строка. */
export default function Toggle({ checked, onChange, label, hint, disabled }: Props) {
  return (
    <label className={`set-toggle${disabled ? ' is-disabled' : ''}`}>
      <span className="set-toggle-text">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <i className="set-switch" aria-hidden="true" />
    </label>
  );
}
