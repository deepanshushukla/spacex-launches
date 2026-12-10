import { useId, useLayoutEffect, useRef, useState } from 'react'

interface ExpandableTextProps {
  text: string
  label: string // names the launch in the button, for screen readers: "Show more details for NROL-77"
}

// Mission details, clamped to 3 lines by CSS (.details). When the text is
// actually cut off, a "Show more" button reveals all of it, and "Show less"
// clamps it again (SPEC amendment A2).
//
// Whether text is cut off depends on the real layout (column width, font size),
// so it is measured rather than guessed from the text length: the clamped
// paragraph's scrollHeight (all content) is taller than its clientHeight (what
// fits). It is re-measured whenever the paragraph's size changes.
export function ExpandableText({ text, label }: ExpandableTextProps) {
  const id = useId()
  const paragraphRef = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [isCutOff, setIsCutOff] = useState(false)

  // useLayoutEffect: measure before the browser paints, so the button doesn't flicker in.
  useLayoutEffect(() => {
    const paragraph = paragraphRef.current
    // While expanded nothing is cut off; keep the last answer so "Show less" stays.
    if (expanded || paragraph === null) return

    const measure = () => setIsCutOff(paragraph.scrollHeight > paragraph.clientHeight + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return // e.g. jsdom in tests
    const observer = new ResizeObserver(measure)
    observer.observe(paragraph)
    return () => observer.disconnect()
  }, [text, expanded])

  return (
    <>
      <p id={id} ref={paragraphRef} className={expanded ? 'details details--expanded' : 'details'}>
        {text}
      </p>
      {(isCutOff || expanded) && (
        <button
          type="button"
          className="text-button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? 'Show less' : 'Show more'}
          {/* The space sits outside the span: a leading space inside it is trimmed
              when the accessible name is computed ("Show moredetails"). */}{' '}
          <span className="visually-hidden">details for {label}</span>
        </button>
      )}
    </>
  )
}
