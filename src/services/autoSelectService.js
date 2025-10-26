// NHS Referral Dashboard - Auto-Select Service (v2.2 - Fixed)
// Sources referral files from frontend assets using Vite's import.meta.glob
// Enumerates files under src/assets/referral_letters/** and groups by patient ID
// FIXED: Changed to lazy loading to prevent initial bundle bloat

import fastApiService from './apiService';
import { normalizeBackendResponse } from './normalizeBackend';

class AutoSelectService {
  constructor() {
    this.isProcessing = false;
    this.discoveredFiles = [];
    this.processedPatients = new Set();
    this._modulesCache = null;
  }

  /**
   * Enumerate referral assets from frontend bundle using Vite's import.meta.glob
   * Files are loaded LAZILY to prevent initial bundle bloat
   * @returns {Array} Array of {patientId, url, name} objects
   */
  enumerateReferralAssets() {
    // FIXED: Use lazy loading (eager: false) instead of eager loading
    // This prevents all files from being bundled immediately
    if (!this._modulesCache) {
      this._modulesCache = import.meta.glob(
        '/src/assets/referral_letters/**/*.{pdf,csv,txt,png,jpg,jpeg,rtf,PDF,RTF}',
        { eager: false }
      );
    }

    const entries = [];
    
    for (const fullPath in this._modulesCache) {
      // Extract filename from path
      // fullPath example: '/src/assets/referral_letters/00a8b65f-ebf5-54a4-9ede-895bbdf5e3ae_1.pdf'
      const parts = fullPath.split('/');
      const filename = parts[parts.length - 1];
      
      // Extract patient ID from filename (prefix before underscore or extension)
      // Examples:
      //   '00a8b65f-ebf5-54a4-9ede-895bbdf5e3ae_1.pdf' -> '00a8b65f-ebf5-54a4-9ede-895bbdf5e3ae'
      //   '00f93ee0-8c40-54b7-9dc0-046d6f40e48b.pdf' -> '00f93ee0-8c40-54b7-9dc0-046d6f40e48b'
      let patientId;
      if (filename.includes('_')) {
        patientId = filename.split('_')[0];
      } else {
        patientId = filename.split('.')[0];
      }
      
      entries.push({ 
        patientId, 
        path: fullPath,
        name: filename,
        loader: this._modulesCache[fullPath]
      });
    }
    
    console.log(`[AutoSelect] Discovered ${entries.length} files for ${new Set(entries.map(e => e.patientId)).size} patients`);
    
    return entries;
  }

  /**
   * Get MIME type for a file based on extension
   * @param {string} fileName - The file name
   * @returns {string} MIME type
   */
  getMimeType(fileName) {
    const ext = fileName.split('.').pop().toLowerCase();
    const mimeTypes = {
      'pdf': 'application/pdf',
      // RTF files: Use text/rtf as it's more widely accepted than application/rtf
      // Some browsers detect RTF as application/msword, but text/rtf is the standard
      'rtf': 'text/rtf',
      'csv': 'text/csv',
      'txt': 'text/plain',
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };
    return mimeTypes[ext] || 'application/octet-stream';
  }

  /**
   * Fetch and materialize assets as File objects, grouped by patient ID
   * FIXED: Now handles lazy-loaded modules
   * @returns {Promise<Object>} Map of patientId -> File[]
   */
  async getAutoSelectedGroupsFromAssets() {
    const entries = this.enumerateReferralAssets();
    
    if (entries.length === 0) {
      console.warn('[AutoSelect] No referral files found in assets');
      return {};
    }

    console.log(`[AutoSelect] Loading ${entries.length} files...`);
    
    const patientGroups = {};
    let loadedCount = 0;
    let errorCount = 0;

    // Process files in batches to avoid overwhelming the browser
    const BATCH_SIZE = 5;
    for (let i = 0; i < entries.length; i += BATCH_SIZE) {
      const batch = entries.slice(i, i + BATCH_SIZE);
      
      await Promise.all(batch.map(async (entry) => {
        try {
          // FIXED: For lazy loading, we need to call the loader function to get the module
          const module = await entry.loader();
          
          // The module.default contains the URL for the asset
          const url = module.default;
          
          // Fetch the file from the resolved URL
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }
          
          const blob = await response.blob();
          const mimeType = this.getMimeType(entry.name);
          const file = new File([blob], entry.name, { type: mimeType });
          
          // Group by patient ID
          if (!patientGroups[entry.patientId]) {
            patientGroups[entry.patientId] = [];
          }
          patientGroups[entry.patientId].push(file);
          
          loadedCount++;
          
          if (loadedCount % 10 === 0) {
            console.log(`[AutoSelect] Loaded ${loadedCount}/${entries.length} files...`);
          }
        } catch (error) {
          errorCount++;
          console.error(`[AutoSelect] Failed to load ${entry.name}:`, error.message);
        }
      }));
    }

    // Filter out empty groups
    const validGroups = Object.fromEntries(
      Object.entries(patientGroups).filter(([_, files]) => files.length > 0)
    );

    console.log(`[AutoSelect] Successfully loaded ${loadedCount} files, ${errorCount} errors`);
    console.log(`[AutoSelect] Grouped into ${Object.keys(validGroups).length} patients`);

    return validGroups;
  }

  /**
   * Auto-select and process referral files from frontend assets
   * @param {Object} options - Configuration options
   * @param {number} options.maxPatients - Maximum number of patients to process (default: 5)
   * @param {Function} options.onProgress - Progress callback
   * @param {Function} options.onPatientComplete - Callback when each patient completes
   * @param {boolean} options.excludeProcessed - Skip already processed patients (default: true)
   * @returns {Promise<Object>} Results object with statistics and referral data
   */
  async autoSelectAndProcess(options = {}) {
    const {
      maxPatients = 5,
      onProgress = () => {},
      onPatientComplete = () => {},
      excludeProcessed = true
    } = options;

    if (this.isProcessing) {
      throw new Error('Auto-select is already in progress');
    }

    this.isProcessing = true;

    try {
      onProgress({ 
        stage: 'discovering', 
        message: 'Discovering referral files from assets...' 
      });

      // Get patient groups from assets
      const patientGroups = await this.getAutoSelectedGroupsFromAssets();
      const allPatientIds = Object.keys(patientGroups);

      if (allPatientIds.length === 0) {
        throw new Error('No referral files found in assets. Please add files to src/assets/referral_letters/');
      }

      // Filter out already processed patients if requested
      let patientIdsToProcess = allPatientIds;
      if (excludeProcessed) {
        patientIdsToProcess = allPatientIds.filter(id => !this.processedPatients.has(id));
      }

      // Limit to maxPatients
      patientIdsToProcess = patientIdsToProcess.slice(0, maxPatients);

      if (patientIdsToProcess.length === 0) {
        throw new Error('All discovered patients have already been processed. Clear history or set excludeProcessed=false to reprocess.');
      }

      const totalFiles = patientIdsToProcess.reduce((sum, id) => sum + patientGroups[id].length, 0);

      onProgress({
        stage: 'ready',
        message: `Ready to process ${patientIdsToProcess.length} patients (${totalFiles} files)`,
        totalPatients: patientIdsToProcess.length,
        totalFiles
      });

      // Process each patient group
      const results = {
        totalFiles,
        totalPatients: patientIdsToProcess.length,
        processedPatients: 0,
        successfulPatients: 0,
        failedPatients: 0,
        referrals: [],
        errors: []
      };

      for (let i = 0; i < patientIdsToProcess.length; i++) {
        const patientId = patientIdsToProcess[i];
        const files = patientGroups[patientId];

        onProgress({
          stage: 'processing',
          message: `Processing patient ${i + 1}/${patientIdsToProcess.length}: ${patientId}`,
          currentPatient: i + 1,
          totalPatients: patientIdsToProcess.length,
          patientId
        });

        try {
          // Submit to backend
          const submitResponse = await fastApiService.submitReferrals(patientId, files);
          
          if (!submitResponse || !submitResponse.p_id) {
            throw new Error('Backend did not return a process ID');
          }

          // Poll for results
          const registry = await fastApiService.pollForResults(submitResponse.p_id, {
            onProgress: (pollProgress) => {
              onProgress({
                stage: 'polling',
                message: `Waiting for analysis (attempt ${pollProgress.attempt}/${pollProgress.maxAttempts})...`,
                patientId,
                pollAttempt: pollProgress.attempt,
                pollMaxAttempts: pollProgress.maxAttempts
              });
            }
          });

          // Normalize response
          const normalizedRow = normalizeBackendResponse(registry);

          results.referrals.push(normalizedRow);
          results.successfulPatients++;
          this.processedPatients.add(patientId);

          onPatientComplete({
            success: true,
            patientId,
            referral: normalizedRow
          });

        } catch (error) {
          console.error(`[AutoSelect] Failed to process patient ${patientId}:`, error);
          
          results.failedPatients++;
          results.errors.push({
            patientId,
            error: error.message,
            code: error.code || 'UNKNOWN'
          });

          onPatientComplete({
            success: false,
            patientId,
            error: error.message
          });
        }

        results.processedPatients++;
      }

      onProgress({
        stage: 'complete',
        message: `Completed: ${results.successfulPatients} successful, ${results.failedPatients} failed`,
        ...results
      });

      return results;

    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Clear the processed patients history
   */
  clearHistory() {
    this.processedPatients.clear();
    console.log('[AutoSelect] Processed patients history cleared');
  }

  /**
   * Get the list of processed patient IDs
   * @returns {Array<string>}
   */
  getProcessedPatients() {
    return Array.from(this.processedPatients);
  }

  /**
   * Check if auto-select is currently processing
   * @returns {boolean}
   */
  isCurrentlyProcessing() {
    return this.isProcessing;
  }
}

// Export singleton instance
const autoSelectService = new AutoSelectService();
export default autoSelectService;

