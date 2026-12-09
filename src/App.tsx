import { useState } from 'react'
import './App.css'
import { buildRocketConfigsUrl, fetchSpaceXRocketNames } from './api/rockets'
import { cacheKeyFromUrl } from './cache/cacheKey'
import { rocketNamesCache } from './cache/sharedCache'
import { LaunchList } from './components/LaunchList'
import { RocketFilter } from './components/RocketFilter'
import { StatusMessage } from './components/StatusMessage'
import { useCacheAndNetwork } from './hooks/useCacheAndNetwork'

const ROCKET_NAMES_KEY = cacheKeyFromUrl(buildRocketConfigsUrl())
// React key for the All Rockets list. Rocket names are never empty, so this can't collide.
const ALL_ROCKETS_KEY = ''

function App() {
  const [selectedRocket, setSelectedRocket] = useState<string | null>(null)
  const rockets = useCacheAndNetwork(rocketNamesCache, ROCKET_NAMES_KEY, fetchSpaceXRocketNames)

  return (
    <main className="app">
      <header className="app__header">
        <h1>SpaceX Launch Explorer</h1>
        <RocketFilter rockets={rockets.data ?? []} value={selectedRocket} onChange={setSelectedRocket} />
      </header>

      {rockets.isLoading && <StatusMessage kind="loading">Loading rockets…</StatusMessage>}
      {rockets.error !== null && rockets.data === undefined && (
        <StatusMessage kind="error">Couldn't load the rocket list. You can still browse all rockets.</StatusMessage>
      )}

      {/* A new key remounts the list: records and pagination reset for the new rocket. */}
      <LaunchList key={selectedRocket ?? ALL_ROCKETS_KEY} rocket={selectedRocket} />
    </main>
  )
}

export default App
