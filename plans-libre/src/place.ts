export interface Place {
  lon: number; lat: number; name: string; detail?: string;
  category?: string;
  tags?: Record<string, string>;
}
