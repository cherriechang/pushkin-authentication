# Quick Start Guide: Fixing Pushkin Authentication

## TL;DR - Why Experiments Are Hanging

The Auth0 integration is **incompatible with the current Pushkin backend**. The main issues:

1. **Backend doesn't support Auth0 tokens** - pushkin-api only supports cookie-session, not JWT validation
2. **Async race condition** - Auth0 authentication completes AFTER experiments try to start
3. **Cookie conflicts** - Auth0 uses tokens in localStorage; backend expects session cookies
4. **No user mapping** - No system to map Auth0 user IDs to internal UUIDs

## Quick Fix (5 minutes) - Get Experiments Working Again

### Option A: Remove Auth0 Temporarily

**File**: `pushkin/front-end/src/index.js`

Change:
```javascript
root.render(
  <Provider store={store}>
    <Router>
      <Auth0Provider domain="..." clientId="...">
        <AuthSync />
        <App />
      </Auth0Provider>
    </Router>
  </Provider>
);
```

To:
```javascript
root.render(
  <Provider store={store}>
    <Router>
      {/* Auth0 temporarily disabled - use session-based auth */}
      <App />
    </Router>
  </Provider>
);
```

**File**: `pushkin/front-end/src/components/Layout/Header.js`

Comment out Auth0 imports and usage:
```javascript
// import { useAuth0 } from "@auth0/auth0-react";
// import LoginButton from '../Authentication/Login';
// import LogoutButton from '../Authentication/Logout';

const Header = (props) => {
  // const { isAuthenticated, user, isLoading } = useAuth0();

  // Remove Auth0 logic, keep navigation
  return (
    <Navbar /* ... */>
      {/* Navigation without Auth0 buttons */}
    </Navbar>
  );
};
```

**Result**: Experiments will work again with anonymous session-based authentication.

---

## Proper Implementation Options

### Option 1: Full Auth0 Integration (3-4 weeks)

**What's needed**:
- ✅ Backend JWT validation middleware
- ✅ Database for Auth0 user mapping
- ✅ Update pushkin-client to send Authorization headers
- ✅ Fix Redux state management timing issues
- ✅ Proper loading states and error handling

**Best for**: Production sites needing real user accounts, profiles, and persistent data.

**Effort**: HIGH

---

### Option 2: Hybrid Anonymous + Auth0 (1-2 weeks) ⭐ RECOMMENDED

**What's needed**:
- ✅ Keep current session system for experiments (no changes)
- ✅ Add Auth0 ONLY for profile/account features
- ✅ Add account linking endpoint (10 lines of code)
- ✅ Users can link anonymous sessions to accounts later

**Best for**: Quick deployment while maintaining flexibility for future enhancements.

**Effort**: LOW

**Implementation**:

1. **Keep experiments anonymous** (current system)
2. **Add Auth0 to Profile page only**:
   ```javascript
   // Profile.js - shows user's linked experiments
   const { user } = useAuth0();

   // After user creates account, link their session history
   async function linkAccount() {
     await axios.post('/api/linkAccount', {
       auth0Id: user.sub,
       sessionId: session.get()
     });
   }
   ```

3. **Add simple backend endpoint**:
   ```javascript
   // In pushkin-api
   app.post('/api/linkAccount', async (req, res) => {
     const { auth0Id, sessionId } = req.body;
     await db.linkAccount(auth0Id, sessionId);
     res.json({ success: true });
   });
   ```

**Result**: Users can participate anonymously, then create accounts to save history.

---

### Option 3: Replace Auth0 with Simple Auth (2-3 weeks)

**What's needed**:
- ✅ Passport.js for email/password authentication
- ✅ PostgreSQL users table (Pushkin already has DB)
- ✅ JWT generation for authenticated sessions
- ✅ Password reset, email verification flows

**Best for**: Teams wanting full control without external dependencies.

**Effort**: MEDIUM

---

## Architecture Comparison

### Current System (Working, Anonymous)
```
User → Browser Cookie (UUID) → Pushkin API → cookie-session middleware → req.session.id
```

### Failed Auth0 Attempt
```
User → Auth0 Login → Token in localStorage ❌ → Pushkin API → cookie-session middleware → ??? (no token validation)
```

### Proper Auth0 Integration (Option 1)
```
User → Auth0 Login → Token in localStorage → Pushkin API → JWT validation middleware → Auth0 ID → Map to Internal UUID → Database
```

### Hybrid System (Option 2) ⭐
```
# For experiments (no changes):
User → Browser Cookie (UUID) → Pushkin API → cookie-session → Database

# For profile/accounts (new):
User → Auth0 Login → Profile Page → Link to Session UUID → Database mapping table
```

---

## What Main Pushkin Repo (fixAWS) Currently Has

### Backend (`packages/pushkin-api`)
- ✅ `cookie-session` middleware (session management)
- ✅ Express API server
- ✅ UUID generation for users
- ❌ NO Auth0 JWT validation
- ❌ NO user mapping database
- ❌ NO authentication endpoints

### Frontend (`packages/pushkin-client`)
- ✅ API wrapper for experiments
- ✅ Methods: `prepExperimentRun(userID)`, `saveStimulusResponse(data)`, etc.
- ❌ NO authentication handling
- ❌ Expects `userID` to be passed from outside

### Site Templates (what researchers deploy)
- ✅ `utils/session.js` - Client-side session management
- ✅ Cookie-based UUID tracking
- ✅ Redux for state management
- ❌ NO Auth0 integration in main repo

---

## Required Changes for Each Option

### Option 1: Full Auth0

**Backend** (`pushkin-api`):
```javascript
// Add dependencies
npm install express-oauth2-jwt-bearer jwks-rsa

// Add middleware
import { auth } from 'express-oauth2-jwt-bearer';

const jwtCheck = auth({
  audience: 'your-api-identifier',
  issuerBaseURL: 'https://your-domain.auth0.com/',
});

app.use('/api', jwtCheck);

// Add user mapping
async function mapAuth0User(req, res, next) {
  const auth0Id = req.auth.sub;
  const internalId = await getOrCreateInternalId(auth0Id);
  req.userId = internalId;
  next();
}
```

**Frontend** (`pushkin-client`):
```javascript
// Update to send Authorization header
class PushkinClient {
  constructor(options) {
    this.authToken = options.authToken;  // NEW
  }

  async prepExperimentRun(userID) {
    const headers = this.authToken
      ? { Authorization: `Bearer ${this.authToken}` }
      : {};

    return axios.post('/api/prepExperimentRun', { userID }, { headers });
  }
}
```

**Site Template** (experiment):
```javascript
// Get Auth0 token and initialize pushkin
const { getAccessTokenSilently } = useAuth0();
const token = await getAccessTokenSilently();

const pushkin = new PushkinClient({
  api: apiUrl,
  authToken: token
});
```

### Option 2: Hybrid (Minimal Changes)

**Backend** (single endpoint):
```javascript
// Add to pushkin-api/src/api.js
app.post('/api/linkAccount', async (req, res) => {
  const { auth0Id, sessionId } = req.body;
  await db.query(
    'INSERT INTO session_links (session_id, auth0_id) VALUES ($1, $2)',
    [sessionId, auth0Id]
  );
  res.json({ success: true });
});
```

**Frontend** (no changes to experiments):
- Keep current experiment flow
- Add Auth0 ONLY to Profile page
- Add "Create Account" button after experiment completion

---

## Database Changes

### For Option 1 or 2

```sql
-- Auth0 user mapping
CREATE TABLE auth0_users (
  id SERIAL PRIMARY KEY,
  auth0_id VARCHAR(255) UNIQUE NOT NULL,
  internal_user_id UUID NOT NULL,
  email VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Session linking
CREATE TABLE session_links (
  id SERIAL PRIMARY KEY,
  session_id UUID NOT NULL,
  auth0_id VARCHAR(255) NOT NULL,
  linked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_auth0_id ON auth0_users(auth0_id);
CREATE INDEX idx_session_id ON session_links(session_id);
```

---

## Testing Checklist

### After Removing Auth0 (Quick Fix)
- [ ] Clear browser cookies
- [ ] Visit site
- [ ] Take an experiment
- [ ] Verify no "Loading..." hang
- [ ] Check database for saved results
- [ ] Verify session cookie is set
- [ ] Close browser and revisit - should maintain session

### After Implementing Full Auth0
- [ ] Test anonymous user flow (no login)
- [ ] Test authenticated user flow (with login)
- [ ] Test session → account linking
- [ ] Test logout and re-login
- [ ] Test experiment data saved correctly
- [ ] Test multiple concurrent users
- [ ] Test token expiration and refresh

---

## Common Errors and Solutions

### Error: "Loading..." Forever

**Cause**: `userID` is undefined or Auth0 hasn't finished loading

**Solution**:
```javascript
// Wait for both Auth0 AND userID
useEffect(() => {
  if (isLoading) return;  // Auth0 still loading
  if (!userID) return;     // UserID not set yet
  startExperiment();
}, [isLoading, userID]);
```

### Error: "Processing..." Forever

**Cause**: Backend can't validate request (no session cookie or invalid token)

**Solution**:
- Check browser Network tab for 401/403 errors
- Verify cookies are being sent (`credentials: 'include'`)
- Check CORS settings on backend

### Error: 401 Unauthorized

**Cause**: Backend can't validate Auth0 token (no JWT middleware)

**Solution**: Add JWT validation middleware (see Option 1)

### Error: Cannot read property 'sub' of undefined

**Cause**: Accessing `user.sub` before Auth0 finishes loading

**Solution**:
```javascript
if (isLoading || !user) return <Loading />;
```

---

## Next Steps

1. **Read**: Full analysis in `AUTHENTICATION_REIMPLEMENTATION_PLAN.md`
2. **Decide**: Which option fits your timeline and requirements
3. **Implement**: Follow the code changes above
4. **Test**: Use the testing checklist
5. **Deploy**: Update main Pushkin repo (fixAWS branch)

## Questions?

Common questions answered in the full plan:
- "Can we use both anonymous and authenticated users?" → Yes, Option 2
- "How do we migrate existing data?" → Session linking table
- "Do we need Auth0 or can we self-host?" → Option 3 for self-hosted
- "What's the fastest path to production?" → Option 2 (hybrid)

---

## Resources

- Full plan: `AUTHENTICATION_REIMPLEMENTATION_PLAN.md`
- Main Pushkin repo: https://github.com/pushkin-consortium/pushkin/tree/fixAWS
- Auth0 React SDK: https://github.com/auth0/auth0-react
- Express JWT middleware: https://github.com/auth0/express-oauth2-jwt-bearer
