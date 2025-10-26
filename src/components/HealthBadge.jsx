import React, { useState, useEffect } from 'react';
import apiService from '../services/apiService';

const HealthBadge = () => {
  const [healthStatus, setHealthStatus] = useState({
    status: 'checking',
    timestamp: null,
    error: null
  });
  const [isRetrying, setIsRetrying] = useState(false);

  const checkHealth = async () => {
    try {
      const result = await apiService.checkHealth();
      setHealthStatus(result);
    } catch (error) {
      setHealthStatus({
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error.message
      });
    }
  };

  const handleRetry = async () => {
    setIsRetrying(true);
    await checkHealth();
    setIsRetrying(false);
  };

  useEffect(() => {
    // Initial health check
    checkHealth();

    // Set up periodic health checks every 30 seconds
    const interval = setInterval(checkHealth, 30000);

    return () => clearInterval(interval);
  }, []);

  const getStatusColor = () => {
    switch (healthStatus.status) {
      case 'healthy':
        return '#10b981'; // green
      case 'unhealthy':
        return '#ef4444'; // red
      case 'checking':
      default:
        return '#f59e0b'; // yellow
    }
  };

  const getStatusText = () => {
    switch (healthStatus.status) {
      case 'healthy':
        return 'Connected';
      case 'unhealthy':
        return 'Disconnected';
      case 'checking':
      default:
        return 'Checking...';
    }
  };

  const getStatusIcon = () => {
    switch (healthStatus.status) {
      case 'healthy':
        return '✓';
      case 'unhealthy':
        return '✗';
      case 'checking':
      default:
        return '⟳';
    }
  };

  const apiBaseUrl = apiService.getConfig().baseURL;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.375rem',
          padding: '0.25rem 0.5rem',
          borderRadius: '4px',
          backgroundColor: getStatusColor(),
          color: 'white',
          fontSize: '0.75rem',
          fontWeight: '500',
          cursor: healthStatus.status === 'unhealthy' ? 'pointer' : 'default'
        }}
        onClick={healthStatus.status === 'unhealthy' ? handleRetry : undefined}
        title={
          healthStatus.status === 'unhealthy' 
            ? `Click to retry. Error: ${healthStatus.error}` 
            : `Backend status: ${getStatusText()}`
        }
      >
        <span style={{ 
          display: 'inline-block',
          animation: healthStatus.status === 'checking' || isRetrying ? 'spin 1s linear infinite' : 'none'
        }}>
          {getStatusIcon()}
        </span>
        <span>{getStatusText()}</span>
      </div>

      {/* API Base URL Display */}
      <div
        style={{
          fontSize: '0.75rem',
          color: '#6b7280',
          padding: '0.25rem 0.5rem',
          backgroundColor: '#f3f4f6',
          borderRadius: '4px',
          fontFamily: 'monospace',
          userSelect: 'all'
        }}
        title="API Base URL (click to select)"
      >
        API: {apiBaseUrl}
      </div>

      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default HealthBadge;
