# Pushkin Authentication System Re-implementation Plan

## Executive Summary

This document provides a comprehensive analysis of the current authentication system in the main Pushkin repository (fixAWS branch) and recommendations for properly implementing Auth0 or an alternative authentication system.

---

## Current State Analysis

### Main Pushkin Repository (fixAWS branch)

**Location**: `https://github.com/pushkin-consortium/pushkin/tree/fixAWS`

#### Current Authentication Architecture

1. **Backend (pushkin-api)**
   - **Location**: `packages/pushkin-api/src/api.js`
   - **Method**: Cookie-based sessions using `cookie-session` middleware
   - **Session Configuration**:
     ```javascript
     cookieSession({
       name: 'session',
       maxAge: 24 * 60 * 60 * 1000,  // 24 hours
       keys: [secretKey]
     })
     ```
   - **User ID Generation**: Automatic UUID generation via `req.session.id = req.session.id || uuid()`
   - **Storage**: Session data stored in encrypted cookies (client-side)
   - **Dependencies**: `cookie-session`, `uuid`, `express`

2. **Frontend (pushkin-client)**
   - **Location**: `packages/pushkin-client/src/index.js`
   - **Method**: Thin API wrapper with NO built-in authentication
   - **User ID Handling**: Expects `userID` to be passed to methods externally
   - **Key Methods**:
     - `prepExperimentRun(userID)` - Initializes experiment sessions
     - `saveStimulusResponse(data)` - Records user responses (expects `user_id` in data)
     - `tabulateAndPostResults(userID, experimentName, summary_stat)` - Posts results
     - `endExperiment(userID)` - Closes sessions

3. **Client-Side Session Management** (in site templates)
   - **Location**: Site front-end uses `utils/session.js`
   - **Method**: Client-side cookie using `js-cookie` library
   - **Cookie Name**: `${CONFIG.shortName}_SESSION_ID`
   - **Expiration**: 2 days
   - **UUID Generation**: Uses `uuid` v4 for anonymous session tracking

#### Current Flow

```
User visits site
    ↓
Frontend: session.get() checks for cookie
    ↓ (if no cookie)
Frontend: session.new() creates UUID → stores in cookie
    ↓
Frontend: Connects to API with cookie
    ↓
Backend: Receives request → checks session cookie
    ↓ (if no session ID)
Backend: req.session.id = uuid() creates session
    ↓
Experiment: Uses userID from Redux store (session ID)
    ↓
Experiment: Calls pushkin.prepExperimentRun(userID)
    ↓
Backend: Associates data with session ID
```

---

## This Repository's Attempted Auth0 Integration

### What Was Attempted

This repository attempted to add Auth0 authentication to Pushkin while maintaining backward compatibility with the anonymous session system.

#### Components Added

1. **Auth0 Provider Setup** (`pushkin/front-end/src/index.js`)
   ```javascript
   <Auth0Provider
     domain="dev-6wagxxpx2ylsn8ef.us.auth0.com"
     clientId="r7tVzKfUAZcsnpXfvmSPa1xDUkvoWJdc"
     authorizationParams={{ redirect_uri: window.location.origin }}
     useRefreshTokens={true}
     cacheLocation="localstorage"
   >
     <AuthSync />
     <App />
   </Auth0Provider>
   ```

2. **Authentication Components**
   - `Login.js` - Simple Auth0 login button
   - `Logout.js` - Auth0 logout button
   - `Profile.js` - User profile display

3. **Redux Integration Attempt** (`actions/AuthSync.jsx`)
   - Component to sync Auth0 state with Redux store
   - Attempted to dispatch `SET_AUTH0_USER` action
   - Tried to preserve session-based userID for backward compatibility

4. **Dual Authentication State** (`reducers/userInfo.js`)
   ```javascript
   {
     isSessionAuthenticated: false,  // Legacy session
     isAuthenticated: false,          // Auth0
     user: null,
     userID: null,
     token: null,                     // Auth0 token
     authMode: null                   // 'legacy' or 'auth0'
   }
   ```

5. **Modified Header** (`components/Layout/Header.js`)
   - Added Login/Logout buttons based on Auth0 state
   - Added "My account" link when authenticated

### Why It Failed

#### Root Cause Analysis

**Primary Issue**: **Asynchronous Race Condition + Session Cookie Conflict**

The experiments hang on "Loading..." or "Processing..." because:

1. **Timing Mismatch**:
   - Auth0 authentication is asynchronous and takes time to complete
   - Redux store updates for `userID` happen after component mounting
   - Experiment component (`experiments/test_experiment/web page/src/index.js`) tries to access `userID` before Auth0 finishes

2. **Cookie Confusion**:
   - Backend expects session cookies from `cookie-session` middleware
   - Auth0 uses different authentication mechanism (tokens in localStorage)
   - PushkinClient initialized with `credentials: 'include'` but Auth0 doesn't set the session cookie the backend expects

3. **Backend Incompatibility**:
   - Backend (`pushkin-api`) has NO Auth0 support
   - Backend still relies on `req.session.id` from cookie-session
   - No middleware to validate Auth0 tokens
   - No endpoint to exchange Auth0 tokens for session cookies

4. **Axios/API Call Failures**:
   ```javascript
   // Experiment calls this:
   await pushkin.prepExperimentRun(this.props.userID);

   // But userID might be:
   // - undefined (Auth0 still loading)
   // - Auth0 sub (e.g., "auth0|123456")
   // - Session UUID

   // Backend receives request but:
   // - No valid session cookie
   // - Can't validate Auth0 token
   // - Creates new session but doesn't match frontend state
   ```

#### Secondary Issues

5. **No Token Validation**: Backend has no Auth0 JWT validation middleware
6. **No User Mapping**: No database mapping between Auth0 user IDs and internal user IDs
7. **CORS/Credentials**: Potential issues with cookie transmission in Auth0 flow
8. **State Management**: Redux state updates don't trigger proper re-renders
9. **Error Handling**: Axios failures fail silently, causing infinite "Loading..."

---

## Recommendations for Re-implementation

### Option 1: Full Auth0 Integration (Recommended for User Accounts)

This option provides real user authentication with accounts, profiles, and data persistence.

#### Backend Changes Required

1. **Add Auth0 JWT Validation** to `pushkin-api`:
   ```javascript
   // New dependencies
   "express-oauth2-jwt-bearer": "^1.6.0"
   "jwks-rsa": "^3.1.0"

   // Add middleware in api.js
   import { auth } from 'express-oauth2-jwt-bearer';

   const jwtCheck = auth({
     audience: 'your-api-identifier',
     issuerBaseURL: 'https://your-domain.auth0.com/',
     tokenSigningAlg: 'RS256'
   });

   // Apply to protected routes
   this.app.use('/api', jwtCheck);
   ```

2. **Create User Mapping System**:
   ```javascript
   // New table: auth0_users
   // Columns: auth0_id (primary), internal_user_id (uuid), created_at

   // Middleware to map Auth0 ID to internal ID
   async function mapAuth0User(req, res, next) {
     const auth0Id = req.auth.sub;  // From JWT
     let user = await db.getUserByAuth0Id(auth0Id);

     if (!user) {
       // First time login - create mapping
       const internalId = uuid();
       await db.createAuth0UserMapping(auth0Id, internalId);
       user = { internalId };
     }

     req.userId = user.internalId;
     next();
   }
   ```

3. **Update Session Management**:
   ```javascript
   // Keep cookie-session for backward compatibility (anonymous users)
   // But also support Auth0 JWT authentication

   function getUserId(req) {
     if (req.auth && req.auth.sub) {
       // Authenticated via Auth0
       return getInternalIdFromAuth0(req.auth.sub);
     } else {
       // Anonymous session
       return req.session.id || uuid();
     }
   }
   ```

#### Frontend Changes Required

1. **Update PushkinClient** to send Auth0 token:
   ```javascript
   // In experiment component
   const { getAccessTokenSilently } = useAuth0();

   async function initializePushkin() {
     const token = await getAccessTokenSilently();

     const pushkin = new PushkinClient({
       api: apiUrl,
       authToken: token,  // Add token support
       useSessionAuth: !isAuthenticated  // Fallback to session
     });
   }
   ```

2. **Fix Timing Issues**:
   ```javascript
   // In experiment component
   const { isAuthenticated, isLoading, user } = useAuth0();
   const userID = useSelector(state => state.userInfo.userID);

   useEffect(() => {
     // Wait for Auth0 to finish loading
     if (isLoading) return;

     // Set userID based on auth state
     if (isAuthenticated && user) {
       dispatch(setUserID(user.sub));
     } else {
       // Use session-based ID
       dispatch(setUserID(session.get()));
     }
   }, [isLoading, isAuthenticated, user]);

   // Only start experiment when userID is ready
   useEffect(() => {
     if (userID && !loading) {
       startExperiment();
     }
   }, [userID]);
   ```

3. **Update AuthSync** to be more robust:
   ```javascript
   function AuthSync() {
     const { isAuthenticated, user, isLoading, getAccessTokenSilently } = useAuth0();
     const dispatch = useDispatch();
     const [syncComplete, setSyncComplete] = useState(false);

     useEffect(() => {
       if (isLoading) return;

       const syncAuth = async () => {
         if (isAuthenticated && user) {
           const token = await getAccessTokenSilently();
           dispatch(setAuth0User(user, token));
         } else {
           // Set session-based user
           const sessionId = session.get();
           dispatch(setSessionUser(sessionId));
         }
         setSyncComplete(true);
       };

       syncAuth();
     }, [isAuthenticated, user, isLoading]);

     return syncComplete ? <AuthSyncComplete /> : <Loading />;
   }
   ```

#### Implementation Steps

1. **Phase 1: Backend JWT Support**
   - Add JWT validation middleware to pushkin-api
   - Create database schema for Auth0 user mapping
   - Add API endpoints for user mapping
   - Test with Postman/curl using Auth0 tokens

2. **Phase 2: Client Token Integration**
   - Update pushkin-client to support Authorization headers
   - Modify experiment template to obtain and send tokens
   - Add proper loading states and error handling

3. **Phase 3: Redux State Management**
   - Fix AuthSync timing issues
   - Ensure userID is set before experiments load
   - Add proper state transitions and loading indicators

4. **Phase 4: Testing & Rollout**
   - Test anonymous session flow (no Auth0)
   - Test Auth0 authenticated flow
   - Test session → Auth0 migration
   - Test experiment data collection in both modes

---

### Option 2: Simplified Anonymous + Optional Auth0 (Recommended for Quick Fix)

This option keeps the current anonymous system as primary and adds Auth0 as optional for profile/results tracking only.

#### Benefits
- Minimal backend changes
- No breaking changes to experiments
- Users can participate anonymously OR with accounts
- Easier to implement and test

#### Architecture

```
Anonymous User Flow (no changes):
  Frontend → Session Cookie → Backend → UUID

Authenticated User Flow (enhanced):
  Frontend → Session Cookie + Auth0 State → Backend → UUID (mapped to Auth0 ID)
  Profile Page → Auth0 API (separate from experiment data)
```

#### Implementation

1. **Keep Current System for Experiments**
   - No changes to experiment flow
   - Anonymous sessions continue to work
   - Backend continues using cookie-session

2. **Add Auth0 ONLY for Profile Features**
   ```javascript
   // Profile page can access Auth0 data
   // But experiments still use session UUID

   // In Profile.js - show user's experiment history
   const { user } = useAuth0();
   const sessionId = session.get();

   // Link Auth0 account to session history
   async function linkAccount() {
     await api.linkAuth0Account(user.sub, sessionId);
   }
   ```

3. **Optional Account Linking**
   - Users complete experiments anonymously (session UUID)
   - After completion, prompt to "Create account to save results"
   - Link session history to Auth0 account
   - Backend stores mapping: `session_id → auth0_id`

#### Backend Changes (Minimal)

```javascript
// Add single endpoint to pushkin-api
app.post('/api/linkAccount', async (req, res) => {
  const { auth0Id, sessionId } = req.body;

  // Verify Auth0 token (optional - can be done client-side)
  // Store mapping in database
  await db.linkAccount(auth0Id, sessionId);

  res.json({ success: true });
});

// Add endpoint to get user history
app.get('/api/userHistory/:auth0Id', async (req, res) => {
  const sessionIds = await db.getLinkedSessions(req.params.auth0Id);
  const history = await db.getExperimentHistory(sessionIds);
  res.json(history);
});
```

#### Frontend Changes (Minimal)

1. **Keep session.js as primary**
2. **Add Auth0 ONLY in Profile page**
3. **No changes to experiment components**
4. **Add post-experiment account creation prompt**

---

### Option 3: Replace Auth0 with Simple Email/Password

For full control and simpler implementation, replace Auth0 with a custom authentication system.

#### Backend Stack
- **Passport.js** for authentication strategies
- **bcrypt** for password hashing
- **jsonwebtoken** for JWT generation
- **PostgreSQL** for user storage (already in Pushkin)

#### Benefits
- No external dependencies (Auth0 account)
- Full control over user data
- Simpler integration with existing session system
- Lower complexity

#### Drawbacks
- Must implement password reset, email verification, etc.
- Security responsibility on Pushkin team
- No social login options

---

## Recommended Approach: Hybrid System

**Best Balance**: Option 2 (Simplified Anonymous + Optional Auth0) for MVP, migrate to Option 1 (Full Auth0) later.

### Phase 1 (MVP - 1-2 weeks)
1. Fix current system to work WITHOUT Auth0
2. Remove Auth0 from experiment flow
3. Add Auth0 ONLY to Profile page for account creation
4. Implement account linking endpoint
5. Test anonymous experiment flow

### Phase 2 (Enhanced - 2-3 weeks)
1. Add JWT validation to backend
2. Update PushkinClient to support tokens
3. Implement proper Auth0 token flow
4. Add user mapping database
5. Migrate experiments to support both modes

### Phase 3 (Full Features - ongoing)
1. Add experiment history to profile
2. Add badges, achievements, etc.
3. Add social features (if desired)
4. Add experiment recommendations based on history

---

## Critical Code Changes for Quick Fix

### To Stop Experiments from Hanging (Fix Current Repo)

**File**: `pushkin/front-end/src/index.js`
```javascript
// REMOVE or COMMENT OUT Auth0Provider from experiment flow
// Keep it ONLY if you want profile pages

root.render(
  <Provider store={store}>
    <Router>
      {/* REMOVE Auth0Provider temporarily */}
      <App />
    </Router>
  </Provider>
);
```

**File**: `pushkin/front-end/src/components/Layout/Header.js`
```javascript
// Wrap Auth0 hooks in conditional to prevent errors
const Header = (props) => {
  // Check if Auth0 is available
  const auth0Available = typeof useAuth0 === 'function';
  const auth0 = auth0Available ? useAuth0() : {
    isAuthenticated: false,
    isLoading: false,
    user: null
  };

  // ... rest of component
}
```

**File**: `experiments/test_experiment/web page/src/index.js`
```javascript
// Ensure userID is available before starting
async componentDidMount() {
  // Wait for userID to be set
  let userID = this.props.userID;

  if (!userID) {
    // Fallback: get from session directly
    userID = session.get();
    this.props.dispatch(setUserID(userID));
  }

  console.log("Starting with userID:", userID);
  this.startExperiment();
}

// Remove complex Auth0 waiting logic
```

---

## Technical Debt & Issues to Address

From README.md troubleshooting notes:

1. ✅ **RabbitMQ** - Consider replacing with simpler message queue or direct DB writes
2. ✅ **Docker/PostgreSQL migrations** - Add better migration handling
3. ✅ **Dynamic reloading** - Fix dev experience with hot reload
4. ✅ **Experiment removal** - Fix `pushkin remove experiment` to clean all references
5. ✅ **Axios configuration** - Current issue likely due to missing/invalid session cookies
6. ✅ **Error handling** - Add timeouts and better error messages (already started in experiment index.js)

---

## Testing Strategy

### For Any Implementation

1. **Test Anonymous Flow**
   ```bash
   # Clear all cookies
   # Visit site
   # Take experiment
   # Verify data saved with session UUID
   ```

2. **Test Authenticated Flow** (when implemented)
   ```bash
   # Login with Auth0
   # Take experiment
   # Verify data saved with Auth0-mapped UUID
   # Logout
   # Verify session continues or redirects appropriately
   ```

3. **Test Migration** (session → Auth0)
   ```bash
   # Take experiment anonymously
   # Create Auth0 account
   # Link account
   # Verify history shows previous experiment
   ```

4. **Test Concurrent Users**
   ```bash
   # Multiple browsers
   # Different auth states
   # Verify data isolation
   ```

---

## Required Dependencies

### For Full Auth0 Implementation

**Backend** (`packages/pushkin-api/package.json`):
```json
{
  "dependencies": {
    "express-oauth2-jwt-bearer": "^1.6.0",
    "jwks-rsa": "^3.1.0"
  }
}
```

**Frontend** (site template `package.json`):
```json
{
  "dependencies": {
    "@auth0/auth0-react": "^2.4.0"  // Already added
  }
}
```

### For Simple Auth Implementation

**Backend**:
```json
{
  "dependencies": {
    "passport": "^0.7.0",
    "passport-local": "^1.0.0",
    "bcrypt": "^5.1.1",
    "jsonwebtoken": "^9.0.2",
    "express-validator": "^7.0.1"
  }
}
```

---

## Database Schema Changes

### For Auth0 User Mapping

```sql
-- New table for Auth0 user mapping
CREATE TABLE auth0_users (
  id SERIAL PRIMARY KEY,
  auth0_id VARCHAR(255) UNIQUE NOT NULL,
  internal_user_id UUID NOT NULL,
  email VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for fast lookups
CREATE INDEX idx_auth0_id ON auth0_users(auth0_id);
CREATE INDEX idx_internal_user_id ON auth0_users(internal_user_id);

-- Table for linking anonymous sessions to accounts
CREATE TABLE session_links (
  id SERIAL PRIMARY KEY,
  session_id UUID NOT NULL,
  auth0_id VARCHAR(255) NOT NULL,
  linked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (auth0_id) REFERENCES auth0_users(auth0_id)
);

CREATE INDEX idx_session_id ON session_links(session_id);
```

---

## Environment Variables

### For Auth0 Integration

**Frontend** (`.env`):
```bash
REACT_APP_AUTH0_DOMAIN=your-domain.auth0.com
REACT_APP_AUTH0_CLIENT_ID=your-client-id
REACT_APP_AUTH0_AUDIENCE=your-api-identifier
```

**Backend** (`.env`):
```bash
AUTH0_DOMAIN=your-domain.auth0.com
AUTH0_AUDIENCE=your-api-identifier
AUTH0_ISSUER_BASE_URL=https://your-domain.auth0.com/
```

---

## Migration Path from Current State

### Immediate Actions (Week 1)
1. Remove Auth0 from experiment flow to unblock current work
2. Revert to stable session-based authentication
3. Add better error handling and loading states
4. Document current authentication flow

### Short-term (Weeks 2-4)
1. Design proper Auth0 integration architecture
2. Implement backend JWT validation
3. Create user mapping database
4. Update pushkin-client to support tokens

### Long-term (Months 2-3)
1. Implement full Auth0 flow
2. Add profile features
3. Add experiment history
4. Add social features
5. Write documentation for researchers

---

## Conclusion

The current Auth0 integration attempt failed due to:
1. **Backend incompatibility** - No JWT validation or Auth0 support
2. **Timing issues** - Async Auth0 flow not properly synchronized
3. **Architecture mismatch** - Mixing cookie-based sessions with token-based auth

**Recommended Next Steps**:
1. Temporarily remove Auth0 to unblock experiments
2. Implement Option 2 (Simplified approach) for MVP
3. Gradually migrate to Option 1 (Full integration) for production

The hybrid approach allows researchers to use Pushkin immediately while building toward a robust authentication system for the future.
