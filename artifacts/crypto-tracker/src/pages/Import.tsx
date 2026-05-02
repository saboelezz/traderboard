import { useState, useRef } from "react";
import { useImportTrades } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSettings } from "@/lib/settings-context";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileText, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const CSV_TEMPLATE = `timestamp,asset,symbol,direction,quantity,entry_price,exit_price,fees,realized_pnl,remarks
2025-04-01T10:00:00Z,BTC,BTCUSDT,buy,0.1,63000,,5.04,,Initial position
2025-04-05T14:30:00Z,BTC,BTCUSDT,sell,0.1,65000,65000,5.20,194.76,Took profit`;

export default function Import() {
  const { t } = useSettings();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [csvData, setCsvData] = useState("");
  const [exchange, setExchange] = useState<"binance" | "bybit" | "okx" | "manual">("manual");
  const [instrumentType, setInstrumentType] = useState<"spot" | "futures" | "options">("spot");
  const [result, setResult] = useState<{ imported: number; failed: number; errors: string[] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importTrades = useImportTrades();

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => setCsvData(e.target?.result as string ?? "");
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleImport = () => {
    if (!csvData.trim()) {
      toast({ title: "No CSV data provided", variant: "destructive" });
      return;
    }
    importTrades.mutate(
      { data: { csvData, exchange, instrumentType } },
      {
        onSuccess: (res) => {
          setResult(res);
          qc.invalidateQueries();
          if (res.imported > 0) {
            toast({ title: `${t.import.success} ${res.imported} ${t.import.trades}` });
          }
        },
        onError: () => toast({ title: "Import failed", variant: "destructive" }),
      }
    );
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">{t.import.title}</h1>
        <p className="text-muted-foreground text-sm mt-1">{t.import.description}</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label className="text-xs mb-1.5 block">{t.import.exchange}</Label>
          <Select defaultValue="manual" onValueChange={(v) => setExchange(v as "binance" | "bybit" | "okx" | "manual")}>
            <SelectTrigger data-testid="import-exchange">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="binance">Binance</SelectItem>
              <SelectItem value="bybit">Bybit</SelectItem>
              <SelectItem value="okx">OKX</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs mb-1.5 block">{t.import.instrumentType}</Label>
          <Select defaultValue="spot" onValueChange={(v) => setInstrumentType(v as "spot" | "futures" | "options")}>
            <SelectTrigger data-testid="import-instrument-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="spot">Spot</SelectItem>
              <SelectItem value="futures">Futures</SelectItem>
              <SelectItem value="options">Options</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-accent/20 transition-colors"
        onClick={() => fileInputRef.current?.click()}
        data-testid="import-dropzone"
      >
        <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">{t.import.upload}</p>
        <p className="text-xs text-muted-foreground mt-1">CSV, Excel (.csv)</p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.txt"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          data-testid="import-file-input"
        />
      </div>

      <div>
        <Label className="text-xs mb-1.5 block">{t.import.csvData}</Label>
        <Textarea
          value={csvData}
          onChange={(e) => setCsvData(e.target.value)}
          placeholder={t.import.csvPlaceholder}
          className="font-mono text-xs min-h-40"
          data-testid="import-csv-textarea"
        />
      </div>

      <Button
        onClick={handleImport}
        disabled={importTrades.isPending || !csvData.trim()}
        className="w-full"
        data-testid="import-submit"
      >
        {importTrades.isPending ? t.import.importing : t.import.import}
      </Button>

      {result && (
        <div className="border border-border rounded-xl p-4 space-y-2" data-testid="import-result">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-semibold text-emerald-400">
              {t.import.success} {result.imported} {t.import.trades}
            </span>
          </div>
          {result.failed > 0 && (
            <div className="flex items-center gap-2">
              <XCircle className="w-4 h-4 text-red-400" />
              <span className="text-sm text-red-400">{result.failed} {t.import.failed}</span>
            </div>
          )}
          {result.errors.length > 0 && (
            <div className="mt-2 space-y-1">
              {result.errors.map((err, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Template */}
      <div className="bg-card border border-card-border rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-4 h-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold">{t.import.templateTitle}</h3>
        </div>
        <p className="text-xs text-muted-foreground mb-2">{t.import.templateDesc}</p>
        <pre className="text-xs font-mono bg-muted/50 rounded-lg p-3 overflow-x-auto text-muted-foreground">{CSV_TEMPLATE}</pre>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          {["timestamp", "asset", "symbol", "direction", "quantity", "entry_price", "exit_price (optional)", "fees", "realized_pnl (optional)", "remarks (optional)"].map((col) => (
            <div key={col} className="flex items-center gap-1">
              <span className="font-mono text-primary">{col}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
