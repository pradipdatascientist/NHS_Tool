// FastAPI Service for NHS Dashboard - Backend Communication
import { parseApiError } from './normalizeBackend';
import { normalizeBackendResponse } from './normalizeBackend';

class FastApiService {
  constructor() {
    // Configuration from environment variables (Vite uses import.meta.env)
    this.baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
    this.pollIntervalMs = parseInt(import.meta.env.VITE_POLL_INTERVAL_MS) || 1500;
    this.maxPollMinutes = parseInt(import.meta.env.VITE_MAX_POLL_MINUTES) || 5;
    this.maxPollAttempts = Math.floor((this.maxPollMinutes * 60 * 1000) / this.pollIntervalMs);
    
    // Active polling operations for cancellation
    this.activePolls = new Map();
    
    // FastAPI specific headers
    this.defaultHeaders = {
      'Accept': 'application/json',
    };
  }

  /**
   * Submit referral files for ML analysis using FastAPI multipart/form-data
   * @param {string} patientId - Unique patient identifier
   * @param {File[]} files - Array of referral letter files
   * @returns {Promise<{p_id: string}>} - Process ID for tracking
   */
  async submitReferrals(patientId, files) {
    try {
      const formData = new FormData();
      formData.append('p_id', patientId);
      
      // FastAPI expects files to be appended with the same field name
      files.forEach((file) => {
        formData.append('files', file, file.name);
      });

      const response = await fetch(`${this.baseURL}/predict`, {
        method: 'POST',
        body: formData,
        headers: {
          // Don't set Content-Type - let browser set it with boundary for multipart
          'Accept': 'application/json',
        },
      });

      const responseBody = await this.parseResponse(response);

      if (!response.ok) {
        const error = parseApiError(response, responseBody);
        throw new FastApiError(error.message, response.status, error.code, error.isRetryable, responseBody);
      }

      // FastAPI validation - ensure response has required fields
      if (!responseBody.p_id) {
        throw new FastApiError('Invalid FastAPI response: missing process ID', 422, 1001, false, responseBody);
      }

      return responseBody;
    } catch (error) {
      console.error('Error submitting referrals to FastAPI:', error);
      if (error instanceof FastApiError) {
        throw error;
      }
      throw new FastApiError('Failed to submit referrals to FastAPI backend', 500, 4001, true);
    }
  }

  /**
   * Retrieve analysis results for a specific process ID using FastAPI
   * @param {string} processId - Process ID returned from submitReferrals
   * @returns {Promise<Object>} - Analysis results with status
   */
  async getAnalysisResults(processId) {
    try {
      const response = await fetch(`${this.baseURL}/retrieve/${processId}`, {
        method: 'GET',
        headers: this.defaultHeaders,
      });

      const responseBody = await this.parseResponse(response);

      // FastAPI returns 202 for processing, 200 for completed
      if (response.status === 202) {
        return { 
          status: 'processing', 
          taskStatus: responseBody.task_status || 9002,
          message: responseBody.message || responseBody.detail || 'Analysis in progress...',
          progress: responseBody.progress || null
        };
      }

      if (!response.ok) {
        const error = parseApiError(response, responseBody);
        throw new FastApiError(error.message, response.status, error.code, error.isRetryable, responseBody);
      }

      // FastAPI successful response validation
      if (!responseBody.patient_id) {
        throw new FastApiError('Invalid FastAPI response: missing patient data', 422, 1002, false, responseBody);
      }

      return { 
        status: 'completed', 
        data: responseBody,
        taskStatus: 9003
      };
    } catch (error) {
      console.error('Error retrieving analysis results from FastAPI:', error);
      if (error instanceof FastApiError) {
        throw error;
      }
      throw new FastApiError('Failed to retrieve analysis results from FastAPI', 500, 4002, true);
    }
  }

  /**
   * Check FastAPI backend health status
   * @returns {Promise<Object>} - Health status
   */
  async checkHealth() {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

      const response = await fetch(`${this.baseURL}/health`, {
        method: 'GET',
        headers: this.defaultHeaders,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const responseBody = await this.parseResponse(response);

      if (!response.ok) {
        throw new FastApiError(`FastAPI health check failed: ${response.status}`, response.status, 5001, true, responseBody);
      }

      return {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        backend: 'FastAPI',
        ...responseBody
      };
    } catch (error) {
      console.error('FastAPI health check failed:', error);
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        backend: 'FastAPI',
        error: error.message,
        errorCode: error.code || null
      };
    }
  }

  /**
   * Get FastAPI OpenAPI documentation URL
   * @returns {string} - OpenAPI docs URL
   */
  getDocsUrl() {
    return `${this.baseURL}/docs`;
  }

  /**
   * Get FastAPI ReDoc documentation URL
   * @returns {string} - ReDoc URL
   */
  getRedocUrl() {
    return `${this.baseURL}/redoc`;
  }

  /**
   * Poll for analysis results with exponential backoff and cancellation support
   * Enhanced for FastAPI with better progress tracking
   * @param {string} processId - Process ID to poll for
   * @param {Object} options - Polling options
   * @returns {Promise<Object>} - Final analysis results
   */
  async pollForResults(processId, options = {}) {
    const {
      maxAttempts = this.maxPollAttempts,
      initialInterval = this.pollIntervalMs,
      maxInterval = 30000, // 30 seconds max
      backoffMultiplier = 1.5,
      onProgress = null
    } = options;

    let attempts = 0;
    let currentInterval = initialInterval;
    
    // Create cancellation token
    const cancellationToken = {
      cancelled: false,
      cancel: () => { cancellationToken.cancelled = true; }
    };
    
    // Store for external cancellation
    this.activePolls.set(processId, cancellationToken);

    try {
      while (attempts < maxAttempts && !cancellationToken.cancelled) {
        try {
          const result = await this.getAnalysisResults(processId);
          
          if (result.status === 'completed') {
            this.activePolls.delete(processId);
            return result.data;
          }
          
          // Notify progress if callback provided (FastAPI enhanced progress)
          if (onProgress) {
            onProgress({
              attempt: attempts + 1,
              maxAttempts,
              status: result.status,
              taskStatus: result.taskStatus,
              message: result.message,
              progress: result.progress,
              backend: 'FastAPI'
            });
          }
          
          // Wait before next attempt with exponential backoff
          if (!cancellationToken.cancelled) {
            await this.sleep(currentInterval);
            currentInterval = Math.min(currentInterval * backoffMultiplier, maxInterval);
          }
          
          attempts++;
        } catch (error) {
          attempts++;
          
          // Enhanced FastAPI error handling
          if (error.isRetryable && attempts < maxAttempts && !cancellationToken.cancelled) {
            console.warn(`FastAPI polling attempt ${attempts} failed (retryable):`, error.message, `Code: ${error.code}`);
            await this.sleep(currentInterval);
            currentInterval = Math.min(currentInterval * backoffMultiplier, maxInterval);
            continue;
          }
          
          // Non-retryable error or max attempts reached
          this.activePolls.delete(processId);
          throw error;
        }
      }
      
      this.activePolls.delete(processId);
      
      if (cancellationToken.cancelled) {
        throw new FastApiError('FastAPI polling cancelled by user', 0, null, false);
      }
      
      throw new FastApiError('FastAPI polling timeout: Analysis results not available within time limit', 408, 5003, true);
    } catch (error) {
      this.activePolls.delete(processId);
      throw error;
    }
  }

  /**
   * Cancel active polling for a process ID
   * @param {string} processId - Process ID to cancel polling for
   */
  cancelPolling(processId) {
    const cancellationToken = this.activePolls.get(processId);
    if (cancellationToken) {
      cancellationToken.cancel();
      this.activePolls.delete(processId);
    }
  }

  /**
   * Cancel all active polling operations
   */
  cancelAllPolling() {
    for (const [processId, cancellationToken] of this.activePolls) {
      cancellationToken.cancel();
    }
    this.activePolls.clear();
  }

  /**
   * Parse FastAPI response body safely
   * @private
   */
  async parseResponse(response) {
    const contentType = response.headers.get('content-type');
    
    if (contentType && contentType.includes('application/json')) {
      try {
        return await response.json();
      } catch (error) {
        console.warn('Failed to parse FastAPI JSON response:', error);
        return { detail: 'Invalid JSON response from FastAPI' };
      }
    }
    
    // For non-JSON responses, try to parse as text then JSON
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      return { detail: text || 'Empty response from FastAPI' };
    }
  }

  /**
   * Sleep utility for polling delays
   * @private
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get current FastAPI configuration
   */
  getConfig() {
    return {
      baseURL: this.baseURL,
      pollIntervalMs: this.pollIntervalMs,
      maxPollMinutes: this.maxPollMinutes,
      maxPollAttempts: this.maxPollAttempts,
      backend: 'FastAPI',
      docsUrl: this.getDocsUrl(),
      redocUrl: this.getRedocUrl()
    };
  }

  /**
   * Test connection to FastAPI backend
   * @returns {Promise<boolean>} - True if connection successful
   */
  async testConnection() {
    try {
      const health = await this.checkHealth();
      return health.status === 'healthy';
    } catch (error) {
      return false;
    }
  }

  /**
   * Fetch referrals list from /tasks/referrals
   * @returns {Promise<Array>} - Array of normalized referral objects
   */
  async getReferrals() {
    try {
      const url = `${this.baseURL}/tasks/referrals`;
      const res = await fetch(url, {
        method: 'GET',
        headers: this.defaultHeaders,
      });

      const body = await this.parseResponse(res);

      if (!res.ok) {
        const error = parseApiError(res, body);
        throw new FastApiError(error.message, res.status, error.code, error.isRetryable, body);
      }

      // Accept array or wrapper object
      const items = Array.isArray(body) ? body : (body?.items || []);
      
      if (!Array.isArray(items)) {
        throw new FastApiError('Unexpected response shape from /tasks/referrals', res.status || 500, 1003, false, body);
      }

      // Normalize each item to the UI row format
      const normalized = items.map((registry) => normalizeBackendResponse(registry));
      
      return normalized;
    } catch (err) {
      console.error('Error fetching referrals from /tasks/referrals:', err);
      // Surface rich error info to the UI (notifications)
      if (!(err instanceof FastApiError)) {
        throw new FastApiError(err.message || 'Failed to fetch referrals', 500, 4003, true);
      }
      throw err;
    }
  }

  /**
   * Get FastAPI server info (if available)
   * @returns {Promise<Object>} - Server information
   */
  async getServerInfo() {
    try {
      const response = await fetch(`${this.baseURL}/`, {
        method: 'GET',
        headers: this.defaultHeaders,
      });

      if (response.ok) {
        const data = await this.parseResponse(response);
        return {
          available: true,
          backend: 'FastAPI',
          ...data
        };
      }
      
      return {
        available: false,
        backend: 'FastAPI',
        status: response.status
      };
    } catch (error) {
      return {
        available: false,
        backend: 'FastAPI',
        error: error.message
      };
    }
  }
}

/**
 * Custom FastAPI Error class with enhanced error information
 */
class FastApiError extends Error {
  constructor(message, status = 500, code = null, isRetryable = false, responseBody = null) {
    super(message);
    this.name = 'FastApiError';
    this.status = status;
    this.code = code;
    this.isRetryable = isRetryable;
    this.responseBody = responseBody;
    this.backend = 'FastAPI';
    
    // Extract additional FastAPI error details
    if (responseBody) {
      this.detail = responseBody.detail;
      this.validationErrors = responseBody.validation_errors;
      this.requestId = responseBody.request_id;
    }
  }

  /**
   * Get user-friendly error message with code
   */
  getUserMessage() {
    let message = this.message;
    if (this.code) {
      message += ` (Error Code: ${this.code})`;
    }
    return message;
  }

  /**
   * Get technical details for debugging
   */
  getTechnicalDetails() {
    return {
      message: this.message,
      status: this.status,
      code: this.code,
      backend: this.backend,
      isRetryable: this.isRetryable,
      detail: this.detail,
      validationErrors: this.validationErrors,
      requestId: this.requestId,
      responseBody: this.responseBody
    };
  }
}

// Export singleton instance
const fastApiService = new FastApiService();
export default fastApiService;
export { FastApiError };
