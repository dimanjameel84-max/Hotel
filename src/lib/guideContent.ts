import type { AppLanguage } from './i18n';

export type GuideLang = 'ar' | 'ckb' | 'kmr' | 'en';
export type GuideDevice = 'desktop' | 'mobile';
export type GuideAtlasKey = 'desktop-atlas-a' | 'desktop-atlas-b' | 'mobile-atlas-a' | 'mobile-atlas-b';

export interface GuideCropRect {
  atlas: GuideAtlasKey;
  x: number;
  y: number;
  w: number;
  h: number;
  tx: number;
  ty: number;
  ir?: number;
  hasIcon?: boolean;
}

export const DESKTOP_CROPS: Record<string, GuideCropRect> = {
  searchBox: { atlas: 'desktop-atlas-a', x: 6, y: 6, w: 1085, h: 516, tx: 0.54, ty: 0.1104, ir: 0.1199, hasIcon: false },
  companyFilter: { atlas: 'desktop-atlas-a', x: 1097, y: 6, w: 1085, h: 516, tx: 0.5, ty: 0.1104, ir: 0.0561, hasIcon: true },
  roomTypeFilter: { atlas: 'desktop-atlas-a', x: 2188, y: 6, w: 1085, h: 516, tx: 0.0633, ty: 0.1104, ir: 0.0561, hasIcon: true },
  roomCard: { atlas: 'desktop-atlas-a', x: 6, y: 528, w: 980, h: 466, tx: 0.5, ty: 0.5, ir: 0.18, hasIcon: true },
  offlineSync: { atlas: 'desktop-atlas-a', x: 992, y: 528, w: 910, h: 432, tx: 0.5464, ty: 0.1203, ir: 0.052, hasIcon: true },
  serviceBell: { atlas: 'desktop-atlas-a', x: 1908, y: 528, w: 910, h: 432, tx: 0.4643, ty: 0.1203, ir: 0.052, hasIcon: true },
  themeToggle: { atlas: 'desktop-atlas-a', x: 2824, y: 528, w: 910, h: 432, tx: 0.3821, ty: 0.1203, ir: 0.052, hasIcon: true },
  langSwitch: { atlas: 'desktop-atlas-a', x: 6, y: 1000, w: 910, h: 432, tx: 0.3, ty: 0.1203, ir: 0.052, hasIcon: true },
  refreshBtn: { atlas: 'desktop-atlas-a', x: 922, y: 1000, w: 910, h: 432, tx: 0.2179, ty: 0.1203, ir: 0.052, hasIcon: true },
  logoutBtn: { atlas: 'desktop-atlas-a', x: 1838, y: 1000, w: 910, h: 432, tx: 0.1027, ty: 0.1203, ir: 0.068, hasIcon: true },
  sidebarToggle: { atlas: 'desktop-atlas-a', x: 2754, y: 1000, w: 910, h: 432, tx: 0.6018, ty: 0.359, ir: 0.0648, hasIcon: true },
  rmCheckin: { atlas: 'desktop-atlas-a', x: 6, y: 1438, w: 910, h: 432, tx: 0.2062, ty: 0.8898, ir: 0.049, hasIcon: true },
  rmConfirmRes: { atlas: 'desktop-atlas-a', x: 922, y: 1438, w: 910, h: 432, tx: 0.1074, ty: 0.8898, ir: 0.0992, hasIcon: false },
  floorView: { atlas: 'desktop-atlas-a', x: 1838, y: 1438, w: 858, h: 408, tx: 0.95, ty: 0.594, ir: 0.056, hasIcon: true },
  allRooms: { atlas: 'desktop-atlas-a', x: 2702, y: 1438, w: 858, h: 408, tx: 0.95, ty: 0.7632, ir: 0.056, hasIcon: true },
  statusAvailable: { atlas: 'desktop-atlas-a', x: 6, y: 1876, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  statusOccupied: { atlas: 'desktop-atlas-a', x: 870, y: 1876, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  statusReserved: { atlas: 'desktop-atlas-a', x: 1734, y: 1876, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  statusCleaning: { atlas: 'desktop-atlas-a', x: 2598, y: 1876, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  statusMaintenance: { atlas: 'desktop-atlas-a', x: 6, y: 2290, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  dueCheckout: { atlas: 'desktop-atlas-a', x: 870, y: 2290, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  transferGuest: { atlas: 'desktop-atlas-a', x: 1734, y: 2290, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  transferRes: { atlas: 'desktop-atlas-a', x: 2598, y: 2290, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  groupCheckout: { atlas: 'desktop-atlas-a', x: 6, y: 2704, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  archivedGroups: { atlas: 'desktop-atlas-a', x: 870, y: 2704, w: 858, h: 408, tx: 0.9449, ty: 0.5, ir: 0.0687, hasIcon: true },
  hotelMap: { atlas: 'desktop-atlas-a', x: 1734, y: 2704, w: 858, h: 408, tx: 0.7148, ty: 0.4976, ir: 0.062, hasIcon: true },
  dailyExpenses: { atlas: 'desktop-atlas-a', x: 2598, y: 2704, w: 858, h: 408, tx: 0.7148, ty: 0.4976, ir: 0.062, hasIcon: true },
  adminConsoleBtn: { atlas: 'desktop-atlas-a', x: 6, y: 3118, w: 858, h: 408, tx: 0.95, ty: 0.5789, ir: 0.056, hasIcon: true },
  guideBtn: { atlas: 'desktop-atlas-a', x: 870, y: 3118, w: 858, h: 408, tx: 0.7148, ty: 0.4976, ir: 0.062, hasIcon: true },
  groupReport: { atlas: 'desktop-atlas-a', x: 1734, y: 3118, w: 858, h: 408, tx: 0.7148, ty: 0.4976, ir: 0.062, hasIcon: true },
  admHideLogin: { atlas: 'desktop-atlas-b', x: 6, y: 6, w: 1190, h: 565, tx: 0.2419, ty: 0.5, ir: 0.1362, hasIcon: true },
  admHideServices: { atlas: 'desktop-atlas-b', x: 1202, y: 6, w: 1190, h: 565, tx: 0.0894, ty: 0.5281, ir: 0.045, hasIcon: true },
  admLinkToggle: { atlas: 'desktop-atlas-b', x: 2398, y: 6, w: 1190, h: 565, tx: 0.2346, ty: 0.4988, ir: 0.0495, hasIcon: true },
  admLicenseToggle: { atlas: 'desktop-atlas-b', x: 6, y: 577, w: 1190, h: 565, tx: 0.1934, ty: 0.4988, ir: 0.0495, hasIcon: true },
  admExportCsv: { atlas: 'desktop-atlas-b', x: 1202, y: 577, w: 1050, h: 499, tx: 0.5, ty: 0.0997, ir: 0.045, hasIcon: true },
  admFirebaseData: { atlas: 'desktop-atlas-b', x: 2258, y: 577, w: 1050, h: 499, tx: 0.3875, ty: 0.0997, ir: 0.045, hasIcon: true },
  admBackToRooms: { atlas: 'desktop-atlas-b', x: 6, y: 1148, w: 1050, h: 499, tx: 0.1472, ty: 0.0997, ir: 0.045, hasIcon: true },
  admUpdatePass: { atlas: 'desktop-atlas-b', x: 2048, y: 1148, w: 980, h: 466, tx: 0.4991, ty: 0.4981, ir: 0.1504, hasIcon: false },
  admExpenses: { atlas: 'desktop-atlas-b', x: 6, y: 1653, w: 980, h: 466, tx: 0.7045, ty: 0.4751, ir: 0.0752, hasIcon: true },
  admVouchers: { atlas: 'desktop-atlas-b', x: 992, y: 1653, w: 980, h: 466, tx: 0.558, ty: 0.4751, ir: 0.0752, hasIcon: true },
  admRevenues: { atlas: 'desktop-atlas-b', x: 1978, y: 1653, w: 980, h: 466, tx: 0.558, ty: 0.4751, ir: 0.0752, hasIcon: true },
  admHr: { atlas: 'desktop-atlas-b', x: 2964, y: 1653, w: 980, h: 466, tx: 0.558, ty: 0.4751, ir: 0.0752, hasIcon: true },
  admNetProfit: { atlas: 'desktop-atlas-b', x: 6, y: 2125, w: 980, h: 466, tx: 0.5473, ty: 0.4751, ir: 0.0752, hasIcon: true },
  admChooseLogo: { atlas: 'desktop-atlas-b', x: 992, y: 2125, w: 980, h: 466, tx: 0.5616, ty: 0.5005, ir: 0.1504, hasIcon: false },
  admQrSave: { atlas: 'desktop-atlas-b', x: 1978, y: 2125, w: 980, h: 466, tx: 0.6923, ty: 0.5005, ir: 0.0526, hasIcon: true },
  admAddPhotos: { atlas: 'desktop-atlas-b', x: 2964, y: 2125, w: 980, h: 466, tx: 0.5, ty: 0.5005, ir: 0.1504, hasIcon: false },
  admGpsBtn: { atlas: 'desktop-atlas-b', x: 6, y: 2597, w: 980, h: 466, tx: 0.9, ty: 0.8723, ir: 0.0526, hasIcon: true },
  admPinLocBtn: { atlas: 'desktop-atlas-b', x: 992, y: 2597, w: 980, h: 466, tx: 0.5, ty: 0.8723, ir: 0.0526, hasIcon: true },
  admSaveContact: { atlas: 'desktop-atlas-b', x: 1978, y: 2597, w: 980, h: 466, tx: 0.4993, ty: 0.5005, ir: 0.1504, hasIcon: false },
  rmSaveGuest: { atlas: 'desktop-atlas-b', x: 2964, y: 2597, w: 910, h: 432, tx: 0.1146, ty: 0.3062, ir: 0.045, hasIcon: false },
  rmCheckout: { atlas: 'desktop-atlas-b', x: 6, y: 3069, w: 910, h: 432, tx: 0.8824, ty: 0.8898, ir: 0.0992, hasIcon: false },
  rmExtendStay: { atlas: 'desktop-atlas-b', x: 922, y: 3069, w: 910, h: 432, tx: 0.1974, ty: 0.8898, ir: 0.049, hasIcon: true },
  rmGuestPass: { atlas: 'desktop-atlas-b', x: 1838, y: 3069, w: 910, h: 432, tx: 0.1235, ty: 0.5744, ir: 0.0674, hasIcon: true },
  rmReceipt: { atlas: 'desktop-atlas-b', x: 2754, y: 3069, w: 910, h: 432, tx: 0.7662, ty: 0.8898, ir: 0.045, hasIcon: true },
  rmConvertStay: { atlas: 'desktop-atlas-b', x: 6, y: 3507, w: 910, h: 432, tx: 0.3293, ty: 0.3062, ir: 0.045, hasIcon: true },
  rmSendInvoice: { atlas: 'desktop-atlas-b', x: 922, y: 3507, w: 910, h: 432, tx: 0.9288, ty: 0.8898, ir: 0.045, hasIcon: true },
  rmCancelRes: { atlas: 'desktop-atlas-b', x: 1838, y: 3507, w: 910, h: 432, tx: 0.7502, ty: 0.8898, ir: 0.045, hasIcon: true },
  rmConfirmClean: { atlas: 'desktop-atlas-b', x: 2754, y: 3507, w: 910, h: 432, tx: 0.2062, ty: 0.349, ir: 0.045, hasIcon: true },
};

export const MOBILE_CROPS: Record<string, GuideCropRect> = {
  offlineSync: { atlas: 'mobile-atlas-a', x: 6, y: 6, w: 780, h: 536, tx: 0.4487, ty: 0.1045, ir: 0.068, hasIcon: true },
  serviceBell: { atlas: 'mobile-atlas-a', x: 792, y: 6, w: 780, h: 536, tx: 0.3692, ty: 0.1045, ir: 0.068, hasIcon: true },
  themeToggle: { atlas: 'mobile-atlas-a', x: 1578, y: 6, w: 780, h: 536, tx: 0.2897, ty: 0.1045, ir: 0.068, hasIcon: true },
  langSwitch: { atlas: 'mobile-atlas-a', x: 2364, y: 6, w: 780, h: 536, tx: 0.2103, ty: 0.1045, ir: 0.068, hasIcon: true },
  refreshBtn: { atlas: 'mobile-atlas-a', x: 3150, y: 6, w: 780, h: 536, tx: 0.1308, ty: 0.1045, ir: 0.068, hasIcon: true },
  logoutBtn: { atlas: 'mobile-atlas-a', x: 6, y: 548, w: 780, h: 536, tx: 0.0513, ty: 0.1045, ir: 0.068, hasIcon: true },
  mobileSearch: { atlas: 'mobile-atlas-a', x: 792, y: 548, w: 780, h: 536, tx: 0.9321, ty: 0.8032, ir: 0.074, hasIcon: true },
  sidebarToggle: { atlas: 'mobile-atlas-a', x: 1578, y: 548, w: 780, h: 536, tx: 0.9321, ty: 0.3041, ir: 0.068, hasIcon: true },
  searchBox: { atlas: 'mobile-atlas-a', x: 2364, y: 548, w: 780, h: 536, tx: 0.4308, ty: 0.3097, ir: 0.12, hasIcon: false },
  companyFilter: { atlas: 'mobile-atlas-a', x: 3150, y: 548, w: 780, h: 536, tx: 0.4308, ty: 0.4813, ir: 0.058, hasIcon: true },
  roomTypeFilter: { atlas: 'mobile-atlas-a', x: 6, y: 1090, w: 780, h: 536, tx: 0.4308, ty: 0.653, ir: 0.058, hasIcon: true },
  roomCard: { atlas: 'mobile-atlas-a', x: 792, y: 1090, w: 780, h: 536, tx: 0.2205, ty: 0.3569, ir: 0.145, hasIcon: true },
  rmCheckin: { atlas: 'mobile-atlas-a', x: 1578, y: 1090, w: 760, h: 522, tx: 0.3278, ty: 0.8656, ir: 0.0597, hasIcon: true },
  floorView: { atlas: 'mobile-atlas-a', x: 2344, y: 1090, w: 744, h: 512, tx: 0.9282, ty: 0.8004, ir: 0.0625, hasIcon: true },
  allRooms: { atlas: 'mobile-atlas-a', x: 3094, y: 1090, w: 744, h: 512, tx: 0.9282, ty: 0.7668, ir: 0.0625, hasIcon: true },
  statusAvailable: { atlas: 'mobile-atlas-a', x: 6, y: 1632, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  statusOccupied: { atlas: 'mobile-atlas-a', x: 756, y: 1632, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  statusReserved: { atlas: 'mobile-atlas-a', x: 1506, y: 1632, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  statusCleaning: { atlas: 'mobile-atlas-a', x: 2256, y: 1632, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  statusMaintenance: { atlas: 'mobile-atlas-a', x: 3006, y: 1632, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  dueCheckout: { atlas: 'mobile-atlas-a', x: 6, y: 2150, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  transferGuest: { atlas: 'mobile-atlas-a', x: 756, y: 2150, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  transferRes: { atlas: 'mobile-atlas-a', x: 1506, y: 2150, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  groupCheckout: { atlas: 'mobile-atlas-a', x: 2256, y: 2150, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  archivedGroups: { atlas: 'mobile-atlas-a', x: 3006, y: 2150, w: 744, h: 512, tx: 0.9274, ty: 0.5, ir: 0.0625, hasIcon: true },
  hotelMap: { atlas: 'mobile-atlas-a', x: 6, y: 2668, w: 744, h: 512, tx: 0.6731, ty: 0.4981, ir: 0.062, hasIcon: true },
  dailyExpenses: { atlas: 'mobile-atlas-a', x: 756, y: 2668, w: 744, h: 512, tx: 0.6731, ty: 0.5914, ir: 0.062, hasIcon: true },
  adminConsoleBtn: { atlas: 'mobile-atlas-a', x: 1506, y: 2668, w: 744, h: 512, tx: 0.9385, ty: 0.4925, ir: 0.0739, hasIcon: true },
  guideBtn: { atlas: 'mobile-atlas-a', x: 2256, y: 2668, w: 744, h: 512, tx: 0.6731, ty: 0.7556, ir: 0.062, hasIcon: true },
  groupReport: { atlas: 'mobile-atlas-a', x: 3006, y: 2668, w: 744, h: 512, tx: 0.6731, ty: 0.4981, ir: 0.062, hasIcon: true },
  admExportCsv: { atlas: 'mobile-atlas-b', x: 6, y: 6, w: 780, h: 536, tx: 0.3282, ty: 0.1343, ir: 0.0672, hasIcon: true },
  admFirebaseData: { atlas: 'mobile-atlas-b', x: 792, y: 6, w: 780, h: 536, tx: 0.2051, ty: 0.1343, ir: 0.0672, hasIcon: true },
  admBackToRooms: { atlas: 'mobile-atlas-b', x: 1578, y: 6, w: 780, h: 536, tx: 0.0821, ty: 0.1343, ir: 0.0672, hasIcon: true },
  admUpdatePass: { atlas: 'mobile-atlas-b', x: 3150, y: 6, w: 780, h: 536, tx: 0.5, ty: 0.4981, ir: 0.1493, hasIcon: false },
  admExpenses: { atlas: 'mobile-atlas-b', x: 6, y: 548, w: 780, h: 536, tx: 0.8205, ty: 0.4991, ir: 0.0746, hasIcon: true },
  admVouchers: { atlas: 'mobile-atlas-b', x: 792, y: 548, w: 780, h: 536, tx: 0.8205, ty: 0.4991, ir: 0.0746, hasIcon: true },
  admRevenues: { atlas: 'mobile-atlas-b', x: 1578, y: 548, w: 780, h: 536, tx: 0.8205, ty: 0.4991, ir: 0.0746, hasIcon: true },
  admHr: { atlas: 'mobile-atlas-b', x: 2364, y: 548, w: 780, h: 536, tx: 0.8205, ty: 0.4991, ir: 0.0746, hasIcon: true },
  admNetProfit: { atlas: 'mobile-atlas-b', x: 3150, y: 548, w: 780, h: 536, tx: 0.8205, ty: 0.4991, ir: 0.0746, hasIcon: true },
  admHideLogin: { atlas: 'mobile-atlas-b', x: 6, y: 1090, w: 780, h: 536, tx: 0.141, ty: 0.4981, ir: 0.1642, hasIcon: true },
  admHideServices: { atlas: 'mobile-atlas-b', x: 792, y: 1090, w: 780, h: 536, tx: 0.1308, ty: 0.58, ir: 0.0493, hasIcon: true },
  admChooseLogo: { atlas: 'mobile-atlas-b', x: 1578, y: 1090, w: 780, h: 536, tx: 0.5705, ty: 0.4991, ir: 0.1493, hasIcon: false },
  admQrSave: { atlas: 'mobile-atlas-b', x: 2364, y: 1090, w: 780, h: 536, tx: 0.7806, ty: 0.4991, ir: 0.0522, hasIcon: true },
  admAddPhotos: { atlas: 'mobile-atlas-b', x: 3150, y: 1090, w: 780, h: 536, tx: 0.5, ty: 0.4991, ir: 0.1493, hasIcon: false },
  admGpsBtn: { atlas: 'mobile-atlas-b', x: 6, y: 1632, w: 780, h: 536, tx: 0.8769, ty: 0.8731, ir: 0.0522, hasIcon: true },
  admPinLocBtn: { atlas: 'mobile-atlas-b', x: 792, y: 1632, w: 780, h: 536, tx: 0.546, ty: 0.8731, ir: 0.0522, hasIcon: true },
  admSaveContact: { atlas: 'mobile-atlas-b', x: 1578, y: 1632, w: 780, h: 536, tx: 0.5, ty: 0.5009, ir: 0.1493, hasIcon: false },
  admLinkToggle: { atlas: 'mobile-atlas-b', x: 2364, y: 1632, w: 780, h: 536, tx: 0.1205, ty: 0.5009, ir: 0.0597, hasIcon: true },
  admLicenseToggle: { atlas: 'mobile-atlas-b', x: 3150, y: 1632, w: 780, h: 536, tx: 0.1205, ty: 0.5009, ir: 0.0597, hasIcon: true },
  rmConfirmRes: { atlas: 'mobile-atlas-b', x: 6, y: 2174, w: 760, h: 522, tx: 0.1536, ty: 0.8656, ir: 0.121, hasIcon: false },
  rmSaveGuest: { atlas: 'mobile-atlas-b', x: 772, y: 2174, w: 760, h: 522, tx: 0.8337, ty: 0.3509, ir: 0.0538, hasIcon: false },
  rmCheckout: { atlas: 'mobile-atlas-b', x: 1538, y: 2174, w: 760, h: 522, tx: 0.8284, ty: 0.8656, ir: 0.121, hasIcon: false },
  rmExtendStay: { atlas: 'mobile-atlas-b', x: 2304, y: 2174, w: 760, h: 522, tx: 0.3124, ty: 0.8656, ir: 0.0597, hasIcon: true },
  rmGuestPass: { atlas: 'mobile-atlas-b', x: 3070, y: 2174, w: 760, h: 522, tx: 0.1821, ty: 0.5632, ir: 0.0821, hasIcon: true },
  rmReceipt: { atlas: 'mobile-atlas-b', x: 6, y: 2702, w: 760, h: 522, tx: 0.6235, ty: 0.8656, ir: 0.0523, hasIcon: true },
  rmConvertStay: { atlas: 'mobile-atlas-b', x: 772, y: 2702, w: 760, h: 522, tx: 0.545, ty: 0.3509, ir: 0.0523, hasIcon: true },
  rmSendInvoice: { atlas: 'mobile-atlas-b', x: 1538, y: 2702, w: 760, h: 522, tx: 0.9103, ty: 0.8656, ir: 0.0523, hasIcon: true },
  rmCancelRes: { atlas: 'mobile-atlas-b', x: 2304, y: 2702, w: 760, h: 522, tx: 0.5953, ty: 0.8656, ir: 0.0523, hasIcon: true },
  rmConfirmClean: { atlas: 'mobile-atlas-b', x: 3070, y: 2702, w: 760, h: 522, tx: 0.8744, ty: 0.3883, ir: 0.0523, hasIcon: true },
};
export interface GuideItemMeta {
  id: string;
  section: GuideSectionId;
  onlyDevice?: GuideDevice;
}

export type GuideSectionId =
  | 'header'
  | 'sidebar'
  | 'search'
  | 'operations'
  | 'roomModal'
  | 'adminTools'
  | 'accounting'
  | 'settings';

export const GUIDE_ITEMS: GuideItemMeta[] = [
  // Header controls
  { id: 'offlineSync', section: 'header' },
  { id: 'serviceBell', section: 'header' },
  { id: 'themeToggle', section: 'header' },
  { id: 'langSwitch', section: 'header' },
  { id: 'refreshBtn', section: 'header' },
  { id: 'logoutBtn', section: 'header' },

  // Sidebar & Room statuses
  { id: 'mobileSearch', section: 'sidebar', onlyDevice: 'mobile' },
  { id: 'sidebarToggle', section: 'sidebar' },
  { id: 'floorView', section: 'sidebar' },
  { id: 'allRooms', section: 'sidebar' },
  { id: 'statusAvailable', section: 'sidebar' },
  { id: 'statusOccupied', section: 'sidebar' },
  { id: 'statusReserved', section: 'sidebar' },
  { id: 'statusCleaning', section: 'sidebar' },
  { id: 'statusMaintenance', section: 'sidebar' },
  { id: 'dueCheckout', section: 'sidebar' },

  // Search, Filters & Room Card
  { id: 'searchBox', section: 'search' },
  { id: 'companyFilter', section: 'search' },
  { id: 'roomTypeFilter', section: 'search' },
  { id: 'roomCard', section: 'search' },

  // Sidebar Operations
  { id: 'transferGuest', section: 'operations' },
  { id: 'transferRes', section: 'operations' },
  { id: 'groupCheckout', section: 'operations' },
  { id: 'archivedGroups', section: 'operations' },
  { id: 'groupReport', section: 'operations' },
  { id: 'hotelMap', section: 'operations' },
  { id: 'dailyExpenses', section: 'operations' },
  { id: 'adminConsoleBtn', section: 'operations' },
  { id: 'guideBtn', section: 'operations' },

  // Room Detail Modal
  { id: 'rmCheckin', section: 'roomModal' },
  { id: 'rmExtendStay', section: 'roomModal' },
  { id: 'rmSaveGuest', section: 'roomModal' },
  { id: 'rmReceipt', section: 'roomModal' },
  { id: 'rmCheckout', section: 'roomModal' },
  { id: 'rmGuestPass', section: 'roomModal' },
  { id: 'rmConfirmRes', section: 'roomModal' },
  { id: 'rmConvertStay', section: 'roomModal' },
  { id: 'rmSendInvoice', section: 'roomModal' },
  { id: 'rmCancelRes', section: 'roomModal' },
  { id: 'rmConfirmClean', section: 'roomModal' },

  // Admin Header & Tools
  { id: 'admExportCsv', section: 'adminTools' },
  { id: 'admFirebaseData', section: 'adminTools' },
  { id: 'admBackToRooms', section: 'adminTools' },
  { id: 'admUpdatePass', section: 'adminTools' },

  // Accounting & Reports Hub
  { id: 'admExpenses', section: 'accounting' },
  { id: 'admVouchers', section: 'accounting' },
  { id: 'admRevenues', section: 'accounting' },
  { id: 'admHr', section: 'accounting' },
  { id: 'admNetProfit', section: 'accounting' },

  // Settings, Branding, Location & License
  { id: 'admHideLogin', section: 'settings' },
  { id: 'admHideServices', section: 'settings' },
  { id: 'admChooseLogo', section: 'settings' },
  { id: 'admQrSave', section: 'settings' },
  { id: 'admAddPhotos', section: 'settings' },
  { id: 'admGpsBtn', section: 'settings' },
  { id: 'admPinLocBtn', section: 'settings' },
  { id: 'admSaveContact', section: 'settings' },
  { id: 'admLinkToggle', section: 'settings' },
  { id: 'admLicenseToggle', section: 'settings' },
];

export interface GuideItemText {
  title: string;
  desc: string;
  mobileDesc?: string;
}

export interface GuideLocaleBundle {
  dir: 'rtl' | 'ltr';
  isKurdish: boolean;
  headerTitle: string;
  headerSubtitle: string;
  searchPlaceholder: string;
  clearSearchLabel: string;
  allSectionsLabel: string;
  resultsSuffix: string;
  closeBtn: string;
  skipBtn: string;
  desktopLabel: string;
  mobileLabel: string;
  emptySearch: string;
  loadErrorText: string;
  retryBtn: string;
  prevBtn: string;
  nextBtn: string;
  zoomHint: string;
  sections: Record<GuideSectionId, string>;
  items: Record<string, GuideItemText>;
}

export function resolveInitialGuideLang(appLang: AppLanguage): GuideLang {
  if (appLang === 'en' || appLang === 'ckb' || appLang === 'kmr') return appLang;
  return 'ar';
}

export const GUIDE_LOCALES: Record<GuideLang, GuideLocaleBundle> = {
  ar: {
    dir: 'rtl',
    isKurdish: false,
    headerTitle: 'التعليمات والإرشادات',
    headerSubtitle: 'دليل بصري سريع لكل زر وأداة داخل النظام',
    searchPlaceholder: 'ابحث عن وظيفة أو زر...',
    clearSearchLabel: 'مسح البحث',
    allSectionsLabel: 'الكل',
    resultsSuffix: 'وظيفة',
    closeBtn: 'إغلاق',
    skipBtn: 'تخطي ومتابعة الإعداد',
    desktopLabel: 'نسخة الكمبيوتر',
    mobileLabel: 'نسخة الهاتف',
    emptySearch: 'لا توجد وظائف مطابقة للبحث.',
    loadErrorText: 'تعذّر تحميل صور الدليل الآن. تحقّق من الاتصال ثم أعد المحاولة.',
    retryBtn: 'إعادة المحاولة',
    prevBtn: 'السابق',
    nextBtn: 'التالي',
    zoomHint: 'اضغط على الصورة للتكبير',
    sections: {
      header: 'الشريط العلوي',
      sidebar: 'القائمة الجانبية وحالات الغرف',
      search: 'البحث والتصفية والغرف',
      operations: 'العمليات اليومية',
      roomModal: 'نافذة إدارة الغرفة',
      adminTools: 'أدوات لوحة الإدارة',
      accounting: 'الحسابات والتقارير',
      settings: 'الإعدادات والموقع والترخيص',
    },
    items: {
      offlineSync: {
        title: 'حالة الاتصال والمزامنة',
        desc: 'عرض حالة الإنترنت والعمليات المعلقة ومزامنتها فوراً.',
      },
      serviceBell: {
        title: 'طلبات النزلاء والإشعارات',
        desc: 'فتح قائمة طلبات الغرف الواردة والرد عليها مباشرة.',
      },
      themeToggle: {
        title: 'تبديل المظهر',
        desc: 'تغيير ألوان الواجهة بين الوضع الفاتح والداكن.',
      },
      langSwitch: {
        title: 'تغيير اللغة',
        desc: 'التبديل الفوري بين العربية والكوردية (سۆرانی وبادینی) والإنجليزية.',
      },
      refreshBtn: {
        title: 'تحديث البيانات',
        desc: 'إعادة جلب أحدث حالة للغرف والحجوزات من السيرفر.',
      },
      logoutBtn: {
        title: 'تسجيل الخروج',
        desc: 'إنهاء الجلسة الحالية والعودة إلى صفحة الفندق العامة.',
        mobileDesc: 'اضغط على الأيقونة الحمراء لإنهاء الجلسة الحالية.',
      },
      mobileSearch: {
        title: 'إظهار البحث والتصفية',
        desc: 'فتح أو إخفاء حقول البحث والتصفية في شاشة الهاتف.',
      },
      sidebarToggle: {
        title: 'طي وتوسيع القائمة',
        desc: 'تصغير القائمة الجانبية لتوسيع مساحة عرض الغرف.',
        mobileDesc: 'فتح القائمة الجانبية على الهاتف لعرض جميع الأزرار.',
      },
      floorView: {
        title: 'عرض حسب الطوابق',
        desc: 'تبديل عرض الغرف بين الشبكة العامة والتجميع حسب الطابق.',
      },
      allRooms: {
        title: 'جميع الغرف',
        desc: 'إلغاء التصفية وإظهار كامل غرف الفندق مع عددها الإجمالي.',
      },
      statusAvailable: {
        title: 'الغرف المتاحة',
        desc: 'عرض الغرف الفارغة والجاهزة للتسكين المباشر فقط.',
      },
      statusOccupied: {
        title: 'الغرف المشغولة',
        desc: 'عرض الغرف التي تضم نزلاء حالياً مع أسمائهم.',
      },
      statusReserved: {
        title: 'الغرف المحجوزة',
        desc: 'عرض الغرف التي تحتوي على حجوزات مسبقة مؤكدة.',
      },
      statusCleaning: {
        title: 'تحت التنظيف',
        desc: 'عرض الغرف الخارجة من الإقامة والتي تنتظر تأكيد النظافة.',
      },
      statusMaintenance: {
        title: 'تحت الصيانة',
        desc: 'عرض الغرف الموقوفة مؤقتاً للصيانة من قِبل الإدارة.',
      },
      dueCheckout: {
        title: 'مستحقة المغادرة',
        desc: 'تصفية الغرف التي يحين موعد مغادرتها اليوم أو المتأخرة.',
      },
      searchBox: {
        title: 'البحث الشامل',
        desc: 'البحث السريع باسم النزيل أو رقم الهاتف أو رقم الغرفة.',
      },
      companyFilter: {
        title: 'تصفية الشركات والكروبات',
        desc: 'عرض غرف شركة أو كروب سياحي محدد فقط.',
      },
      roomTypeFilter: {
        title: 'تصفية نوع الغرفة',
        desc: 'إظهار نوع محدد مثل مفردة أو مزدوجة أو VIP.',
      },
      roomCard: {
        title: 'بطاقة الغرفة',
        desc: 'اضغط على أي غرفة لفتح نافذة التسكين والحجز والتفاصيل.',
      },
      transferGuest: {
        title: 'نقل الزبون',
        desc: 'نقل الزبون المقيم من غرفته الحالية إلى غرفة أخرى بسهولة.',
      },
      transferRes: {
        title: 'نقل حجز مسبق',
        desc: 'نقل حجز قادم من غرفة إلى أخرى دون فقدان بياناته.',
      },
      groupCheckout: {
        title: 'إخلاء كروب',
        desc: 'تسجيل مغادرة جماعية لعدة غرف تابعة لنفس الكروب دفعة واحدة.',
      },
      archivedGroups: {
        title: 'أرشيف الكروبات',
        desc: 'استعراض وطباعة تفاصيل الكروبات والشركات المغادرة سابقاً.',
      },
      groupReport: {
        title: 'تقرير الكروب',
        desc: 'عرض وطباعة كشف الكروب عند اختيار شركة من التصفية.',
      },
      hotelMap: {
        title: 'حالة الفندق',
        desc: 'فتح ملخص شامل ومرئي لحالة جميع غرف الفندق وإشغالها.',
      },
      dailyExpenses: {
        title: 'مصاريف يومية',
        desc: 'تسجيل مصروف يومي سريع وطباعة سند الصرف مباشرة.',
      },
      adminConsoleBtn: {
        title: 'لوحة الإدارة',
        desc: 'إدارة الغرف (إضافة وتعديل وتحديد الطوابق وعرض الحالات بالأيقونات والألوان) والموظفين والصلاحيات والإعدادات والحسابات.',
      },
      guideBtn: {
        title: 'التعليمات والإرشادات',
        desc: 'فتح هذا الدليل المصوّر السريع في أي وقت للموظفين والإدارة.',
      },
      rmCheckin: {
        title: 'اعتماد التسكين',
        desc: 'تسجيل دخول النزيل وتحديد طريقة الدفع والخصم. تطلب العمليات المحمية رمز الموظف الحالي.',
      },
      rmExtendStay: {
        title: 'اعتماد التمديد',
        desc: 'تمديد الإقامة بزيادة عدد الليالي ليُعاد حساب تاريخ المغادرة والمجموع تلقائياً.',
      },
      rmSaveGuest: {
        title: 'حفظ تعديل النزيل',
        desc: 'تحديث بيانات النزيل أو الملاحظات دون إغلاق الإقامة.',
      },
      rmReceipt: {
        title: 'سند قبض',
        desc: 'إصدار أو طباعة وصل استلام دفعة مالية للنزيل.',
      },
      rmCheckout: {
        title: 'تصفية وإخلاء',
        desc: 'إنهاء إقامة النزيل وتصفية المتبقي أو الغرامات وطريقة الدفع ثم تحويل الغرفة للتنظيف.',
      },
      rmGuestPass: {
        title: 'خدمة الغرفة وإشعارات النزيل',
        desc: 'قسم مطوي افتراضياً يعرض رمز الغرفة؛ اضغط عليه لإرسال إشعار للنزيل أو تجديد الرمز أو نسخه.',
      },
      rmConfirmRes: {
        title: 'تثبيت الحجز المسبق',
        desc: 'حفظ حجز قادم بإدخال بيانات الزبون وتاريخي البداية والنهاية (تُحسب الليالي تلقائياً) وعدد النزلاء والعربون.',
      },
      rmConvertStay: {
        title: 'تحويل الحجز إلى تسكين',
        desc: 'نقل بيانات الحجز المسبق مباشرة إلى إقامة فعلية.',
      },
      rmSendInvoice: {
        title: 'إرسال فاتورة الحجز',
        desc: 'إصدار فاتورة الحجز وإرسالها للزبون عبر واتساب أو طباعتها.',
      },
      rmCancelRes: {
        title: 'إلغاء الحجز',
        desc: 'إزالة الحجز المسبق وإعادة الغرفة متاحة للحجز.',
      },
      rmConfirmClean: {
        title: 'تأكيد النظافة',
        desc: 'إنهاء حالة التنظيف وإرجاع الغرفة متاحة للتسكين.',
      },
      admExportCsv: {
        title: 'تصدير Excel',
        desc: 'تنزيل بيانات الفندق والغرف كملف جدول Excel.',
        mobileDesc: 'اضغط على أيقونة الجدول لتنزيل بيانات الفندق بصيغة Excel.',
      },
      admFirebaseData: {
        title: 'البيانات وتتبع العمليات',
        desc: 'مراجعة سجل العمليات ونسخ بيانات الفندق السحابية والتراجع عن آخر عملية مسموحة.',
        mobileDesc: 'اضغط على أيقونة قاعدة البيانات لمراجعة سجل العمليات أو التراجع.',
      },
      admBackToRooms: {
        title: 'العودة إلى لوحة الغرف',
        desc: 'الرجوع المباشر من لوحة الإدارة إلى شاشة الغرف.',
        mobileDesc: 'اضغط على أيقونة الشبكة للعودة إلى لوحة الغرف.',
      },
      admUpdatePass: {
        title: 'تغيير رمز المدير',
        desc: 'تغيير كلمة المرور الخاصة بدخول لوحة الإدارة.',
      },
      admExpenses: {
        title: 'إدارة المصاريف',
        desc: 'تسجيل ومراجعة جميع المصاريف والفئات والمقارنات.',
      },
      admVouchers: {
        title: 'السندات والوصولات',
        desc: 'إصدار سندات القبض الموقعة والرجوع إلى أرشيفها.',
      },
      admRevenues: {
        title: 'تقرير الإيرادات',
        desc: 'عرض إيرادات الصندوق والغرف وأداء كل موظف.',
      },
      admHr: {
        title: 'الموظفون والرواتب والسلف',
        desc: 'إدارة حسابات الموظفين وصلاحياتهم والرواتب الثابتة والسلف والإجازات الشهرية.',
      },
      admNetProfit: {
        title: 'صافي الأرباح',
        desc: 'تحديد نسبة الضريبة وحساب صافي الدخل وقائمة الأرباح والخسائر.',
      },
      admHideLogin: {
        title: 'إخفاء زر دخول الإدارة',
        desc: 'إخفاء زر الدخول من الواجهة العامة وإظهاره بـ 3 نقرات على الشعار.',
      },
      admHideServices: {
        title: 'إخفاء زر خدمات النزلاء',
        desc: 'يمكنك تفعيل هذه الميزة أو تعطيلها حسب رغبتك.',
      },
      admChooseLogo: {
        title: 'اختيار شعار الفندق',
        desc: 'رفع شعار الفندق ليظهر في الواجهة والفواتير.',
      },
      admQrSave: {
        title: 'توليد وحفظ QR الفندق',
        desc: 'إنشاء رمز QR لرابط الفندق وحفظه للطباعة على الوصولات.',
      },
      admAddPhotos: {
        title: 'إضافة صور الغرف والواجهة',
        desc: 'رفع صور الغرف والسلايدر للعرض في معرض الصفحة العامة للزوار.',
      },
      admGpsBtn: {
        title: 'تحديد موقعي GPS',
        desc: 'التقاط إحداثيات موقع الفندق الحالية تلقائياً.',
      },
      admPinLocBtn: {
        title: 'تثبيت الموقع',
        desc: 'حفظ رابط الخريطة لتضمينه في الموقع ورمز QR.',
      },
      admSaveContact: {
        title: 'حفظ معلومات التواصل',
        desc: 'تثبيت اسم الفندق والعنوان وأرقام الهواتف والبريد.',
      },
      admLinkToggle: {
        title: 'الرابط الخاص بالفندق',
        desc: 'إظهار أو إخفاء رابط الفندق المخصّص لنسخه ومشاركته مع الزوار.',
      },
      admLicenseToggle: {
        title: 'مدة التفعيل والترخيص',
        desc: 'إظهار أو إخفاء حالة التفعيل وعدد الأيام المتبقية.',
      },
    },
  },
  ckb: {
    dir: 'rtl',
    isKurdish: true,
    headerTitle: 'ڕێنمایی و فێرکاری',
    headerSubtitle: 'ڕێبەری خێرای بینراو بۆ هەموو دوگمە و ئامرازەکان',
    searchPlaceholder: 'گەڕان بۆ فرمان یان دوگمە...',
    clearSearchLabel: 'سڕینەوەی گەڕان',
    allSectionsLabel: 'هەموو',
    resultsSuffix: 'فرمان',
    closeBtn: 'داخستن',
    skipBtn: 'تێپەڕین و بەردەوامبوون',
    desktopLabel: 'وەشانی کۆمپیوتەر',
    mobileLabel: 'وەشانی مۆبایل',
    emptySearch: 'هیچ فرمانێک لەگەڵ گەڕانەکەدا ناگونجێت.',
    loadErrorText: 'بارکردنی وێنەکانی ڕێنمایی سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدەوە.',
    retryBtn: 'دووبارە هەوڵدانەوە',
    prevBtn: 'پێشوو',
    nextBtn: 'دواتر',
    zoomHint: 'بۆ گەورەکردن کرتە لە وێنەکە بکە',
    sections: {
      header: 'شریتی سەرەوە',
      sidebar: 'لیستی لایەن و دۆخی ژوورەکان',
      search: 'گەڕان و فلتەر و ژوورەکان',
      operations: 'کردارە ڕۆژانەکان',
      roomModal: 'پەنجەرەی بەڕێوەبردنی ژوور',
      adminTools: 'ئامرازەکانی بەڕێوەبردن',
      accounting: 'ژمێریاری و ڕاپۆرتەکان',
      settings: 'ڕێکخستن و شوێن و مۆڵەت',
    },
    items: {
      offlineSync: { title: 'دۆخی ئینتەرنێت و هاوکاتکردن', desc: 'پیشاندانی دۆخی پەیوەندی و هاوکاتکردنی کارە پاشەکەوتکراوەکان.' },
      serviceBell: { title: 'داواکاری میوان و ئاگادارکردنەوە', desc: 'کردنەوەی لیستی داواکارییەکانی ژوورەکان و وەڵامدانەوەیان.' },
      themeToggle: { title: 'گۆڕینی ڕووکار', desc: 'گۆڕینی ڕەنگی بەرنامە لە نێوان ڕووناک و تاریکدا.' },
      langSwitch: { title: 'گۆڕینی زمان', desc: 'گۆڕینی خێرا لە نێوان عەرەبی و کوردی (سۆرانی/بادینی) و ئینگلیزی.' },
      refreshBtn: { title: 'نوێکردنەوەی داتا', desc: 'هێنانەوەی دوایین دۆخی ژوور و حجزەکان لە سێرڤەر.' },
      logoutBtn: { title: 'دەرچوون', desc: 'کۆتاییهێنان بە دانیشتنی ئێستا و گەڕانەوە بۆ پەڕەی گشتی.', mobileDesc: 'کلیک لە ئایکۆنە سوورەکە بکە بۆ دەرچوون.' },
      mobileSearch: { title: 'پیشاندانی گەڕان', desc: 'کردنەوە یان شاردنەوەی گەڕان و فلتەر لە مۆبایل.' },
      sidebarToggle: { title: 'کۆکردنەوەی لیست', desc: 'بچووککردنەوەی لیستی لایەن بۆ فراوانکردنی ژوورەکان.', mobileDesc: 'کردنەوەی لیستی لایەن بۆ بینینی هەموو دوگمەکان.' },
      floorView: { title: 'پیشاندان بەپێی نهۆم', desc: 'گۆڕین لە نێوان شەبەکەی گشتی و پۆلێنکردنی نهۆمەکان.' },
      allRooms: { title: 'هەموو ژوورەکان', desc: 'لابردنی فلتەر و پیشاندانی تەواوی ژوورەکان.' },
      statusAvailable: { title: 'ژووری بەردەست', desc: 'پیشاندانی تەنها ئەو ژوورانەی بۆ نیشتەجێبوون ئامادەن.' },
      statusOccupied: { title: 'ژووری گیراو', desc: 'پیشاندانی ئەو ژوورانەی میوانیان تێدایە.' },
      statusReserved: { title: 'ژووری حجزکراو', desc: 'پیشاندانی ژوورەکانی خاوەن حجزی پێشوەخت.' },
      statusCleaning: { title: 'لە پاککردنەوەدا', desc: 'پیشاندانی ژوورە چاوەڕێکراوەکانی پاککردنەوە.' },
      statusMaintenance: { title: 'لە چاککردنەوەدا', desc: 'پیشاندانی ژوورە ڕاگیراوەکان بۆ چاککردنەوە.' },
      dueCheckout: { title: 'کاتی دەرچوون', desc: 'پیشاندانی ژوورەکانی دەرچوونی ئەمڕۆ یان دواکەوتوو.' },
      searchBox: { title: 'گەڕانی گشتی', desc: 'گەڕانی خێرا بە ناو یان ژمارەی مۆبایل یان ژمارەی ژوور.' },
      companyFilter: { title: 'فلتەری کۆمپانیا و گرووپ', desc: 'پیشاندانی تەنها ژوورەکانی گرووپ یان کۆمپانیایەک.' },
      roomTypeFilter: { title: 'فلتەری جۆری ژوور', desc: 'پیشاندانی جۆرێکی دیاریکراو وەک تاک یان دووانە.' },
      roomCard: { title: 'کارتی ژوور', desc: 'کلیک لە هەر ژوورێک بکە بۆ کردنەوەی وردەکاری و حجز.' },
      transferGuest: { title: 'گواستنەوەی میوان', desc: 'گواستنەوەی میوان بۆ ژوورێکی تر بە ئاسانی.' },
      transferRes: { title: 'گواستنەوەی حجز', desc: 'گواستنەوەی حجزی پێشوەخت بۆ ژوورێکی تر.' },
      groupCheckout: { title: 'دەرچوونی گرووپ', desc: 'دەرکردنی بەکۆمەڵی ژوورەکانی هەمان گرووپ.' },
      archivedGroups: { title: 'ئەرشیفی گرووپەکان', desc: 'بینین و چاپکردنی گرووپە دەرچووەکانی پێشوو.' },
      groupReport: { title: 'ڕاپۆرتی گرووپ', desc: 'بینین و چاپکردنی ڕاپۆرتی گرووپ دوای هەڵبژاردنی.' },
      hotelMap: { title: 'دۆخی هۆتێل', desc: 'کردنەوەی پوختەی دۆخی هەموو ژوورەکانی هۆتێل.' },
      dailyExpenses: { title: 'خەرجی ڕۆژانە', desc: 'تۆمارکردنی خەرجی ڕۆژانە و چاپکردنی پسوڵە.' },
      adminConsoleBtn: { title: 'بەڕێوەبردن', desc: 'بەڕێوەبردنی ژوورەکان (زیادکردن/دەستکاری/نهۆم)، کارمەند و دەسەڵاتەکان (تەواو، پێشوازی، پاککردنەوە، ژمێریار)، ڕێکخستن و ژمێریاری.' },
      guideBtn: { title: 'ڕێنمایی و فێرکاری', desc: 'کردنەوەی ڕێبەری بەکارهێنان لە هەر کاتێکدا.' },
      rmCheckin: { title: 'پەسەندکردنی نیشتەجێبوون', desc: 'تۆمارکردنی هاتن بە شێوەی پارەدان (کاش، FIB، Zaincash، Fastpay، Qcard) و داشکاندن. کردارە پارێزراوەکان تەنها کۆدی کارمەندی ئێستا داوا دەکەن (بێ لیستی ناو)، دوای ٣ هەوڵی هەڵە ٢٠ چرکە و دوای ٤ەم ٣٥ چرکە چاوەڕوانی و پاشان قفڵ.' },
      rmExtendStay: { title: 'درێژکردنەوەی مانەوە', desc: 'درێژکردنەوەی مانەوە بە زیادکردنی ژمارەی شەوەکان و نوێکردنەوەی بەرواری دەرچوون و کۆی گشتی بە خۆکاری.' },
      rmSaveGuest: { title: 'پاشەکەوتکردنی دەستکاری', desc: 'نوێکردنەوەی زانیارییەکانی میوان بێ داخستنی مانەوە.' },
      rmReceipt: { title: 'پسوڵەی وەرگرتن', desc: 'دەرکردن و چاپکردنی پسوڵەی پارەدان بۆ میوان.' },
      rmCheckout: { title: 'پاکتاو و دەرچوون', desc: 'کۆتاییهێنان بە مانەوە و پاکتاوی ماوە یان سزا و شێوەی پارەدان، پاشان ناردن بۆ پاککردنەوە.' },
      rmGuestPass: { title: 'خزمەتگوزاری ژوور و ئاگادارکردنەوە', desc: 'بەشێکی داخراوە کۆدی ژوور پیشان دەدات؛ کرتەی لەسەر بکە بۆ ناردنی ئاگادارکردنەوە یان نوێکردنەوە و کۆپیکردنی کۆد.' },
      rmConfirmRes: { title: 'جێگیرکردنی حجز', desc: 'پاشەکەوتکردنی حجزی پێشوەخت بە ناو و بەرواری دەستپێک و کۆتایی (شەوەکان بە خۆکاری دەژمێردرێن) و ژمارەی میوان و پێشەکی.' },
      rmConvertStay: { title: 'گۆڕین بۆ نیشتەجێبوون', desc: 'گۆڕینی حجزی پێشوەخت بۆ مانەوەی ڕاستەقینە.' },
      rmSendInvoice: { title: 'ناردنی پسوڵەی حجز', desc: 'ناردنی پسوڵەی حجز بە واتساپ یان چاپکردنی.' },
      rmCancelRes: { title: 'هەڵوەشاندنەوەی حجز', desc: 'لابردنی حجز و گەڕاندنەوەی ژوور بۆ بەردەست.' },
      rmConfirmClean: { title: 'دڵنیاکردنەوەی پاککردنەوە', desc: 'کۆتاییهێنان بە پاککردنەوە و ئامادەکردنی ژوور.' },
      admExportCsv: { title: 'هەناردەی Excel', desc: 'داگرتنی زانیارییەکانی هۆتێل بە فۆرماتی Excel.', mobileDesc: 'کلیک لە ئایکۆنی خشتە بکە بۆ داگرتنی Excel.' },
      admFirebaseData: { title: 'داتا و تۆماری کارەکان', desc: 'پێداچوونەوەی تۆماری کارەکان، داتای هەور، و گەڕاندنەوەی دوایین کردار.', mobileDesc: 'کلیک لە ئایکۆنی بنکەدراوە بکە بۆ تۆمار یان گەڕاندنەوە.' },
      admBackToRooms: { title: 'گەڕانەوە بۆ ژوورەکان', desc: 'گەڕانەوەی ڕاستەوخۆ بۆ شاشەی ژوورەکان.', mobileDesc: 'کلیک لە ئایکۆنی شەبەکە بکە بۆ گەڕانەوە.' },
      admUpdatePass: { title: 'نوێکردنەوەی وشەی نهێنی', desc: 'گۆڕینی وشەی نهێنی چوونەژوورەوەی بەڕێوەبەر.' },
      admExpenses: { title: 'بەڕێوەبردنی خەرجییەکان', desc: 'تۆمارکردن و پێداچوونەوەی هەموو خەرجییەکان.' },
      admVouchers: { title: 'پسوڵە و سەنەدەکان', desc: 'دەرکردن و ئەرشیفکردنی سەنەدە واژووکراوەکان.' },
      admRevenues: { title: 'ڕاپۆرتی داهات', desc: 'پیشاندانی داهاتی صندوق و ژوور و کارمەندەکان.' },
      admHr: { title: 'کارمەند و مووچە و سلفە', desc: 'بەڕێوەبردنی هەژمار و دەسەڵاتی کارمەندان، مووچە، سلفە، و مۆڵەتی مانگانە.' },
      admNetProfit: { title: 'قازانجی خاوێن', desc: 'دیاریکردنی ڕێژەی باج و ژماردنی داهاتی خاوێن و قازانج و زیان.' },
      admHideLogin: { title: 'شاردنەوەی دوگمەی بەڕێوەبردن', desc: 'شاردنەوەی دوگمە لە پەڕەی گشتی و دەرکەوتنی بە ٣ کلیک.' },
      admHideServices: { title: 'شاردنەوەی خزمەتگوزاری میوان', desc: 'دەتوانیت ئەم تایبەتمەندییە بەپێی ویستی خۆت چالاک یان ناچالاک بکەیت.' },
      admChooseLogo: { title: 'هەڵبژاردنی لۆگۆ', desc: 'بارکردنی لۆگۆی هۆتێل بۆ ڕووکار و پسوڵەکان.' },
      admQrSave: { title: 'دروستکردنی QR ی هۆتێل', desc: 'دروستکردن و پاشەکەوتکردنی کۆدی QR بۆ پسوڵەکان.' },
      admAddPhotos: { title: 'زیادکردنی وێنە', desc: 'بارکردنی وێنەی ژوور و سلایدەر بۆ گەلەری پەڕەی گشتی.' },
      admGpsBtn: { title: 'دۆزینەوەی شوێن GPS', desc: 'وەرگرتنی پۆوتانی شوێنی هۆتێل بە شێوەی خۆکار.' },
      admPinLocBtn: { title: 'جێگیرکردنی شوێن', desc: 'پاشەکەوتکردنی بەستەری نەخشە و کۆدی QR.' },
      admSaveContact: { title: 'پاشەکەوتکردنی پەیوەندی', desc: 'پاشەکەوتکردنی ناو و ناونیشان و ژمارە تەلەفۆنەکان.' },
      admLinkToggle: { title: 'بەستەری تایبەتی هۆتێل', desc: 'پیشاندان یان شاردنەوەی بەستەر بۆ کۆپیکردن.' },
      admLicenseToggle: { title: 'ماوەی چالاککردن و مۆڵەت', desc: 'پیشاندان یان شاردنەوەی ماوەی بەشداریکردن.' },
    },
  },
  kmr: {
    dir: 'rtl',
    isKurdish: true,
    headerTitle: 'ڕێنمایی و فێرکاری',
    headerSubtitle: 'ڕێبەرێ بلەز یێ دیتنێ بو هەمی دوگمە و ئامرازان',
    searchPlaceholder: 'لێگەریان ل فرمان یان دوگمێ...',
    clearSearchLabel: 'ژێبرنا لێگەریانێ',
    allSectionsLabel: 'هەمی',
    resultsSuffix: 'فرمان',
    closeBtn: 'گرتن',
    skipBtn: 'دەربازبوون و بەردەوامبوون',
    desktopLabel: 'وەشانێ کۆمپیوتەری',
    mobileLabel: 'وەشانێ مۆبایلێ',
    emptySearch: 'چو فرمان دگەل لێگەریانێ ناهێن.',
    loadErrorText: 'ئینانا وێنێن ڕێنماییێ ب سەرنەکەفت. هیڤیە دوبارە تاقی بکە.',
    retryBtn: 'دوبارە تاقیکردنەوە',
    prevBtn: 'بەرێ',
    nextBtn: 'پاشی',
    zoomHint: 'بو مەزنکرنێ ل وێنەی بدە',
    sections: {
      header: 'شریتا سەری',
      sidebar: 'لیستا لای و ڕەوشا ژووران',
      search: 'لێگەریان و فلتەر و ژوور',
      operations: 'کارێن ڕۆژانە',
      roomModal: 'پەنجەرا بڕێڤەبرنا ژوورێ',
      adminTools: 'ئامرازێن بڕێڤەبەریێ',
      accounting: 'ژمێریاری و ڕاپۆرت',
      settings: 'ڕێکخستن و جهـ و مۆلەت',
    },
    items: {
      offlineSync: { title: 'ڕەوشا ئینتەرنێت و هەڤدەمکرن', desc: 'نیشاندانا ڕەوشا پەیوەندیێ و هەڤدەمکرنا کاران.' },
      serviceBell: { title: 'داخوازێن مێهڤانان', desc: 'ڤەکرنا لیستا داخوازێن ژووران و بەرسڤدانا وان.' },
      themeToggle: { title: 'گوهۆڕینا ڕووکاری', desc: 'گوهۆڕینا ڕەنگی دناڤبەرا ڕۆن و تاری دا.' },
      langSwitch: { title: 'گوهۆڕینا زمانی', desc: 'گوهۆڕینا بلەز دناڤبەرا عەرەبی و کوردی (سۆرانی/بادینی) و ئینگلیزی.' },
      refreshBtn: { title: 'نویکرنا داتایان', desc: 'ئینانا نویترین ڕەوشا ژوور و حجزان ژ سێرڤەری.' },
      logoutBtn: { title: 'دەرکەفتن', desc: 'بداویئینانا ڤێ دانیشتنێ و زڤڕین بو پەڕێ گشتی.', mobileDesc: 'ل ئایکۆنا سۆر بدە بو دەرکەفتنێ.' },
      mobileSearch: { title: 'نیشاندانا لێگەریانێ', desc: 'ڤەکرن یان ڤەشارتنا لێگەریان و فلتەرێ ل موبایلێ.' },
      sidebarToggle: { title: 'کۆمکرنا لیستێ', desc: 'بچویککرنا لیستێ بو بەرفرەهکرنا ژووران.', mobileDesc: 'ڤەکرنا لیستا لای بو دیتنا هەمی دوگمان.' },
      floorView: { title: 'نیشاندان ل دووڤ قاتان', desc: 'گوهۆڕین دناڤبەرا شەبەکا گشتی و قاتان دا.' },
      allRooms: { title: 'هەمی ژوور', desc: 'لادانا فلتەرێ و نیشاندانا هەمی ژووران.' },
      statusAvailable: { title: 'ژوورێن بەردەست', desc: 'نیشاندانا تنێ وان ژوورێن بو ئاکنجیبوونێ ئامادە.' },
      statusOccupied: { title: 'ژوورێن گرتی', desc: 'نیشاندانا وان ژوورێن مێهڤان تێدا.' },
      statusReserved: { title: 'ژوورێن پێشگرتی', desc: 'نیشاندانا ژوورێن خودان حجزێن پێشوەخت.' },
      statusCleaning: { title: 'ل بن پاقژکرنێ', desc: 'نیشاندانا ژوورێن ل هیڤیا پاقژکرنێ.' },
      statusMaintenance: { title: 'ل بن چێکرنێ', desc: 'نیشاندانا ژوورێن راوەستاندی بو چێکرنێ.' },
      dueCheckout: { title: 'دەمێ دەرکەفتنێ', desc: 'نیشاندانا ژوورێن دەرکەفتنا ئەڤڕۆ یان گیرو.' },
      searchBox: { title: 'لێگەریانا گشتی', desc: 'لێگەریانا بلەز ب ناڤ یان تەلەفۆن یان ژمارا ژوورێ.' },
      companyFilter: { title: 'فلتەرا کومپانی و گروپان', desc: 'نیشاندانا تنێ ژوورێن گروپ یان کومپانیەکێ.' },
      roomTypeFilter: { title: 'فلتەرا جۆرێ ژوورێ', desc: 'نیشاندانا جۆرەکێ دیارکری وەک تاک یان دوو قەڕەوێڵە.' },
      roomCard: { title: 'کارتا ژوورێ', desc: 'ل هەر ژوورەکێ بدە بو ڤەکرنا هویرکاری و حجزێ.' },
      transferGuest: { title: 'ڤەگوهاستنا مێهڤانی', desc: 'ڤەگوهاستنا مێهڤانی بو ژوورەکا دی بساناهی.' },
      transferRes: { title: 'ڤەگوهاستنا حجزێ', desc: 'ڤەگوهاستنا حجزا پێشوەخت بو ژوورەکا دی.' },
      groupCheckout: { title: 'دەرکەفتنا گروپی', desc: 'دەرکەفتنا بکۆم یا ژوورێن هەمان گروپی.' },
      archivedGroups: { title: 'ئەرشیفێ گروپان', desc: 'دیتن و چاپکرنا گروپێن بەرێ دەرکەفتین.' },
      groupReport: { title: 'ڕاپۆرتا گروپی', desc: 'دیتن و چاپکرنا ڕاپۆرتا گروپی پشتی هەلبژارتنێ.' },
      hotelMap: { title: 'ڕەوشا هۆتێلێ', desc: 'ڤەکرنا کورتیا ڕەوشا هەمی ژوورێن هۆتێلێ.' },
      dailyExpenses: { title: 'خەرجیێن ڕۆژانە', desc: 'تۆمارکرنا خەرجیێن ڕۆژانە و چاپکرنا پسوڵێ.' },
      adminConsoleBtn: { title: 'بڕێڤەبەری', desc: 'بڕێڤەبرنا ژووران (زێدەکرن/دەستکاری/قات)، کارمەند و دەستویرییان (تمام، پێشوازی، پاقژکرن، ژمێریار)، ڕێکخستن و ژمێریاری.' },
      guideBtn: { title: 'ڕێنمایی و فێرکاری', desc: 'ڤەکرنا ڕێبەرێ بکارئینانێ ل هەر دەمەکی.' },
      rmCheckin: { title: 'پەسەندکرنا ئاکنجیبوونێ', desc: 'تۆمارکرنا هاتنێ ب ڕێکا پارەدانێ (نەقدی، FIB، Zaincash، Fastpay، Qcard) و داشکاندن. کارێن پاراستی بتنێ کۆدێ کارمەندێ نوکە داخواز دکەن (بێ لیستا ناڤان)، پشتی ٣ هەولێن شاش ٢٠ چرکە و پشتی ٤ێ ٣٥ چرکە چاڤەڕێبوون و پاشی قفل.' },
      rmExtendStay: { title: 'درێژکرنا مانێ', desc: 'درێژکرنا مانێ ب زێدەکرنا ژمارا شەڤان دا مێژوویا دەرکەفتنێ و حیساب ب خۆکار بهێنە نویکرن.' },
      rmSaveGuest: { title: 'پاراستنا گوهۆڕینان', desc: 'نویکرنا پێزانینێن مێهڤانی بێ گرتنا مانێ.' },
      rmReceipt: { title: 'پسوڵا وەرگرتنێ', desc: 'دەرکرن و چاپکرنا پسوڵا پارەدانێ بو مێهڤانی.' },
      rmCheckout: { title: 'پاکتاو و دەرکەفتن', desc: 'بداویئینانا مانێ و پاکتاوا ماوەی یان سزا و ڕێکا پارەدانێ و هنارتنا ژوورێ بو پاقژکرنێ.' },
      rmGuestPass: { title: 'خزمەتا ژوورێ و ئاگەهداریێن مێهڤانی', desc: 'بشەکێ گرتی یە کۆدێ ژوورێ نیشان ددەت؛ لێبدە بو هنارتنا ئاگەهداریێ یان نویکرن و کۆپیکرنا کۆدی.' },
      rmConfirmRes: { title: 'جێگیرکرنا حجزێ', desc: 'پاراستنا حجزا پێشوەخت ب ناڤ و مێژوویێن دەستپێک و داویێ (شەڤ ب خۆکار دهێنە هژمارتن) و ژمارا مێهڤانان و پێشەکی.' },
      rmConvertStay: { title: 'گوهۆڕین بو مانێ', desc: 'گوهۆڕینا حجزا پێشوەخت بو ئاکنجیبوونا ڕاستەقینە.' },
      rmSendInvoice: { title: 'هنارتنا پسوڵا حجزێ', desc: 'هنارتنا پسوڵا حجزێ ب واتساپ یان چاپکرنا وێ.' },
      rmCancelRes: { title: 'هەلوەشاندنا حجزێ', desc: 'لادانا حجزێ و زڤڕاندنا ژوورێ بو بەردەست.' },
      rmConfirmClean: { title: 'پەسەندکرنا پاقژیێ', desc: 'بداویئینانا پاقژکرنێ و ئامادەکرنا ژوورێ.' },
      admExportCsv: { title: 'هنارتنا Excel', desc: 'داگرتنا داتایێن هۆتێلێ ب فۆرماتا Excel.', mobileDesc: 'ل ئایکۆنا خشتەی بدە بو داگرتنا Excel.' },
      admFirebaseData: { title: 'داتا و تۆمارا کاران', desc: 'دیتنا تۆمارا کاران، داتایێن عەوری، و زڤڕاندنا دوماهیک کار.', mobileDesc: 'ل ئایکۆنا داتابەیسێ بدە بو تۆمار یان زڤڕاندن.' },
      admBackToRooms: { title: 'زڤڕین بو ژووران', desc: 'زڤڕینا ڕاستەوخۆ بو شاشا ژووران.', mobileDesc: 'ل ئایکۆنا شەبەکێ بدە بو زڤڕینێ.' },
      admUpdatePass: { title: 'نویکرنا پەیڤا نهێنی', desc: 'گوهۆڕینا پەیڤا نهێنی یا بڕێڤەبەری.' },
      admExpenses: { title: 'بڕێڤەبرنا خەرجیان', desc: 'تۆمارکرن و دیتنا هەمی خەرجیان.' },
      admVouchers: { title: 'پسوڵە و سەنەد', desc: 'دەرکرن و ئەرشیفکرنا سەنەدێن ئیمزاکری.' },
      admRevenues: { title: 'ڕاپۆرتا داهاتی', desc: 'نیشاندانا داهاتێ سندوقێ و ژوور و کارمەندان.' },
      admHr: { title: 'کارمەند و مووچە و سلفە', desc: 'بڕێڤەبرنا کارمەند و دەستویری و مووچە و سلفە و مۆلەتان.' },
      admNetProfit: { title: 'قازانجا خاوێن', desc: 'دیارکرنا ڕێژا باجێ و ژماردنا داهاتێ پاقژ و ژمێریاریێ.' },
      admHideLogin: { title: 'ڤەشارتنا دوگما بڕێڤەبەریێ', desc: 'ڤەشارتنا دوگما چوونێ ژ پەڕێ گشتی و دەرکەفتن ب ٣ کلیکان.' },
      admHideServices: { title: 'ڤەشارتنا خزمەتا مێهڤانان', desc: 'تۆ دشێی ڤێ تایبەتمەندیێ ل دویڤ حەزا خۆ چالاک یان نەچالاک بکەی.' },
      admChooseLogo: { title: 'هەلبژارتنا لۆگۆی', desc: 'بلندکرنا لۆگۆیێ هۆتێلێ بو ڕووکار و پسوڵان.' },
      admQrSave: { title: 'چێکرنا QR یا هۆتێلێ', desc: 'چێکرن و پاراستنا کۆدێ QR بو پسوڵان.' },
      admAddPhotos: { title: 'زێدەکرنا وێنان', desc: 'بلندکرنا وێنێن ژوور و سلایدەری بو گەلەریا پەڕێ گشتی.' },
      admGpsBtn: { title: 'دیتنا جهی GPS', desc: 'وەرگرتنا جهێ هۆتێلێ ب شێوەیێ خۆکار.' },
      admPinLocBtn: { title: 'جێگیرکرنا جهی', desc: 'پاراستنا لینکێ نەخشەی و کۆدێ QR.' },
      admSaveContact: { title: 'پاراستنا پەیوەندیێ', desc: 'پاراستنا ناڤ و ناونیشان و ژمارێن تەلەفۆنان.' },
      admLinkToggle: { title: 'لینکێ تایبەت یێ هۆتێلێ', desc: 'نیشاندان یان ڤەشارتنا لینکی بو کۆپیکرنێ.' },
      admLicenseToggle: { title: 'دەمێ چالاککرن و مۆلەتێ', desc: 'نیشاندان یان ڤەشارتنا دەمێ بەشداریکرنێ.' },
    },
  },
  en: {
    dir: 'ltr',
    isKurdish: false,
    headerTitle: 'Instructions & Guide',
    headerSubtitle: 'Quick visual reference for every button and tool',
    searchPlaceholder: 'Search a button or action...',
    clearSearchLabel: 'Clear search',
    allSectionsLabel: 'All',
    resultsSuffix: 'items',
    closeBtn: 'Close',
    skipBtn: 'Skip & Continue Setup',
    desktopLabel: 'Desktop View',
    mobileLabel: 'Mobile View',
    emptySearch: 'No matching actions found.',
    loadErrorText: 'Could not load guide images. Check your connection and try again.',
    retryBtn: 'Retry',
    prevBtn: 'Previous',
    nextBtn: 'Next',
    zoomHint: 'Tap image to zoom',
    sections: {
      header: 'Top Bar',
      sidebar: 'Sidebar & Room Statuses',
      search: 'Search, Filters & Rooms',
      operations: 'Daily Operations',
      roomModal: 'Room Management Window',
      adminTools: 'Admin Tools',
      accounting: 'Accounting & Reports',
      settings: 'Settings, Location & License',
    },
    items: {
      offlineSync: { title: 'Connection & Sync', desc: 'View internet status and sync queued offline actions immediately.' },
      serviceBell: { title: 'Guest Requests', desc: 'Open incoming room service requests and reply directly.' },
      themeToggle: { title: 'Theme Switch', desc: 'Toggle the interface between light and dark mode.' },
      langSwitch: { title: 'Language Switch', desc: 'Switch instantly between Arabic, Kurdish (Sorani/Badini), and English.' },
      refreshBtn: { title: 'Refresh Data', desc: 'Fetch the latest rooms and bookings from the server.' },
      logoutBtn: { title: 'Logout', desc: 'End the current session and return to the public page.', mobileDesc: 'Tap the red icon to end the current session.' },
      mobileSearch: { title: 'Show Search Filters', desc: 'Open or hide the search and filter fields on mobile.' },
      sidebarToggle: { title: 'Collapse Sidebar', desc: 'Shrink the sidebar to give more room to the grid.', mobileDesc: 'Open the mobile drawer to view all sidebar buttons.' },
      floorView: { title: 'View by Floor', desc: 'Switch between the flat room grid and grouped floor view.' },
      allRooms: { title: 'All Rooms', desc: 'Clear active filters and show every room with total count.' },
      statusAvailable: { title: 'Available Rooms', desc: 'Show only empty rooms ready for immediate check-in.' },
      statusOccupied: { title: 'Occupied Rooms', desc: 'Show rooms that currently have active guests.' },
      statusReserved: { title: 'Reserved Rooms', desc: 'Show rooms holding confirmed advance bookings.' },
      statusCleaning: { title: 'Cleaning Queue', desc: 'Show checked-out rooms waiting for cleaning confirmation.' },
      statusMaintenance: { title: 'Under Maintenance', desc: 'Show rooms temporarily closed for maintenance.' },
      dueCheckout: { title: 'Due Checkout', desc: 'Filter rooms scheduled to check out today or overdue.' },
      searchBox: { title: 'Global Search', desc: 'Quickly search by guest name, phone, or room number.' },
      companyFilter: { title: 'Company & Group Filter', desc: 'Display rooms belonging to one selected company or group.' },
      roomTypeFilter: { title: 'Room Type Filter', desc: 'Filter rooms by type such as single, double, or VIP.' },
      roomCard: { title: 'Room Card', desc: 'Tap any room card to open check-in, booking, and stay details.' },
      transferGuest: { title: 'Transfer Guest', desc: 'Move a staying guest smoothly to another available room.' },
      transferRes: { title: 'Transfer Booking', desc: 'Move an advance reservation to another room with all details.' },
      groupCheckout: { title: 'Group Checkout', desc: 'Check out multiple rooms in the same group at once.' },
      archivedGroups: { title: 'Archived Groups', desc: 'View and print reports for previously departed groups.' },
      groupReport: { title: 'Group Report', desc: 'Open and print the selected group summary report.' },
      hotelMap: { title: 'Hotel Status Map', desc: 'Open a compact visual overview of all room statuses.' },
      dailyExpenses: { title: 'Daily Expenses', desc: 'Record a quick daily expense and print the voucher.' },
      adminConsoleBtn: { title: 'Admin Console', desc: 'Manage rooms (add/edit/floors), staff & access roles (full, reception, housekeeping, accountant), settings, and accounting.' },
      guideBtn: { title: 'Instructions & Guide', desc: 'Open this quick visual guide anytime for staff and managers.' },
      rmCheckin: { title: 'Confirm Check-in', desc: 'Check the guest in with payment method (Cash, FIB, Zaincash, Fastpay, Qcard) and discount. Protected actions verify only the signed-in employee PIN (no dropdown); 3rd wrong attempt waits 20s, 4th waits 35s, then locks until re-entry.' },
      rmExtendStay: { title: 'Extend Stay', desc: 'Increase the number of nights so departure date and totals recalculate automatically.' },
      rmSaveGuest: { title: 'Save Guest Edit', desc: 'Update guest details or notes without closing the stay.' },
      rmReceipt: { title: 'Payment Receipt', desc: 'Issue or print a payment receipt voucher for the guest.' },
      rmCheckout: { title: 'Settle & Checkout', desc: 'Close the stay, settle any balance, fines, and payment method, then mark for cleaning.' },
      rmGuestPass: { title: 'Room Service & Guest Alerts', desc: 'Collapsed by default showing the room code; tap the row to send an alert, renew, or copy the code.' },
      rmConfirmRes: { title: 'Confirm Booking', desc: 'Save an advance booking with customer info, start/end dates (nights auto-calculated), guest count, and deposit.' },
      rmConvertStay: { title: 'Convert to Stay', desc: 'Turn an advance booking directly into an active check-in.' },
      rmSendInvoice: { title: 'Send Booking Invoice', desc: 'Send the booking invoice via WhatsApp or print it.' },
      rmCancelRes: { title: 'Cancel Booking', desc: 'Remove the advance booking and free the room again.' },
      rmConfirmClean: { title: 'Confirm Clean', desc: 'Finish cleaning and return the room to available status.' },
      admExportCsv: { title: 'Export Excel', desc: 'Download hotel rooms and records as an Excel spreadsheet.', mobileDesc: 'Tap the spreadsheet icon to download data as Excel.' },
      admFirebaseData: { title: 'Data & Operations Log', desc: 'Review the operations log, cloud hotel records, and undo the last reversible action.', mobileDesc: 'Tap the database icon to review the log or undo.' },
      admBackToRooms: { title: 'Back to Rooms', desc: 'Return directly from the Admin Console to the rooms grid.', mobileDesc: 'Tap the grid icon to return to the rooms screen.' },
      admUpdatePass: { title: 'Update Admin Password', desc: 'Change the password used to sign in to the Admin Console.' },
      admExpenses: { title: 'Manage Expenses', desc: 'Record, categorize, and compare all hotel expenses.' },
      admVouchers: { title: 'Receipt Vouchers', desc: 'Issue signed vouchers and browse the saved archive.' },
      admRevenues: { title: 'Revenues Report', desc: 'View cashbox, room, and staff revenue breakdowns.' },
      admHr: { title: 'Staff, Salaries & Advances', desc: 'Manage employee accounts, access roles, salaries, advances, and monthly leave.' },
      admNetProfit: { title: 'Net Profit', desc: 'Configure hotel tax %, income statement, and net profit/loss.' },
      admHideLogin: { title: 'Hide Admin Login Button', desc: 'Hide login on the public page; reveal with 3 logo taps.' },
      admHideServices: { title: 'Hide Guest Services', desc: 'You can enable or disable this feature as you prefer.' },
      admChooseLogo: { title: 'Hotel Logo', desc: 'Upload your hotel logo for the header and printed invoices.' },
      admQrSave: { title: 'Save Hotel QR Code', desc: 'Generate and save the hotel link QR code for receipts.' },
      admAddPhotos: { title: 'Add Photos', desc: 'Upload room and slider photos for the public home gallery.' },
      admGpsBtn: { title: 'Detect GPS Location', desc: 'Capture your hotel coordinates automatically via GPS.' },
      admPinLocBtn: { title: 'Pin Location', desc: 'Save the map link for the public page and location QR.' },
      admSaveContact: { title: 'Save Contact Info', desc: 'Save the hotel name, address, phone numbers, and email.' },
      admLinkToggle: { title: 'Unique Hotel Link', desc: 'Show or hide your hotel link for copying and sharing.' },
      admLicenseToggle: { title: 'Activation & License', desc: 'Show or hide license status and remaining active days.' },
    },
  },
};
