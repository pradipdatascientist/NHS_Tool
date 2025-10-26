import React from 'react';

const ReferralDetailDrawer = ({ referral, onClose }) => {
  if (!referral) return null;

  const { _raw } = referral;
  const { profile, meta_data, analysis, referral_data, models } = _raw || {};

  const formatTimestamp = (timestamp) => {
    if (!timestamp) return '—';
    try {
      return new Date(timestamp).toLocaleString();
    } catch {
      return timestamp;
    }
  };

  const getRiskColor = (risk) => {
    switch (risk) {
      case 'High': return '#ef4444';
      case 'Medium': return '#f59e0b';
      case 'Low': return '#10b981';
      default: return '#6b7280';
    }
  };

  const ModelCard = ({ title, model, icon }) => {
    if (!model) return null;

    return (
      <div style={{
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        padding: '1rem',
        backgroundColor: '#ffffff'
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '0.5rem', 
          marginBottom: '0.75rem' 
        }}>
          <span style={{ fontSize: '1.25rem' }}>{icon}</span>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '600' }}>{title}</h4>
        </div>
        
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          {model.prediction && (
            <div>
              <span style={{ fontSize: '0.875rem', color: '#6b7280' }}>Prediction: </span>
              <span style={{ fontWeight: '500' }}>{model.prediction}</span>
            </div>
          )}
          
          {model.probability !== undefined && (
            <div>
              <span style={{ fontSize: '0.875rem', color: '#6b7280' }}>Probability: </span>
              <span style={{ fontWeight: '500' }}>{Math.round(model.probability * 100)}%</span>
            </div>
          )}
          
          {model.uncertainty && (
            <div>
              <span style={{ fontSize: '0.875rem', color: '#6b7280' }}>Uncertainty: </span>
              <span style={{ fontWeight: '500' }}>{model.uncertainty}</span>
            </div>
          )}

          {model.explainability && (
            <details style={{ marginTop: '0.5rem' }}>
              <summary style={{ 
                cursor: 'pointer', 
                fontSize: '0.875rem', 
                color: '#3b82f6',
                fontWeight: '500'
              }}>
                View Explainability
              </summary>
              <div style={{ 
                marginTop: '0.5rem', 
                padding: '0.5rem', 
                backgroundColor: '#f9fafb', 
                borderRadius: '4px',
                fontSize: '0.875rem'
              }}>
                <pre style={{ 
                  whiteSpace: 'pre-wrap', 
                  margin: 0, 
                  fontFamily: 'inherit' 
                }}>
                  {JSON.stringify(model.explainability, null, 2)}
                </pre>
              </div>
            </details>
          )}
        </div>
      </div>
    );
  };

  const AgentModelCard = ({ model }) => {
    if (!model) return null;

    return (
      <div style={{
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        padding: '1rem',
        backgroundColor: '#ffffff'
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '0.5rem', 
          marginBottom: '0.75rem' 
        }}>
          <span style={{ fontSize: '1.25rem' }}>🤖</span>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '600' }}>Agent Model</h4>
        </div>
        
        {model.prediction && (
          <div style={{ marginBottom: '1rem' }}>
            <span style={{ fontSize: '0.875rem', color: '#6b7280' }}>Prediction: </span>
            <span style={{ fontWeight: '500' }}>{model.prediction}</span>
          </div>
        )}

        {model.final_report && (
          <div style={{ marginBottom: '1rem' }}>
            <h5 style={{ margin: '0 0 0.5rem 0', fontSize: '0.875rem', fontWeight: '600' }}>
              Final Report
            </h5>
            
            {model.final_report.opinion && (
              <div style={{ marginBottom: '0.75rem' }}>
                <div style={{ fontSize: '0.75rem', color: '#6b7280', marginBottom: '0.25rem' }}>
                  Opinion:
                </div>
                <div style={{ 
                  padding: '0.5rem', 
                  backgroundColor: '#f9fafb', 
                  borderRadius: '4px',
                  fontSize: '0.875rem'
                }}>
                  {model.final_report.opinion}
                </div>
              </div>
            )}

            {model.final_report.evidences && model.final_report.evidences.length > 0 && (
              <div>
                <div style={{ fontSize: '0.75rem', color: '#6b7280', marginBottom: '0.25rem' }}>
                  Evidence ({model.final_report.evidences.length}):
                </div>
                <ul style={{ 
                  margin: '0', 
                  paddingLeft: '1.25rem', 
                  fontSize: '0.875rem' 
                }}>
                  {model.final_report.evidences.map((evidence, index) => (
                    <li key={index} style={{ marginBottom: '0.25rem' }}>
                      {evidence}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {model.consultations && (
          <details>
            <summary style={{ 
              cursor: 'pointer', 
              fontSize: '0.875rem', 
              color: '#3b82f6',
              fontWeight: '500'
            }}>
              View Consultations ({Object.keys(model.consultations).length})
            </summary>
            <div style={{ marginTop: '0.75rem' }}>
              {Object.entries(model.consultations).map(([round, agents]) => (
                <div key={round} style={{ 
                  marginBottom: '1rem', 
                  border: '1px solid #e5e7eb', 
                  borderRadius: '6px', 
                  padding: '0.75rem' 
                }}>
                  <h6 style={{ 
                    margin: '0 0 0.5rem 0', 
                    fontSize: '0.8125rem', 
                    fontWeight: '600',
                    color: '#374151'
                  }}>
                    Round {parseInt(round) + 1}
                  </h6>
                  
                  {Object.entries(agents).map(([agentName, agentData]) => (
                    <div key={agentName} style={{ marginBottom: '0.75rem' }}>
                      <div style={{ 
                        fontSize: '0.75rem', 
                        fontWeight: '500', 
                        color: '#6b7280',
                        marginBottom: '0.25rem'
                      }}>
                        {agentName}
                      </div>
                      
                      {agentData.review && (
                        <div style={{ 
                          fontSize: '0.8125rem', 
                          padding: '0.5rem', 
                          backgroundColor: '#f9fafb', 
                          borderRadius: '4px' 
                        }}>
                          {agentData.review.opinion && (
                            <div><strong>Opinion:</strong> {agentData.review.opinion}</div>
                          )}
                          {agentData.review.analysis && (
                            <div><strong>Analysis:</strong> {agentData.review.analysis}</div>
                          )}
                          {agentData.review.answer && (
                            <div><strong>Answer:</strong> {agentData.review.answer}</div>
                          )}
                          {agentData.review.confidence && (
                            <div><strong>Confidence:</strong> {agentData.review.confidence}</div>
                          )}
                          {agentData.review.reason && (
                            <div><strong>Reason:</strong> {agentData.review.reason}</div>
                          )}
                          {agentData.recorded_at && (
                            <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.25rem' }}>
                              {formatTimestamp(agentData.recorded_at)}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    );
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000
    }}>
      <div style={{
        backgroundColor: 'white',
        borderRadius: '8px',
        width: '90%',
        maxWidth: '1000px',
        maxHeight: '90vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Header */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          padding: '1.5rem',
          borderBottom: '1px solid #e5e7eb'
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: '600' }}>
              {referral.patient_name}
            </h3>
            <div style={{ fontSize: '0.875rem', color: '#6b7280', marginTop: '0.25rem' }}>
              Patient ID: {referral.patient_id}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              backgroundColor: '#ef4444',
              color: 'white',
              border: 'none',
              padding: '0.5rem 1rem',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.875rem'
            }}
          >
            ✕ Close
          </button>
        </div>

        {/* Content */}
        <div style={{ 
          flex: 1, 
          overflow: 'auto', 
          padding: '1.5rem' 
        }}>
          {/* Meta Information */}
          <div style={{ marginBottom: '2rem' }}>
            <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.125rem', fontWeight: '600' }}>
              📊 Meta Information
            </h4>
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
              gap: '1rem',
              padding: '1rem',
              backgroundColor: '#f9fafb',
              borderRadius: '8px'
            }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Status</div>
                <div style={{ fontWeight: '500' }}>{referral.status}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Created At</div>
                <div style={{ fontWeight: '500' }}>{formatTimestamp(meta_data?.created_at)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Finished At</div>
                <div style={{ fontWeight: '500' }}>{formatTimestamp(meta_data?.finished_at)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Available Models</div>
                <div style={{ fontWeight: '500' }}>
                  {meta_data?.available_models ? meta_data.available_models.join(', ') : '—'}
                </div>
              </div>
            </div>
          </div>

          {/* AI Analysis Results */}
          <div style={{ marginBottom: '2rem' }}>
            <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.125rem', fontWeight: '600' }}>
              🧠 AI Analysis Results
            </h4>
            
            {/* Summary */}
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
              gap: '1rem',
              marginBottom: '1.5rem'
            }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: '0.5rem' }}>
                  Inflammatory Risk
                </div>
                <div style={{ 
                  fontSize: '1.5rem', 
                  fontWeight: 'bold', 
                  color: getRiskColor(referral.inflammatory_risk) 
                }}>
                  {referral.inflammatory_risk}
                </div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: '0.5rem' }}>
                  Likelihood
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#374151' }}>
                  {referral.inflammatory_likelihood}
                </div>
              </div>
            </div>

            {/* Model Cards */}
            <div style={{ display: 'grid', gap: '1rem' }}>
              <ModelCard 
                title="Letter Model" 
                model={models?.letter} 
                icon="📄" 
              />
              <ModelCard 
                title="Blood Model" 
                model={models?.blood} 
                icon="🩸" 
              />
              <ModelCard 
                title="Fusion Model" 
                model={models?.fusion} 
                icon="🔬" 
              />
              <AgentModelCard model={models?.agent} />
            </div>
          </div>

          {/* Referral Files Section */}
          {referral_data && (referral_data.letter || referral_data.blood) && (
            <div style={{ marginBottom: '2rem' }}>
              <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.125rem', fontWeight: '600' }}>
                📋 Referral Files
              </h4>
              
              {/* Letters */}
              {referral_data.letter && (
                <div style={{ marginBottom: '1.5rem' }}>
                  <h5 style={{ 
                    margin: '0 0 0.75rem 0', 
                    fontSize: '0.9375rem', 
                    fontWeight: '600',
                    color: '#374151'
                  }}>
                    Letters
                  </h5>
                  <ul style={{ 
                    listStyle: 'disc', 
                    marginLeft: '1.25rem', 
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem'
                  }}>
                    {(Array.isArray(referral_data.letter) ? referral_data.letter : [referral_data.letter]).map((item, idx) => {
                      const name = item?.name || item?.filename || `letter-${idx + 1}`;
                      const href = item?.url || item?.href;
                      const type = item?.type;
                      
                      return (
                        <li key={idx} style={{ fontSize: '0.875rem' }}>
                          {href ? (
                            <a 
                              href={href} 
                              target="_blank" 
                              rel="noreferrer" 
                              style={{ 
                                color: '#3b82f6', 
                                textDecoration: 'underline',
                                cursor: 'pointer'
                              }}
                            >
                              {name}
                            </a>
                          ) : (
                            <span>{name}</span>
                          )}
                          {type && (
                            <span style={{ color: '#6b7280', marginLeft: '0.5rem' }}>
                              ({type})
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              
              {/* Bloods */}
              {referral_data.blood && (
                <div>
                  <h5 style={{ 
                    margin: '0 0 0.75rem 0', 
                    fontSize: '0.9375rem', 
                    fontWeight: '600',
                    color: '#374151'
                  }}>
                    Bloods
                  </h5>
                  <ul style={{ 
                    listStyle: 'disc', 
                    marginLeft: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem'
                  }}>
                    {(Array.isArray(referral_data.blood) ? referral_data.blood : [referral_data.blood]).map((item, idx) => {
                      const name = item?.name || item?.filename || `blood-${idx + 1}`;
                      const href = item?.url || item?.href;
                      const type = item?.type;
                      
                      return (
                        <li key={idx} style={{ fontSize: '0.875rem' }}>
                          {href ? (
                            <a 
                              href={href} 
                              target="_blank" 
                              rel="noreferrer" 
                              style={{ 
                                color: '#3b82f6', 
                                textDecoration: 'underline',
                                cursor: 'pointer'
                              }}
                            >
                              {name}
                            </a>
                          ) : (
                            <span>{name}</span>
                          )}
                          {type && (
                            <span style={{ color: '#6b7280', marginLeft: '0.5rem' }}>
                              ({type})
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Documents */}
          <div>
            <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.125rem', fontWeight: '600' }}>
              📁 Documents ({referral.documents.length})
            </h4>
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              {referral.documents.map((doc, index) => (
                <div key={index} style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.75rem',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px',
                  backgroundColor: '#ffffff'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ fontSize: '1.5rem' }}>
                      {doc.type === 'PDF' ? '📄' : doc.type === 'RTF' ? '📝' : '📋'}
                    </div>
                    <div>
                      <div style={{ fontSize: '0.875rem', fontWeight: '500' }}>
                        {doc.filename}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                        {doc.type} • {doc.size ? `${(doc.size / 1024).toFixed(1)} KB` : 'Unknown size'}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      // Handle document download/view
                      if (doc.path) {
                        window.open(doc.path, '_blank');
                      }
                    }}
                    style={{
                      backgroundColor: '#3b82f6',
                      color: 'white',
                      border: 'none',
                      padding: '0.5rem 1rem',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '0.75rem'
                    }}
                  >
                    📥 View
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReferralDetailDrawer;
