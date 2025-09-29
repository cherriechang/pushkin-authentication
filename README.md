# Pushkin Auth0 integration - work-in-progess - DO NOT implement until troubleshooting for front- to back-end issues are repaired.
Current issue: Experiment hangs on Loading... or Processing... (cannot successfully run pushkin.prepExperimentRun, pushkin.tabulateAndPostResults, or pushkin.saveStimulusResponse functions.)

### Troubleshooting notes (what has been tried thus far)
- Tested userID and API url to ensure app receives them before running problem functions - added await but did not resolve issue; also not resolved even when hard coding these two variables.
- Changed userID setup in the actions, reducers, and sagas, tried having auth0 and redux use different naming for isAuthenticated - did not resolve
- Tried adding to actions to incorporate auth0 reducer - did not resolve
- Tested if CORS issue - it seems to not be
- After testing, seems RabbitMQ is not causing the issue (even when messaging seems to be working, issue still remains)

### Recommendations for places to troubleshoot next
- Ultimately, the issue seems to be Axios related
- Possible issue with docker/postgres and migrations - might not be setting up database or migrations?
- Backend - sort out the expectations for feeding the database - there may be overly rigid rules somewhere, such as expected format of the userID (although hard-coding did not fix, so something more general in data format may instead be changing when Auth0 is installed into the site?)

### Other unrelated notes (including some issues to fix)
- Ran into issues when launching new versions of site for testing from scratch with postgresql. Make sure when doing this relevant databases etc. have been handled! May need to remove manually inside pgadmin4 when trying to start from scratch.
- Occaisionally, Docker things needed more resetting than pushkin armageddon seemed to handle (ran into issues when trying to start from scratch, had to manually remove images via terminal I believe?)
- Is there documentation for testing site with dynamic reloading? Seems like it is supposed to exist, does this require only running front-end? Should update the manual eventually if so, or if dynamic reloading is broken, should be fixed since having to rerun pushkinprep every single time any edit occurs is time consuming.
- After I ran pushkin remove experiment and chose to fully remove, references to that experiment are still floating around in my repo causing issues. Specifically, in pushkin/api/src/controllers.json, pushkin/front-end/package.json (under dependencies - <obsolte-experiment>_web reference to .yalc should be removed, pushkin/front-end/yalc.lock
- Though I believe I have confirmed it is not a RabbitMQ issue, this system may be rigid and cause similar blockages in workflow. Consider potentially removing or replacing with alternate system (previous lab that built off of pushkin removed RabbitMQ because of repeated issues breaking the site)

### What to do once integration is repaired
- Determine how pushkin labs will select for auth0 integration. Do they follow steps manually for adding (see current integration pipeline), or do we build it into default site (perhaps building in logic somewhere so a change in one place turns integration on/off?
- If instead making it a separate option when installing a pushkin site (instead of default site, called something like authentication site), how to ensure both versions are updated equally whenever other updates are made?
- Suggested development: Enhance profile.js to be able to show information of interest, such as a list of experiments they have already completed (or how many times they have completed it), badges, results from experiments, etc.

## Current integration pipeline
### How to get started with implementing Auth0:
- Make an Auth0 account online (Auth0 website)
  - Set up app - single-page app (?) > React
- In terminal (in your project directory): `npm install @auth0/auth0-react`
- Added auth0-react to front-end dependencies manually
  - Copy paste the line that looks something like `@auth0/auth0-react": "^2.4.0”` from the pacakge.json in the home folder, then paste that line under the dependencies in the package.json under pushkin/front-end.
- In the pushkin folder where docker-compose.dev.yml lives, I ran: `docker compose -f docker-compose.dev.yml build` (unsure if necessary)
- Add and edit necessary components/pages:
  - From this example repo, cope the Authentication folder into your project in pushkin/front-end/src/components. This should include Login.js, Logout.js, and Profile.js
  - Edit Header.js (in components/Layout), or use the example one in this repo. This includes adding import of useAuth0, Login/Logout button that changes based on authentication status, and if logged into auth0 registered account, shows the My account link that leads to the profile.
  - In your app's index.js, Import Auth0Provider, then wrap the <App /> component in it (see repo for reference). You will need to change the domain and clientId based on what your setup in Auth0 online has.
 
#### Additional changes that may help with integration but have not yet solved the issue
- Add to actions folder AuthSync.jsx (see example in this repo), then edited the userInfo.js in actions, plus the userInfo.js in reducers to include auth0. Also made changes to userInfo.js in sagas. See this repo for this set of edits.
- Edits to experiment itself:
  - May be worth adding a try/catch, and a timeout around the problem functions when troubleshooting, and just to make it clearer to eventual users when something might not be working (so it doesn't just hang at Loading... or Processing... forever without any indication something is wrong).
  - Various testing console.logs are available in the version of the experiment index.js in this repo - please refer to this code when trying to repair issues.
