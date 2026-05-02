import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSettings } from "@/lib/settings-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { Shield, Globe, Palette, Bell, Info } from "lucide-react";
import type { Language } from "@/lib/i18n";
import type { UpdateSettingsRequest } from "@workspace/api-client-react";

export default function Settings() {
  const { t, setLanguage, setTheme, setPrivacyMode } = useSettings();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: settings } = useGetSettings({ query: { queryKey: getGetSettingsQueryKey() } });
  const updateSettings = useUpdateSettings();

  const [form, setForm] = useState<UpdateSettingsRequest>({
    language: "en",
    theme: "dark",
    currency: "USD",
    privacyMode: false,
    alertUnrealizedPnlThreshold: null,
    alertFundingCostThreshold: null,
  });

  useEffect(() => {
    if (settings) {
      setForm({
        language: settings.language as "en" | "es" | "ar",
        theme: settings.theme as "light" | "dark" | "high-contrast",
        currency: settings.currency,
        privacyMode: settings.privacyMode,
        alertUnrealizedPnlThreshold: settings.alertUnrealizedPnlThreshold ?? null,
        alertFundingCostThreshold: settings.alertFundingCostThreshold ?? null,
      });
    }
  }, [settings]);

  const handleSave = () => {
    updateSettings.mutate(
      { data: form },
      {
        onSuccess: (updated) => {
          setLanguage(updated.language as Language);
          setTheme(updated.theme as "light" | "dark" | "high-contrast");
          setPrivacyMode(updated.privacyMode);
          qc.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
          toast({ title: t.settings.saved });
        },
        onError: () => toast({ title: "Failed to save settings", variant: "destructive" }),
      }
    );
  };

  const Section = ({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) => (
    <div className="bg-card border border-card-border rounded-xl p-5">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
        <Icon className="w-4 h-4 text-primary" />
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold">{t.settings.title}</h1>

      <Section icon={Globe} title={t.settings.language}>
        <div>
          <Label className="text-xs mb-1.5 block">{t.settings.language}</Label>
          <Select value={form.language ?? "en"} onValueChange={(v) => setForm((f) => ({ ...f, language: v as "en" | "es" | "ar" }))}>
            <SelectTrigger data-testid="settings-language">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">{t.settings.languages.en}</SelectItem>
              <SelectItem value="es">{t.settings.languages.es}</SelectItem>
              <SelectItem value="ar">{t.settings.languages.ar}</SelectItem>
            </SelectContent>
          </Select>
          {form.language === "ar" && (
            <p className="text-xs text-muted-foreground mt-1.5">
              Selecting Arabic enables right-to-left (RTL) layout throughout the app.
            </p>
          )}
        </div>
        <div>
          <Label className="text-xs mb-1.5 block">{t.settings.currency}</Label>
          <Select value={form.currency ?? "USD"} onValueChange={(v) => setForm((f) => ({ ...f, currency: v }))}>
            <SelectTrigger data-testid="settings-currency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="USD">USD — US Dollar</SelectItem>
              <SelectItem value="EUR">EUR — Euro</SelectItem>
              <SelectItem value="GBP">GBP — British Pound</SelectItem>
              <SelectItem value="JPY">JPY — Japanese Yen</SelectItem>
              <SelectItem value="BTC">BTC — Bitcoin</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Section>

      <Section icon={Palette} title={t.settings.theme}>
        <div>
          <Label className="text-xs mb-1.5 block">{t.settings.theme}</Label>
          <div className="grid grid-cols-3 gap-2">
            {(["light", "dark", "high-contrast"] as const).map((theme) => (
              <button
                key={theme}
                data-testid={`theme-${theme}`}
                onClick={() => setForm((f) => ({ ...f, theme }))}
                className={`p-3 rounded-lg border text-xs font-medium transition-all ${
                  form.theme === theme
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                }`}
              >
                <div className="flex flex-col items-center gap-1.5">
                  <div className={`w-6 h-6 rounded-full ${
                    theme === "light" ? "bg-white border border-border" :
                    theme === "dark" ? "bg-slate-900" :
                    "bg-black border-2 border-yellow-400"
                  }`} />
                  {t.settings.themes[theme]}
                </div>
              </button>
            ))}
          </div>
          {form.theme === "high-contrast" && (
            <p className="text-xs text-muted-foreground mt-1.5">
              High contrast mode increases font sizes, uses bold labels, and maximizes color differentiation for accessibility.
            </p>
          )}
        </div>
      </Section>

      <Section icon={Shield} title={t.settings.privacy}>
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-sm">{t.settings.privacy}</Label>
            <p className="text-xs text-muted-foreground mt-0.5">{t.settings.privacyDesc}</p>
          </div>
          <Switch
            checked={form.privacyMode ?? false}
            onCheckedChange={(v) => setForm((f) => ({ ...f, privacyMode: v }))}
            data-testid="settings-privacy"
          />
        </div>
      </Section>

      <Section icon={Bell} title={t.settings.alerts}>
        <div>
          <Label className="text-xs mb-1.5 block">{t.settings.unrealizedAlert}</Label>
          <Input
            type="number"
            step="any"
            placeholder="e.g. 1000"
            value={form.alertUnrealizedPnlThreshold ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, alertUnrealizedPnlThreshold: e.target.value ? parseFloat(e.target.value) : null }))}
            data-testid="settings-unrealized-alert"
          />
          <p className="text-xs text-muted-foreground mt-1">Alert when unrealized PnL exceeds this threshold (absolute value).</p>
        </div>
        <div>
          <Label className="text-xs mb-1.5 block">{t.settings.fundingAlert}</Label>
          <Input
            type="number"
            step="any"
            placeholder="e.g. 50"
            value={form.alertFundingCostThreshold ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, alertFundingCostThreshold: e.target.value ? parseFloat(e.target.value) : null }))}
            data-testid="settings-funding-alert"
          />
          <p className="text-xs text-muted-foreground mt-1">Alert when daily funding costs exceed this amount.</p>
        </div>
      </Section>

      <Section icon={Info} title="Data & Privacy Notice">
        <div className="space-y-2 text-xs text-muted-foreground">
          <p>All your trade data is stored locally in this application's database. No data is shared with third parties.</p>
          <p>When connecting to exchanges (Binance, Bybit, OKX), only public API endpoints are used for price data — no authentication required.</p>
          <p>You can use this app entirely offline by importing trades manually via CSV without connecting to any exchange.</p>
          <p>API keys, if supported in future, will be stored encrypted on your device and never transmitted to our servers.</p>
        </div>
      </Section>

      <Button onClick={handleSave} disabled={updateSettings.isPending} className="w-full" data-testid="save-settings">
        {updateSettings.isPending ? t.settings.saving : t.settings.save}
      </Button>
    </div>
  );
}
