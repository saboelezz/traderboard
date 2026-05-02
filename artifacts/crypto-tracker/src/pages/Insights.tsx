import { useGetInsights } from "@workspace/api-client-react";
import { useSettings } from "@/lib/settings-context";
import { cn } from "@/lib/utils";
import { BarChart2, Target, AlertTriangle, Zap, Info } from "lucide-react";

const insightIcons = {
  trend: BarChart2,
  behavior: Target,
  risk: AlertTriangle,
  opportunity: Zap,
};

const severityStyles = {
  info: "border-blue-400/30 bg-blue-400/5",
  warning: "border-amber-400/30 bg-amber-400/5",
  positive: "border-emerald-400/30 bg-emerald-400/5",
};

const severityBadge = {
  info: "bg-blue-400/15 text-blue-400",
  warning: "bg-amber-400/15 text-amber-400",
  positive: "bg-emerald-400/15 text-emerald-400",
};

const severityIconColors = {
  info: "text-blue-400",
  warning: "text-amber-400",
  positive: "text-emerald-400",
};

export default function Insights() {
  const { t } = useSettings();
  const { data, isLoading } = useGetInsights();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.insights.title}</h1>
        {data?.generatedAt && (
          <p className="text-xs text-muted-foreground mt-1">
            {t.insights.generatedAt} {new Date(data.generatedAt).toLocaleTimeString()}
          </p>
        )}
      </div>

      {isLoading ? (
        <div className="text-center text-muted-foreground py-16">{t.common.loading}</div>
      ) : !data?.insights?.length ? (
        <div className="text-center text-muted-foreground py-16 border border-dashed border-border rounded-xl">
          {t.insights.noInsights}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.insights.map((insight) => {
            const Icon = insightIcons[insight.type as keyof typeof insightIcons] ?? Info;
            const style = severityStyles[insight.severity as keyof typeof severityStyles] ?? severityStyles.info;
            const badge = severityBadge[insight.severity as keyof typeof severityBadge] ?? severityBadge.info;
            const iconColor = severityIconColors[insight.severity as keyof typeof severityIconColors] ?? "text-blue-400";
            return (
              <div key={insight.id} className={cn("border rounded-xl p-5", style)} data-testid={`insight-card-${insight.id}`}>
                <div className="flex items-start gap-3">
                  <div className={cn("p-2 rounded-lg bg-background/50 flex-shrink-0")}>
                    <Icon className={cn("w-5 h-5", iconColor)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-semibold text-sm">{insight.title}</span>
                      <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium capitalize", badge)}>
                        {insight.type}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{insight.description}</p>
                    {insight.metric && insight.metricValue && (
                      <div className="mt-3 flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{insight.metric}:</span>
                        <span className={cn("text-sm font-bold font-mono px-2 py-0.5 rounded-md", badge)}>
                          {insight.metricValue}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
