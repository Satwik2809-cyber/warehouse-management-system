export type UserRole = "ADMIN" | "AUDITOR" | "TECHNICIAN";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  last_login: string | null;
  created_at: string;
  updated_at: string;
}

export type LocationType = "TRANSFER" | "STORAGE";
export type PalletStatus = "STORED" | "UNLOADED";
export type OperationType = "LOAD" | "UNLOAD";
export type ShuttleStatusType = "IDLE" | "BUSY" | "ERROR";

export interface Pallet {
  id: number;
  pallet_id: string;
  product_name: string;
  sku: string;
  category: string;
  quantity: number;
  status: PalletStatus;
  location_code: string | null;
  loaded_at: string;
  unloaded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WarehouseLocation {
  id: number;
  code: string;
  row: number;
  column: string;
  location_type: LocationType;
  is_occupied: boolean;
  current_pallet: Pallet | null;
  created_at: string;
}

export interface Shuttle {
  shuttle_id: string;
  status: ShuttleStatusType;
  current_operation: string;
  last_operation_at: string | null;
}

export interface ShuttleOperation {
  id: number;
  operation_id: string;
  shuttle_id: string;
  pallet_id: string;
  product_name: string;
  operation_type: OperationType;
  source_code: string;
  destination_code: string;
  status: "COMPLETED" | "FAILED";
  initiated_by_username: string;
  started_at: string;
  completed_at: string;
}

export interface StockMovement {
  id: number;
  operation_id: string;
  pallet_id: string;
  product_name: string;
  sku: string;
  operation_type: OperationType;
  source_code: string;
  destination_code: string;
  performed_by: number;
  performed_by_username: string;
  performed_by_role: UserRole;
  timestamp: string;
  status: "COMPLETED" | "FAILED";
  notes: string;
}

export interface WarehouseMapResponse {
  summary: {
    total_grid_locations: number;
    total_storage_locations: number;
    occupied_locations: number;
    available_locations: number;
    occupancy_percentage: number;
  };
  shuttle: Shuttle;
  last_shuttle_operation: ShuttleOperation | null;
  locations: WarehouseLocation[];
}

export interface DashboardResponse {
  kpis: {
    total_storage_locations: number;
    occupied_locations: number;
    available_locations: number;
    occupancy_percentage: number;
    total_active_pallets: number;
    today_loading_operations: number;
    today_unloading_operations: number;
    shuttle_status: ShuttleStatusType;
  };
  shuttle: Shuttle;
  row_utilization: Array<{
    row: string;
    occupied: number;
    available: number;
    capacity: number;
    utilization_pct: number;
  }>;
  category_breakdown: Array<{
    category: string;
    count: number;
  }>;
  recent_activity: StockMovement[];
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AnalyticsOverviewResponse {
  days: number;
  total_capacity: number;
  current_occupancy: number;
  available_capacity: number;
  occupancy_percentage: number;
  loading_activity: number;
  unloading_activity: number;
  total_operations: number;
  all_time_loads: number;
  all_time_unloads: number;
  category_distribution: Array<{ category: string; count: number }>;
}

export interface OccupancyHistoryPoint {
  date: string;
  occupied: number;
  available: number;
  occupancy_percentage: number;
  loads: number;
  unloads: number;
}

export interface AnalyticsOccupancyResponse {
  days: number;
  total_capacity: number;
  reconstructed: boolean;
  methodology_note: string;
  series: OccupancyHistoryPoint[];
}

export interface AnalyticsActivityResponse {
  days: number;
  daily_activity: Array<{
    date: string;
    loads: number;
    unloads: number;
    total: number;
  }>;
  top_operators: Array<{
    username: string;
    role: UserRole;
    operations: number;
  }>;
}
