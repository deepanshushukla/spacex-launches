// Fixtures are imported as raw text (Vite `?raw`) and parsed to `unknown`.
// Importing the JSON directly would make TypeScript infer a huge literal type
// for 400 KB files, and the code under test must not trust the shape anyway.
import launcherConfigurationsRaw from '../fixtures/launcher-configurations-spacex.json?raw'
import emptyRaw from '../fixtures/launches-empty.json?raw'
import falconHeavyRaw from '../fixtures/launches-falcon-heavy.json?raw'
import missingFieldsRaw from '../fixtures/launches-missing-fields.json?raw'
import spacexP1Raw from '../fixtures/launches-spacex-p1.json?raw'
import spacexP2Raw from '../fixtures/launches-spacex-p2.json?raw'
import starshipRaw from '../fixtures/launches-starship.json?raw'

function parse(raw: string): unknown {
  return JSON.parse(raw)
}

export const fixtures = {
  launcherConfigurations: parse(launcherConfigurationsRaw),
  empty: parse(emptyRaw),
  falconHeavy: parse(falconHeavyRaw),
  missingFields: parse(missingFieldsRaw),
  spacexP1: parse(spacexP1Raw),
  spacexP2: parse(spacexP2Raw),
  starship: parse(starshipRaw),
}

// The `next` URL stored in spacex-p1, so tests can request batch 2 exactly as the API gave it.
export const SPACEX_P1_NEXT =
  'https://lldev.thespacedevs.com/2.3.0/launches/?limit=30&offset=30&rocket__configuration__manufacturer__name=SpaceX'
