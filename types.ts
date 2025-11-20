export enum ExpedientValue {
  ADMINISTRATIVO = 'Administrativo',
  CONTABLE = 'Contable',
  LEGAL = 'Legal'
}

export interface InventoryHeader {
  unidadAdministrativa: string;
  dependencia: string;
  numeroOficio: string;
  fechaOficio: string;
  participantes: string; // Comma separated names
}

export interface InventoryRecord {
  id: string;
  numeroProgresivo: number;
  numeroExpediente: string;
  nombreExpediente: string;
  numeroCaja: string;
  valorDocumental: ExpedientValue;
  observaciones: string;
  // Inherited from Header for flattened export/view
  unidadAdministrativa: string;
  dependencia: string;
  numeroOficio: string;
  fechaOficio: string;
  participantes: string;
  timestamp: number;
}

export interface ExtractedTextResult {
  text: string;
}