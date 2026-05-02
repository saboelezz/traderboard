import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { FileUp, CheckCircle2, AlertCircle } from "lucide-react";
import { useImportTrades, ImportTradesRequestExchange, ImportTradesRequestInstrumentType } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";

const importSchema = z.object({
  exchange: z.nativeEnum(ImportTradesRequestExchange),
  instrumentType: z.nativeEnum(ImportTradesRequestInstrumentType),
  csvData: z.string().min(10, "CSV data is too short"),
});

export default function Import() {
  const { toast } = useToast();
  const [result, setResult] = useState<{ imported: number; failed: number; errors: string[] } | null>(null);
  const importMutation = useImportTrades();

  const form = useForm<z.infer<typeof importSchema>>({
    resolver: zodResolver(importSchema),
    defaultValues: {
      exchange: "binance",
      instrumentType: "spot",
      csvData: "",
    }
  });

  const onSubmit = (data: z.infer<typeof importSchema>) => {
    setResult(null);
    importMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          setResult(res);
          toast({
            title: "Import Complete",
            description: `Successfully imported ${res.imported} trades.`,
          });
          if (res.failed === 0 && res.imported > 0) {
            form.reset({ csvData: "" });
          }
        },
        onError: (err) => {
          toast({
            title: "Import Failed",
            description: "An error occurred during import.",
            variant: "destructive",
          });
        }
      }
    );
  };

  const csvValue = form.watch("csvData");
  const previewLines = csvValue ? csvValue.split("\n").slice(0, 3).join("\n") : "";

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Import Trades</h1>
        <p className="text-muted-foreground">Upload your exchange CSV exports to analyze your trading behavior.</p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Paste CSV Data</CardTitle>
              <CardDescription>Copy and paste the raw CSV data exported from your exchange.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="exchange"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Exchange</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select exchange" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="binance">Binance</SelectItem>
                              <SelectItem value="bybit">Bybit</SelectItem>
                              <SelectItem value="okx">OKX</SelectItem>
                              <SelectItem value="manual">Manual Format</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="instrumentType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Instrument Type</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="spot">Spot</SelectItem>
                              <SelectItem value="futures">Futures / Perps</SelectItem>
                              <SelectItem value="options">Options</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="csvData"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>CSV Content</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="timestamp,symbol,side,price,amount,fee..." 
                            className="font-mono text-xs min-h-[200px]" 
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {previewLines && (
                    <div className="p-3 bg-muted/30 rounded border border-border">
                      <p className="text-xs font-semibold mb-1 text-muted-foreground">Preview (first 3 lines):</p>
                      <pre className="text-[10px] overflow-x-auto whitespace-pre-wrap">{previewLines}</pre>
                    </div>
                  )}

                  <Button type="submit" className="w-full gap-2" disabled={importMutation.isPending}>
                    <FileUp className="h-4 w-4" />
                    {importMutation.isPending ? "Processing..." : "Import Data"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          {result && (
            <Alert variant={result.failed > 0 ? "destructive" : "default"} className={result.failed === 0 ? "border-green-500 text-green-600 bg-green-500/10" : ""}>
              {result.failed === 0 ? <CheckCircle2 className="h-4 w-4 stroke-current" /> : <AlertCircle className="h-4 w-4" />}
              <AlertTitle>{result.failed === 0 ? "Success" : "Completed with errors"}</AlertTitle>
              <AlertDescription className="mt-2 text-foreground">
                <p><strong>{result.imported}</strong> trades imported successfully.</p>
                {result.failed > 0 && <p><strong>{result.failed}</strong> records failed.</p>}
                {result.errors.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-xs space-y-1">
                    {result.errors.map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                )}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Instructions</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-4 text-muted-foreground">
              <p>Export your trade history from your exchange as a CSV file. Open it in a text editor and paste the contents here.</p>
              
              <div className="space-y-2">
                <p className="font-medium text-foreground">Standard Manual Format columns:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><code>timestamp</code> (ISO or YYYY-MM-DD HH:mm:ss)</li>
                  <li><code>symbol</code> (e.g. BTCUSDT)</li>
                  <li><code>direction</code> (buy/sell or open_long, close_long...)</li>
                  <li><code>positionSize</code> (amount)</li>
                  <li><code>entryPrice</code></li>
                  <li><code>exitPrice</code> (optional)</li>
                  <li><code>fees</code></li>
                  <li><code>realizedPnl</code> (optional)</li>
                </ul>
              </div>
              
              <div className="bg-primary/10 border border-primary/20 p-3 rounded text-foreground text-xs leading-relaxed">
                We automatically parse standard exports from Binance, Bybit, and OKX. Just select the correct exchange above.
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
