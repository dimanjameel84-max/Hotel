import { isFirebaseConfigured } from './firebase';
import {
  clearActiveSessionToken,
  ensureGoogleSignedIn,
  firestoreApi,
  getCurrentGoogleAuthStatus,
  getTrustedBrowserStatus,
  isCurrentUserAuthorizedStaff,
  resetActiveHotelSelection,
  setActiveSessionToken,
  setFirestoreSessionExpiredHandler,
  setOfflineSyncStateRefreshHandler,
  switchDeveloperGoogleAccount,
  switchGoogleAccount,
  tryRestoreSession,
} from './firestoreHotel';

export function setAuthToken(token: string) {
  setActiveSessionToken(token);
}

export function clearAuthToken() {
  clearActiveSessionToken();
}

export function setOnSessionExpired(cb: () => void) {
  setFirestoreSessionExpiredHandler(cb);
}

export function setOnSyncStateRefresh(
  cb: ((state: import('../types').AppStateResponse) => void) | null
) {
  setOfflineSyncStateRefreshHandler(cb);
}

export const authHelpers = {
  isFirebaseConfigured,
  getCurrentGoogleAuthStatus,
  ensureGoogleSignedIn,
  switchGoogleAccount,
  switchDeveloperGoogleAccount,
  resetActiveHotelSelection,
  isCurrentUserAuthorizedStaff,
  tryRestoreSession,
  getTrustedBrowserStatus,
  signOutGoogleAccount: firestoreApi.signOutGoogleAccount,
};

export const api = {
  getPublicState: firestoreApi.getPublicState,
  setupHotel: firestoreApi.setupHotel,
  login: firestoreApi.login,
  logout: firestoreApi.logout,
  getTrustedBrowsers: firestoreApi.getTrustedBrowsers,
  revokeTrustedBrowser: firestoreApi.revokeTrustedBrowser,
  revokeAllTrustedBrowsers: firestoreApi.revokeAllTrustedBrowsers,
  verifyActor: firestoreApi.verifyActor,
  getState: firestoreApi.getState,
  updateAdminCredentials: firestoreApi.updateAdminCredentials,
  updateHotelSettings: firestoreApi.updateHotelSettings,
  addEmployee: firestoreApi.addEmployee,
  updateEmployee: firestoreApi.updateEmployee,
  updateEmployeeSalary: firestoreApi.updateEmployeeSalary,
  deleteEmployee: firestoreApi.deleteEmployee,
  addExpense: firestoreApi.addExpense,
  updateExpense: firestoreApi.updateExpense,
  deleteExpense: firestoreApi.deleteExpense,
  addDailyExpense: firestoreApi.addDailyExpense,
  addVoucher: firestoreApi.addVoucher,
  deleteVoucher: firestoreApi.deleteVoucher,
  addHrEntry: firestoreApi.addHrEntry,
  deleteHrEntry: firestoreApi.deleteHrEntry,
  updateTaxPercent: firestoreApi.updateTaxPercent,
  addRoom: firestoreApi.addRoom,
  autoAssignMissingFloors: firestoreApi.autoAssignMissingFloors,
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
  checkDeveloperAccess: firestoreApi.checkDeveloperAccess,
  setDeveloperExpiry: firestoreApi.setDeveloperExpiry,
  loadMoreArchive: firestoreApi.loadMoreArchive,
  loadMoreExpenses: firestoreApi.loadMoreExpenses,
  loadMoreHrEntries: firestoreApi.loadMoreHrEntries,
  loadMoreVouchers: firestoreApi.loadMoreVouchers,
  getPaginationStatus: firestoreApi.getPaginationStatus,
  subscribePublicState: firestoreApi.subscribePublicState,
  subscribeHotelState: firestoreApi.subscribeHotelState,
  subscribeAuditLogs: firestoreApi.subscribeAuditLogs,
};
