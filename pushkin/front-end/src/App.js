// Import react
import React, { useEffect } from 'react'; //useEffect added for Auth0 integration
import { Route, Switch } from "react-router-dom";

//import custom front-end stuff
//import logo from './logo.svg';
import "bootstrap/dist/css/bootstrap.min.css";
import "./App.css";

//import page components
import Header from "./components/Layout/Header";
import Footer from "./components/Layout/Footer";
import TakeQuiz from "./components/Quizzes/TakeQuiz";
import Results from "./components/Quizzes/Results";

//import pages
import HomePage from "./pages/Home";
import FindingsPage from "./pages/Findings";
import AboutPage from "./pages/About";
import FeedbackPage from "./pages/Feedback";
import Profile from "./components/Authentication/Profile";

// Auth0 integration
import { useAuth0 } from '@auth0/auth0-react';
import AuthSync from "./actions/AuthSync"; // Testing one method for resolution - this might not be required, but is worth persuing as a solution)

function App() {
  const { user, isAuthenticated, isLoading } = useAuth0();
  console.log(user)
  useEffect(() => {
    if (!isLoading) {
      if (isAuthenticated && user) {
        window.authenticatedUser = user;
        console.log("User logged in:", user.email);
      } else {
        window.authenticatedUser = null;
        console.log("User not logged in.");
      }
    }
  }, [isLoading, isAuthenticated, user]);

  return (
    <>
      <div className="App" style={{ minHeight: "100vh", position: "relative" }}>
        <Header />
        <AuthSync />
        {/* Troubleshooting using this AuthSync as an option towards resolution - thus far not resolved */}

        <Switch>
          <Route exact path="/">
            <HomePage />
          </Route>

          <Route path="/index">
            <HomePage />
          </Route>

          <Route path="/index.html">
            <HomePage />
          </Route>

          <Route path="/findings">
            <FindingsPage />
          </Route>

          <Route path="/about">
            <AboutPage />
          </Route>

          <Route path="/feedback">
            <FeedbackPage />
          </Route>

          <Route path="/profile">
            <Profile />
          </Route>

          <Route path="/quizzes/:quizName/results">
            <Results />
          </Route>

          <Route path="/quizzes/:quizName">
            <TakeQuiz />
          </Route>
        </Switch>
        <div style={{ height: "150px", marginTop: "3rem" }}></div>
        <Footer />
      </div>
    </>
  );
}

export default App;