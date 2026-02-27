import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const DANTEWADA_CENTER = { lat: 18.9005, lng: 81.3494 }
const RAIPUR_POINT = { lat: 21.2514, lng: 81.6296 }
const JAGDALPUR_AIRPORT = { lat: 19.0748, lng: 82.0374 }

const ADVISORY_LINES = [
  'Please carry your own food and drinking water while traveling.',
  'Do not litter. Carry unused food items back or dispose responsibly.',
]

const LOCATIONS = [
  {
    id: 'maa-danteshwari-temple',
    name: 'Maa Danteshwari Temple',
    type: 'temple',
    position: { lat: 18.8876, lng: 81.3483 },
    image: '/images/maa-danteshwari.jpg',
    description: 'One of the most respected Shakti Peeth temples in India. It is the spiritual heart of Dantewada.',
    history: 'This temple is linked with ancient Shakti worship and is deeply connected with Bastar traditions.',
    bestTime: 'October to March and during Bastar Dussehra festival.',
  },
  {
    id: 'dholkal-ganesh',
    name: 'Dholkal Ganesh',
    type: 'remote',
    position: { lat: 18.292, lng: 81.275 },
    image: '/images/dholkal-ganesh.jpg',
    description: 'A famous ancient Ganesh statue located on a high hill in dense forest region.',
    history: 'Believed to be from the Nagavanshi period, this statue is known for its unique mountain location.',
    bestTime: 'November to February. Travel in daytime only.',
  },
  {
    id: 'barsur-temples',
    name: 'Barsur Temples',
    type: 'temple',
    position: { lat: 18.8038, lng: 81.4443 },
    image: '/images/barsur-temples.jpg',
    description: 'Barsur is known as the city of temples and has many beautiful ancient stone structures.',
    history: 'Built by Chhindaka Nag rulers, Barsur was an important historic center in Bastar.',
    bestTime: 'October to February.',
  },
  {
    id: 'munga-waterfall',
    name: 'Munga Waterfall',
    type: 'waterfall',
    position: { lat: 18.614, lng: 81.301 },
    image: '/images/munga-waterfall.webp',
    description: 'A scenic waterfall with green surroundings and a calm natural atmosphere.',
    history: 'A popular local nature spot visited by tourists and nearby communities.',
    bestTime: 'July to February. Monsoon views are beautiful but routes can be slippery.',
  },
  {
    id: 'forest-tribal-areas',
    name: 'Forest & Tribal Areas',
    type: 'forest',
    position: { lat: 18.7101, lng: 81.245 },
    image: '/images/forest-tribal.jpg',
    description: 'Dantewada forests and tribal belts offer natural beauty and a rich local cultural identity.',
    history: 'These regions represent traditional lifestyles and forest-based heritage of Bastar.',
    bestTime: 'November to February with local guidance.',
  },
]

function haversineKm(a, b) {
  const toRad = (x) => (x * Math.PI) / 180
  const R = 6371
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const aa =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(aa))
}

function App() {
  const mapNodeRef = useRef(null)
  const mapRef = useRef(null)
  const infoRef = useRef(null)
  const markersRef = useRef([])
  const directionsRendererRef = useRef(null)
  const placesServiceRef = useRef(null)

  const [isMapReady, setIsMapReady] = useState(false)
  const [apiError, setApiError] = useState('')
  const [selectedPlace, setSelectedPlace] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [distances, setDistances] = useState({
    raipurToDantewada: null,
    jagdalpurToDantewada: null,
    dantewadaToSelected: null,
  })
  const [chatMessages, setChatMessages] = useState([
    {
      role: 'bot',
      text: 'Welcome to Dantewada Tourism Guide. Click a place on the map to get distance, history, and best visit time.',
    },
  ])

  const isAdvisoryNeeded = useMemo(() => {
    if (!selectedPlace) return false
    return ['forest', 'waterfall', 'remote'].includes(selectedPlace.type)
  }, [selectedPlace])

  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
    // Always compute baseline distances, even if Maps API is unavailable.
    setDistances((prev) => ({
      ...prev,
      raipurToDantewada: Number(haversineKm(RAIPUR_POINT, DANTEWADA_CENTER).toFixed(1)),
      jagdalpurToDantewada: Number(haversineKm(JAGDALPUR_AIRPORT, DANTEWADA_CENTER).toFixed(1)),
    }))

    if (!key) {
      setApiError('Google Maps API key is missing. Add VITE_GOOGLE_MAPS_API_KEY in .env file.')
      return
    }

    const existing = document.getElementById('google-maps-script')
    if (existing && window.google?.maps) {
      initializeMap()
      return
    }
    if (existing && !window.google?.maps) {
      existing.addEventListener('load', () => initializeMap(), { once: true })
      return
    }

    const script = document.createElement('script')
    script.id = 'google-maps-script'
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}&libraries=places`
    script.async = true
    script.defer = true
    script.onload = () => initializeMap()
    script.onerror = () => setApiError('Unable to load Google Maps API.')
    document.body.appendChild(script)
  }, [])
  /* eslint-enable react-hooks/exhaustive-deps */

  const getDistanceKm = async (origin, destination) => {
    if (!window.google?.maps) return Number(haversineKm(origin, destination).toFixed(1))
    try {
      const service = new window.google.maps.DistanceMatrixService()
      const response = await service.getDistanceMatrix({
        origins: [origin],
        destinations: [destination],
        travelMode: window.google.maps.TravelMode.DRIVING,
        unitSystem: window.google.maps.UnitSystem.METRIC,
      })

      const element = response?.rows?.[0]?.elements?.[0]
      if (element?.status === 'OK') {
        return Number((element.distance.value / 1000).toFixed(1))
      }
    } catch {
      // Fallback to straight line if the API call is not available.
    }

    return Number(haversineKm(origin, destination).toFixed(1))
  }

  const drawRoute = async (destination) => {
    if (!window.google?.maps || !directionsRendererRef.current || !mapRef.current) return
    try {
      const service = new window.google.maps.DirectionsService()
      const route = await service.route({
        origin: DANTEWADA_CENTER,
        destination,
        travelMode: window.google.maps.TravelMode.DRIVING,
      })
      directionsRendererRef.current.setMap(mapRef.current)
      directionsRendererRef.current.setDirections(route)
    } catch {
      directionsRendererRef.current.setMap(null)
    }
  }

  const getPlaceSummary = async (placeName) => {
    if (!placesServiceRef.current) return ''

    return new Promise((resolve) => {
      placesServiceRef.current.textSearch(
        { query: `${placeName} Dantewada Chhattisgarh` },
        (results, status) => {
          if (status !== window.google.maps.places.PlacesServiceStatus.OK || !results?.length) {
            resolve('')
            return
          }
          resolve(results[0].formatted_address || '')
        },
      )
    })
  }

  const buildFallbackBotText = (place, distanceKm, googleSnapshot = '') => {
    const base = [
      `${place.name} is about ${distanceKm} km from Dantewada district center.`,
      `Why visit: ${place.history}`,
      `Best time to visit: ${place.bestTime}`,
    ]

    if (googleSnapshot) {
      base.push(`Google travel hint: ${googleSnapshot}`)
    }

    if (['forest', 'waterfall', 'remote'].includes(place.type)) {
      base.push(...ADVISORY_LINES)
    }

    return base.join(' ')
  }

  const buildGeminiText = async (place, distanceKm, googleSnapshot) => {
    const geminiKey = import.meta.env.VITE_GEMINI_API_KEY
    if (!geminiKey) return ''

    const prompt = [
      `Give a short tourist guide answer in very simple English for ${place.name}.`,
      `Include exact distance from Dantewada: ${distanceKm} km.`,
      `Include short history and importance, and best time to visit.`,
      googleSnapshot ? `Google travel data: ${googleSnapshot}` : '',
      'Limit to 70 words.',
    ]
      .filter(Boolean)
      .join(' ')

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        },
      )

      if (!response.ok) return ''

      const data = await response.json()
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || ''
    } catch {
      return ''
    }
  }

  const pushBotAnswer = async (place, distanceKm) => {
    const googleSnapshot = await getPlaceSummary(place.name)
    const geminiReply = await buildGeminiText(place, distanceKm, googleSnapshot)
    const text = geminiReply || buildFallbackBotText(place, distanceKm, googleSnapshot)

    setChatMessages((prev) => [
      ...prev,
      { role: 'user', text: `Tell me about ${place.name}.` },
      { role: 'bot', text },
    ])
  }

  const showInfoWindow = (place, marker, distanceKm) => {
    if (!infoRef.current || !mapRef.current) return

    const html = `
      <div class="map-popup">
        <img src="${place.image}" alt="${place.name}" />
        <h4>${place.name}</h4>
        <p>${place.description}</p>
        <p><strong>Distance from Dantewada:</strong> ${distanceKm} km</p>
      </div>
    `

    infoRef.current.setContent(html)
    infoRef.current.open({ map: mapRef.current, anchor: marker })
  }

  const selectPlace = async (place, marker = null) => {
    const distanceKm = await getDistanceKm(DANTEWADA_CENTER, place.position)
    setSelectedPlace(place)
    setDistances((prev) => ({ ...prev, dantewadaToSelected: distanceKm }))
    if (marker) {
      showInfoWindow(place, marker, distanceKm)
    }
    drawRoute(place.position)
    pushBotAnswer(place, distanceKm)
  }

  async function initializeMap() {
    if (!window.google?.maps || !mapNodeRef.current) return

    const map = new window.google.maps.Map(mapNodeRef.current, {
      center: DANTEWADA_CENTER,
      zoom: 10,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
    })

    mapRef.current = map
    infoRef.current = new window.google.maps.InfoWindow()
    placesServiceRef.current = new window.google.maps.places.PlacesService(map)
    directionsRendererRef.current = new window.google.maps.DirectionsRenderer({ suppressMarkers: false })

    new window.google.maps.Marker({
      map,
      position: DANTEWADA_CENTER,
      title: 'Dantewada District Center',
      icon: {
        path: window.google.maps.SymbolPath.CIRCLE,
        scale: 8,
        fillColor: '#0f766e',
        fillOpacity: 1,
        strokeColor: '#ffffff',
        strokeWeight: 2,
      },
    })

    markersRef.current = LOCATIONS.map((place) => {
      const marker = new window.google.maps.Marker({
        map,
        position: place.position,
        title: place.name,
        animation: window.google.maps.Animation.DROP,
      })

      marker.addListener('click', () => selectPlace(place, marker))
      return { marker, place }
    })

    const [r2d, j2d] = await Promise.all([
      getDistanceKm(RAIPUR_POINT, DANTEWADA_CENTER),
      getDistanceKm(JAGDALPUR_AIRPORT, DANTEWADA_CENTER),
    ])

    setDistances((prev) => ({
      ...prev,
      raipurToDantewada: r2d,
      jagdalpurToDantewada: j2d,
    }))

    setIsMapReady(true)
  }
  const handleSearch = async (event) => {
    event.preventDefault()
    const query = searchQuery.trim()
    if (!query) return

    const localMatch = LOCATIONS.find((place) =>
      place.name.toLowerCase().includes(query.toLowerCase()),
    )

    if (localMatch) {
      const matched = markersRef.current.find((item) => item.place.id === localMatch.id)
      if (matched) {
        mapRef.current.panTo(localMatch.position)
        mapRef.current.setZoom(12)
        selectPlace(localMatch, matched.marker)
      } else {
        selectPlace(localMatch)
      }
      return
    }

    if (!placesServiceRef.current || !mapRef.current) {
      setChatMessages((prev) => [
        ...prev,
        { role: 'user', text: `Search: ${query}` },
        {
          role: 'bot',
          text: 'Live Google search is not available right now. Please select one of the listed Dantewada places.',
        },
      ])
      return
    }

    placesServiceRef.current.textSearch(
      { query: `${query} Dantewada Chhattisgarh` },
      async (results, status) => {
        if (status !== window.google.maps.places.PlacesServiceStatus.OK || !results?.length) {
          return
        }

        const result = results[0]
        const point = {
          lat: result.geometry.location.lat(),
          lng: result.geometry.location.lng(),
        }

        const foundPlace = {
          id: `search-${result.place_id}`,
          name: result.name,
          type: 'search',
          position: point,
          image: result.photos?.[0]?.getUrl({ maxWidth: 500 }) || '/images/dantewada-fallback.png',
          description: result.formatted_address || 'Tourist location found from Google data.',
          history: 'Google travel data available for this place.',
          bestTime: 'Morning to evening in fair weather.',
        }

        const marker = new window.google.maps.Marker({
          map: mapRef.current,
          position: point,
          title: result.name,
          icon: 'https://maps.google.com/mapfiles/ms/icons/green-dot.png',
        })

        mapRef.current.panTo(point)
        mapRef.current.setZoom(12)
        selectPlace(foundPlace, marker)
      },
    )
  }

  return (
    <div className="tourism-app">
      <header className="hero">
        <p className="eyebrow">Dantewada Tourism Guide 2026</p>
        <h1>Explore Dantewada with Smart Travel Support</h1>
        <p className="hero-copy">
          Click map pins or search any place to see route, images, travel details, and AI-based tourist guidance in simple English.
        </p>
      </header>

      <section className="search-panel" aria-label="Search locations">
        <form onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Search a place in Dantewada"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search a place"
          />
          <button type="submit">Search & Explore</button>
        </form>
      </section>

      <section className="content-grid">
        <article className="map-card">
          <h2>Interactive Google Map</h2>
          <p>Dantewada district is the center point. Click any location pin for details and distance.</p>
          {apiError ? <p className="error-note">{apiError}</p> : null}
          {!apiError ? (
            <div ref={mapNodeRef} className="map-box" role="application" aria-label="Dantewada tourist map" />
          ) : (
            <div className="map-fallback">
              <h3>Map is not available right now</h3>
              <p>You can still explore locations, distance, image, and tourist guide details below.</p>
              <div className="fallback-list">
                {LOCATIONS.map((place) => (
                  <button key={place.id} type="button" onClick={() => selectPlace(place)}>
                    {place.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!isMapReady && !apiError ? <p className="loading-note">Loading map...</p> : null}
        </article>

        <aside className="info-card">
          <h2>Distance Dashboard</h2>
          <ul>
            <li>Raipur to Dantewada: {distances.raipurToDantewada ?? '--'} km</li>
            <li>Jagdalpur Airport to Dantewada: {distances.jagdalpurToDantewada ?? '--'} km</li>
            <li>Dantewada to selected place: {distances.dantewadaToSelected ?? '--'} km</li>
          </ul>

          {selectedPlace ? (
            <div className="selected-place">
              <img src={selectedPlace.image} alt={selectedPlace.name} />
              <h3>{selectedPlace.name}</h3>
              <p>{selectedPlace.description}</p>
              <p>
                <strong>Best time:</strong> {selectedPlace.bestTime}
              </p>
            </div>
          ) : (
            <p>Select a place marker to view image and details.</p>
          )}

          {isAdvisoryNeeded ? (
            <div className="advisory-box" role="status" aria-live="polite">
              <h3>Safety Advisory</h3>
              {ADVISORY_LINES.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ) : null}
        </aside>
      </section>

      <section className="chat-section" aria-label="Tourist chatbot">
        <h2>Tourist Information AI Bot</h2>
        <div className="chat-window">
          {chatMessages.map((item, idx) => (
            <div key={`${item.role}-${idx}`} className={`chat-bubble ${item.role}`}>
              <strong>{item.role === 'bot' ? 'Guide Bot: ' : 'You: '}</strong>
              {item.text}
            </div>
          ))}
        </div>
      </section>

      <footer className="site-footer">
        <p>Website Designed & Developed by: Sudeshwar Netam</p>
        <p>© 2026 Dantewada Tourism Guide. All Rights Reserved.</p>
      </footer>
    </div>
  )
}

export default App
