import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { ExternalLink } from "@/components/ExternalLink";

/** Where people can reach whoever runs this copy of Wayfare. */
const CONTACT_URL = "https://github.com/Desmond0212/wayfare-multi-trip/issues";
const UPDATED = "26 December 2026";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy · Wayfare" }] }),
  component: Privacy,
});

function Privacy() {
  return (
    <div className="px-5 pb-12 pt-[calc(1.25rem+var(--safe-top))]">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Wayfare
      </Link>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Privacy</h1>
      <p className="mt-1 text-sm text-muted-foreground">Last updated {UPDATED}</p>

      <div className="mt-6 space-y-6 text-[15px] leading-relaxed">
        <p>
          Wayfare is a free trip planner. It has no ads, sells nothing and doesn&apos;t track you.
          This page says what it keeps and why.
        </p>

        <Part title="What Wayfare keeps">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>From your Google account:</strong> your name, email address and profile
              picture, and Google&apos;s id for your account. Wayfare never sees your Google
              password and asks for nothing else.
            </li>
            <li>
              <strong>What you put in:</strong> your trips, with their places, days, notes,
              comments, checklists and the photos you add. That includes how you chose to travel
              between two stops.
            </li>
            <li>
              <strong>Arrival cards you save:</strong> the QR code, PDF or reference number, the
              name you give the card and the arrival date. These often show passport details, so
              save one only if you&apos;re comfortable with Wayfare storing it. Wayfare&apos;s
              operator can technically reach stored files, as with any hosted service.
            </li>
            <li>
              <strong>Your settings:</strong> home currency, starred places and walking limit.
            </li>
            <li>
              <strong>A sign-in cookie</strong> that keeps you signed in. It is the only cookie, and
              Wayfare stores only a scrambled (hashed) copy of it.
            </li>
          </ul>
          <p>
            Your phone or browser also keeps a copy of your trips and saved arrival cards so they
            work offline. Signing out removes it. What stays is your choice of light or dark mode,
            and your Wayfare account&apos;s id, which lets the next person&apos;s sign-in clear
            anything left behind.
          </p>
          <p>
            The passport, contact and travel details you type to prepare an arrival card are kept
            only on that device. They are never sent to Wayfare, and signing out removes them.
            Health and criminal-record questions are explained but never recorded.
          </p>
        </Part>

        <Part title="Who can see it">
          <p>
            A trip is private until you share it. People you invite see that trip, including your
            name and picture, and can change it if you gave them &quot;can edit&quot;. Your private
            checklist stays yours. Nobody else sees your email address.
          </p>
          <p>
            If an admin of the group makes a view-only link, anyone who has that link can see the
            trip&apos;s dates, plan, places, notes and photos, and that admin&apos;s name (or the
            main admin&apos;s, once that person has left the group), without an account. They
            don&apos;t see who else is on the trip, comments, checklists or arrival cards. Wayfare
            keeps nothing about people who look this way; their own browser keeps the link, their
            stars and a copy of the trip until they remove it under More. When an admin turns the
            link off, the trip closes on their screen within about half a minute, or the next time
            their device is online, and the copy goes too. Their stars stay on the device for when
            they get a new link.
          </p>
          <p>
            Opening an invite link never adds you to a trip by itself: you&apos;re asked first.
            Admins can also remove people. The trip then closes to them, and the copy on their
            device is deleted the next time they open that trip or their list of trips with a
            connection. What they added to the plan stays with the trip.
          </p>
          <p>
            A saved arrival card is visible only to you until you switch on &quot;Show to everyone
            on this trip&quot;. Then everyone on it, including people who join later, can open and
            keep it. Switching it off hides it again, but not copies someone already saved.
          </p>
        </Part>

        <Part title="Services Wayfare uses">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Cloudflare</strong> hosts the site and stores the data.
            </li>
            <li>
              <strong>Google</strong> handles sign-in. The site&apos;s fonts also load from Google
              Fonts.
            </li>
            <li>
              <strong>OpenStreetMap, Wikidata and Wikimedia Commons</strong> look up places you add
              (and <strong>Geoapify</strong> when OpenStreetMap is busy). Wayfare&apos;s server
              sends them only what you typed or the place name read from a pasted link, not who you
              are. To follow a Google short link, the server asks Google where the link leads.
              Search results are kept for a week to save asking again; they are not linked to you.
            </li>
            <li>
              Your browser loads <strong>map tiles</strong> from OpenStreetMap,{" "}
              <strong>walking and driving routes</strong> from routing.openstreetmap.de and{" "}
              <strong>exchange rates</strong> from open.er-api.com. Like any website, these see your
              IP address. Routes send the coordinates of your stops.
            </li>
            <li>
              For <strong>trains and buses</strong> your browser asks <strong>Transitous</strong>{" "}
              (transitous.org) how to get from one stop to the next. It gets the coordinates of the
              two stops, the day and time, and your IP address, and says it keeps its logs for up to
              two days. It isn&apos;t told who you are or which trip it is for.
            </li>
            <li>
              Links that open a <strong>map app</strong> carry the names and positions of the two
              stops.
            </li>
            <li>
              Your browser asks <strong>Open-Meteo</strong> for the weather in your trip&apos;s
              cities. It sees the cities&apos; rough coordinates and your IP address, not your trip
              or its dates.
            </li>
            <li>
              Your location is used only when you ask for it (for example &quot;sort by
              distance&quot; or starting a day from where you are) and is not saved on the server,
              with one exception: if you tap &quot;pin where I am&quot; while adding or editing a
              place, that spot is saved as the place&apos;s pin, which everyone on the trip can see.
              When a day starts from your location, it is sent to the routing service, and to
              Transitous for trains and buses, to work out the first leg. It is never saved. Opening
              that leg in Baidu Maps or Naver Map hands them your location too, as they need a
              start.
            </li>
          </ul>
        </Part>

        <Part title="Deleting your data">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>A trip:</strong> the group&apos;s main admin (at first whoever made it) can
              delete it from the trip&apos;s More tab. Everything in it, photos and saved arrival
              cards included, is removed. Phones that had saved a shared card forget it the next
              time they load their trips.
            </li>
            <li>
              <strong>A saved arrival card:</strong> open it and tap Delete card. Yours are also
              removed when you leave the trip or are taken off it.
            </li>
            <li>
              <strong>Your account:</strong> Account → Delete account. Your name, email, picture,
              settings, private checklists, saved arrival cards and trips nobody else is in are
              removed. Trips you share with others pass to another member, and comments or places
              you added to those trips stay there, shown as &quot;Former member&quot;.
            </li>
          </ul>
        </Part>

        <Part title="Contact">
          <p>
            Questions or requests:{" "}
            <ExternalLink
              href={CONTACT_URL}
              variant="plain"
              className="inline min-h-0 text-[length:inherit] underline [&>svg]:inline [&>svg]:size-3.5 [&>svg]:align-[-2px]"
            >
              open an issue on GitHub
            </ExternalLink>
            .
          </p>
        </Part>
      </div>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
