# NHS Dashboard - Backend Integration Update

## Version 2.2.4 - FINAL (Updated)

This version includes the following changes:

### 1. Backend Integration with `/tasks/referrals`

The dashboard now automatically loads referral data from the backend endpoint `/tasks/referrals` on application startup.

#### Changes Made:

- **Added `getReferrals()` method** in `src/services/apiService.js`
  - Fetches referrals from `/tasks/referrals` endpoint
  - Supports both array responses and wrapper objects (`{items: []}`)
  - Normalizes backend data using `normalizeBackendResponse()`
  - Includes comprehensive error handling

- **Added startup effect** in `src/App.jsx`
  - Automatically calls `getReferrals()` when the app loads
  - Populates the referrals table with backend data
  - Shows error notifications if the fetch fails

### 2. Removed Auto-Select Referrals Feature

The Auto-Select Referrals button and all related functionality have been completely removed:

- Removed Auto-Select button from the UI header
- Removed `handleAutoSelect()` function
- Removed auto-select state variables (`isAutoSelecting`, `autoSelectProgress`, `showAutoSelectDialog`)
- Removed Auto-Select Progress Dialog
- Removed import of `autoSelectService`
- Updated empty state message to remove Auto-Select reference

**Note:** The `autoSelectService.js` file is still present in the codebase but is no longer used.

### 3. Environment Configuration

Created environment-specific configuration files:

- **`.env.development`** - For local development (uses `http://localhost:8000`)
- **`.env.docker`** - For Docker deployment (uses `http://gateway:8000`)

### Usage

#### Local Development

```bash
# Install dependencies
npm install

# Run in development mode (uses .env.development)
npm run dev
```

The frontend will connect to `http://localhost:8000` and fetch referrals from `/tasks/referrals`.

#### Docker Deployment

```bash
# Build with docker environment
npm run build -- --mode docker
```

Or use the `.env.docker` file in your Docker configuration.

### API Contract

The `/tasks/referrals` endpoint should return either:

1. An array of registry objects:
```json
[
  {
    "patient_id": "string",
    "profile": { "name": "...", "nhs_number": "...", ... },
    "meta_data": { "status": "...", "referral_date": "...", ... },
    "analysis": { "inflammatory_risk": "...", ... },
    "referral_data": { "letter": {...}, "attachments": [...] }
  }
]
```

2. A wrapper object:
```json
{
  "items": [
    { "patient_id": "...", ... }
  ]
}
```

### CORS Configuration

Ensure your backend allows CORS for:
- Origin: `http://localhost:5173` (or your frontend URL)
- Methods: `GET, POST`
- Headers: `Content-Type, Accept`

### Testing

1. Start your backend server with `/tasks/referrals` endpoint
2. Set `VITE_API_BASE_URL` to your backend URL
3. Run `npm run dev`
4. The dashboard should automatically load and display referrals from the backend

### Error Handling

- If the backend is unavailable, an error notification will be shown
- The app will continue to function with empty referrals list
- Users can still manually upload referrals via the "Manual Upload" button

### Backward Compatibility

- Manual upload functionality remains unchanged
- All existing features (filtering, sorting, detail drawer) work as before
- UI design and styling are preserved

---

For questions or issues, please refer to the integration specification document.

