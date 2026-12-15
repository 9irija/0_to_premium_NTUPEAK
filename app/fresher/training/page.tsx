import Link from "next/link";
import { requirePageRole } from "@/lib/auth/rbac";
import { getTrainingState } from "@/lib/services/training";
import { DOMAINS, getDomain } from "@/lib/training/domains";
import { SECURITY_INTRO, SECURITY_LESSONS } from "@/lib/training/security";
import { businessRules } from "@/lib/domain/config";
import { prisma } from "@/lib/db";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader, StatusPill } from "@/components/ui/feedback";
import { DomainPicker, TrainingStep } from "@/components/domain/training";

export default async function TrainingPage() {
  const user = await requirePageRole("FRESHER");
  const [t, me, vivaPassed] = await Promise.all([
    getTrainingState(user.id),
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { stage: true } }),
    prisma.judgement.count({ where: { userId: user.id, module: "A", passed: true, valid: true } }),
  ]);
  const track = getDomain(t.domain);
  const domainDone = Boolean(
    track && t.domainLessonsDone.length >= track.lessons.length && t.domainQuizPassed,
  );
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <PageHeader
        title="Stage A training"
        description="Start with corporate security, then learn the business domain of your project, then show what you know in the AI viva."
      />

      <TrainingStep
        n={1}
        title="Corporate security induction"
        description={`${SECURITY_LESSONS.length} short lessons and a quiz (pass mark ${businessRules.training.securityPassMark}%). Required before the viva and the simulator.`}
        status={
          <StatusPill
            ok={t.securityPassed}
            okLabel={`Passed · ${t.securityBest}%`}
            noLabel={`${t.securityLessonsDone.length}/${SECURITY_LESSONS.length} lessons`}
          />
        }
      >
        <p className="text-sm text-ink-muted">{SECURITY_INTRO}</p>
        <Link
          href="/fresher/training/security"
          className={
            buttonVariants({ size: "sm", variant: t.securityPassed ? "secondary" : "default" }) + " mt-3"
          }
          data-testid="open-security"
        >
          {t.securityPassed ? "Review security lessons" : "Start the security induction"}
        </Link>
      </TrainingStep>

      <TrainingStep
        n={2}
        title="Domain track"
        description="Each customer domain has its own rules, vocabulary and risks. Your mentor usually assigns the track that matches your project."
        status={
          track ? (
            <StatusPill
              ok={domainDone}
              okLabel={`${track.name} · complete`}
              noLabel={`${track.name} · ${t.domainLessonsDone.length}/${track.lessons.length} lessons`}
            />
          ) : (
            <StatusPill ok={false} noLabel="Not chosen" />
          )
        }
      >
        <DomainPicker
          current={t.domain}
          locked={!t.securityPassed || (me.stage !== "A" && Boolean(t.domain))}
          tracks={DOMAINS.map((d) => ({
            key: d.key,
            name: d.name,
            tagline: d.tagline,
            scenarios: d.scenarioSlugs.length,
          }))}
        />
        {track && (
          <Link
            href={`/fresher/training/${track.key}`}
            className={
              buttonVariants({ size: "sm", variant: domainDone ? "secondary" : "default" }) + " mt-3"
            }
          >
            {domainDone ? `Review the ${track.name} track` : `Continue the ${track.name} track`}
          </Link>
        )}
      </TrainingStep>

      <TrainingStep
        n={3}
        title="Stage A AI viva"
        description="An adaptive oral exam on company policy, core concepts, AI literacy and soft skills. Passing it moves you towards the simulator."
        status={<StatusPill ok={vivaPassed > 0} okLabel="Passed" noLabel="Not passed yet" />}
      >
        {t.securityPassed ? (
          <Link href="/fresher/viva" className={buttonVariants({ size: "sm", variant: "secondary" })}>
            Go to the viva
          </Link>
        ) : (
          <p className="text-sm text-ink-muted">Unlocks after the security induction.</p>
        )}
      </TrainingStep>
    </div>
  );
}
