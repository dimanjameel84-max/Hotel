import { isFirebaseConfigured } from './firebase';
import {
  clearActiveSessionToken,
  ensureGoogleSignedIn,
  firestoreApi,
  getActiveSessionToken,
  getCurrentGoogleAuthStatus,
  isCurrentUserAuthorizedStaff,
  resetActiveHotelSelection,
  setActiveSessionToken,
  setFirestoreSessionExpiredHandler,
  switchGoogleAccount,
} from './firestoreHotel';

export function setAuthToken(token: string) {
  setActiveSessionToken(token);
}

export function getAuthToken(): string {
  return getActiveSessionToken();
}

export function clearAuthToken() {
  clearActiveSessionToken();
}

export function setOnSessionExpired(cb: () => void) {
  setFirestoreSessionExpiredHandler(cb);
}

export const authHelpers = {
  isFirebaseConfigured,
  getCurrentGoogleAuthStatus,
  ensureGoogleSignedIn,
  switchGoogleAccount,
  resetActiveHotelSelection,
  isCurrentUserAuthorizedStaff,
  signOutGoogleAccount: firestoreApi.signOutGoogleAccount,
};

export const api = {
  getPublicState: firestoreApi.getPublicState,
  setupHotel: firestoreApi.setupHotel,
  login: firestoreApi.login,
  logout: firestoreApi.logout,
  verifyActor: firestoreApi.verifyActor,
  getState: firestoreApi.getState,
  updateAdminCredentials: firestoreApi.updateAdminCredentials,
  updateHotelSettings: firestoreApi.updateHotelSettings,
  addEmployee: firestoreApi.addEmployee,
  updateEmployee: firestoreApi.updateEmployee,
  deleteEmployee: firestoreApi.deleteEmployee,
  addRoom: firestoreApi.addRoom,
  updateRoom: firestoreApi.updateRoom,
  setRoomMaintenance: firestoreApi.setRoomMaintenance,
  deleteRoom: firestoreApi.deleteRoom,
  setRoomCleaningDone: firestoreApi.setRoomCleaningDone,
  saveRoomBooking: firestoreApi.saveRoomBooking,
  saveAdvanceReservation: firestoreApi.saveAdvanceReservation,
  cancelAdvanceReservation: firestoreApi.cancelAdvanceReservation,
  transferRoomReservation: firestoreApi.transferRoomReservation,
  settleAndCheckoutRoom: firestoreApi.settleAndCheckoutRoom,
  transferOccupiedGuest: firestoreApi.transferOccupiedGuest,
  checkoutCompanyGroupRooms: firestoreApi.checkoutCompanyGroupRooms,
  restoreUndoSnapshot: firestoreApi.restoreUndoSnapshot,
  getArchivedCompanyGroups: firestoreApi.getArchivedCompanyGroups,
  getArchivedCompanyGroupDetails: firestoreApi.getArchivedCompanyGroupDetails,
  getCheckoutReportByRoom: firestoreApi.getCheckoutReportByRoom,
  getAdminFirebaseData: firestoreApi.getAdminFirebaseData,
  savePlayConfig: firestoreApi.savePlayConfig,
  saveDeveloperPlayConfig: firestoreApi.saveDeveloperPlayConfig,
  getDevStatus: firestoreApi.getDevStatus,
  claimDevPassword: firestoreApi.claimDevPassword,
  checkDeveloperAccess: firestoreApi.checkDeveloperAccess,
  setDeveloperExpiry: firestoreApi.setDeveloperExpiry,
};
