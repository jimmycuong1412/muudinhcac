/** Component lọc/tìm nhỏ, dùng lại giữa trang Tướng và Chiến pháp. */

export interface SelectFilterProps {
  label: string
  value: string
  options: readonly string[]
  /** Nhãn cho lựa chọn "tất cả" (giá trị rỗng). */
  allLabel?: string
  onChange: (v: string) => void
}

/** Ô chọn một giá trị; giá trị rỗng = "tất cả". */
export function SelectFilter({ label, value, options, allLabel = 'Tất cả', onChange }: SelectFilterProps) {
  return (
    <label>
      {label}
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  )
}

export interface SearchBoxProps {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}

/** Ô tìm không dấu (khớp tên Việt không dấu và tên Trung). */
export function SearchBox({ value, onChange, placeholder = 'Tìm tên (không dấu) hoặc tên Trung…' }: SearchBoxProps) {
  return (
    <input
      type="search"
      className="tb-search"
      aria-label="Tìm"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export interface ToggleProps {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}

export function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <label className="tb-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
