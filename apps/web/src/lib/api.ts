const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('st_token');
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(error.error || `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// ── Auth ──────────────────────────────────────────────────────────────────
export const api = {
  auth: {
    register: (email: string, password: string) =>
      request<{ user: UserData; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    login: (email: string, password: string) =>
      request<{ user: UserData; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    me: () => request<{ user: UserData }>('/api/auth/me'),
    linkTelegram: (code: string) =>
      request<{ message: string }>('/api/auth/telegram/link', {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
  },

  // ── KOLs ────────────────────────────────────────────────────────────────
  kols: {
    list: (params?: { cursor?: string; limit?: number; search?: string }) => {
      const qs = new URLSearchParams();
      if (params?.cursor) qs.set('cursor', params.cursor);
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.search) qs.set('search', params.search);
      return request<KOLListResponse>(`/api/kols?${qs}`);
    },
    get: (id: string) => request<KOLDetailResponse>(`/api/kols/${id}`),
    wallets: (id: string) => request<{ data: WalletData[] }>(`/api/kols/${id}/wallets`),
    activity: (id: string, cursor?: string) => {
      const qs = cursor ? `?cursor=${cursor}` : '';
      return request<ActivityResponse>(`/api/kols/${id}/activity${qs}`);
    },
    create: (data: { name: string; twitterHandle?: string; mainWalletAddress: string }) =>
      request<KOLDetailResponse>('/api/kols', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    scan: (id: string) =>
      request<{ message: string; jobId: string }>(`/api/kols/${id}/scan`, {
        method: 'POST',
      }),
  },

  // ── Wallets ──────────────────────────────────────────────────────────────
  wallets: {
    get: (address: string) => request<WalletDetailResponse>(`/api/wallets/${address}`),
    graph: (address: string, depth = 3) =>
      request<GraphResponse>(`/api/wallets/${address}/graph?depth=${depth}`),
  },

  // ── Feed ─────────────────────────────────────────────────────────────────
  feed: {
    list: (params?: { kolId?: string; cursor?: string }) => {
      const qs = new URLSearchParams();
      if (params?.kolId) qs.set('kolId', params.kolId);
      if (params?.cursor) qs.set('cursor', params.cursor);
      return request<ActivityResponse>(`/api/feed?${qs}`);
    },
  },

  // ── Bundles ──────────────────────────────────────────────────────────────
  bundles: {
    list: () => request<{ data: BundleData[]; cursor: string | null; hasMore: boolean }>('/api/bundles'),
  },

  // ── Alerts ──────────────────────────────────────────────────────────────
  alerts: {
    list: () => request<{ data: AlertConfigData[] }>('/api/alerts'),
    create: (data: CreateAlertInput) =>
      request<AlertConfigData>('/api/alerts', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<{ message: string }>(`/api/alerts/${id}`, { method: 'DELETE' }),
  },
};

// ── Types mirrored from shared (avoid import issues in Next.js) ───────────
export interface UserData {
  id: string;
  email: string | null;
  telegramChatId: string | null;
  tier: 'FREE' | 'PRO' | 'ELITE' | 'FUND';
  createdAt: string;
}

export interface KOLSummary {
  id: string;
  name: string;
  twitterHandle: string | null;
  verified: boolean;
  walletCount: number;
  createdAt: string;
}

export interface KOLListResponse {
  data: KOLSummary[];
  cursor: string | null;
  hasMore: boolean;
}

export interface WalletData {
  address: string;
  type: 'MAIN' | 'SIDE' | 'FRESH' | 'UNKNOWN';
  confidenceScore: number;
  discoveryMethod: string | null;
  firstSeen: string;
  lastActive: string | null;
  solBalance: number;
}

export interface KOLDetailResponse {
  id: string;
  name: string;
  twitterHandle: string | null;
  verified: boolean;
  createdAt: string;
  wallets: WalletData[];
}

export interface WalletDetailResponse extends WalletData {
  kol: { id: string; name: string; twitterHandle: string | null } | null;
  fundedBy: Array<{ address: string; type: string; totalSol: number; transfers: number }>;
}

export interface TransactionData {
  signature: string;
  walletAddress: string;
  walletType?: string;
  type: string;
  tokenMint: string | null;
  amountSol: number | null;
  amountTokens: number | null;
  timestamp: string;
  block: string;
}

export interface ActivityResponse {
  data: TransactionData[];
  cursor: string | null;
  hasMore: boolean;
}

export interface BundleData {
  id: string;
  tokenMint: string;
  detectedAt: string;
  walletAddresses: string[];
  blockStart: string;
  blockEnd: string;
  confidenceScore: number;
}

export interface AlertConfigData {
  id: string;
  kolId: string | null;
  walletAddress: string | null;
  minSolThreshold: number;
  alertTypes: string[];
  active: boolean;
  createdAt: string;
}

export interface CreateAlertInput {
  kolId?: string;
  walletAddress?: string;
  minSolThreshold?: number;
  alertTypes: string[];
}

export interface GraphNode {
  id: string;
  attributes: {
    type: 'MAIN' | 'SIDE' | 'FRESH' | 'UNKNOWN';
    confidenceScore: number;
    kolName: string | null;
    solBalance: number;
  };
}

export interface GraphEdge {
  source: string;
  target: string;
  attributes: {
    type: string;
    totalSol: number;
    transfers: number;
  };
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
