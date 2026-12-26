import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Member } from "@/lib/model";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    to,
    params: _p,
    ...rest
  }: {
    children: ReactNode;
    to: string;
    params?: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  listInviteLinks: vi.fn(),
  createInviteLink: vi.fn(),
  revokeInviteLink: vi.fn(),
  setMemberRole: vi.fn(),
  removeMember: vi.fn(),
  leaveTrip: vi.fn(),
  previewInvite: vi.fn(),
  acceptInvite: vi.fn(),
}));
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  ...api,
}));

const refresh = vi.fn();
const clearMemberCopy = vi.fn();
vi.mock("@/lib/trip-store", () => ({
  getTripStore: () => ({ refresh }),
  guestPrefs: () => ({}),
  bringGuestPrefs: vi.fn(),
  clearGuestCopy: vi.fn(),
  clearMemberCopy,
}));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const { LeaveButton, SharePanel } = await import("@/components/share/SharePanel");
const { JoinInvite } = await import("@/components/share/JoinInvite");
const { HttpError } = await import("@/lib/api-client");
const { guestLink } = await import("@/lib/guest-links");

const members: Member[] = [
  {
    userId: "u-owner",
    name: "Olive Owner",
    avatarUrl: null,
    role: "owner",
    joinedAt: 1,
    lastActiveAt: 1,
  },
  {
    userId: "u-ed",
    name: "Eddie Editor",
    avatarUrl: null,
    role: "editor",
    joinedAt: 2,
    lastActiveAt: 2,
  },
  {
    userId: "u-view",
    name: "Vera Viewer",
    avatarUrl: null,
    role: "viewer",
    joinedAt: 3,
    lastActiveAt: 3,
  },
] as Member[];

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.listInviteLinks.mockResolvedValue({ links: [{ role: "viewer", createdAt: 1 }] });
  api.previewInvite.mockResolvedValue({});
});

describe("Share", () => {
  it("lets the owner change roles and manage invite links", async () => {
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    expect(screen.getByLabelText("Access for Eddie Editor")).toHaveValue("editor");
    expect(screen.getByLabelText("Access for Vera Viewer")).toHaveValue("viewer");
    expect(screen.queryByLabelText("Access for Olive Owner")).toBeNull();
    expect(screen.queryByRole("button", { name: /leave trip/i })).toBeNull();

    // The viewer link is on, but its token isn't on this device.
    expect(await screen.findByText(/Active — make a new link/)).toBeInTheDocument();
    // What a view-only link gives away is said where it's made.
    expect(screen.getByText(/without signing in\. They don't see the group/)).toBeInTheDocument();

    api.setMemberRole.mockResolvedValue({ linksOff: [] });
    fireEvent.change(screen.getByLabelText("Access for Vera Viewer"), {
      target: { value: "editor" },
    });
    await waitFor(() => expect(api.setMemberRole).toHaveBeenCalledWith("t1", "u-view", "editor"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());

    api.createInviteLink.mockResolvedValue({ token: "a".repeat(43), role: "editor" });
    api.listInviteLinks.mockResolvedValue({
      links: [
        { role: "viewer", createdAt: 1 },
        { role: "editor", createdAt: 2 },
      ],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Create link" }));
    await waitFor(() => expect(api.createInviteLink).toHaveBeenCalledWith("t1", "editor"));
    expect(
      await screen.findByDisplayValue(`${location.origin}/join/${"a".repeat(43)}`),
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("wayfare:links:t1")!)).toEqual({
      editor: "a".repeat(43),
    });
  });

  it("asks before removing somebody, and forgets the links that went off with it", async () => {
    const token = "a".repeat(43);
    localStorage.setItem("wayfare:links:t1", JSON.stringify({ viewer: token }));
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    expect(await screen.findByDisplayValue(`${location.origin}/join/${token}`)).toBeVisible();

    api.removeMember.mockResolvedValue({ linksOff: ["viewer"] });
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Remove Eddie Editor from the group?");
    expect(dialog).toHaveTextContent("All invite links are turned off too");
    expect(api.removeMember).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith("t1", "u-ed"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith("Eddie Editor is out of the group", {
      description: "The invite links are turned off too. Make a new one to add somebody.",
    });
    expect(JSON.parse(localStorage.getItem("wayfare:links:t1")!)).toEqual({});
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Create link" })).toHaveLength(2),
    );
    expect(screen.queryByDisplayValue(/join/)).toBeNull();
  });

  it("says the edit link went off when somebody may only view from now on", async () => {
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    api.setMemberRole.mockResolvedValue({ linksOff: ["editor"] });
    fireEvent.change(screen.getByLabelText("Access for Eddie Editor"), {
      target: { value: "viewer" },
    });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Eddie Editor can only view now", {
        description: "The edit link is turned off too, as it would let them edit again.",
      }),
    );
  });

  it("checks the links again when the answer to a removal got lost", async () => {
    const token = "a".repeat(43);
    localStorage.setItem("wayfare:links:t1", JSON.stringify({ viewer: token }));
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    expect(await screen.findByDisplayValue(/join/)).toBeVisible();
    api.removeMember.mockRejectedValue(new TypeError("Failed to fetch"));
    api.listInviteLinks.mockResolvedValue({ links: [] });
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByDisplayValue(/join/)).toBeNull());
  });

  it("doesn't offer a link that another device has replaced", async () => {
    localStorage.setItem("wayfare:links:t1", JSON.stringify({ viewer: "a".repeat(43) }));
    api.previewInvite.mockRejectedValue(new HttpError(404, "invite-not-found"));
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    expect(await screen.findByText(/Active — make a new link/)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/join/)).toBeNull();
    expect(JSON.parse(localStorage.getItem("wayfare:links:t1")!)).toEqual({});
  });

  it("notices a replaced link when somebody comes back to a page left open", async () => {
    localStorage.setItem("wayfare:links:t1", JSON.stringify({ viewer: "a".repeat(43) }));
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    expect(await screen.findByDisplayValue(/join/)).toBeVisible();
    await waitFor(() => expect(api.listInviteLinks).toHaveBeenCalledTimes(1));
    // Meanwhile a new link was made on the phone: the list reads the same as before.
    api.previewInvite.mockRejectedValue(new HttpError(404, "invite-not-found"));
    window.dispatchEvent(new Event("visibilitychange"));
    expect(await screen.findByText(/Active — make a new link/)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/join/)).toBeNull();
  });

  it("drops a link another admin turned off while the page is open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      localStorage.setItem("wayfare:links:t1", JSON.stringify({ viewer: "a".repeat(43) }));
      wrap(
        <SharePanel
          tripId="t1"
          title="Kyoto"
          members={members}
          myRole="owner"
          myUserId="u-owner"
        />,
      );
      expect(await screen.findByDisplayValue(/join/)).toBeVisible();
      await waitFor(() => expect(api.listInviteLinks).toHaveBeenCalledTimes(1));
      api.listInviteLinks.mockResolvedValue({ links: [] });
      await vi.advanceTimersByTimeAsync(10_500);
      await waitFor(() => expect(screen.queryByDisplayValue(/join/)).toBeNull());
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps showing its link when it can't be checked", async () => {
    localStorage.setItem("wayfare:links:t1", JSON.stringify({ viewer: "a".repeat(43) }));
    api.previewInvite.mockRejectedValue(new TypeError("Failed to fetch"));
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    await waitFor(() => expect(api.previewInvite).toHaveBeenCalled());
    expect(screen.getByDisplayValue(/join/)).toBeVisible();
  });

  it("gives the keyboard back to the button after a question", async () => {
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    const button = screen.getAllByRole("button", { name: "Remove" })[0]!;
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("says so when the person had already gone", async () => {
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="owner" myUserId="u-owner" />,
    );
    api.removeMember.mockRejectedValue(new HttpError(404, "member-not-found"));
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]!);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith("Vera Viewer isn't in the group anymore."),
    );
    expect(refresh).toHaveBeenCalled();
  });

  describe("with several admins", () => {
    const admins = [
      { ...members[0]!, mainAdmin: true },
      { ...members[1]!, role: "owner" as const },
      members[2]!,
    ];
    const row = (name: string | RegExp) => within(screen.getByText(name).closest("li")!);
    const panel = (people: Member[], myUserId: string) =>
      wrap(
        <SharePanel
          tripId="t1"
          title="Kyoto"
          members={people}
          myRole="owner"
          myUserId={myUserId}
        />,
      );
    const say = async (row: ReturnType<typeof within>, button: string, confirm = button) => {
      fireEvent.click(row.getByRole("button", { name: button }));
      const dialog = await screen.findByRole("alertdialog");
      const text = dialog.textContent;
      fireEvent.click(within(dialog).getByRole("button", { name: confirm }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      return text;
    };

    it("asks before making somebody an admin", async () => {
      api.setMemberRole.mockResolvedValue({ linksOff: [] });
      panel(members, "u-owner");
      const asked = await say(row("Vera Viewer"), "Make admin");
      expect(asked).toContain("Make Vera Viewer an admin?");
      expect(asked).toContain("Only you choose the admins and can delete the trip.");
      expect(api.setMemberRole).toHaveBeenCalledWith("t1", "u-view", "owner");
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("Vera Viewer is an admin now", {}),
      );
    });

    it("lets the main one dismiss or remove another, and step down", async () => {
      api.setMemberRole.mockResolvedValue({ linksOff: [] });
      panel(admins, "u-owner");
      expect(row(/Olive Owner/).getByText("Main admin")).toBeVisible();
      expect(row("Eddie Editor").getByText("Admin")).toBeVisible();
      expect(row("Eddie Editor").getByRole("button", { name: "Remove" })).toBeVisible();
      expect(row("Eddie Editor").queryByRole("button", { name: "Make admin" })).toBeNull();
      await say(row("Eddie Editor"), "Dismiss as admin");
      expect(api.setMemberRole).toHaveBeenLastCalledWith("t1", "u-ed", "editor");
      const asked = await say(row(/Olive Owner/), "Stop being an admin");
      expect(asked).toContain("Eddie Editor becomes the main admin.");
      expect(api.setMemberRole).toHaveBeenLastCalledWith("t1", "u-owner", "editor");
    });

    it("lets another one manage people, but no admins", async () => {
      panel(admins, "u-ed");
      expect(await screen.findByText("Invite links")).toBeInTheDocument();
      expect(row(/Olive Owner/).queryAllByRole("button")).toEqual([]);
      expect(row("Vera Viewer").getByLabelText("Access for Vera Viewer")).toBeVisible();
      expect(row("Vera Viewer").getByRole("button", { name: "Remove" })).toBeVisible();
      expect(screen.queryByRole("button", { name: "Make admin" })).toBeNull();
      const mine = row(/Eddie Editor/);
      expect(mine.getAllByRole("button").map((b) => b.textContent)).toEqual([
        "Stop being an admin",
      ]);
    });

    it("tells the last admin why they can't step down or leave", async () => {
      const refused = new HttpError(400, "last-admin");
      const why = "You're the only admin now. Make somebody else an admin first.";
      api.setMemberRole.mockRejectedValue(refused);
      panel(admins, "u-owner");
      await say(row(/Olive Owner/), "Stop being an admin");
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(why));
      cleanup();
      vi.clearAllMocks();
      api.leaveTrip.mockRejectedValue(refused);
      wrap(<LeaveButton tripId="t1" successor="Eddie Editor" />);
      fireEvent.click(screen.getByRole("button", { name: "Leave trip" }));
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent("Eddie Editor becomes the main admin.");
      fireEvent.click(within(dialog).getByRole("button", { name: "Leave trip" }));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(`${why} Or delete the trip under More.`),
      );
      expect(refresh).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it("doesn't blame the connection when they were removed in the meantime", async () => {
      const closed = new HttpError(404, "trip-not-found");
      api.removeMember.mockRejectedValue(closed);
      panel(admins, "u-ed");
      await say(row("Vera Viewer"), "Remove");
      await waitFor(() => expect(refresh).toHaveBeenCalled());
      expect(toast).toHaveBeenCalledWith("This trip isn't open to you anymore.");
      cleanup();
      // Leaving is what they wanted, so it's simply done.
      api.leaveTrip.mockRejectedValue(closed);
      wrap(<LeaveButton tripId="t1" />);
      fireEvent.click(screen.getByRole("button", { name: "Leave trip" }));
      const dialog = await screen.findByRole("alertdialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Leave trip" }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/" }));
      await waitFor(() => expect(clearMemberCopy).toHaveBeenCalledWith("t1"));
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("keeps the keyboard in the list when the button it was on goes away", async () => {
      api.setMemberRole.mockResolvedValue({ linksOff: [] });
      const view = panel(members, "u-owner");
      fireEvent.click(row("Eddie Editor").getByRole("button", { name: "Make admin" }));
      const dialog = await screen.findByRole("alertdialog");
      refresh.mockImplementationOnce(() =>
        view.rerender(
          <QueryClientProvider client={new QueryClient()}>
            <SharePanel
              tripId="t1"
              title="Kyoto"
              members={admins}
              myRole="owner"
              myUserId="u-owner"
            />
          </QueryClientProvider>,
        ),
      );
      fireEvent.click(within(dialog).getByRole("button", { name: "Make admin" }));
      await waitFor(() => expect(screen.getByRole("region", { name: "People (3)" })).toHaveFocus());
    });

    it("says so when they were dismissed in the meantime", async () => {
      api.removeMember.mockRejectedValue(new HttpError(403, "not-allowed"));
      panel(admins, "u-ed");
      await say(row("Vera Viewer"), "Remove");
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          "You can't do that anymore. The group's admins have changed.",
        ),
      );
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("shows a viewer the people and a leave button, but no controls", async () => {
    wrap(
      <SharePanel tripId="t1" title="Kyoto" members={members} myRole="viewer" myUserId="u-view" />,
    );
    expect(screen.getByText("Eddie Editor")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Access for/)).toBeNull();
    expect(screen.queryByText("Invite links")).toBeNull();
    expect(api.listInviteLinks).not.toHaveBeenCalled();

    api.leaveTrip.mockResolvedValue({});
    fireEvent.click(screen.getByRole("button", { name: /leave trip/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Leave trip" }));
    await waitFor(() => expect(api.leaveTrip).toHaveBeenCalledWith("t1"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/" }));
    // Left means left: it doesn't open offline afterwards either.
    await waitFor(() => expect(clearMemberCopy).toHaveBeenCalledWith("t1"));
  });
});

describe("Join", () => {
  const preview = {
    tripId: "t9",
    title: "Taipei eats",
    startDate: "2027-01-10",
    endDate: "2027-01-12",
    role: "editor" as const,
    inviterName: "Mei",
    inviterAvatarUrl: null,
    memberCount: 2,
    placeCount: 14,
    dayCount: 3,
    countries: ["TW"],
    myRole: null,
  };

  const toTrip = { to: "/trips/$tripId", params: { tripId: "t9" }, replace: true };

  it("asks whether to join the group, and joins only on yes", async () => {
    api.previewInvite.mockResolvedValue(preview);
    api.acceptInvite.mockResolvedValue({ tripId: "t9", role: "editor" });
    wrap(<JoinInvite token="tok" />);
    const dialog = await screen.findByRole("alertdialog", { name: "Join “Taipei eats”?" });
    expect(dialog).toHaveTextContent("Mei invited you to this trip's group.");
    expect(dialog).toHaveTextContent("2 people · 10–12 Jan 2027");
    expect(dialog).toHaveTextContent("Can edit");
    expect(dialog).toHaveTextContent("Everyone in the group can see your name and picture.");
    // The question has the keyboard, not the page behind it.
    await waitFor(() => expect(dialog).toHaveFocus());
    // An edit link has no "just look".
    expect(within(dialog).queryByRole("button", { name: /Just look/ })).toBeNull();
    expect(api.acceptInvite).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Join group" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(toTrip));
    expect(api.acceptInvite).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("You joined “Taipei eats”");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("joins nobody who says not now, and asks again when they want to", async () => {
    api.previewInvite.mockResolvedValue(preview);
    wrap(<JoinInvite token="tok" />);
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.acceptInvite).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    // What the trip is stays on the page behind it.
    expect(screen.getByText("14 places · 3 days")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Join this trip" }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  });

  it("lets somebody with a view-only link just look", async () => {
    api.previewInvite.mockResolvedValue({ ...preview, role: "viewer" });
    wrap(<JoinInvite token={"v".repeat(43)} />);
    fireEvent.click(await screen.findByRole("button", { name: "Just look, don't join" }));
    expect(navigate).toHaveBeenCalledWith(toTrip);
    expect(guestLink("t9")).toBe("v".repeat(43));
    expect(api.acceptInvite).not.toHaveBeenCalled();
  });

  it("asks a member who may only view whether they want to edit", async () => {
    api.previewInvite.mockResolvedValue({ ...preview, myRole: "viewer" });
    api.acceptInvite.mockResolvedValue({ tripId: "t9", role: "editor" });
    wrap(<JoinInvite token="tok" />);
    const dialog = await screen.findByRole("alertdialog", {
      name: "Get edit access to “Taipei eats”?",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Get edit access" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("You can edit this trip now"));
  });

  it("says when the link was turned off while they were deciding", async () => {
    api.previewInvite.mockResolvedValueOnce(preview);
    api.previewInvite.mockRejectedValue(new HttpError(404, "invite-not-found"));
    api.acceptInvite.mockRejectedValue(new HttpError(404, "invite-not-found"));
    wrap(<JoinInvite token="tok" />);
    fireEvent.click(await screen.findByRole("button", { name: "Join group" }));
    expect(await screen.findByText("This link doesn't work")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("offers to open the trip for someone already on it", async () => {
    api.previewInvite.mockResolvedValue({ ...preview, role: "viewer", myRole: "editor" });
    wrap(<JoinInvite token="tok" />);
    expect(await screen.findByText("Open trip")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Join/ })).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("explains a link that no longer works", async () => {
    api.previewInvite.mockRejectedValue(new HttpError(404, "invite-not-found"));
    wrap(<JoinInvite token="tok" />);
    expect(await screen.findByText("This link doesn't work")).toBeInTheDocument();
  });
});
