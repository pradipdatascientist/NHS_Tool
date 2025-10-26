import React, { useState, useCallback } from 'react';

const FileUpload = ({ onFilesSelected, onSubmit, isSubmitting = false }) => {
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [error, setError] = useState('');

  const supportedTypes = ['.pdf', '.docx', '.rtf', '.csv'];
  const maxFileSize = 10 * 1024 * 1024; // 10MB

  const validateFile = (file) => {
    const extension = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!supportedTypes.includes(extension)) {
      return `File type ${extension} is not supported. Supported types: ${supportedTypes.join(', ')}`;
    }
    
    if (file.size > maxFileSize) {
      return `File size exceeds 10MB limit`;
    }
    
    return null;
  };

  const handleFiles = useCallback((files) => {
    const fileArray = Array.from(files);
    const validFiles = [];
    const errors = [];

    fileArray.forEach(file => {
      const error = validateFile(file);
      if (error) {
        errors.push(`${file.name}: ${error}`);
      } else {
        validFiles.push(file);
      }
    });

    if (errors.length > 0) {
      setError(errors.join('\n'));
      return;
    }

    setError('');
    const newFiles = [...selectedFiles, ...validFiles];
    setSelectedFiles(newFiles);
    
    if (onFilesSelected) {
      onFilesSelected(newFiles);
    }
  }, [selectedFiles, onFilesSelected]);

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFiles(e.target.files);
    }
  };

  const removeFile = (index) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(newFiles);
    
    if (onFilesSelected) {
      onFilesSelected(newFiles);
    }
  };

  const handleSubmit = () => {
    if (selectedFiles.length === 0) {
      setError('Please select at least one file to upload');
      return;
    }

    if (onSubmit) {
      onSubmit(selectedFiles);
    }
  };

  const handleCancel = () => {
    setSelectedFiles([]);
    setError('');
    if (onFilesSelected) {
      onFilesSelected([]);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div style={{ width: '100%' }}>
      {/* Title */}
      <h3 style={{ 
        margin: '0 0 1.5rem 0', 
        fontSize: '1.5rem', 
        fontWeight: '400',
        color: '#000'
      }}>
        Upload New Referral Letters
      </h3>

      {/* Error Alert */}
      {error && (
        <div style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '6px',
          padding: '0.75rem',
          marginBottom: '1rem',
          color: '#dc2626',
          fontSize: '0.875rem'
        }}>
          {error}
        </div>
      )}

      {/* File Selection Label */}
      <label style={{
        display: 'block',
        fontSize: '1rem',
        fontWeight: '600',
        marginBottom: '0.5rem',
        color: '#000'
      }}>
        Select Files (PDF, DOCX, RTF, CSV)
      </label>

      {/* File Input Area */}
      <div style={{ position: 'relative', marginBottom: '1.5rem' }}>
        <input
          type="file"
          multiple
          accept={supportedTypes.join(',')}
          onChange={handleFileInput}
          disabled={isSubmitting}
          style={{
            width: '100%',
            padding: '1rem',
            border: '2px dashed #d1d5db',
            borderRadius: '6px',
            fontSize: '1rem',
            cursor: isSubmitting ? 'not-allowed' : 'pointer',
            backgroundColor: '#fff',
            color: '#6b7280'
          }}
        />
      </div>

      {/* Selected Files Section */}
      {selectedFiles.length > 0 && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h4 style={{
            margin: '0 0 0.75rem 0',
            fontSize: '1rem',
            fontWeight: '600',
            color: '#000'
          }}>
            Selected Files ({selectedFiles.length})
          </h4>
          
          <div style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '0.5rem',
            maxHeight: '300px',
            overflowY: 'auto'
          }}>
            {selectedFiles.map((file, index) => (
              <div
                key={index}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.75rem 1rem',
                  backgroundColor: '#f9fafb',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 0 }}>
                  {/* File Icon */}
                  <div style={{
                    width: '32px',
                    height: '40px',
                    backgroundColor: '#e5e7eb',
                    borderRadius: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14 2 14 8 20 8"></polyline>
                      <line x1="16" y1="13" x2="8" y2="13"></line>
                      <line x1="16" y1="17" x2="8" y2="17"></line>
                      <polyline points="10 9 9 9 8 9"></polyline>
                    </svg>
                  </div>
                  
                  {/* File Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ 
                      margin: 0, 
                      fontSize: '0.875rem', 
                      fontWeight: '500',
                      color: '#000',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}>
                      {file.name}
                    </p>
                    <p style={{ 
                      margin: '0.125rem 0 0 0', 
                      fontSize: '0.75rem',
                      color: '#6b7280'
                    }}>
                      {formatFileSize(file.size)}
                    </p>
                  </div>
                </div>
                
                {/* Remove Button */}
                <button
                  onClick={() => removeFile(index)}
                  disabled={isSubmitting}
                  style={{
                    backgroundColor: '#dc2626',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '0.375rem 0.75rem',
                    fontSize: '0.875rem',
                    fontWeight: '500',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    flexShrink: 0,
                    marginLeft: '1rem',
                    opacity: isSubmitting ? 0.5 : 1
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Helper Text */}
      <p style={{
        margin: '0 0 1.5rem 0',
        fontSize: '0.875rem',
        color: '#6b7280',
        lineHeight: '1.5'
      }}>
        Select one or more referral letters to upload for AI analysis.
      </p>

      {/* Action Buttons */}
      <div style={{ 
        display: 'flex', 
        gap: '0.75rem',
        justifyContent: 'flex-end'
      }}>
        <button
          onClick={handleCancel}
          disabled={isSubmitting}
          style={{
            backgroundColor: '#6b7280',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            padding: '0.625rem 1.5rem',
            fontSize: '1rem',
            fontWeight: '500',
            cursor: isSubmitting ? 'not-allowed' : 'pointer',
            opacity: isSubmitting ? 0.5 : 1,
            minWidth: '120px'
          }}
        >
          Cancel
        </button>
        
        <button
          onClick={handleSubmit}
          disabled={selectedFiles.length === 0 || isSubmitting}
          style={{
            backgroundColor: selectedFiles.length === 0 || isSubmitting ? '#93c5fd' : '#3b82f6',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            padding: '0.625rem 1.5rem',
            fontSize: '1rem',
            fontWeight: '500',
            cursor: selectedFiles.length === 0 || isSubmitting ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            minWidth: '180px',
            justifyContent: 'center'
          }}
        >
          <span style={{ fontSize: '1.25rem' }}>🚀</span>
          {isSubmitting ? 'Submitting...' : 'Submit for Analysis'}
        </button>
      </div>
    </div>
  );
};

export default FileUpload;

