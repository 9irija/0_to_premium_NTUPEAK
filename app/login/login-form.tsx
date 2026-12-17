"use client";

import { useActionState, useState, useTransition } from "react";
import { loginAction, demoLoginAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

export function LoginForm({ demo }: { demo: boolean }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const [demoPending, startDemo] = useTransition();
  const [demoError, setDemoError] = useState<string>();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Use your email and password.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form action={action} className="flex flex-col gap-4">
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label="Password" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          {state?.error && <Alert tone="bad">{state.error}</Alert>}
          <Button type="submit" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        {demo && (
          <div className="border-t border-line pt-4">
            <p className="mb-2 text-sm font-medium">Demo accounts (one click)</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["FRESHER", "Linh · Fresher"],
                  ["MENTOR", "Minh · Mentor"],
                  ["ADMIN", "Admin · PM"],
                  ["STRUGGLING", "Tuan · Fresher needing support"],
                ] as const
              ).map(([role, label]) => (
                <Button
                  key={role}
                  type="button"
                  variant="secondary"
                  disabled={demoPending}
                  onClick={() =>
                    startDemo(async () => {
                      setDemoError((await demoLoginAction(role))?.error);
                    })
                  }
                  data-testid={`demo-${role.toLowerCase()}`}
                >
                  {label}
                </Button>
              ))}
            </div>
            {demoError && (
              <Alert tone="bad" className="mt-3">
                {demoError}
              </Alert>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
