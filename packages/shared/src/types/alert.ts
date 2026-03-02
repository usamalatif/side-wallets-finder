export type AlertType = 'new_side_wallet' | 'trade' | 'bundle';

export interface AlertConfigData {
  id: string;
  userId: string;
  kolId: string | null;
  walletAddress: string | null;
  minSolThreshold: number;
  alertTypes: AlertType[];
  active: boolean;
  createdAt: string;
}
