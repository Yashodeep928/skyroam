export type FlightDiagnostics = {
  imageryProvider: string
  terrainProvider: string
  latitude: number
  longitude: number
  imageryTiles: number
  terrainTiles: number
  vectorTiles: number
  failedRequests: number
  fallbackActive: boolean
  photorealisticAvailable: boolean
  imageryReady: boolean
  terrainReady: boolean
  lastError: string
}

export type DiagnosticsReporter = (value: FlightDiagnostics) => void
