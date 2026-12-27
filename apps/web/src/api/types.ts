export type UserRole = 'CUSTOMER' | 'ADMIN' | 'DRIVER';

export type ShipmentStatus =
  | 'BOOKED'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CANCELLED';

export type VehicleType = 'BIKE' | 'VAN';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isDemo: boolean;
}

export interface AuthResponse {
  user: PublicUser;
  accessToken: string;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details: unknown;
    requestId: string;
  };
}

export interface Address {
  name: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
}

export interface Parcel {
  description: string;
  weightGrams: number;
}

export interface ShipmentDriverSummary {
  id: string;
  name: string;
  vehicleNumber: string;
}

export interface ShipmentActions {
  canAssign: boolean;
  canCancel: boolean;
  nextStatus: 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | null;
}

export interface Shipment {
  id: string;
  trackingNumber: string;
  status: ShipmentStatus;
  sender: Address;
  receiver: Address;
  parcel: Parcel;
  customer: { id: string; name: string };
  driver: ShipmentDriverSummary | null;
  expectedDeliveryAt: string;
  isDelayed: boolean;
  deliveredAt: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  actions: ShipmentActions;
}

export interface TrackingEvent {
  id: string;
  fromStatus: ShipmentStatus | null;
  toStatus: ShipmentStatus;
  driverName: string | null;
  actor: { name: string; role: UserRole };
  createdAt: string;
}

export interface ShipmentDetailResponse {
  shipment: Shipment;
  trackingEvents: TrackingEvent[];
}

export interface ShipmentListItem {
  id: string;
  trackingNumber: string;
  status: ShipmentStatus;
  senderCity: string;
  receiverName: string;
  receiverCity: string;
  customer: { id: string; name: string };
  driver: ShipmentDriverSummary | null;
  expectedDeliveryAt: string;
  isDelayed: boolean;
  deliveredAt: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DriverListItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  activeShipment: {
    id: string;
    trackingNumber: string;
    status: ShipmentStatus;
  } | null;
  isDemo: boolean;
  createdAt: string;
}

export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';

export interface NotificationItem {
  id: string;
  shipmentId: string;
  trackingNumber: string;
  type: string;
  toEmail: string;
  subject: string;
  body: string;
  status: NotificationStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  deliveryMode: 'REAL' | 'DEMO' | null;
  sentAt: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}
