import { api } from "@/services/api";
import type {
  AnalyticsActivityResponse,
  AnalyticsOccupancyResponse,
  AnalyticsOverviewResponse,
  DashboardResponse,
  PaginatedResponse,
  Pallet,
  Shuttle,
  ShuttleOperation,
  StockMovement,
  User,
  UserRole,
  WarehouseLocation,
  WarehouseMapResponse,
} from "@/types/wms";

export interface LoadPalletPayload {
  pallet_id: string;
  product_name: string;
  sku: string;
  category: string;
  quantity: number;
  destination_code: string;
  notes?: string;
}

export interface UnloadPalletPayload {
  location_code?: string;
  pallet_id?: string;
  notes?: string;
}

export const wmsService = {
  async getWarehouseMap(): Promise<WarehouseMapResponse> {
    const res = await api.get<WarehouseMapResponse>("/warehouse/map/");
    return res.data;
  },

  async getDashboard(): Promise<DashboardResponse> {
    const res = await api.get<DashboardResponse>("/warehouse/dashboard/");
    return res.data;
  },

  async getLocationDetail(code: string): Promise<{
    location: WarehouseLocation;
    recent_movements: StockMovement[];
  }> {
    const res = await api.get(`/warehouse/locations/${encodeURIComponent(code)}/`);
    return res.data;
  },

  async loadPallet(payload: LoadPalletPayload) {
    const res = await api.post("/warehouse/load/", payload);
    return res.data;
  },

  async unloadPallet(payload: UnloadPalletPayload) {
    const res = await api.post("/warehouse/unload/", payload);
    return res.data;
  },

  async getPallets(params: {
    status?: string;
    search?: string;
    sku?: string;
    category?: string;
    location?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<Pallet>> {
    const res = await api.get<PaginatedResponse<Pallet>>("/warehouse/pallets/", { params });
    return res.data;
  },

  async getPalletDetail(idOrCode: string | number): Promise<{
    pallet: Pallet;
    movements: StockMovement[];
  }> {
    const res = await api.get(`/warehouse/pallets/${encodeURIComponent(String(idOrCode))}/`);
    return res.data;
  },

  async getMovements(params: {
    operation_type?: string;
    user?: string;
    pallet?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<StockMovement>> {
    const res = await api.get<PaginatedResponse<StockMovement>>("/warehouse/movements/", { params });
    return res.data;
  },

  async getShuttleStatus(): Promise<{
    shuttle: Shuttle;
    last_operation: ShuttleOperation | null;
  }> {
    const res = await api.get("/shuttle/status/");
    return res.data;
  },

  async getShuttleHistory(params: {
    operation_type?: string;
    pallet?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedResponse<ShuttleOperation>> {
    const res = await api.get<PaginatedResponse<ShuttleOperation>>("/shuttle/history/", { params });
    return res.data;
  },

  async getAnalyticsOverview(days: number): Promise<AnalyticsOverviewResponse> {
    const res = await api.get<AnalyticsOverviewResponse>("/analytics/overview/", { params: { days } });
    return res.data;
  },

  async getAnalyticsOccupancy(days: number): Promise<AnalyticsOccupancyResponse> {
    const res = await api.get<AnalyticsOccupancyResponse>("/analytics/occupancy/", { params: { days } });
    return res.data;
  },

  async getAnalyticsActivity(days: number): Promise<AnalyticsActivityResponse> {
    const res = await api.get<AnalyticsActivityResponse>("/analytics/activity/", { params: { days } });
    return res.data;
  },

  async getUsers(params: {
    search?: string;
    role?: string;
    is_active?: string;
  }): Promise<{ results: User[]; count: number }> {
    const res = await api.get<{ results: User[]; count: number }>("/accounts/users/", { params });
    return res.data;
  },

  async createUser(payload: {
    username: string;
    email: string;
    first_name?: string;
    last_name?: string;
    role: UserRole;
    password: string;
  }): Promise<User> {
    const res = await api.post<User>("/accounts/users/", payload);
    return res.data;
  },

  async updateUser(
    id: number,
    payload: Partial<Pick<User, "email" | "first_name" | "last_name" | "role" | "is_active">>
  ): Promise<User> {
    const res = await api.patch<User>(`/accounts/users/${id}/`, payload);
    return res.data;
  },

  async resetUserPassword(id: number, new_password: string): Promise<{ detail: string }> {
    const res = await api.post<{ detail: string }>(`/accounts/users/${id}/reset-password/`, {
      new_password,
    });
    return res.data;
  },

  async toggleUserActive(id: number, is_active: boolean): Promise<{ detail: string; user: User }> {
    const res = await api.post<{ detail: string; user: User }>(`/accounts/users/${id}/deactivate/`, {
      is_active,
    });
    return res.data;
  },
};
