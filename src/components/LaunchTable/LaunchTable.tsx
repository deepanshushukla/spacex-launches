import { memo, useId } from 'react'
import type { Launch } from '../../domain/launch'
import { ExpandableText } from '../ExpandableText/ExpandableText'
import { FALLBACK } from '../fallbacks'
import { LaunchDate } from '../LaunchDate/LaunchDate'
import { PatchImage } from '../PatchImage/PatchImage'

interface LaunchTableProps {
  launches: Launch[]
}

// Desktop and tablet layout: a semantic table with the five SPEC columns.
// The wrapper scrolls sideways when the screen is narrower than the table; it
// is a focusable, named region so keyboard users can scroll it too.
export function LaunchTable({ launches }: LaunchTableProps) {
  const captionId = useId()

  return (
    <div className="table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table className="launch-table">
        <caption id={captionId} className="visually-hidden">
          SpaceX launches
        </caption>
        <thead>
          <tr>
            <th scope="col">Mission Name</th>
            <th scope="col">Rocket Name</th>
            <th scope="col">Launch Date</th>
            <th scope="col">Details</th>
            <th scope="col">Patch</th>
          </tr>
        </thead>
        <tbody>
          {launches.map((launch) => (
            <LaunchRow key={launch.id} launch={launch} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

// memo: when launches are appended, existing rows get the same `launch` object
// back from the pagination hook, so only the new rows render.
const LaunchRow = memo(function LaunchRow({ launch }: { launch: Launch }) {
  return (
    <tr>
      {/* The mission name is the row header, so screen readers announce it per cell. */}
      {/* tabIndex -1: focusable from code (see LaunchList focus handling), not a Tab stop. */}
      <th scope="row" tabIndex={-1} data-launch-heading data-testid="launch-mission">
        {launch.missionName ?? <span className="muted">{FALLBACK.missionName}</span>}
      </th>
      <td>{launch.rocketName ?? <span className="muted">{FALLBACK.rocketName}</span>}</td>
      <td>
        <LaunchDate net={launch.net} precision={launch.netPrecision} />
      </td>
      <td>
        {launch.details === null ? (
          <p className="details muted">{FALLBACK.details}</p>
        ) : (
          <ExpandableText text={launch.details} label={launch.missionName ?? FALLBACK.missionName} />
        )}
      </td>
      <td>
        <PatchImage url={launch.thumbnailUrl} missionName={launch.missionName} />
      </td>
    </tr>
  )
})
