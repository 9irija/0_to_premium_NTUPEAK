import Link from "next/link";
import { requirePageRole } from "@/lib/auth/rbac";
import { getTrainingState } from "@/lib/services/training";
import { businessRules } from "@/lib/domain/config";
import { publicQuestions } from "@/lib/training/quiz";
import { SECURITY_INTRO, SECURITY_LESSONS, SECURITY_QUIZ } from "@/lib/training/security";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, PageHeader, StatusPill } from "@/components/ui/feedback";
import { buttonVariants } from "@/components/ui/button";
import { LessonCard, QuizForm } from "@/components/domain/training";

export default async function SecurityTrainingPage() {
  const user = await requirePageRole("FRESHER");
  const t = await getTrainingState(user.id);
  const remaining = SECURITY_LESSONS.length - t.securityLessonsDone.length;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title="Corporate security induction"
        description={SECURITY_INTRO}
        actions={
          <StatusPill
            ok={t.securityPassed}
            okLabel={`Passed · ${t.securityBest}%`}
            noLabel={`${t.securityLessonsDone.length}/${SECURITY_LESSONS.length} lessons done`}
          />
        }
      />
      <Alert tone="info" title="Sample policy">
        This induction reflects common practice at ISO 27001-certified outsourcing companies. Your
        project&apos;s NDA and the company&apos;s official security policies always take precedence.
      </Alert>
      {t.securityPassed && (
        <Alert tone="good" title="Security induction passed">
          The viva and the simulator are unlocked.{" "}
          <Link href="/fresher/training" className="font-medium underline">
            Continue to your domain track
          </Link>
          .
        </Alert>
      )}

      <nav aria-label="Lessons" className="flex flex-wrap gap-2 text-xs">
        {SECURITY_LESSONS.map((l, i) => (
          <a
            key={l.key}
            href={`#lesson-${l.key}`}
            className="rounded-full border border-line bg-white px-2.5 py-1 hover:bg-canvas"
          >
            {t.securityLessonsDone.includes(l.key) ? "✓ " : ""}
            {i + 1}. {l.title}
          </a>
        ))}
      </nav>

      {SECURITY_LESSONS.map((l, i) => (
        <LessonCard
          key={l.key}
          track="security"
          lesson={l}
          index={i}
          done={t.securityLessonsDone.includes(l.key)}
        />
      ))}

      <Card id="quiz">
        <CardHeader>
          <CardTitle>Security quiz</CardTitle>
          <CardDescription>
            {SECURITY_QUIZ.length} scenario questions. Pass mark {businessRules.training.securityPassMark}%.
            You can retake it; every attempt is recorded.
            {t.securityAttempts > 0 && ` Attempts so far: ${t.securityAttempts}, best ${t.securityBest}%.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {t.securityPassed ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm">You have passed the security quiz.</p>
              <Link href="/fresher/training" className={buttonVariants({ size: "sm" }) + " self-start"}>
                Back to training
              </Link>
            </div>
          ) : (
            <QuizForm
              track="security"
              questions={publicQuestions(SECURITY_QUIZ)}
              locked={remaining > 0}
              lockedReason={`Mark the remaining ${remaining} lesson${remaining === 1 ? "" : "s"} as done to unlock the quiz.`}
              passMark={businessRules.training.securityPassMark}
              lessonTitles={Object.fromEntries(SECURITY_LESSONS.map((l) => [l.key, l.title]))}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
