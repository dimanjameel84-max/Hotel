export type UserRole = 'ADMIN' | 'EMP';

export type RoomStatus = 'متاحة' | 'مشغولة' | 'تحت التنظيف' | 'تحت الصيانة';

export type RoomType =
  | 'مفردة'
  | 'مزدوجة'
  | 'ثلاثية'
  | 'رباعية'
  | 'غرفة وصالة'
  | 'غرفتين وصالة'
  | 'VIP';

export type PaymentMethod = 'نقدي' | 'FIB' | 'Zaincash' | 'Fastpay' | 'Qcard';

export type ColorTheme = 'navy' | 'warm' | 'dark';

export type EmployeeAccessRole = 'full' | 'reception' | 'housekeeping' | 'accountant';

export interface EmployeePublic {
  id?: string;
  name: string;
  salary?: number;
  accessRole?: EmployeeAccessRole;
}

export interface ExpenseRecord {
  id: string;
  category: string;
  amount: number;
  expenseDate: string;
  note: string;
  recordedBy?: string;
  voucherId?: string;
}

export interface VoucherRecord {
  id: string;
  voucherNumber: string;
  partyName: string;
  category: string;
  amount: number;
  voucherDate: string;
  note: string;
  recordedBy: string;
  linkedExpenseId?: string;
}

export type HrEntryKind = 'advance' | 'leave';

export interface HrEntry {
  id: string;
  employeeName: string;
  kind: HrEntryKind;
  amount: number;
  leaveDays: number;
  fromDate: string;
  toDate: string;
  entryDate: string;
  note: string;
}

export interface ExpenseCategorySummary {
  category: string;
  totalAmount: number;
  count: number;
}

export interface KnownGuest {
  name: string;
  phone: string;
  company: string;
}

export interface RoomData {
  id: string;
  rowIndex: number;
  number: string;
  type: RoomType | string;
  beds: string;
  floor?: string;
  status: RoomStatus | string;
  fromDate: string;
  toDate: string;
  guestName: string;
  companyName: string;
  phone: string;
  nights: string;
  guestsCount: string;
  price: string;
  discountPercent?: string;
  discountAmount?: string;
  totalAmount?: string;
  groupPersonPrice?: string;
  paidAmount: string;
  remainingAmount: string;
  notes: string;
  paymentMethod: PaymentMethod | string;
  lastModifiedBy: string;
  images: string[];
  hasBooking: boolean;
  bookingStatus: string;
  bookingFrom: string;
  bookingTo: string;
  bookingCustomer: string;
  bookingPhone: string;
  bookingPrice: string;
  bookingBy: string;
  bookingPayment: PaymentMethod | string;
  bookingDeposit: string;
}

export interface PublicRoomData {
  id: string;
  number: string;
  type: string;
  beds: string;
  floor?: string;
  status: 'متاحة';
  hasBooking: boolean;
  images: string[];
}

export interface ArchiveRecord {
  id: string;
  roomNumber: string;
  roomType: string;
  beds: string;
  fromDate: string;
  toDate: string;
  guestName: string;
  companyName: string;
  phone: string;
  nights: number;
  guestsCount: number;
  groupPersonPrice?: number | '';
  price: number | '';
  discountPercent?: number | '';
  discountAmount?: number | '';
  totalAmount?: number | '';
  paidAmount: number | '';
  remainingAmount: number | '';
  latePenalty?: number;
  fines?: number;
  paymentMethod?: PaymentMethod | string;
  notes: string;
  lastModifiedBy: string;
  checkedOutBy: string;
  totalDisplay: string | number;
}

export interface ArchivedGroupSummary {
  groupKey: string;
  companyName: string;
  checkoutDay: string;
  fromDate: string;
  toDate: string;
  roomCount: number;
  totalGuests: number;
  totalAmount: number;
}

export interface ArchivedGroupRoomDetail {
  number: string;
  type?: string;
  guestName: string;
  phone: string;
  fromDate: string;
  toDate: string;
  nights: number;
  guestsCount: number;
  groupPersonPrice: number;
  price: number;
  totalAmount: number;
}

export interface ArchivedGroupDetails {
  companyName: string;
  checkoutDay: string;
  rooms: ArchivedGroupRoomDetail[];
}

export interface PlayStoreConfig {
  packageName: string;
  sha256Fingerprints: string[];
  appName: string;
  shortName: string;
  versionName: string;
}

export interface HotelBrandInfo {
  hotelName: string;
  hotelPhone: string;
  hotelPhone1?: string;
  hotelPhone2?: string;
  hotelPhone3?: string;
  hotelPhones?: string[];
  hotelAddress?: string;
  hotelEmail?: string;
  hotelMapUrl?: string;
  hotelLogo: string;
  readonly appIcon?: string;
  hotelBarcode?: string;
  hotelLocationQr?: string;
  hasCustomLogo?: boolean;
  hasCustomBarcode?: boolean;
  hasLocationQr?: boolean;
  hideLoginButton?: boolean;
  hideServicesButton?: boolean;
  appWebUrl?: string;
}

export interface AppStateResponse extends HotelBrandInfo {
  isSetup: boolean;
  hotelId?: string;
  isExpired?: boolean;
  isActivated?: boolean;
  licenseActive?: boolean;
  licenseExpiryDate?: string;
  message?: string;
  carouselTexts: string[];
  carouselImages: string[];
  employees: EmployeePublic[];
  rooms: RoomData[];
  knownGuests?: KnownGuest[];
  playConfig?: PlayStoreConfig;
  taxPercent?: number;
  expenseCategories?: string[];
  expenses?: ExpenseRecord[];
  hrEntries?: HrEntry[];
  vouchers?: VoucherRecord[];
  appWebUrl?: string;
}

export interface PublicStateResponse extends HotelBrandInfo {
  isSetup: boolean;
  needsAuth?: boolean;
  hotelId?: string;
  isExpired?: boolean;
  isActivated?: boolean;
  message?: string;
  carouselTexts: string[];
  carouselImages: string[];
  employees: EmployeePublic[];
  rooms: PublicRoomData[];
  appWebUrl?: string;
}

export interface TrustedBrowserInfo {
  deviceId: string;
  epoch: number;
  savedAt: number;
  lastVerifiedAt: number;
  label: string;
  accounts: Array<{ role: UserRole; name: string }>;
  isCurrent?: boolean;
}

export interface TrustedBrowsersResponse {
  currentDeviceId: string;
  minTrustEpoch: number;
  revokedBrowserIds: string[];
  browsers: TrustedBrowserInfo[];
  canManage: boolean;
}

export interface CheckoutReportRoomRow {
  room: string;
  count: number;
  totalAmount: number;
}

export interface CheckoutReportEmployeeRow {
  name: string;
  count: number;
  totalAmount: number;
  byPayment?: Record<string, number>;
  salary?: number;
  advancesTotal?: number;
  leaveDaysTotal?: number;
}

export interface CheckoutReportResponse {
  rooms: CheckoutReportRoomRow[];
  employees?: CheckoutReportEmployeeRow[];
  grandTotalCount: number;
  grandTotalAmount: number;
  totalLatePenalty?: number;
  totalFines?: number;
  paymentSummary?: Record<string, number>;
  activeAdvanceSummary?: Record<string, number>;
  activeAdvanceTotal?: number;
  expenses?: ExpenseRecord[];
  expensesByCategory?: ExpenseCategorySummary[];
  totalExpenses?: number;
  hrAdvances?: HrEntry[];
  hrLeaves?: HrEntry[];
  totalAdvances?: number;
  totalSalaries?: number;
  taxPercent?: number;
  profitBeforeTax?: number;
  taxAmount?: number;
  netProfit?: number;
}

export interface UndoSnapshotPayload {
  type: 'room_snapshot' | 'multi_rooms_snapshot';
  roomSnapshot?: {
    rowIndex: number;
    room: RoomData;
  };
  roomsList?: Array<{
    rowIndex: number;
    room: RoomData;
  }>;
  companyName?: string;
  checkoutStamp?: string;
}

export type AuditLogCategory =
  | 'checkin'
  | 'extend'
  | 'checkout'
  | 'booking'
  | 'license';

export interface AuditLogRecord {
  id: string;
  action: string;
  category: AuditLogCategory;
  actorName: string;
  actorRole: UserRole;
  actorUid: string;
  target: string;
  details: string;
  timestampDisplay: string;
  source: 'audit_log' | 'derived';
}

export interface AdminArchiveRecord extends ArchiveRecord {
  checkoutDay?: string;
}

export interface AdminFirebaseDataResponse {
  projectId: string;
  databaseId: string;
  hotelId?: string;
  ownerEmail: string;
  licenseActive: boolean;
  licenseExpiryDate: string;
  auditLogs: AuditLogRecord[];
  archive: AdminArchiveRecord[];
  rooms: RoomData[];
  employees: EmployeePublic[];
}

export type ServiceRequestSender = 'guest' | 'staff';

export type ServiceRequestCategory =
  | 'cleaning'
  | 'towels'
  | 'water'
  | 'maintenance'
  | 'food'
  | 'checkout'
  | 'other';

export type ServiceRequestPriority = 'normal' | 'urgent';

export type ServiceRequestStatus = 'pending' | 'in_progress' | 'done' | 'cancelled';

export interface GuestPassRecord {
  id: string;
  roomId: string;
  roomNumber: string;
  passCode: string;
  active: boolean;
  ownerUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ServiceRequestRecord {
  id: string;
  passId: string;
  roomId: string;
  roomNumber: string;
  sender: ServiceRequestSender;
  category: ServiceRequestCategory;
  title: string;
  details: string;
  priority: ServiceRequestPriority;
  status: ServiceRequestStatus;
  staffReply: string;
  handledBy: string;
  staffRead: boolean;
  guestReadReply: boolean;
  ownerUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}
