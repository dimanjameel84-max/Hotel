/**
 * Multi-Tenant Security Rules Adversarial Verification Matrix (Extended)
 *
 * Usage with Firebase Emulator Suite:
 *   1. Install `@firebase/rules-unit-testing` (devDependency) and `firebase-tools`.
 *   2. Start the Firestore emulator: `firebase emulators:start --only firestore`.
 *   3. Wire each entry below to `assertFails` / `assertSucceeds` against the emulator.
 *
 * Note: Kept dependency-free so `tsc --noEmit` passes without requiring emulator packages.
 */

export type RulesTestCase = {
  readonly name: string;
  readonly operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  readonly path: string;
  readonly query?: string;
  readonly auth: {
    readonly uid: string;
    readonly email: string;
    readonly email_verified: boolean;
    readonly developer?: boolean;
  } | null;
  readonly payload?: Record<string, unknown>;
  readonly expected: 'PERMISSION_DENIED' | 'ALLOW';
};

export const DIRTY_DOZEN_PAYLOADS: readonly RulesTestCase[] = [
  {
    name: '1. Unauthenticated read on private tenant rooms',
    operation: 'get',
    path: '/hotels/hotel_a/rooms/room_2',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unauthenticated list on tenant archive PII documents',
    operation: 'list',
    path: '/hotels/hotel_a/archive',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-tenant hotelId binding in user profile',
    operation: 'update',
    path: '/users/user_b',
    auth: { uid: 'user_b', email: 'userb@example.com', email_verified: true },
    payload: { hotelId: 'hotel_a', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Shadow role field in user profile',
    operation: 'create',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      email: 'user1@example.com',
      displayName: 'User 1',
      hotelId: '',
      role: 'ADMIN',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow field on room update',
    operation: 'update',
    path: '/hotels/hotel_a/rooms/room_2',
    auth: { uid: 'staff_1', email: 'staff@hotel.example', email_verified: true },
    payload: { status: 'مشغولة', hackedFlag: true, updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Staff attempting to mutate room structural number/rowIndex',
    operation: 'update',
    path: '/hotels/hotel_a/rooms/room_2',
    auth: { uid: 'staff_1', email: 'staff@hotel.example', email_verified: true },
    payload: { number: '999', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Cross-tenant hotel_b owner creating room under hotel_a',
    operation: 'create',
    path: '/hotels/hotel_a/rooms/room_99',
    auth: { uid: 'hotel_b', email: 'ownerb@example.com', email_verified: true },
    payload: { id: 'room_99', ownerUid: 'hotel_b', number: '999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Client-forged timestamp on archive document create',
    operation: 'create',
    path: '/hotels/hotel_a/archive/arc_1',
    auth: { uid: 'hotel_a', email: 'owner@hotel.example', email_verified: true },
    payload: { id: 'arc_1', roomNumber: '101', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Immutable createdAt modification on user profile update',
    operation: 'update',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Oversized / invalid document ID poisoning',
    operation: 'create',
    path: `/hotels/hotel_a/rooms/${'x'.repeat(200)}`,
    auth: { uid: 'hotel_a', email: 'owner@hotel.example', email_verified: true },
    payload: { id: 'x'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized notes string exceeding boundary limit',
    operation: 'update',
    path: '/hotels/hotel_a/rooms/room_2',
    auth: { uid: 'hotel_a', email: 'owner@hotel.example', email_verified: true },
    payload: { notes: 'A'.repeat(2000), updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unscoped public_rooms list query without isAvailable filter',
    operation: 'list',
    path: '/hotels/hotel_a/public_rooms',
    query: 'unfiltered',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Unauthorized account attempting license renewal',
    operation: 'update',
    path: '/hotels/hotel_a/config/private',
    auth: { uid: 'removed_dev', email: 'removed-dev@example.com', email_verified: true },
    payload: { licenseActive: true, licenseExpiryDate: '2030-01-01', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Hotel owner attempting to extend own licenseExpiryDate',
    operation: 'update',
    path: '/hotels/hotel_a/config/private',
    auth: { uid: 'hotel_a', email: 'owner@hotel.example', email_verified: true },
    payload: { licenseActive: true, licenseExpiryDate: '2035-12-31', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Initial setup attempting open/empty lifetime licenseExpiryDate',
    operation: 'create',
    path: '/hotels/new_owner/config/private',
    auth: { uid: 'new_owner', email: 'new@hotel.example', email_verified: true },
    payload: { licenseActive: true, licenseExpiryDate: '', ownerUid: 'new_owner', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '16. Hotel staff attempting to spoof a license audit log',
    operation: 'create',
    path: '/hotels/hotel_a/audit_logs/log_spoof',
    auth: { uid: 'staff_1', email: 'staff@hotel.example', email_verified: true },
    payload: { id: 'log_spoof', category: 'license', actorUid: 'staff_1', ownerUid: 'hotel_a', createdAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '17. Initial setup forging far-future trial expiry date (>16 days)',
    operation: 'create',
    path: '/hotels/new_owner/config/private',
    auth: { uid: 'new_owner', email: 'new@hotel.example', email_verified: true },
    payload: { licenseActive: true, licenseExpiryDate: '2099-12-31', ownerUid: 'new_owner', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '18. Non-owner staff spoofing actorRole=ADMIN in audit_logs',
    operation: 'create',
    path: '/hotels/hotel_a/audit_logs/log_admin_spoof',
    auth: { uid: 'staff_1', email: 'staff@hotel.example', email_verified: true },
    payload: {
      id: 'log_admin_spoof',
      action: 'تعديل حجز',
      category: 'booking',
      actorName: 'المدير',
      actorRole: 'ADMIN',
      actorUid: 'staff_1',
      target: 'room_2',
      details: 'spoofed role',
      timestampDisplay: '2027-01-01 10:00',
      ownerUid: 'hotel_a',
      createdAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '19. Hotel owner attempting to roll back nextRowCounter',
    operation: 'update',
    path: '/hotels/hotel_a/config/public',
    auth: { uid: 'hotel_a', email: 'owner@hotel.example', email_verified: true },
    payload: { nextRowCounter: 2, updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '20. Oversized second element in carouselTexts list bypass',
    operation: 'update',
    path: '/hotels/hotel_a/config/public',
    auth: { uid: 'hotel_a', email: 'owner@hotel.example', email_verified: true },
    payload: { carouselTexts: ['ok', 'X'.repeat(500)], updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '21. Guest submitting mismatched ticket vs service_request batch',
    operation: 'create',
    path: '/hotels/hotel_a/guest_passes/pass_1/tickets/req_mismatch',
    auth: null,
    payload: {
      id: 'req_mismatch',
      passId: 'pass_1',
      sender: 'guest',
      category: 'cleaning',
      title: 'تنظيف',
      details: 'يرجى تنظيف الغرفة',
      priority: 'normal',
      status: 'pending',
      staffReply: '',
      handledBy: '',
      staffRead: false,
      guestReadReply: true,
      ownerUid: 'hotel_a',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '22. Different email with developer custom claim attempting license renewal',
    operation: 'update',
    path: '/hotels/hotel_a/config/private',
    auth: { uid: 'other_dev', email: 'other@example.com', email_verified: true, developer: true },
    payload: { licenseActive: true, licenseExpiryDate: '2035-12-31', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
] as const;
