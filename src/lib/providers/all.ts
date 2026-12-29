// Side-effect import: registers both providers. Import this once (e.g. in API
// route handlers) to make getProvider('mtn' | 'airtel') work.
import { registerProvider } from './index'
import { mtnProvider } from './mtn'
import { airtelProvider } from './airtel'

registerProvider(mtnProvider)
registerProvider(airtelProvider)
