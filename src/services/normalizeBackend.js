// Backend Response Normalizer
// Maps backend patient registry to UI row format

/**
 * UI Row type definition for TypeScript-like documentation
 * @typedef {Object} UIRow
 * @property {string} id - Unique identifier for the row
 * @property {string} patient_id - Backend patient ID
 * @property {string} patient_name - Patient's full name
 * @property {string} nhs_number - NHS number
 * @property {string} date_of_birth - Date of birth
 * @property {string} gender - Patient gender
 * @property {string} diagnosis - Primary diagnosis
 * @property {'High'|'Medium'|'Low'|'Unknown'} inflammatory_risk - Risk level
 * @property {string} inflammatory_likelihood - Probability percentage
 * @property {string} status - Current processing status
 * @property {string} specialty - Medical specialty
 * @property {string} clinic_type - Type of clinic appointment
 * @property {string} priority - Priority level
 * @property {string} referral_date - Date of referral
 * @property {number} wait_time - Wait time in days
 * @property {string} ubrn - Unique booking reference number
 * @property {Array} documents - Array of document objects
 * @property {Object} _raw - Raw backend response for detail view
 */

/**
 * Normalize backend patient registry response to UI row format
 * @param {Object} registry - Backend patient registry object
 * @returns {UIRow} Normalized UI row object
 */
export function normalizeBackendResponse(registry) {
  if (!registry) {
    throw new Error('Registry object is required');
  }

  const { 
    patient_id, 
    profile = {}, 
    meta_data = {}, 
    analysis = {},
    referral_data = {} 
  } = registry;

  if (!patient_id) {
    throw new Error('Patient ID is required in registry');
  }

  // Extract model predictions with priority: fusion > letter > blood
  const fusion = analysis?.fusion_model;
  const letter = analysis?.letter_model;
  const blood = analysis?.blood_model;
  const agent = analysis?.agent_model;
  
  // Use fusion model as primary, fallback to letter, then blood
  const primary = fusion ?? letter ?? blood ?? null;
  const prob = primary?.probability ?? null;

  // Map probability to risk level
  const risk = prob == null ? 'Unknown' : 
               prob >= 0.7 ? 'High' : 
               prob >= 0.4 ? 'Medium' : 'Low';

  // Generate UBRN if not provided
  const generateUBRN = (patientId) => {
    const hash = patientId.split('').reduce((a, b) => {
      a = ((a << 5) - a) + b.charCodeAt(0);
      return a & a;
    }, 0);
    return Math.abs(hash) % 90000000000 + 10000000000;
  };

  // Calculate wait time from referral date
  const calculateWaitTime = (referralDate) => {
    if (!referralDate) return 0;
    const today = new Date();
    const refDate = new Date(referralDate);
    const diffTime = Math.abs(today - refDate);
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  // Map status from meta_data
  const mapStatus = (metaStatus, taskStatus) => {
    if (taskStatus) {
      switch (taskStatus) {
        case 9001: return 'Pending';
        case 9002: return 'Processing';
        case 9003: return 'Awaiting Triage';
        case 9004: return 'Failed';
        default: return metaStatus || 'Unknown';
      }
    }
    return metaStatus || 'Awaiting Triage';
  };

  // Extract documents from referral_data
  const extractDocuments = (referralData) => {
    const documents = [];
    
    if (referralData.letter) {
      documents.push({
        filename: referralData.letter.filename || 'referral_letter.pdf',
        type: 'PDF',
        size: referralData.letter.size || 0,
        path: referralData.letter.path || '',
        content: referralData.letter.content
      });
    }

    if (referralData.blood) {
      documents.push({
        filename: referralData.blood.filename || 'blood_results.pdf',
        type: 'PDF', 
        size: referralData.blood.size || 0,
        path: referralData.blood.path || '',
        content: referralData.blood.content
      });
    }

    // Add any additional files
    if (referralData.files && Array.isArray(referralData.files)) {
      referralData.files.forEach(file => {
        documents.push({
          filename: file.filename || file.name || 'document.pdf',
          type: file.type || 'PDF',
          size: file.size || 0,
          path: file.path || '',
          content: file.content
        });
      });
    }

    return documents;
  };

  // Determine priority based on risk and clinical indicators
  const determinePriority = (riskLevel, diagnosis, age) => {
    if (riskLevel === 'High') return 'Two Week Wait';
    if (riskLevel === 'Medium') return 'Urgent';
    
    // Age-based priority for certain conditions
    const patientAge = parseInt(age) || 0;
    if (patientAge > 65 && diagnosis && diagnosis.toLowerCase().includes('inflammatory')) {
      return 'Urgent';
    }
    
    return 'Routine';
  };

  const referralDate = meta_data?.created_at || new Date().toISOString().split('T')[0];
  const waitTime = calculateWaitTime(referralDate);
  const priority = determinePriority(risk, profile?.Diagnosis, profile?.Age);

  return {
    id: `referral-${patient_id}`,
    patient_id,
    patient_name: profile?.Name || profile?.name || '—',
    nhs_number: profile?.NHS_Number || profile?.nhs_number || '—',
    date_of_birth: profile?.DOB || profile?.date_of_birth || '—',
    gender: profile?.Gender || profile?.gender || '—',
    diagnosis: profile?.Diagnosis || profile?.diagnosis || '—',
    inflammatory_risk: risk,
    inflammatory_likelihood: prob == null ? '—' : `${Math.round(prob * 100)}%`,
    status: mapStatus(meta_data?.status, meta_data?.task_status),
    specialty: 'Rheumatology', // Default specialty
    clinic_type: 'New Patient', // Default clinic type
    priority: priority,
    referral_date: referralDate.split('T')[0], // Format as date only
    wait_time: waitTime,
    ubrn: generateUBRN(patient_id),
    documents: extractDocuments(referral_data),
    likelihood_numeric: prob ? Math.round(prob * 100) : 0,
    _raw: { 
      profile, 
      meta_data, 
      analysis, 
      referral_data,
      // Include model-specific data for detail view
      models: {
        letter: letter,
        blood: blood,
        fusion: fusion,
        agent: agent
      }
    }
  };
}

/**
 * Parse API error response into user-friendly format with enhanced error code display
 * @param {Response} response - Fetch response object
 * @param {Object} body - Parsed response body
 * @returns {Object} Error details with http, code, message, and display info
 */
export function parseApiError(response, body) {
  const http = response.status;
  const code = body?.error_code;
  let message = body?.message || body?.detail || 'Unexpected error occurred';
  let userMessage = message;
  let technicalDetails = null;

  // Map HTTP status codes to user-friendly messages
  switch (http) {
    case 400:
      userMessage = 'Invalid request. Please check your input and try again.';
      break;
    case 401:
      userMessage = 'Authentication required. Please log in and try again.';
      break;
    case 403:
      userMessage = 'Access denied. You do not have permission to perform this action.';
      break;
    case 404:
      userMessage = 'The requested resource was not found.';
      break;
    case 415:
      userMessage = 'Unsupported file type. Please check the file format and try again.';
      break;
    case 422:
      userMessage = 'Please check the required fields and file formats.';
      break;
    case 429:
      userMessage = 'Too many requests. Please wait a moment and try again.';
      break;
    case 500:
      userMessage = 'Internal server error. Please try again later.';
      break;
    case 503:
      userMessage = 'Service temporarily unavailable. Please try again later.';
      break;
    case 504:
      userMessage = 'Request timeout. Please try again.';
      break;
  }

  // Override with custom error code messages if available
  if (code) {
    if (code >= 1000 && code < 2000) {
      userMessage = 'Please check the required fields and file formats.';
      technicalDetails = getErrorCodeDetails(code);
    } else if (code >= 2000 && code < 3000) {
      userMessage = 'Authentication error. Please log in and try again.';
      technicalDetails = getErrorCodeDetails(code);
    } else if (code >= 3000 && code < 4000) {
      userMessage = 'Resource conflict. The requested operation cannot be completed.';
      technicalDetails = getErrorCodeDetails(code);
    } else if (code >= 4000 && code < 5000) {
      userMessage = 'Internal server error. Please contact support if this persists.';
      technicalDetails = getErrorCodeDetails(code);
    } else if (code >= 5000 && code < 6000) {
      userMessage = 'Service temporarily unavailable. Please try again later.';
      technicalDetails = getErrorCodeDetails(code);
    } else if (code >= 9000 && code < 10000) {
      // Task status codes
      switch (code) {
        case 9001:
          userMessage = 'Analysis is pending. Please wait...';
          break;
        case 9002:
          userMessage = 'Analysis is in progress. Please wait...';
          break;
        case 9003:
          userMessage = 'Analysis completed successfully.';
          break;
        case 9004:
          userMessage = 'Analysis failed. Please try uploading again.';
          break;
      }
      technicalDetails = getErrorCodeDetails(code);
    }
  }

  return { 
    http, 
    code, 
    message: userMessage,
    originalMessage: message,
    technicalDetails,
    isRetryable: http >= 500 || http === 429 || (code >= 5000 && code < 6000),
    // Enhanced display information for UI
    displayInfo: {
      title: getErrorTitle(http, code),
      description: userMessage,
      errorCode: code ? `Error Code: ${code}` : `HTTP ${http}`,
      severity: getErrorSeverity(http, code),
      actionable: getErrorActions(http, code)
    }
  };
}

/**
 * Get detailed information about specific error codes
 * @param {number} code - Error code
 * @returns {Object} Error code details
 */
function getErrorCodeDetails(code) {
  const errorCodeMap = {
    // Input/Validation errors (1000-1999)
    1001: { category: 'Validation', description: 'Missing required field' },
    1002: { category: 'Validation', description: 'Invalid field format' },
    1003: { category: 'Validation', description: 'Value out of range' },
    1004: { category: 'Validation', description: 'Malformed JSON' },
    1005: { category: 'Validation', description: 'Unsupported media type' },
    1010: { category: 'Validation', description: 'Semantic validation failed' },

    // Auth/Access errors (2000-2999)
    2001: { category: 'Authentication', description: 'Missing token' },
    2002: { category: 'Authentication', description: 'Expired token' },
    2003: { category: 'Authentication', description: 'Invalid credentials' },
    2004: { category: 'Authorization', description: 'Permission denied' },
    2005: { category: 'Authentication', description: 'Account locked or disabled' },

    // Resource issues (3000-3999)
    3001: { category: 'Resource', description: 'Resource not found' },
    3002: { category: 'Resource', description: 'Resource already exists' },
    3003: { category: 'Resource', description: 'Invalid resource state' },
    3004: { category: 'Resource', description: 'Resource already processed' },
    3005: { category: 'Resource', description: 'Illegal operation for state' },

    // Internal server errors (4000-4999)
    4001: { category: 'Server', description: 'Internal application error' },
    4002: { category: 'Server', description: 'Uncaught exception' },
    4003: { category: 'Server', description: 'Failed to serialize/deserialize' },
    4004: { category: 'Server', description: 'Unknown server error' },

    // Infrastructure/External (5000-5999)
    5001: { category: 'Infrastructure', description: 'Database unavailable' },
    5002: { category: 'Infrastructure', description: 'Redis/cache service down' },
    5003: { category: 'Infrastructure', description: 'External API timeout' },
    5004: { category: 'Infrastructure', description: 'Message queue not responding' },
    5005: { category: 'Infrastructure', description: 'Under maintenance' },

    // Task status codes (9000-9999)
    9001: { category: 'Task', description: 'Pending' },
    9002: { category: 'Task', description: 'Running' },
    9003: { category: 'Task', description: 'Complete' },
    9004: { category: 'Task', description: 'Failed' }
  };

  return errorCodeMap[code] || { category: 'Unknown', description: 'Unknown error code' };
}

/**
 * Get error title based on HTTP status and error code
 * @param {number} http - HTTP status code
 * @param {number} code - Error code
 * @returns {string} Error title
 */
function getErrorTitle(http, code) {
  if (code) {
    const details = getErrorCodeDetails(code);
    return `${details.category} Error`;
  }

  switch (http) {
    case 400: return 'Bad Request';
    case 401: return 'Authentication Required';
    case 403: return 'Access Denied';
    case 404: return 'Not Found';
    case 415: return 'Unsupported File Type';
    case 422: return 'Validation Error';
    case 429: return 'Rate Limited';
    case 500: return 'Server Error';
    case 503: return 'Service Unavailable';
    case 504: return 'Timeout';
    default: return 'Error';
  }
}

/**
 * Get error severity level
 * @param {number} http - HTTP status code
 * @param {number} code - Error code
 * @returns {string} Severity level
 */
function getErrorSeverity(http, code) {
  if (code >= 9000 && code < 10000) return 'info'; // Task status
  if (http >= 500) return 'error';
  if (http >= 400) return 'warning';
  return 'info';
}

/**
 * Get suggested actions for error
 * @param {number} http - HTTP status code
 * @param {number} code - Error code
 * @returns {string[]} Array of suggested actions
 */
function getErrorActions(http, code) {
  const actions = [];

  if (code >= 1000 && code < 2000) {
    actions.push('Check file format and size');
    actions.push('Verify all required fields');
  } else if (code >= 2000 && code < 3000) {
    actions.push('Log in again');
    actions.push('Check permissions');
  } else if (code >= 5000 && code < 6000) {
    actions.push('Try again later');
    actions.push('Contact support if persistent');
  } else if (http >= 500) {
    actions.push('Retry the operation');
    actions.push('Contact support if issue persists');
  } else if (http === 429) {
    actions.push('Wait a moment before retrying');
  } else if (http >= 400) {
    actions.push('Check your input');
    actions.push('Verify file format');
  }

  return actions;
}

/**
 * Validate file before upload
 * @param {File} file - File to validate
 * @returns {Object} Validation result with isValid and message
 */
export function validateFile(file) {
  const maxSize = 10 * 1024 * 1024; // 10MB
  const allowedTypes = [
    'application/pdf',
    'application/rtf',
    'text/rtf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];
  const allowedExtensions = ['.pdf', '.rtf', '.docx'];

  if (!file) {
    return { isValid: false, message: 'No file provided', code: 1001 };
  }

  if (file.size > maxSize) {
    return { 
      isValid: false, 
      message: `File size exceeds 10MB limit. Current size: ${(file.size / 1024 / 1024).toFixed(1)}MB`,
      code: 1003
    };
  }

  const extension = '.' + file.name.split('.').pop().toLowerCase();
  if (!allowedExtensions.includes(extension)) {
    return { 
      isValid: false, 
      message: `Unsupported file type. Allowed types: ${allowedExtensions.join(', ')}`,
      code: 1005
    };
  }

  if (file.type && !allowedTypes.includes(file.type)) {
    return { 
      isValid: false, 
      message: `Unsupported MIME type: ${file.type}`,
      code: 1005
    };
  }

  return { isValid: true, message: 'File is valid' };
}

/**
 * Group files by patient ID (extracted from filename)
 * @param {File[]} files - Array of files to group
 * @returns {Object} Object with patient IDs as keys and file arrays as values
 */
export function groupFilesByPatient(files) {
  const groups = {};
  
  files.forEach(file => {
    // Extract patient ID from filename
    // Handle patterns like: "patient-id_1.pdf" or "patient-id.pdf"
    let patientId;
    const filename = file.name;
    
    if (filename.includes('_')) {
      patientId = filename.split('_')[0];
    } else {
      patientId = filename.split('.')[0];
    }
    
    // Generate a unique patient ID if extraction fails
    if (!patientId || patientId.length < 8) {
      patientId = `patient-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }
    
    if (!groups[patientId]) {
      groups[patientId] = [];
    }
    
    groups[patientId].push(file);
  });
  
  return groups;
}

/**
 * Format error for display in UI notifications
 * @param {Error} error - Error object
 * @returns {Object} Formatted error for UI display
 */
export function formatErrorForDisplay(error) {
  if (error.displayInfo) {
    return {
      title: error.displayInfo.title,
      message: error.displayInfo.description,
      errorCode: error.displayInfo.errorCode,
      severity: error.displayInfo.severity,
      actions: error.displayInfo.actionable,
      technicalDetails: error.technicalDetails
    };
  }

  // Fallback for non-API errors
  return {
    title: 'Error',
    message: error.message || 'An unexpected error occurred',
    errorCode: error.code ? `Code: ${error.code}` : null,
    severity: 'error',
    actions: ['Try again', 'Contact support if issue persists'],
    technicalDetails: null
  };
}

export default {
  normalizeBackendResponse,
  parseApiError,
  validateFile,
  groupFilesByPatient,
  formatErrorForDisplay
};
