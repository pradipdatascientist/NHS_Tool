import React, { useState, useEffect, useCallback } from 'react';
import fastApiService from './services/apiService';
import { normalizeBackendResponse, validateFile, groupFilesByPatient, formatErrorForDisplay } from './services/normalizeBackend';
import HealthBadge from './components/HealthBadge';
import ReferralDetailDrawer from './components/ReferralDetailDrawer';
import FileUpload from './components/FileUpload';

const App = () => {
  // State management
  const [referrals, setReferrals] = useState([]);
  const [filteredReferrals, setFilteredReferrals] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState({
    search: '',
    specialty: 'All specialties',
    priority: '',
    riskLevel: '',
    status: ''
  });
  
  // UI state
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [isInitializing, setIsInitializing] = useState(true);

  const itemsPerPage = 10;

  // Enhanced notification management with error code display
  const addNotification = useCallback((message, type = 'info', duration = 5000, errorDetails = null) => {
    const id = Date.now() + Math.random();
    
    let displayMessage = message;
    let technicalInfo = null;
    
    // Handle error objects with enhanced display
    if (errorDetails) {
      const formatted = formatErrorForDisplay(errorDetails);
      displayMessage = formatted.message;
      technicalInfo = {
        title: formatted.title,
        errorCode: formatted.errorCode,
        severity: formatted.severity,
        actions: formatted.actions,
        technicalDetails: formatted.technicalDetails
      };
    }
    
    const notification = { 
      id, 
      message: displayMessage, 
      type, 
      timestamp: Date.now(),
      technicalInfo,
      expanded: false
    };
    
    setNotifications(prev => [...prev, notification]);
    
    if (duration > 0) {
      setTimeout(() => {
        setNotifications(prev => prev.filter(n => n.id !== id));
      }, duration);
    }
    
    return id;
  }, []);

  const removeNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const toggleNotificationDetails = useCallback((id) => {
    setNotifications(prev => prev.map(n => 
      n.id === id ? { ...n, expanded: !n.expanded } : n
    ));
  }, []);

  // Initialize application
  useEffect(() => {
    const initializeApp = async () => {
      try {
        setIsInitializing(true);
        
        // Check FastAPI backend connectivity
        const isConnected = await fastApiService.testConnection();
        if (!isConnected) {
          addNotification(
            'FastAPI backend service is not available. Some features may not work correctly.',
            'warning',
            10000
          );
        } else {
          addNotification('Connected to FastAPI backend successfully.', 'success', 3000);
        }
        
        // Load any existing referrals from localStorage as fallback
        const savedReferrals = localStorage.getItem('nhs-referrals');
        if (savedReferrals) {
          try {
            const parsed = JSON.parse(savedReferrals);
            setReferrals(parsed);
            addNotification('Loaded previous referrals from local storage.', 'info', 3000);
          } catch (error) {
            console.warn('Failed to parse saved referrals:', error);
          }
        }
        
      } catch (error) {
        console.error('Failed to initialize app:', error);
        addNotification('Failed to initialize application. Please refresh the page.', 'error', 0, error);
      } finally {
        setIsInitializing(false);
      }
    };
    
    initializeApp();
  }, [addNotification]);

  // Load referrals from backend on startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await fastApiService.getReferrals();
        if (!cancelled) {
          setReferrals(list);
        }
      } catch (e) {
        addNotification('Could not load referrals from backend', 'error', 8000, e);
      }
    })();
    return () => { cancelled = true; };
  }, [addNotification]);

  // Save referrals to localStorage whenever they change
  useEffect(() => {
    if (referrals.length > 0) {
      localStorage.setItem('nhs-referrals', JSON.stringify(referrals));
    }
  }, [referrals]);

  // Filter referrals
  useEffect(() => {
    let filtered = referrals.filter(referral => {
      const matchesSearch = !filters.search || 
        referral.patient_name.toLowerCase().includes(filters.search.toLowerCase()) ||
        referral.nhs_number.includes(filters.search) ||
        referral.ubrn.toString().includes(filters.search) ||
        referral.patient_id.toLowerCase().includes(filters.search.toLowerCase());
      
      const matchesSpecialty = !filters.specialty || 
        filters.specialty === 'All specialties' || 
        referral.specialty === filters.specialty;
        
      const matchesPriority = !filters.priority || 
        filters.priority === 'All priorities' || 
        referral.priority === filters.priority;
        
      const matchesRiskLevel = !filters.riskLevel || 
        filters.riskLevel === 'All risk levels' || 
        referral.inflammatory_risk === filters.riskLevel;
        
      const matchesStatus = !filters.status || 
        filters.status === 'All statuses' || 
        referral.status === filters.status;

      return matchesSearch && matchesSpecialty && matchesPriority && matchesRiskLevel && matchesStatus;
    });

    // Sort by risk level and likelihood
    filtered = filtered.sort((a, b) => {
      const riskOrder = { 'High': 3, 'Medium': 2, 'Low': 1, 'Unknown': 0 };
      if (riskOrder[a.inflammatory_risk] !== riskOrder[b.inflammatory_risk]) {
        return riskOrder[b.inflammatory_risk] - riskOrder[a.inflammatory_risk];
      }
      return b.likelihood_numeric - a.likelihood_numeric;
    });

    setFilteredReferrals(filtered);
    setCurrentPage(1);
  }, [referrals, filters]);

  // Get statistics
  const getStatistics = () => {
    const total = referrals.length;
    const awaiting = referrals.filter(r => r.status === 'Awaiting Triage').length;
    const urgent = referrals.filter(r => r.priority === 'Urgent').length;
    const twoWeek = referrals.filter(r => r.priority === 'Two Week Wait').length;
    
    return { total, awaiting, urgent, twoWeek };
  };

  const statistics = getStatistics();

  // Handle card clicks for filtering
  const handleCardClick = (cardType) => {
    let newFilters = { ...filters };
    
    switch (cardType) {
      case 'total':
        newFilters = { 
          search: '', 
          specialty: 'All specialties', 
          priority: '', 
          riskLevel: '', 
          status: '' 
        };
        break;
      case 'awaiting':
        newFilters.status = 'Awaiting Triage';
        break;
      case 'urgent':
        newFilters.priority = 'Urgent';
        break;
      case 'twoweek':
        newFilters.priority = 'Two Week Wait';
        break;
    }
    
    setFilters(newFilters);
  };

  // Handle manual file upload with enhanced error handling
  const handleFileUpload = async (files) => {
    if (!files || files.length === 0) {
      addNotification('Please select files to upload.', 'warning');
      return;
    }

    // Validate files
    const validationErrors = [];
    files.forEach(file => {
      const validation = validateFile(file);
      if (!validation.isValid) {
        validationErrors.push({
          file: file.name,
          message: validation.message,
          code: validation.code
        });
      }
    });

    if (validationErrors.length > 0) {
      const errorMessage = validationErrors.map(e => `${e.file}: ${e.message}`).join('\n');
      addNotification('File validation failed', 'error', 10000, {
        message: errorMessage,
        code: validationErrors[0].code,
        displayInfo: {
          title: 'Validation Error',
          description: errorMessage,
          errorCode: `Code: ${validationErrors[0].code}`,
          severity: 'error',
          actionable: ['Check file format and size', 'Verify file types are supported']
        }
      });
      return;
    }

    setIsUploading(true);
    setUploadProgress({});

    try {
      // Group files by patient ID
      const patientGroups = groupFilesByPatient(files);
      const groupCount = Object.keys(patientGroups).length;
      
      addNotification(`Processing ${groupCount} patient group(s) with ${files.length} file(s) via FastAPI...`, 'info');

      let processedCount = 0;
      const newReferrals = [];

      for (const [patientId, patientFiles] of Object.entries(patientGroups)) {
        try {
          // Update progress
          setUploadProgress(prev => ({
            ...prev,
            [patientId]: { status: 'submitting', message: 'Submitting to FastAPI...' }
          }));

          // Submit to FastAPI backend
          const { p_id } = await fastApiService.submitReferrals(patientId, patientFiles);
          
          // Update progress
          setUploadProgress(prev => ({
            ...prev,
            [patientId]: { status: 'polling', message: 'Analyzing via FastAPI...', processId: p_id }
          }));

          // Poll for results with progress callback
          const registry = await fastApiService.pollForResults(p_id, {
            onProgress: (progress) => {
              setUploadProgress(prev => ({
                ...prev,
                [patientId]: { 
                  status: 'polling', 
                  message: `FastAPI Analysis... (${progress.attempt}/${progress.maxAttempts})`,
                  processId: p_id,
                  taskStatus: progress.taskStatus
                }
              }));
            }
          });

          // Normalize backend response
          const normalizedReferral = normalizeBackendResponse(registry);
          newReferrals.push(normalizedReferral);

          // Update progress
          setUploadProgress(prev => ({
            ...prev,
            [patientId]: { status: 'completed', message: 'FastAPI analysis complete' }
          }));

          processedCount++;
          
        } catch (error) {
          console.error(`Failed to process patient ${patientId}:`, error);
          
          setUploadProgress(prev => ({
            ...prev,
            [patientId]: { 
              status: 'error', 
              message: error.getUserMessage ? error.getUserMessage() : error.message
            }
          }));

          // Show detailed error notification
          addNotification(
            `Failed to process patient ${patientId.substring(0, 8)}...`,
            'error',
            10000,
            error
          );

          // Create a placeholder referral for failed uploads
          const placeholderReferral = {
            id: `referral-${patientId}`,
            patient_id: patientId,
            patient_name: 'Processing Failed',
            nhs_number: '—',
            date_of_birth: '—',
            gender: '—',
            diagnosis: '—',
            inflammatory_risk: 'Unknown',
            inflammatory_likelihood: '—',
            status: 'Failed',
            specialty: 'Unknown',
            clinic_type: 'Unknown',
            priority: 'Routine',
            referral_date: new Date().toISOString().split('T')[0],
            wait_time: 0,
            ubrn: Date.now(),
            documents: patientFiles.map(file => ({
              filename: file.name,
              type: file.type || 'Unknown',
              size: file.size,
              path: ''
            })),
            likelihood_numeric: 0,
            _raw: { error: error.message, errorCode: error.code }
          };
          
          newReferrals.push(placeholderReferral);
        }
      }

      // Update referrals state
      setReferrals(prev => {
        // Remove any existing referrals for the same patient IDs
        const existingPatientIds = new Set(newReferrals.map(r => r.patient_id));
        const filtered = prev.filter(r => !existingPatientIds.has(r.patient_id));
        return [...newReferrals, ...filtered];
      });

      // Show completion notification
      if (processedCount === groupCount) {
        addNotification(`Successfully processed all ${groupCount} patient group(s) via FastAPI.`, 'success');
      } else {
        addNotification(
          `Processed ${processedCount}/${groupCount} patient groups. Some uploads failed.`, 
          'warning'
        );
      }

      // Reset upload state
      setSelectedFiles([]);
      setShowUploadDialog(false);

    } catch (error) {
      console.error('Upload failed:', error);
      addNotification('Upload failed', 'error', 0, error);
    } finally {
      setIsUploading(false);
      setUploadProgress({});
    }
  };



  // Cancel upload for a specific patient
  const cancelUpload = (patientId) => {
    const progress = uploadProgress[patientId];
    if (progress && progress.processId) {
      fastApiService.cancelPolling(progress.processId);
      setUploadProgress(prev => ({
        ...prev,
        [patientId]: { status: 'cancelled', message: 'Cancelled by user' }
      }));
    }
  };

  // Pagination
  const totalPages = Math.ceil(filteredReferrals.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentReferrals = filteredReferrals.slice(startIndex, startIndex + itemsPerPage);

  // Get risk color
  const getRiskColor = (risk) => {
    switch (risk) {
      case 'High': return '#ef4444';
      case 'Medium': return '#f59e0b';
      case 'Low': return '#10b981';
      default: return '#6b7280';
    }
  };

  if (isInitializing) {
    return (
      <div style={{ 
        minHeight: '100vh', 
        backgroundColor: '#f8fafc', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center' 
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>⟳</div>
          <div style={{ fontSize: '1.125rem', fontWeight: '500' }}>Initializing NHS Dashboard...</div>
          <div style={{ fontSize: '0.875rem', color: '#6b7280', marginTop: '0.5rem' }}>
            Connecting to FastAPI backend...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ 
      minHeight: '100vh', 
      backgroundColor: '#f8fafc', 
      fontFamily: 'system-ui, -apple-system, sans-serif' 
    }}>
      {/* Enhanced Notifications with Error Code Display */}
      {notifications.length > 0 && (
        <div style={{
          position: 'fixed',
          top: '1rem',
          right: '1rem',
          zIndex: 1001,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          maxWidth: '450px'
        }}>
          {notifications.map(notification => (
            <div
              key={notification.id}
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '6px',
                backgroundColor: notification.type === 'error' ? '#fef2f2' : 
                               notification.type === 'warning' ? '#fffbeb' :
                               notification.type === 'success' ? '#f0fdf4' : '#eff6ff',
                color: notification.type === 'error' ? '#dc2626' : 
                       notification.type === 'warning' ? '#d97706' :
                       notification.type === 'success' ? '#16a34a' : '#2563eb',
                border: `1px solid ${notification.type === 'error' ? '#fecaca' : 
                                    notification.type === 'warning' ? '#fed7aa' :
                                    notification.type === 'success' ? '#bbf7d0' : '#bfdbfe'}`,
                fontSize: '0.875rem',
                cursor: 'pointer',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ whiteSpace: 'pre-line', marginBottom: notification.technicalInfo ? '0.5rem' : 0 }}>
                    {notification.message}
                  </div>
                  
                  {notification.technicalInfo && (
                    <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>
                      <div style={{ fontWeight: '500', marginBottom: '0.25rem' }}>
                        {notification.technicalInfo.errorCode}
                      </div>
                      
                      {notification.expanded && (
                        <div style={{ 
                          marginTop: '0.5rem', 
                          padding: '0.5rem', 
                          backgroundColor: 'rgba(0,0,0,0.05)', 
                          borderRadius: '4px' 
                        }}>
                          {notification.technicalInfo.actions && (
                            <div>
                              <strong>Suggested actions:</strong>
                              <ul style={{ margin: '0.25rem 0 0 1rem', padding: 0 }}>
                                {notification.technicalInfo.actions.map((action, idx) => (
                                  <li key={idx}>{action}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                      
                      {notification.technicalInfo && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleNotificationDetails(notification.id);
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'inherit',
                            textDecoration: 'underline',
                            cursor: 'pointer',
                            fontSize: '0.75rem',
                            marginTop: '0.25rem'
                          }}
                        >
                          {notification.expanded ? 'Hide details' : 'Show details'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                
                <span 
                  style={{ marginLeft: '0.5rem', opacity: 0.7, cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeNotification(notification.id);
                  }}
                >
                  ✕
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      <div style={{ 
        backgroundColor: '#ffffff', 
        borderBottom: '1px solid #e5e7eb', 
        padding: '1rem 0',
        boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)'
      }}>
        <div style={{ 
          maxWidth: '1200px',
          margin: '0 auto',
          padding: '0 2rem',
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ 
              backgroundColor: '#3b82f6', 
              color: 'white', 
              padding: '0.5rem 0.75rem', 
              borderRadius: '6px', 
              fontWeight: 'bold',
              fontSize: '0.875rem'
            }}>
              NHS
            </div>
            <h1 style={{ 
              margin: 0, 
              fontSize: '1.375rem', 
              fontWeight: '600', 
              color: '#1f2937' 
            }}>
              RMD-Health Referral Triage Dashboard
            </h1>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <HealthBadge />
            
            <button
              onClick={() => setShowUploadDialog(true)}
              disabled={isUploading}
              style={{
                backgroundColor: isUploading ? '#9ca3af' : '#3b82f6',
                color: 'white',
                border: 'none',
                padding: '0.625rem 1.25rem',
                borderRadius: '6px',
                cursor: isUploading ? 'not-allowed' : 'pointer',
                fontSize: '0.875rem',
                fontWeight: '500',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
              }}
            >
              {isUploading ? '⟳' : '📤'} {isUploading ? 'Processing...' : 'Manual Upload'}
            </button>
            
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.875rem', fontWeight: '600', color: '#1f2937' }}>Dr. Smith</div>
              <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Consultant</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ 
        maxWidth: '1200px',
        margin: '0 auto',
        padding: '2rem'
      }}>
        {/* Statistics Cards */}
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(4, 1fr)', 
          gap: '1rem', 
          marginBottom: '1.5rem' 
        }}>
          <div 
            onClick={() => handleCardClick('total')}
            style={{ 
              background: 'linear-gradient(135deg, #3b82f6, #2563eb)', 
              color: 'white', 
              padding: '1rem', 
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
              transition: 'transform 0.2s ease-in-out'
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', opacity: 0.9, marginBottom: '0.25rem' }}>Total Referrals</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', lineHeight: '1' }}>{statistics.total}</div>
            </div>
            <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>👥</div>
          </div>

          <div 
            onClick={() => handleCardClick('awaiting')}
            style={{ 
              background: 'linear-gradient(135deg, #f59e0b, #d97706)', 
              color: 'white', 
              padding: '1rem', 
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
              transition: 'transform 0.2s ease-in-out'
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', opacity: 0.9, marginBottom: '0.25rem' }}>Awaiting Triage</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', lineHeight: '1' }}>{statistics.awaiting}</div>
            </div>
            <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>⏰</div>
          </div>

          <div 
            onClick={() => handleCardClick('urgent')}
            style={{ 
              background: 'linear-gradient(135deg, #ef4444, #dc2626)', 
              color: 'white', 
              padding: '1rem', 
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
              transition: 'transform 0.2s ease-in-out'
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', opacity: 0.9, marginBottom: '0.25rem' }}>Urgent Referrals</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', lineHeight: '1' }}>{statistics.urgent}</div>
            </div>
            <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>⚠️</div>
          </div>

          <div 
            onClick={() => handleCardClick('twoweek')}
            style={{ 
              background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)', 
              color: 'white', 
              padding: '1rem', 
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
              transition: 'transform 0.2s ease-in-out'
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', opacity: 0.9, marginBottom: '0.25rem' }}>Two Week Wait</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', lineHeight: '1' }}>{statistics.twoWeek}</div>
            </div>
            <div style={{ fontSize: '1.5rem', opacity: 0.8 }}>📅</div>
          </div>
        </div>

        {/* Filters */}
        <div style={{ 
          backgroundColor: '#f9fafb', 
          padding: '1.5rem', 
          borderRadius: '8px', 
          marginBottom: '2rem' 
        }}>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.5rem', 
            marginBottom: '1rem' 
          }}>
            <span style={{ fontSize: '1.25rem' }}>🔍</span>
            <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: '600' }}>Filters</h3>
          </div>
          
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
            gap: '1rem' 
          }}>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>Search</label>
              <input
                type="text"
                placeholder="Patient name, NHS number, UBRN, Patient ID..."
                value={filters.search}
                onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '0.875rem'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>Specialty</label>
              <select
                value={filters.specialty}
                onChange={(e) => setFilters(prev => ({ ...prev, specialty: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '0.875rem'
                }}
              >
                <option value="All specialties">All specialties</option>
                <option value="Rheumatology">Rheumatology</option>
                <option value="Orthopaedics">Orthopaedics</option>
                <option value="General Medicine">General Medicine</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>Priority</label>
              <select
                value={filters.priority}
                onChange={(e) => setFilters(prev => ({ ...prev, priority: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '0.875rem'
                }}
              >
                <option value="">All priorities</option>
                <option value="Two Week Wait">Two Week Wait</option>
                <option value="Urgent">Urgent</option>
                <option value="Routine">Routine</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>Risk Level</label>
              <select
                value={filters.riskLevel}
                onChange={(e) => setFilters(prev => ({ ...prev, riskLevel: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '0.875rem'
                }}
              >
                <option value="">All risk levels</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
                <option value="Unknown">Unknown</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>Status</label>
              <select
                value={filters.status}
                onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '0.875rem'
                }}
              >
                <option value="">All statuses</option>
                <option value="Awaiting Triage">Awaiting Triage</option>
                <option value="Triaged">Triaged</option>
                <option value="Booked">Booked</option>
                <option value="Seen">Seen</option>
                <option value="Processing">Processing</option>
                <option value="Failed">Failed</option>
              </select>
            </div>
          </div>
        </div>

        {/* Recent Referrals */}
        <div style={{ 
          backgroundColor: '#ffffff', 
          border: '1px solid #e5e7eb', 
          borderRadius: '8px', 
          overflow: 'hidden' 
        }}>
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            padding: '1rem', 
            borderBottom: '1px solid #e5e7eb' 
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '1.25rem' }}>📋</span>
              <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: '600' }}>
                Referrals ({filteredReferrals.length})
              </h3>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f9fafb' }}>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>RISK LEVEL</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>LIKELIHOOD</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>UBRN</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>NHS NUMBER</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>PATIENT NAME</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>WAIT TIME</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>CLINIC TYPE</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>PRIORITY</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>STATUS</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left', fontWeight: '600', fontSize: '0.875rem', color: '#6b7280' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {currentReferrals.length === 0 ? (
                  <tr>
                    <td colSpan="10" style={{ 
                      padding: '2rem', 
                      textAlign: 'center', 
                      color: '#6b7280',
                      fontSize: '0.875rem'
                    }}>
                      {referrals.length === 0 
                        ? 'No referrals uploaded yet. Use "Manual Upload" to get started.'
                        : 'No referrals match the current filters.'
                      }
                    </td>
                  </tr>
                ) : (
                  currentReferrals.map((referral) => (
                    <tr key={referral.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '0.75rem' }}>
                        <span style={{
                          padding: '0.25rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: '500',
                          backgroundColor: referral.inflammatory_risk === 'High' ? '#fef2f2' : 
                                         referral.inflammatory_risk === 'Medium' ? '#fef3c7' : 
                                         referral.inflammatory_risk === 'Low' ? '#f0fdf4' : '#f3f4f6',
                          color: getRiskColor(referral.inflammatory_risk)
                        }}>
                          {referral.inflammatory_risk}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem', fontSize: '0.875rem', fontWeight: '500' }}>
                        {referral.inflammatory_likelihood}
                      </td>
                      <td style={{ padding: '0.75rem', fontSize: '0.875rem', fontFamily: 'monospace' }}>
                        {referral.ubrn}
                      </td>
                      <td style={{ padding: '0.75rem', fontSize: '0.875rem', fontFamily: 'monospace' }}>
                        {referral.nhs_number}
                      </td>
                      <td style={{ padding: '0.75rem', fontSize: '0.875rem', fontWeight: '500' }}>
                        {referral.patient_name}
                      </td>
                      <td style={{ padding: '0.75rem', fontSize: '0.875rem' }}>
                        {referral.wait_time} days
                      </td>
                      <td style={{ padding: '0.75rem', fontSize: '0.875rem' }}>
                        {referral.clinic_type}
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <span style={{
                          padding: '0.25rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: '500',
                          backgroundColor: referral.priority === 'Two Week Wait' ? '#f3e8ff' : 
                                         referral.priority === 'Urgent' ? '#fef2f2' : '#f0fdf4',
                          color: referral.priority === 'Two Week Wait' ? '#7c3aed' : 
                                 referral.priority === 'Urgent' ? '#dc2626' : '#16a34a'
                        }}>
                          {referral.priority}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <span style={{
                          padding: '0.25rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: '500',
                          backgroundColor: referral.status === 'Awaiting Triage' ? '#fef2f2' : 
                                         referral.status === 'Triaged' ? '#eff6ff' : 
                                         referral.status === 'Booked' ? '#f0fdf4' : 
                                         referral.status === 'Processing' ? '#fef3c7' :
                                         referral.status === 'Failed' ? '#fef2f2' : '#f3f4f6',
                          color: referral.status === 'Awaiting Triage' ? '#dc2626' : 
                                 referral.status === 'Triaged' ? '#2563eb' : 
                                 referral.status === 'Booked' ? '#16a34a' : 
                                 referral.status === 'Processing' ? '#d97706' :
                                 referral.status === 'Failed' ? '#dc2626' : '#6b7280'
                        }}>
                          {referral.status}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <button
                          onClick={() => setSelectedPatient(referral)}
                          style={{
                            backgroundColor: '#3b82f6',
                            color: 'white',
                            border: 'none',
                            padding: '0.375rem 0.75rem',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            fontSize: '0.75rem'
                          }}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ 
              display: 'flex', 
              justifyContent: 'center', 
              alignItems: 'center', 
              gap: '0.5rem', 
              padding: '1rem' 
            }}>
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                style={{
                  padding: '0.5rem 1rem',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  backgroundColor: currentPage === 1 ? '#f9fafb' : '#ffffff',
                  cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                  fontSize: '0.875rem'
                }}
              >
                Previous
              </button>
              
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  style={{
                    padding: '0.5rem 0.75rem',
                    border: '1px solid #d1d5db',
                    borderRadius: '4px',
                    backgroundColor: currentPage === page ? '#3b82f6' : '#ffffff',
                    color: currentPage === page ? 'white' : '#374151',
                    cursor: 'pointer',
                    fontSize: '0.875rem'
                  }}
                >
                  {page}
                </button>
              ))}
              
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                style={{
                  padding: '0.5rem 1rem',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  backgroundColor: currentPage === totalPages ? '#f9fafb' : '#ffffff',
                  cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                  fontSize: '0.875rem'
                }}
              >
                Next
              </button>
            </div>
          )}
        </div>

        {/* Manual Upload Dialog using FileUpload component */}
        {showUploadDialog && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}>
            <div style={{
              backgroundColor: 'white',
              padding: '2rem',
              borderRadius: '12px',
              width: '90%',
              maxWidth: '600px',
              maxHeight: '85vh',
              overflow: 'auto',
              position: 'relative',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
            }}>
              {/* Close Button */}
              <button
                onClick={() => {
                  setShowUploadDialog(false);
                  setSelectedFiles([]);
                }}
                style={{
                  position: 'absolute',
                  top: '1.25rem',
                  right: '1.25rem',
                  background: 'none',
                  border: 'none',
                  fontSize: '1.75rem',
                  cursor: 'pointer',
                  color: '#000',
                  padding: '0',
                  lineHeight: 1,
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: '300'
                }}
              >
                ✕
              </button>
              
              <FileUpload
                onFilesSelected={setSelectedFiles}
                onSubmit={handleFileUpload}
                isSubmitting={isUploading}
              />

              {/* Upload Progress */}
              {Object.keys(uploadProgress).length > 0 && (
                <div style={{ marginTop: '1rem' }}>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1rem', fontWeight: '500' }}>
                    FastAPI Processing Progress
                  </h4>
                  {Object.entries(uploadProgress).map(([patientId, progress]) => (
                    <div key={patientId} style={{
                      padding: '0.5rem',
                      border: '1px solid #e5e7eb',
                      borderRadius: '4px',
                      marginBottom: '0.5rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <div>
                        <div style={{ fontSize: '0.875rem', fontWeight: '500' }}>
                          Patient: {patientId.substring(0, 8)}...
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                          {progress.message}
                          {progress.taskStatus && (
                            <span style={{ marginLeft: '0.5rem', fontFamily: 'monospace' }}>
                              (Status: {progress.taskStatus})
                            </span>
                          )}
                        </div>
                      </div>
                      {progress.status === 'polling' && (
                        <button
                          onClick={() => cancelUpload(patientId)}
                          style={{
                            backgroundColor: '#ef4444',
                            color: 'white',
                            border: 'none',
                            borderRadius: '4px',
                            padding: '0.25rem 0.5rem',
                            cursor: 'pointer',
                            fontSize: '0.75rem'
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Patient Details Modal */}
        {selectedPatient && (
          <ReferralDetailDrawer 
            referral={selectedPatient} 
            onClose={() => setSelectedPatient(null)} 
          />
        )}
      </div>
    </div>
  );
};

export default App;
