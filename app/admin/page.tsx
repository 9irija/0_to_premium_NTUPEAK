import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/rbac";
import { STAGE_LABELS } from "@/lib/domain/config";
import {
  baselineTfad,
  OUTCOME_METRICS,
  qualityMetrics,
  simulatorValidation,
  stageFunnel,
  tfadByBatch,
  timePerStage,
  type OutcomeMetric,
} from "@/lib/domain/metrics";
import { describeCorrelation, mean } from "@/lib/domain/stats";
import { loadBatches, loadMetricsFreshers } from "@/lib/services/analytics";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, Stat } from "@/components/ui/feedback";
import { TfadBatchBars, SimpleBars } from "@/components/charts/bars";
import { ValidationScatter } from "@/components/charts/validation-scatter";
import { Filters } from "./filters";
import { BaselineForm } from "./baseline-form";
import { fmtNum } from "@/lib/utils";

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string; metric?: string }>;
}) {
  await requirePageRole("ADMIN");
  const sp = await searchParams;
  const metric = (sp.metric && sp.metric in OUTCOME_METRICS ? sp.metric : "composite") as OutcomeMetric;
  const batches = await loadBatches();
  const programme = batches.filter((b) => !b.isHistorical);
  const allFreshers = await loadMetricsFreshers();
  const freshers = sp.batch ? allFreshers.filter((f) => f.batchId === sp.batch) : allFreshers;
  const baseline = baselineTfad(batches);
  const byBatch = tfadByBatch(allFreshers, batches);
  const tfads = freshers.filter((f) => f.tfadDays !== null).map((f) => f.tfadDays!);
  const avgTfad = mean(tfads);
  const quality = qualityMetrics(freshers.flatMap((f) => f.tasks));
  const validation = simulatorValidation(freshers, metric);
  const funnel = stageFunnel(freshers);
  const time = timePerStage(freshers);
  const improvement = baseline && avgTfad ? Math.round(((baseline - avgTfad) / baseline) * 100) : null;
  const scenarioCount = await prisma.scenario.count({ where: { isActive: true } });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Programme analytics"
        description="Working days to first accepted client work, compared with the old time-based programme, customer-side quality, and whether the simulator predicts real-client readiness."
      />
      <Filters batches={programme.map((b) => ({ id: b.id, name: b.name }))} metrics={OUTCOME_METRICS} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Avg working days to first accepted client work"
          value={avgTfad !== null ? `${fmtNum(avgTfad)} days` : "–"}
          sub={`${tfads.length} fresher(s) delivered accepted client work`}
        />
        <Stat
          label="Baseline: old time-based programme"
          value={baseline !== null ? `${baseline} days` : "–"}
          sub="Mean of historical batches (editable below)"
        />
        <Stat
          label="Change vs baseline"
          value={improvement !== null ? `${improvement > 0 ? "−" : "+"}${Math.abs(improvement)}%` : "–"}
          sub={
            improvement !== null
              ? improvement > 0
                ? "Faster to first accepted deliverable"
                : "Slower than baseline"
              : ""
          }
        />
        <Stat
          label="Freshers in view"
          value={freshers.length}
          sub={`${scenarioCount} active scenario versions`}
        />
      </div>

      <section aria-labelledby="quality-h">
        <h2 id="quality-h" className="mb-3 text-lg font-semibold">
          Customer-side quality{" "}
          <span className="text-sm font-normal text-ink-muted">
            (co-lead and lead deliverables, n={quality.deliverables})
          </span>
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Avg review rounds" value={fmtNum(quality.avgReviewRounds)} sub="Target ≤ 2" />
          <Stat
            label="Escaped defects"
            value={`${quality.escapedMajor} major · ${quality.escapedMinor} minor`}
            sub="Reached the client"
          />
          <Stat
            label="First-pass acceptance"
            value={quality.firstPassRate !== null ? `${quality.firstPassRate}%` : "–"}
          />
          <Stat
            label="Avg client feedback"
            value={quality.avgFeedback !== null ? `${fmtNum(quality.avgFeedback)} / 5` : "–"}
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Working days to first accepted client work, per batch vs baseline</CardTitle>
            <CardDescription>Working days from start to the first accepted deliverable.</CardDescription>
          </CardHeader>
          <CardContent>
            <TfadBatchBars rows={byBatch} baseline={baseline} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Working days to first accepted client work, per fresher</CardTitle>
            <CardDescription>
              Freshers whose client work has been accepted{sp.batch ? " in this batch" : ""}; dashed line =
              baseline.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tfads.length === 0 ? (
              <EmptyState title="No fresher has delivered accepted client work yet" />
            ) : (
              <SimpleBars
                data={freshers
                  .filter((f) => f.tfadDays !== null)
                  .sort((a, b) => a.tfadDays! - b.tfadDays!)
                  .map((f) => ({ name: f.name.split(" ").slice(-1)[0]!, tfad: f.tfadDays }))}
                nameKey="name"
                dataKey="tfad"
                unit="days"
                title="Working days to first accepted client work, per fresher"
                baseline={baseline}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Simulator validation</CardTitle>
          <CardDescription>
            Does the Stage B simulator score predict real-client outcomes in Stage C? Spearman rank
            correlation, one point per fresher with all three modules judged and at least one delivered
            co-lead/lead task.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          {validation.enough ? (
            <ValidationScatter points={validation.points} yLabel={OUTCOME_METRICS[metric]} />
          ) : (
            <EmptyState title="Not enough data yet">
              {validation.n} fresher(s) have both simulator scores and real-client outcomes; at least{" "}
              {validation.minSampleSize} are needed before a correlation is meaningful.
            </EmptyState>
          )}
          <div className="flex flex-col gap-3">
            <Stat
              label="Spearman ρ"
              value={validation.rho !== null ? validation.rho.toFixed(2) : "–"}
              sub={
                validation.rho !== null
                  ? describeCorrelation(metric === "reviewRounds" ? -validation.rho : validation.rho) +
                    (metric === "reviewRounds" ? " (fewer rounds is better)" : "")
                  : "Needs more data"
              }
            />
            <Stat
              label="Sample size"
              value={`n = ${validation.n}`}
              sub={`Minimum ${validation.minSampleSize}`}
            />
            <Alert tone="info">
              Correlation is not causation, and small samples are noisy. Use this to decide whether simulator
              scores deserve weight in readiness decisions, and re-check every batch.
            </Alert>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Stage funnel</CardTitle>
            <CardDescription>Freshers who have reached each stage (current or beyond).</CardDescription>
          </CardHeader>
          <CardContent>
            <SimpleBars
              data={funnel.map((f) => ({
                stage: STAGE_LABELS[f.stage].replace("Stage ", ""),
                reached: f.reached,
                current: f.current,
              }))}
              nameKey="stage"
              dataKey="reached"
              title="Freshers reaching each stage"
              ordinal
              horizontal
              height={280}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Time spent per stage</CardTitle>
            <CardDescription>Average calendar days (ongoing stays counted up to today).</CardDescription>
          </CardHeader>
          <CardContent>
            <SimpleBars
              data={time.map((t) => ({ stage: t.stage, days: t.avgDays }))}
              nameKey="stage"
              dataKey="days"
              unit="days"
              title="Average days per stage"
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            Baseline: working days to first accepted client work in past (time-based) batches
          </CardTitle>
          <CardDescription>Editable. Changes are recorded in the audit log.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {batches
            .filter((b) => b.isHistorical)
            .map((b) => (
              <BaselineForm key={b.id} batchId={b.id} name={b.name} value={b.baselineTfadDays} />
            ))}
        </CardContent>
      </Card>
    </div>
  );
}
