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

export interface EmployeePublic {
  name: string;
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

export interface CheckoutReportRoomRow {
  room: string;
  count: number;
  totalAmount: number;
}

export interface CheckoutReportResponse {
  rooms: CheckoutReportRoomRow[];
  grandTotalCount: number;
  grandTotalAmount: number;
  paymentSummary?: Record<string, number>;
  activeAdvanceSummary?: Record<string, number>;
  activeAdvanceTotal?: number;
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
  | 'booking';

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

