import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../services/api';
import '../styles/designSystem.css';

// Fix for Leaflet icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

function TripPlanner() {
  const navigate = useNavigate();
  
  const location = useLocation();
  console.log(location.state);

  const savedTripFromState = location.state?.savedTrip || null;

  const [city, setCity] = useState('');
  const [tripType, setTripType] = useState('hiking');
  const [isLoading, setIsLoading] = useState(false);
  const [plan, setPlan] = useState(null);
  const [cover, setCover] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [imageStatus, setImageStatus] = useState('none');
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mapFullscreen, setMapFullscreen] = useState(false);

  const mapRef = useRef(null);
  const map = useRef(null);
  const featuresGroup = useRef(null);

  const showToast = (message, type = 'success') => {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <div style="display: flex; align-items: center; gap: var(--space-3);">
        <div style="color: var(--${type}-600);">
          ${type === 'success' ? '✅' : type === 'warning' ? '⚠️' : '❌'}
        </div>
        <div>
          <div style="font-weight: 600; margin-bottom: 2px;">
            ${type === 'success' ? 'Success!' : type === 'warning' ? 'Warning' : 'Error'}
          </div>
          <div style="font-size: 0.875rem; color: var(--gray-600);">
            ${message}
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.style.animation = 'slideOut 0.3s ease-in forwards';
      setTimeout(() => document.body.removeChild(toast), 300);
    }, 4000);
  };

  // One-time map setup
  useEffect(() => {
    if (!map.current && mapRef.current) {
      map.current = L.map(mapRef.current, {
        zoomControl: false
      }).setView([31.7683, 35.2137], 8);
      
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(map.current);
      
      // Add custom zoom control
      L.control.zoom({
        position: 'topright'
      }).addTo(map.current);
      
      featuresGroup.current = L.featureGroup().addTo(map.current);
    }
    
    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, []);

  // Handle map resize when sidebar toggles
  useEffect(() => {
    if (map.current) {
      setTimeout(() => map.current.invalidateSize(), 300);
    }
  }, [sidebarCollapsed, mapFullscreen]);

//n – מצייר את המסלול על המפה
  const drawPlan = useCallback((planData) => {
    if (!featuresGroup.current || !map.current) return;
    featuresGroup.current.clearLayers();

    setCover('');
    setImageStatus('none');

    const color = (planData?.type === 'bike') ? 'var(--primary-500)' : 'var(--success-500)';

    planData?.days?.forEach((d, index) => {
      const geom = d.geometry || d.geojson;
      if (!geom) return;
      
      L.geoJSON(geom, {
        style: { 
          color, 
          weight: 4, 
          opacity: 0.8,
          dashArray: planData.type === 'bike' ? '10, 5' : null
        },
      })
        .bindPopup(`
          <div style="font-weight: 600; margin-bottom: 4px;">Day ${d.day || index + 1}</div>
          <div>Distance: ${d.distanceKm} km</div>
          <div>Time: ${d.durationMin} min</div>
        `)
        .addTo(featuresGroup.current);
    });

    const layers = featuresGroup.current.getLayers();
    if (layers.length > 0) {
      map.current.fitBounds(featuresGroup.current.getBounds(), { padding: [20, 20] });
    }
  }, []);

  
  // Load saved trip
  useEffect(() => {
    if (!savedTripFromState) return;
    setCity(savedTripFromState.destinations?.[0]?.location || '');
    try {
      const parsed = JSON.parse(savedTripFromState.destinations?.[0]?.notes || '{}');
      if (parsed?.days) {
        setPlan(parsed);
        drawPlan(parsed);
      }
    } catch {
      // No usable JSON
    }
  }, [savedTripFromState, drawPlan]);


      // fetchPlacePhoto – מביא תמונת קאבר לפי עיר
  const fetchPlacePhoto = async () => {
    const q = (plan?.city || city || '').trim();
    if (!q) {
      showToast('Enter a destination first', 'warning');
      return;
    }
    
    setImageStatus('loading');
    try {
      const { data } = await api.get('/trips/place-photo', { params: { city: q } });
      if (data.coverImageUrl) {
        setCover(data.coverImageUrl);
        setImageStatus('loaded');
        showToast('Destination photo loaded', 'success');
      } else {
        setImageStatus('not_found');
        showToast('No photo available for this destination', 'warning');
      }
    } catch (err) {
      console.error(err);
      setCover('');
      setImageStatus('error');
      showToast('Could not load destination photo', 'error');
    }
  };

  const generateTrip = async () => {
    if (!city.trim()) {
      showToast('Please enter a city or country', 'warning');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    setCover('');
    setImageStatus('none');

    try {
      const { data } = await api.post('/trips/plan', { city, type: tripType });
      setPlan(data);
      drawPlan(data);
      showToast('Route created successfully!', 'success');
    } catch (e) {
      console.error(e);
      const errorMessage = e?.response?.data?.message || e.message || 'Error creating route';
      setErrorMsg(errorMessage);
      showToast(errorMessage, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  //generateTrip – יוצר מסלול 🔶 (זו הפונקציה המרכזית שמפעילה ORS דרך השרת)
  /*
  const generateTrip = async () => {
    if (!city.trim()) {
      showToast('Please enter a city or country', 'warning');
      return;
    }
    
    setIsLoading(true);
    setErrorMsg('');
    setCover('');
    setImageStatus('none');
    
    try {
      try {
        const { data } = await api.post('/trips/plan', { city, type: tripType });
        setPlan(data);
        drawPlan(data);
        showToast('Route created successfully!', 'success');
      } catch (err) {
        if (err?.response?.status === 404) {
          const { data } = await api.get('/trips/test-ors', { params: { city, type: tripType } });
          setPlan(data);
          drawPlan(data);
          showToast('Route created successfully!', 'success');
        } else {
          throw err;
        }
      }
    } catch (e) {
      console.error(e);
      const errorMessage = e?.response?.data?.message || e.message || 'Error creating route';
      setErrorMsg(errorMessage);
      showToast(errorMessage, 'error');
    } finally {
      setIsLoading(false);
    }
  };


*/

  const saveTrip = async () => {
    if (!plan) {
      showToast('No route to save', 'warning');
      return;
    }
    
    try {
      const title = `${tripType === 'bike' ? 'Cycling' : 'Hiking'} trip in ${plan.city || city}`;
      await api.post('/trips', {
        title,
        destinations: [
          {
            location: plan.city || city,
            date: new Date(),
            notes: JSON.stringify(plan),
          },
        ],
      });
      showToast('Trip saved successfully!', 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to save trip', 'error');
    }
  };

  const toggleFullscreen = () => {
    setMapFullscreen(!mapFullscreen);
    // Force map resize after fullscreen toggle
    setTimeout(() => {
      if (map.current) {
        map.current.invalidateSize();
      }
    }, 100);
  };

  return (
    <div style={{ 
      display: 'flex', 
      height: '100vh', 
      background: 'var(--gray-50)',
      overflow: 'hidden'
    }}>
      {/* Sidebar */}
      <div style={{
        width: sidebarCollapsed ? '60px' : '400px',
        background: 'white',
        borderRight: '1px solid var(--gray-200)',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width var(--transition-normal)',
        zIndex: 1000,
        boxShadow: 'var(--shadow-lg)'
      }}>
        {/* Sidebar Header */}
        <div style={{
          padding: 'var(--space-4)',
          borderBottom: '1px solid var(--gray-200)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          {!sidebarCollapsed && (
            <div>
              <h1 style={{
                fontSize: '1.5rem',
                fontWeight: '700',
                color: 'var(--gray-800)',
                marginBottom: 'var(--space-1)'
              }}>
                Trip Planner
              </h1>
              <p style={{
                fontSize: '0.875rem',
                color: 'var(--gray-500)'
              }}>
                Plan your perfect adventure
              </p>
            </div>
          )}
          
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="btn btn-ghost btn-sm"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="3" y1="6" x2="21" y2="6"/>
                <line x1="3" y1="12" x2="21" y2="12"/>
                <line x1="3" y1="18" x2="21" y2="18"/>
              </svg>
            </button>
            
            {!sidebarCollapsed && (
              <button
                onClick={() => navigate('/dashboard')}
                className="btn btn-ghost btn-sm"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 12H5"/>
                  <path d="M12 19l-7-7 7-7"/>
                </svg>
                Dashboard
              </button>
            )}
          </div>
        </div>

        {/* Sidebar Content */}
        {!sidebarCollapsed && (
          <div style={{ 
            flex: 1, 
            overflow: 'auto',
            padding: 'var(--space-4)'
          }}>
            {/* Trip Form */}
            <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
              <div className="card-header">
                <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: '600' }}>
                  Create Route
                </h3>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div>
                  <label style={{
                    display: 'block',
                    marginBottom: 'var(--space-2)',
                    fontWeight: '500',
                    fontSize: '0.875rem'
                  }}>
                    Destination
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="input"
                    placeholder="e.g., Paris, Tokyo, New York"
                  />
                </div>

                <div>
                  <label style={{
                    display: 'block',
                    marginBottom: 'var(--space-2)',
                    fontWeight: '500',
                    fontSize: '0.875rem'
                  }}>
                    Activity Type
                  </label>
                  <select
                    value={tripType}
                    onChange={(e) => setTripType(e.target.value)}
                    className="select"
                  >
                    <option value="hiking">🥾 Hiking (5-15 km/day)</option>
                    <option value="bike">🚴‍♀️ Cycling (up to 60 km/day)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <button
                    onClick={generateTrip}
                    disabled={isLoading}
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                  >
                    {isLoading ? (
                      <>
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          style={{ animation: 'spin 1s linear infinite' }}
                        >
                          <circle cx="12" cy="12" r="10"/>
                          <path d="M12 2v10l3.09 3.09"/>
                        </svg>
                        Creating...
                      </>
                    ) : (
                      <>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polygon points="1,6 1,22 8,18 16,22 23,18 23,2 16,6 8,2"/>
                        </svg>
                        Create Route
                      </>
                    )}
                  </button>
                  
                  <button
                    onClick={fetchPlacePhoto}
                    disabled={imageStatus === 'loading'}
                    className="btn btn-secondary btn-sm"
                  >
                    {imageStatus === 'loading' ? (
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        style={{ animation: 'spin 1s linear infinite' }}
                      >
                        <circle cx="12" cy="12" r="10"/>
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                        <circle cx="8.5" cy="8.5" r="1.5"/>
                        <polyline points="21,15 16,10 5,21"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Error Message */}
            {errorMsg && (
              <div style={{
                background: 'var(--error-50)',
                border: '1px solid var(--error-200)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-3)',
                marginBottom: 'var(--space-4)',
                color: 'var(--error-700)',
                fontSize: '0.875rem'
              }}>
                ⚠️ {errorMsg}
              </div>
            )}

            {/* Cover Image */}
            {cover && (
              <div style={{ marginBottom: 'var(--space-6)' }}>
                <img
                  src={cover}
                  alt="Destination"
                  style={{ 
                    width: '100%', 
                    height: '200px', 
                    objectFit: 'cover', 
                    borderRadius: 'var(--radius-lg)',
                    boxShadow: 'var(--shadow-md)'
                  }}
                  onError={() => {
                    setCover('');
                    setImageStatus('error');
                  }}
                />
              </div>
            )}

            {/* Trip Details */}
            {plan?.days?.length > 0 && (
              <div className="card">
                <div className="card-header">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: '600' }}>
                      {plan.city}
                    </h3>
                    <button
                      onClick={saveTrip}
                      className="btn btn-success btn-sm"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                      </svg>
                      Save Trip
                    </button>
                  </div>
                </div>

                <div className="card-body">
                  {/* Tabs */}
                  <div style={{
                    display: 'flex',
                    marginBottom: 'var(--space-4)',
                    borderBottom: '1px solid var(--gray-200)'
                  }}>
                    {[
                      { id: 'overview', label: 'Overview', icon: '📊' },
                      { id: 'daily', label: 'Daily Plan', icon: '📅' },
                      { id: 'weather', label: 'Weather', icon: '🌤️' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        style={{
                          padding: 'var(--space-2) var(--space-3)',
                          border: 'none',
                          background: 'none',
                          fontSize: '0.875rem',
                          fontWeight: activeTab === tab.id ? '600' : '400',
                          color: activeTab === tab.id ? 'var(--primary-600)' : 'var(--gray-600)',
                          borderBottom: activeTab === tab.id ? '2px solid var(--primary-500)' : '2px solid transparent',
                          cursor: 'pointer',
                          transition: 'all var(--transition-fast)'
                        }}
                      >
                        {tab.icon} {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Tab Content */}
                  {activeTab === 'overview' && (
                    <div>
                      {plan.plan && (
                        <div style={{
                          background: 'var(--primary-50)',
                          border: '1px solid var(--primary-200)',
                          borderRadius: 'var(--radius-lg)',
                          padding: 'var(--space-4)',
                          marginBottom: 'var(--space-4)'
                        }}>
                          <h4 style={{
                            margin: '0 0 var(--space-2) 0',
                            color: 'var(--primary-700)',
                            fontSize: '1rem',
                            fontWeight: '600'
                          }}>
                            Trip Description
                          </h4>
                          <p style={{
                            margin: 0,
                            lineHeight: 1.6,
                            color: 'var(--primary-700)',
                            fontSize: '0.875rem'
                          }}>
                            {plan.plan}
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-2" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
                        <div style={{
                          background: 'var(--gray-50)',
                          borderRadius: 'var(--radius-md)',
                          padding: 'var(--space-3)',
                          textAlign: 'center'
                        }}>
                          <div style={{
                            fontSize: '1.5rem',
                            fontWeight: '700',
                            color: 'var(--gray-800)',
                            marginBottom: 'var(--space-1)'
                          }}>
                            {plan.days?.length || 0}
                          </div>
                          <div style={{
                            fontSize: '0.75rem',
                            color: 'var(--gray-500)',
                            textTransform: 'uppercase',
                            fontWeight: '500'
                          }}>
                            Days
                          </div>
                        </div>
                        
                        <div style={{
                          background: 'var(--gray-50)',
                          borderRadius: 'var(--radius-md)',
                          padding: 'var(--space-3)',
                          textAlign: 'center'
                        }}>
                          <div style={{
                            fontSize: '1.5rem',
                            fontWeight: '700',
                            color: 'var(--gray-800)',
                            marginBottom: 'var(--space-1)'
                          }}>
                            {plan.days?.reduce((sum, day) => sum + (parseFloat(day.distanceKm) || 0), 0).toFixed(1)}
                          </div>
                          <div style={{
                            fontSize: '0.75rem',
                            color: 'var(--gray-500)',
                            textTransform: 'uppercase',
                            fontWeight: '500'
                          }}>
                            Total KM
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeTab === 'daily' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                      {plan.days?.map((day, idx) => (
                        <div key={idx} style={{
                          background: 'var(--gray-50)',
                          borderRadius: 'var(--radius-lg)',
                          padding: 'var(--space-4)',
                          border: '1px solid var(--gray-200)'
                        }}>
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 'var(--space-2)'
                          }}>
                            <span style={{
                              fontWeight: '600',
                              color: 'var(--gray-800)',
                              fontSize: '1rem'
                            }}>
                              Day {day.day || idx + 1}
                            </span>
                            <span style={{
                              background: plan.type === 'bike' ? 'var(--primary-100)' : 'var(--success-100)',
                              color: plan.type === 'bike' ? 'var(--primary-700)' : 'var(--success-700)',
                              padding: 'var(--space-1) var(--space-2)',
                              borderRadius: 'var(--radius-md)',
                              fontSize: '0.75rem',
                              fontWeight: '500'
                            }}>
                              {plan.type === 'bike' ? '🚴‍♀️ Cycling' : '🥾 Hiking'}
                            </span>
                          </div>
                          
                          <div className="grid grid-cols-2" style={{ gap: 'var(--space-3)' }}>
                            <div>
                              <div style={{
                                fontSize: '1.25rem',
                                fontWeight: '600',
                                color: 'var(--gray-800)'
                              }}>
                                {day.distanceKm} km
                              </div>
                              <div style={{
                                fontSize: '0.75rem',
                                color: 'var(--gray-500)'
                              }}>
                                Distance
                              </div>
                            </div>
                            <div>
                              <div style={{
                                fontSize: '1.25rem',
                                fontWeight: '600',
                                color: 'var(--gray-800)'
                              }}>
                                {Math.round(day.durationMin / 60)}h {day.durationMin % 60}m
                              </div>
                              <div style={{
                                fontSize: '0.75rem',
                                color: 'var(--gray-500)'
                              }}>
                                Duration
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'weather' && (
                    <div>
                      {plan?.weather?.forecast?.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                          {plan.weather.forecast.slice(0, 3).map((day, idx) => (
                            <div key={idx} style={{
                              background: 'var(--gray-50)',
                              borderRadius: 'var(--radius-lg)',
                              padding: 'var(--space-4)',
                              border: '1px solid var(--gray-200)'
                            }}>
                              <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: 'var(--space-2)'
                              }}>
                                <span style={{
                                  fontWeight: '600',
                                  color: 'var(--gray-800)'
                                }}>
                                  Day {idx + 1}
                                </span>
                                {day.date && (
                                  <span style={{
                                    fontSize: '0.875rem',
                                    color: 'var(--gray-500)'
                                  }}>
                                    {new Date(day.date).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                              
                              <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                              }}>
                                <div>
                                  <div style={{
                                    fontSize: '1.5rem',
                                    fontWeight: '700',
                                    color: 'var(--gray-800)'
                                  }}>
                                    {day.temp}°C
                                  </div>
                                  <div style={{
                                    fontSize: '0.875rem',
                                    color: 'var(--gray-600)',
                                    textTransform: 'capitalize'
                                  }}>
                                    {day.description}
                                  </div>
                                </div>
                                
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{
                                    fontSize: '0.875rem',
                                    color: 'var(--gray-600)'
                                  }}>
                                    Humidity: {day.humidity}%
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{
                          textAlign: 'center',
                          padding: 'var(--space-8)',
                          color: 'var(--gray-500)'
                        }}>
                          <div style={{ fontSize: '2rem', marginBottom: 'var(--space-2)' }}>🌤️</div>
                          <p>Weather forecast will appear here after creating a route</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Map Container */}
      <div style={{
        flex: 1,
        position: 'relative',
        background: 'var(--gray-100)'
      }}>
        {/* Map Controls */}
        <div style={{
          position: 'absolute',
          top: 'var(--space-4)',
          left: 'var(--space-4)',
          zIndex: 1000,
          display: 'flex',
          gap: 'var(--space-2)'
        }}>
          <button
            onClick={toggleFullscreen}
            className="btn btn-ghost"
            style={{
              background: 'white',
              boxShadow: 'var(--shadow-md)'
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {mapFullscreen ? (
                <>
                  <path d="M8 3v3a2 2 0 0 1-2 2H3"/>
                  <path d="M21 8h-3a2 2 0 0 1-2-2V3"/>
                  <path d="M3 16h3a2 2 0 0 1 2 2v3"/>
                  <path d="M16 21v-3a2 2 0 0 1 2-2h3"/>
                </>
              ) : (
                <>
                  <path d="M8 3H5a2 2 0 0 0-2 2v3"/>
                  <path d="M21 8V5a2 2 0 0 0-2-2h-3"/>
                  <path d="M3 16v3a2 2 0 0 0 2 2h3"/>
                  <path d="M16 21h3a2 2 0 0 0 2-2v-3"/>
                </>
              )}
            </svg>
          </button>
        </div>

        <div
          ref={mapRef}
          style={{
            width: '100%',
            height: '100%',
            borderRadius: sidebarCollapsed ? '0' : '0 var(--radius-lg) 0 0'
          }}
        />

        {/* Map Overlay Info */}
        {!plan && !isLoading && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: 'rgba(255, 255, 255, 0.95)',
            borderRadius: 'var(--radius-xl)',
            padding: 'var(--space-8)',
            textAlign: 'center',
            backdropFilter: 'blur(10px)',
            boxShadow: 'var(--shadow-xl)',
            border: '1px solid rgba(255, 255, 255, 0.5)',
            maxWidth: '400px'
          }}>
            <div style={{ fontSize: '3rem', marginBottom: 'var(--space-4)' }}>🗺️</div>
            <h3 style={{
              fontSize: '1.25rem',
              fontWeight: '600',
              color: 'var(--gray-800)',
              marginBottom: 'var(--space-2)'
            }}>
              Your route will appear here
            </h3>
            <p style={{
              color: 'var(--gray-600)',
              marginBottom: 'var(--space-4)',
              lineHeight: 1.6
            }}>
              Enter a destination and create your route to see it visualized on the map
            </p>
            {!sidebarCollapsed && (
              <button
                onClick={() => document.querySelector('input[placeholder*="Paris"]')?.focus()}
                className="btn btn-primary btn-sm"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="12" y1="5" x2="12" y2="19"/>
                  <line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                Start Planning
              </button>
            )}
          </div>
        )}

        {/* Loading Overlay */}
        {isLoading && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: 'rgba(255, 255, 255, 0.95)',
            borderRadius: 'var(--radius-xl)',
            padding: 'var(--space-8)',
            textAlign: 'center',
            backdropFilter: 'blur(10px)',
            boxShadow: 'var(--shadow-xl)',
            border: '1px solid rgba(255, 255, 255, 0.5)'
          }}>
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--primary-500)"
              strokeWidth="2"
              style={{
                animation: 'spin 1s linear infinite',
                marginBottom: 'var(--space-4)'
              }}
            >
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 2v10l3.09 3.09"/>
            </svg>
            <h3 style={{
              fontSize: '1.125rem',
              fontWeight: '600',
              color: 'var(--gray-800)',
              marginBottom: 'var(--space-2)'
            }}>
              Creating your route...
            </h3>
            <p style={{
              color: 'var(--gray-600)',
              fontSize: '0.875rem'
            }}>
              This may take a few moments
            </p>
          </div>
        )}
      </div>

      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
        @keyframes slideOut {
          to {
            transform: translateX(100%);
            opacity: 0;
          }
        }
        
        @media (max-width: 768px) {
          .grid-cols-2 {
            grid-template-columns: 1fr;
          }
          
          /* Mobile sidebar adjustments */
          .sidebar {
            position: fixed;
            top: 0;
            left: 0;
            height: 100vh;
            z-index: 2000;
          }
          
          .sidebar.collapsed {
            transform: translateX(-100%);
          }
        }
        
        @media (max-width: 1024px) {
          /* Tablet adjustments */
          .sidebar {
            width: 350px;
          }
          
          .sidebar.collapsed {
            width: 50px;
          }
        }
      `}</style>
    </div>
  );
}

export default TripPlanner;
