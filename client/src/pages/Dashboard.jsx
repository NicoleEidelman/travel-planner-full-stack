import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import '../styles/designSystem.css';

function Dashboard() {
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState({ totalTrips: 0, totalDistance: 0, countries: 0 });
  const token = localStorage.getItem('token');

  // מייצבים את מופע ה־API לפי ה־token
  const api = useMemo(() => {
    return axios.create({
      baseURL: 'http://localhost:5000',
      headers: { Authorization: `Bearer ${token}` },
    });
  }, [token]);

  // Toast יציב
  const showToast = useCallback((message, type = 'success') => {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <div style="display: flex; align-items: center; gap: var(--space-3);">
        <div style="color: var(--${type}-600);">
          ${type === 'success' ? '✅' : '❌'}
        </div>
        <div>
          <div style="font-weight: 600; margin-bottom: 2px;">
            ${type === 'success' ? 'Success!' : 'Error'}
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
  }, []);

  // שליפת טיולים
  const fetchTrips = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/api/trips');
      const list = data || [];
      setTrips(list);

      // חישוב סטטיסטיקות
      const totalDistance = list.reduce((sum, trip) => {
        try {
          const tripData = JSON.parse(trip.destinations?.[0]?.notes || '{}');
          const distance =
            tripData.days?.reduce((daySum, day) => daySum + (parseFloat(day.distanceKm) || 0), 0) || 0;
          return sum + distance;
        } catch {
          return sum;
        }
      }, 0);

      const countries = new Set(
        list
          .map((trip) => {
            try {
              const tripData = JSON.parse(trip.destinations?.[0]?.notes || '{}');
              return tripData.city || trip.destinations?.[0]?.location || '';
            } catch {
              return trip.destinations?.[0]?.location || '';
            }
          })
          .filter(Boolean)
      ).size;

      setStats({
        totalTrips: list.length,
        totalDistance: Math.round(totalDistance),
        countries,
      });
    } catch (e) {
      console.error('Failed to load trips', e);
      showToast('Error loading trips', 'error');
    } finally {
      setLoading(false);
    }
  }, [api, showToast]);

  // שליפת משתמש
  const fetchUser = useCallback(async () => {
    try {
      const { data } = await api.get('/api/users/profile');
      setUser(data);
    } catch (e) {
      console.error('Failed to load user', e);
    }
  }, [api]);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('token');
    showToast('Signed out successfully', 'success');
    setTimeout(() => {
      navigate('/?mode=login', { replace: true });
    }, 1000);
  }, [navigate, showToast]);

  const goToPlanner = useCallback(() => navigate('/trip-planner'), [navigate]);

  const loadTripOnMap = useCallback(
    (trip) => {
      navigate('/trip-planner', { state: { savedTrip: trip } });
    },
    [navigate]
  );

  const deleteTrip = useCallback(
    async (tripId) => {
      if (!window.confirm('Are you sure you want to delete this trip?')) return;
      try {
        await api.delete(`/api/trips/${tripId}`);

        // עדכון ה־state באופן פונקציונלי וחישוב סטטיסטיקות מהמצב החדש
        setTrips((prev) => {
          const newTrips = prev.filter((t) => t.id !== tripId);

          const totalDistance = newTrips.reduce((sum, trip) => {
            try {
              const tripData = JSON.parse(trip.destinations?.[0]?.notes || '{}');
              const distance =
                tripData.days?.reduce((daySum, day) => daySum + (parseFloat(day.distanceKm) || 0), 0) || 0;
              return sum + distance;
            } catch {
              return sum;
            }
          }, 0);

          setStats({
            totalTrips: newTrips.length,
            totalDistance: Math.round(totalDistance),
            countries: new Set(
              newTrips
                .map((trip) => {
                  try {
                    const tripData = JSON.parse(trip.destinations?.[0]?.notes || '{}');
                    return tripData.city || trip.destinations?.[0]?.location || '';
                  } catch {
                    return trip.destinations?.[0]?.location || '';
                  }
                })
                .filter(Boolean)
            ).size,
          });

          return newTrips;
        });

        showToast('Trip deleted successfully', 'success');
      } catch (e) {
        console.error('Delete failed', e);
        showToast('Failed to delete trip', 'error');
      }
    },
    [api, showToast]
  );

  useEffect(() => {
    if (!token) {
      navigate('/?mode=login', { replace: true });
      return;
    }
    fetchTrips();
    fetchUser();
  }, [token, fetchTrips, fetchUser, navigate]);

  return (
    <div className="container" style={{ padding: 'var(--space-8) var(--space-4)', minHeight: '100vh' }}>
      {/* Header */}
      <div
        className="animate-fade-in"
        style={{
          background: 'linear-gradient(135deg, var(--primary-500), var(--secondary-500))',
          borderRadius: 'var(--radius-2xl)',
          padding: 'var(--space-8)',
          marginBottom: 'var(--space-8)',
          color: 'white',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '-50%',
            right: '-10%',
            width: '400px',
            height: '400px',
            background: 'rgba(255, 255, 255, 0.1)',
            borderRadius: '50%',
            transform: 'rotate(45deg)',
          }}
        />
        <div style={{ position: 'relative', zIndex: 2 }}>
          <div className="flex justify-between items-center" style={{ marginBottom: 'var(--space-4)' }}>
            <div>
              <h1
                style={{
                  fontSize: '2.5rem',
                  fontWeight: '800',
                  marginBottom: 'var(--space-2)',
                  textShadow: '0 2px 4px rgba(0,0,0,0.1)',
                }}
              >
                Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}! 🚀
              </h1>
              <p
                style={{
                  fontSize: '1.125rem',
                  opacity: 0.9,
                  textShadow: '0 1px 2px rgba(0,0,0,0.1)',
                }}
              >
                Ready to plan your next adventure?
              </p>
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button
                onClick={goToPlanner}
                className="btn btn-ghost"
                style={{
                  background: 'rgba(255, 255, 255, 0.2)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  color: 'white',
                  backdropFilter: 'blur(10px)',
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="16" />
                  <line x1="8" y1="12" x2="16" y2="12" />
                </svg>
                New Trip
              </button>
              <button
                onClick={handleLogout}
                className="btn btn-ghost"
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  color: 'white',
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16,17 21,12 16,7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                Sign Out
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3" style={{ gap: 'var(--space-6)' }}>
            {[
              { label: 'Total Trips', value: stats.totalTrips, icon: '🗺️' },
              { label: 'Distance Traveled', value: `${stats.totalDistance} km`, icon: '📏' },
              { label: 'Destinations', value: stats.countries, icon: '🌍' },
            ].map((stat, idx) => (
              <div
                key={idx}
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  borderRadius: 'var(--radius-xl)',
                  padding: 'var(--space-4)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '2rem', marginBottom: 'var(--space-2)' }}>{stat.icon}</div>
                <div
                  style={{
                    fontSize: '1.5rem',
                    fontWeight: '700',
                    marginBottom: 'var(--space-1)',
                  }}
                >
                  {stat.value}
                </div>
                <div
                  style={{
                    fontSize: '0.875rem',
                    opacity: 0.8,
                  }}
                >
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Trips Section */}
      <div className="card animate-fade-in" style={{ marginBottom: 'var(--space-8)' }}>
        <div className="card-header">
          <div className="flex justify-between items-center">
            <div>
              <h2
                style={{
                  fontSize: '1.5rem',
                  fontWeight: '700',
                  color: 'var(--gray-800)',
                  marginBottom: 'var(--space-1)',
                }}
              >
                Your Adventures
              </h2>
              <p
                style={{
                  color: 'var(--gray-500)',
                  fontSize: '0.875rem',
                }}
              >
                {trips.length} saved trips
              </p>
            </div>
            <button onClick={goToPlanner} className="btn btn-primary">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Plan New Trip
            </button>
          </div>
        </div>

        <div className="card-body">
          {loading ? (
            <div className="grid grid-cols-3" style={{ gap: 'var(--space-4)' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: '200px' }} />
              ))}
            </div>
          ) : trips.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: 'var(--space-12)',
                color: 'var(--gray-500)',
              }}
            >
              <div style={{ fontSize: '4rem', marginBottom: 'var(--space-4)' }}>🗺️</div>
              <h3
                style={{
                  fontSize: '1.25rem',
                  fontWeight: '600',
                  marginBottom: 'var(--space-2)',
                  color: 'var(--gray-700)',
                }}
              >
                No trips yet
              </h3>
              <p style={{ marginBottom: 'var(--space-6)' }}>Start planning your first adventure!</p>
              <button onClick={goToPlanner} className="btn btn-primary btn-lg">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                Create Your First Trip
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3" style={{ gap: 'var(--space-4)' }}>
              {trips.map((trip) => {
                const preview = (() => {
                  try {
                    const tripData = JSON.parse(trip.destinations?.[0]?.notes || '{}');
                    return {
                      city: tripData.city || trip.destinations?.[0]?.location || 'Unknown',
                      type: tripData.type || 'hiking',
                      days: tripData.days?.length || 0,
                      distance:
                        tripData.days?.reduce((sum, day) => sum + (parseFloat(day.distanceKm) || 0), 0).toFixed(1) ||
                        '0',
                    };
                  } catch {
                    return {
                      city: trip.destinations?.[0]?.location || 'Unknown',
                      type: 'hiking',
                      days: 0,
                      distance: '0',
                    };
                  }
                })();

                return (
                  <div
                    key={trip.id}
                    className="card"
                    style={{
                      background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
                      border: '1px solid var(--gray-200)',
                      transition: 'all var(--transition-normal)',
                      cursor: 'pointer',
                    }}
                    onClick={() => loadTripOnMap(trip)}
                  >
                    <div
                      style={{
                        background:
                          preview.type === 'bike'
                            ? 'linear-gradient(135deg, var(--primary-500), var(--primary-600))'
                            : 'linear-gradient(135deg, var(--success-500), var(--success-600))',
                        height: '100px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '2.5rem',
                      }}
                    >
                      {preview.type === 'bike' ? '🚴‍♀️' : '🥾'}
                    </div>

                    <div className="card-body">
                      <h3
                        style={{
                          fontSize: '1.125rem',
                          fontWeight: '600',
                          color: 'var(--gray-800)',
                          marginBottom: 'var(--space-2)',
                          lineHeight: 1.3,
                        }}
                      >
                        {trip.title}
                      </h3>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 'var(--space-2)',
                          marginBottom: 'var(--space-3)',
                          color: 'var(--gray-600)',
                          fontSize: '0.875rem',
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        {preview.city}
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: 'var(--space-2)',
                          marginBottom: 'var(--space-4)',
                        }}
                      >
                        <div
                          style={{
                            background: 'var(--gray-100)',
                            borderRadius: 'var(--radius-md)',
                            padding: 'var(--space-2)',
                            textAlign: 'center',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '1.125rem',
                              fontWeight: '600',
                              color: 'var(--gray-800)',
                            }}
                          >
                            {preview.days}
                          </div>
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--gray-500)',
                            }}
                          >
                            days
                          </div>
                        </div>
                        <div
                          style={{
                            background: 'var(--gray-100)',
                            borderRadius: 'var(--radius-md)',
                            padding: 'var(--space-2)',
                            textAlign: 'center',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '1.125rem',
                              fontWeight: '600',
                              color: 'var(--gray-800)',
                            }}
                          >
                            {preview.distance}
                          </div>
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--gray-500)',
                            }}
                          >
                            km
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: 'var(--space-2)',
                        }}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            loadTripOnMap(trip);
                          }}
                          className="btn btn-success btn-sm"
                          style={{ flex: 1 }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <polygon points="1,6 1,22 8,18 16,22 23,18 23,2 16,6 8,2" />
                            <line x1="8" y1="2" x2="8" y2="18" />
                            <line x1="16" y1="6" x2="16" y2="22" />
                          </svg>
                          View
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTrip(trip.id);
                          }}
                          className="btn btn-ghost btn-sm"
                          style={{
                            color: 'var(--error-600)',
                            border: '1px solid var(--error-200)',
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="3,6 5,6 21,6" />
                            <path d="M19,6v14a2,2,0,0,1-2,2H7a2,2,0,0,1-2-2V6m3,0V4a2,2,0,0,1,2-2h4a2,2,0,0,1,2,2V6" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <style jsx>{`
        @keyframes slideOut {
          to {
            transform: translateX(100%);
            opacity: 0;
          }
        }

        @media (max-width: 768px) {
          .grid-cols-3 {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 1024px) {
          .grid-cols-3 {
            grid-template-columns: repeat(2, 1fr);
          }
        }
      `}</style>
    </div>
  );
}

export default Dashboard;
