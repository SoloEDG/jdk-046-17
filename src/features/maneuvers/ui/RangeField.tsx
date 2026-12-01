interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

export function RangeField({ label, value, min, max, step = 1, onChange }: Props) {
  return <label className="range-field">
    <span>{label}<strong>{value.toFixed(step === 1 ? 0 : 1)}</strong></span>
    <input type="range" min={min} max={max} step={step} value={value}
      onChange={event => onChange(event.currentTarget.valueAsNumber)} />
  </label>;
}
