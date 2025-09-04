import { SET_USER_ID, GET_USER } from '../actions/userInfo';
//import { put, takeEvery, takeLatest, all } from 'redux-saga/effects';
import { put, takeLatest, call } from 'redux-saga/effects';
import session from '../utils/session';

export function* getUserLogic(action) {
  console.log('Saga2 initialized...');

  try {
    let userId;

    if (action.isAuthenticated && action.user) {
      // Use Auth0 user ID or email as the main identifier
      userId = action.user.sub || action.user.email;
      console.log("Using Auth0 user ID:", userId);
    } else {
      // Fallback to Pushkin session ID
      userId = yield call(session.get); // Ensure this returns a string or ID
      console.log("Using session-based user ID:", userId);
    }

    yield put({ type: SET_USER_ID, id: userId });

  } catch (error) {
    console.error('Error in getUserLogic saga:', error);
    // Optional: dispatch an error action
  }
}

export function* getUser() {
  yield takeLatest(GET_USER, getUserLogic);
}