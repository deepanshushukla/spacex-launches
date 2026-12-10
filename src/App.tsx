import './App.css'
import { buildRocketConfigsUrl, fetchSpaceXRocketNames } from './api/rockets/rockets'
import { cacheKeyFromUrl } from './cache/cacheKey/cacheKey'
import { rocketNamesCache } from './cache/sharedCache/sharedCache'
import { LaunchList } from './components/LaunchList/LaunchList'
import { RocketFilter } from './components/RocketFilter/RocketFilter'
import { StatusMessage } from './components/StatusMessage/StatusMessage'
import { useCacheAndNetwork } from './hooks/useCacheAndNetwork/useCacheAndNetwork'
import { useRocketFromUrl } from './hooks/useRocketFromUrl/useRocketFromUrl'

const ROCKET_NAMES_KEY = cacheKeyFromUrl(buildRocketConfigsUrl())
// React key for the All Rockets list. Rocket names are never empty, so this can't collide.
const ALL_ROCKETS_KEY = ''

function App() {
  const rockets = useCacheAndNetwork(rocketNamesCache, ROCKET_NAMES_KEY, fetchSpaceXRocketNames)
  // The selected rocket is kept in the URL (?rocket=…), so a filtered view can be shared.
  const [selectedRocket, setSelectedRocket] = useRocketFromUrl(rockets.data)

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
