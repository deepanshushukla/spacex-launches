import { useState } from 'react'
import { buildRocketConfigsUrl, fetchSpaceXRocketNames } from './api/rockets'
import { cacheKeyFromUrl } from './cache/cacheKey'
import { rocketNamesCache } from './cache/sharedCache'
import { RocketFilter } from './components/RocketFilter'
import { useCacheAndNetwork } from './hooks/useCacheAndNetwork'

const ROCKET_NAMES_KEY = cacheKeyFromUrl(buildRocketConfigsUrl())

function App() {
  const [selectedRocket, setSelectedRocket] = useState<string | null>(null)
  const rockets = useCacheAndNetwork(rocketNamesCache, ROCKET_NAMES_KEY, fetchSpaceXRocketNames)

  return (
    <main className="app">
      <h1>SpaceX Launch Explorer</h1>

      <RocketFilter rockets={rockets.data ?? []} value={selectedRocket} onChange={setSelectedRocket} />
      {rockets.isLoading && <p role="status">Loading rockets…</p>}
      {rockets.error !== null && rockets.data === undefined && (
        <p role="alert">Couldn't load the rocket list. You can still browse all rockets.</p>
      )}
    </main>
  )
}

export default App
