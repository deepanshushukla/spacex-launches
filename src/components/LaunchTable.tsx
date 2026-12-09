import { useId } from 'react'
import type { Launch } from '../domain/launch'
import { FALLBACK } from './fallbacks'
import { LaunchDate } from './LaunchDate'
import { PatchImage } from './PatchImage'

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

function LaunchRow({ launch }: { launch: Launch }) {
  return (
    <tr>
      {/* The mission name is the row header, so screen readers announce it per cell. */}
      <th scope="row" data-testid="launch-mission">
        {launch.missionName ?? <span className="muted">{FALLBACK.missionName}</span>}
      </th>
      <td>{launch.rocketName ?? <span className="muted">{FALLBACK.rocketName}</span>}</td>
      <td>
        <LaunchDate net={launch.net} precision={launch.netPrecision} />
      </td>
      <td>
        <p className="details">{launch.details ?? <span className="muted">{FALLBACK.details}</span>}</p>
      </td>
      <td>
        <PatchImage url={launch.thumbnailUrl} missionName={launch.missionName} />
      </td>
    </tr>
  )
}
