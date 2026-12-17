import { NativeModule, requireNativeModule } from 'expo';

export interface ImportedPage {
  name: string;
  thumb: string;
  text: string;
  bytes: number;
}

declare class PaperworkNativeModule extends NativeModule {
  /** Opens the system document scanner. Empty array when the user cancels. */
  scan(pageLimit: number): Promise<string[]>;
  hasPendingScan(): boolean;
  /** Pages from a scan that completed after Android restarted the app. Returned once. */
  takePendingScan(): string[];
  importPage(sourceUri: string, baseName: string): Promise<ImportedPage>;
  discardSource(uri: string): void;
  openPage(relativeName: string): Promise<string>;
  clearPlainCache(): void;
  sweepCaches(): void;
  sweepOrphans(keepDocIds: string[]): Promise<number>;
  deleteDocumentFiles(docId: string): Promise<void>;
  wipeVault(): Promise<void>;
  exportPage(relativeName: string, fileName: string): Promise<string>;
  exportPdf(relativeNames: string[], fileName: string): Promise<string>;
  setSecure(secure: boolean): void;
  /** Copy text marked as private, so the keyboard and the clipboard pop-up do not show it (Android 13+). */
  copySensitive(text: string): void;
  /** Snapshot for the "Coming up" home-screen widget. */
  setWidgetData(json: string, locked: boolean): void;
  /** Add Scan and Import to the launcher icon's long-press menu. */
  installShortcuts(): boolean;
  /** Android's "Save to" screen. Null when cancelled. */
  pickBackupDestination(name: string): Promise<string | null>;
  /** Android's file picker. Null when cancelled. */
  pickBackupFile(): Promise<string | null>;
  /** Writes the backup zip: the data JSON plus every named page, decrypted from the vault. */
  exportBackup(uri: string, dataJson: string, pageNames: string[], password: string | null): Promise<{ pages: number; missing: number }>;
  /** Returns the backup's data JSON. Rejects with ERR_NEEDS_PASSWORD or ERR_WRONG_PASSWORD. */
  inspectBackup(uri: string, password: string | null): Promise<string>;
  /** Stores the pages of these documents in this phone's vault. Returns how many files were restored. */
  restoreBackupPages(uri: string, password: string | null, docIds: string[]): Promise<number>;
}

export default requireNativeModule<PaperworkNativeModule>('PaperworkNative');
