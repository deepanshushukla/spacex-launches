import { useId, type ChangeEvent } from 'react'

// A <select> value must be a string, so "All Rockets" is the empty string here
// and `null` everywhere else in the app. No rocket name is empty (rockets.ts drops them).
const ALL_ROCKETS = ''

interface RocketFilterProps {
  rockets: string[]
  value: string | null // null = All Rockets
  onChange: (rocket: string | null) => void
}

// A native <select>: keyboard and screen-reader support come from the browser.
export function RocketFilter({ rockets, value, onChange }: RocketFilterProps) {
  const id = useId()

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const selected = event.target.value
    onChange(selected === ALL_ROCKETS ? null : selected)
  }

  // A rocket from a shared link may be selected before the list has loaded (or
  // when it failed to load). Keep it as an option so the dropdown shows the truth.
  const options = value !== null && !rockets.includes(value) ? [...rockets, value] : rockets

  return (
    <div className="rocket-filter">
      <label htmlFor={id}>Rocket</label>
      <select id={id} value={value ?? ALL_ROCKETS} onChange={handleChange}>
        <option value={ALL_ROCKETS}>All Rockets</option>
        {options.map((rocket) => (
          <option key={rocket} value={rocket}>
            {rocket}
          </option>
        ))}
      </select>
    </div>
  )
}
