import { memo } from 'react'
import type { Launch } from '../../domain/launch'
import { ExpandableText } from '../ExpandableText/ExpandableText'
import { FALLBACK } from '../fallbacks'
import { LaunchDate } from '../LaunchDate/LaunchDate'
import { PatchImage } from '../PatchImage/PatchImage'

interface LaunchCardsProps {
  launches: Launch[]
}

// Mobile layout: one card per launch instead of a wide table (SPEC §7).
// Labels that were column headers in the table become <dt> terms here.
export function LaunchCards({ launches }: LaunchCardsProps) {
  return (
    <ul className="launch-cards" aria-label="SpaceX launches">
      {launches.map((launch) => (
        <li key={launch.id}>
          <LaunchCard launch={launch} />
        </li>
      ))}
    </ul>
  )
}

// memo: appended launches render; existing cards (same `launch` object) do not.
const LaunchCard = memo(function LaunchCard({ launch }: { launch: Launch }) {
  return (
    <article className="launch-card">
      <PatchImage url={launch.thumbnailUrl} missionName={launch.missionName} />
      <div className="launch-card__body">
        <h2 className="launch-card__title" tabIndex={-1} data-launch-heading data-testid="launch-mission">
          {launch.missionName ?? <span className="muted">{FALLBACK.missionName}</span>}
        </h2>
        <dl className="launch-card__facts">
          <div>
            <dt>Rocket Name</dt>
            <dd>{launch.rocketName ?? <span className="muted">{FALLBACK.rocketName}</span>}</dd>
          </div>
          <div>
            <dt>Launch Date</dt>
            <dd>
              <LaunchDate net={launch.net} precision={launch.netPrecision} />
            </dd>
          </div>
        </dl>
        {launch.details === null ? (
          <p className="details muted">{FALLBACK.details}</p>
        ) : (
          <ExpandableText text={launch.details} label={launch.missionName ?? FALLBACK.missionName} />
        )}
      </div>
    </article>
  )
})
