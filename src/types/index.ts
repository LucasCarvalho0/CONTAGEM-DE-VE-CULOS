export type ScanSource = 'INDUSTRIAL_SCANNER' | 'CAMERA';
export interface Rec { id: string; vin: string; blockName: string; sequenceNumber: number; scannedAt: string; scanSource: ScanSource }
export interface Summary { blockName: string; count: number }
export interface ActiveState {
  count: { id: string; status: string; startedAt: string } | null;
  batch: { id: string; blockName: string; startedAt: string } | null;
  stats: { batchVehicles: number; total: number; finishedBlocks: number };
  summary: Summary[];
}
export interface CountDetail {
  id: string; status: 'IN_PROGRESS' | 'COMPLETED'; startedAt: string; finishedAt: string | null;
  total: number; distinctBlocks: number; summary: Summary[];
  batches: { id: string; blockName: string; status: string; startedAt: string; finishedAt: string | null; vehicles: number }[];
}
export interface PendingScan {
  clientRequestId: string; rawContent: string; vin: string; scanSource: ScanSource;
  countSessionId?: string; blockBatchId?: string; blockName?: string;
  createdAt: number; status: 'pending' | 'rejected'; reason?: string;
}
