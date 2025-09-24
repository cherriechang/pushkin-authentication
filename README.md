# Pushkin Auth0 integration - work-in-progess - DO NOT implement until troubleshooting for front- to back-end issues are repaired.

### Troubleshooting notes (what has been tried thus far)


### Recommendations for places to troubleshoot next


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
  - 
