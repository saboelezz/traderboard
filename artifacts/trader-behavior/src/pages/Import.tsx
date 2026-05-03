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
import { useI18n } from "@/lib/i18n";

export default function Import() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [result, setResult] = useState<{ imported: number; failed: number; errors: string[] } | null>(null);
  const importMutation = useImportTrades();

  const importSchema = z.object({
    exchange: z.nativeEnum(ImportTradesRequestExchange),
    instrumentType: z.nativeEnum(ImportTradesRequestInstrumentType),
    csvData: z.string().min(10, t("import.csvTooShort")),
  });

  const form = useForm<z.infer<typeof importSchema>>({
    resolver: zodResolver(importSchema),
    defaultValues: { exchange: "binance", instrumentType: "spot", csvData: "" }
  });

  const onSubmit = (data: z.infer<typeof importSchema>) => {
    setResult(null);
    importMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          setResult(res);
          toast({ title: t("import.complete"), description: `${res.imported} ${t("import.imported")}.` });
          if (res.failed === 0 && res.imported > 0) form.reset({ csvData: "" });
        },
        onError: () => {
          toast({ title: t("import.importFailed"), description: t("import.importFailedDesc"), variant: "destructive" });
        }
      }
    );
  };

  const csvValue = form.watch("csvData");
  const previewLines = csvValue ? csvValue.split("\n").slice(0, 3).join("\n") : "";

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("import.title")}</h1>
        <p className="text-muted-foreground">{t("import.subtitle")}</p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("import.pasteTitle")}</CardTitle>
              <CardDescription>{t("import.pasteDesc")}</CardDescription>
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
                          <FormLabel>{t("import.exchange")}</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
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
                          <FormLabel>{t("import.instrumentType")}</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="spot">{t("import.spot")}</SelectItem>
                              <SelectItem value="futures">{t("import.futures")}</SelectItem>
                              <SelectItem value="options">{t("import.options")}</SelectItem>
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
                        <FormLabel>{t("import.csvContent")}</FormLabel>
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
                      <p className="text-xs font-semibold mb-1 text-muted-foreground">{t("import.preview")}</p>
                      <pre className="text-[10px] overflow-x-auto whitespace-pre-wrap">{previewLines}</pre>
                    </div>
                  )}

                  <Button type="submit" className="w-full gap-2" disabled={importMutation.isPending}>
                    <FileUp className="h-4 w-4" />
                    {importMutation.isPending ? t("import.processing") : t("import.importBtn")}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          {result && (
            <Alert variant={result.failed > 0 ? "destructive" : "default"} className={result.failed === 0 ? "border-green-500 text-green-600 bg-green-500/10" : ""}>
              {result.failed === 0 ? <CheckCircle2 className="h-4 w-4 stroke-current" /> : <AlertCircle className="h-4 w-4" />}
              <AlertTitle>{result.failed === 0 ? t("import.success") : t("import.withErrors")}</AlertTitle>
              <AlertDescription className="mt-2 text-foreground">
                <p><strong>{result.imported}</strong> {t("import.imported")}.</p>
                {result.failed > 0 && <p><strong>{result.failed}</strong> {t("import.failed")}.</p>}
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
              <CardTitle className="text-lg">{t("import.instrTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-4 text-muted-foreground">
              <p>{t("import.instrText")}</p>

              <div className="space-y-2">
                <p className="font-medium text-foreground">{t("import.instrCols")}</p>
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
                {t("import.instrAuto")}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
