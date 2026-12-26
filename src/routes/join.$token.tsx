import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { RequireSignIn } from "@/components/RequireSignIn";
import { JoinInvite } from "@/components/share/JoinInvite";
import { SignedOutInvite } from "@/components/share/SignedOutInvite";

export const Route = createFileRoute("/join/$token")({
  // The address is the key to the trip, so search engines are asked not to list it.
  head: () => ({
    meta: [{ title: "Join a trip · Wayfare" }, { name: "robots", content: "noindex" }],
  }),
  component: JoinScreen,
});

function JoinScreen() {
  const { token } = Route.useParams();
  return (
    <RequireSignIn
      guest={() => (
        <Page title="Trip invite">
          <SignedOutInvite key={token} token={token} />
        </Page>
      )}
    >
      {() => (
        <Page title="Join a trip">
          <JoinInvite key={token} token={token} />
        </Page>
      )}
    </RequireSignIn>
  );
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+var(--safe-top))]">
      <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}
