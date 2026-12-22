import { ROLE_LABEL } from "@lakubos/core";
import { Form } from "react-router";
import type { StaffRow } from "~/lib/staff.server";
import { Button } from "../atoms/button";
import { Panel } from "../atoms/panel";

function status(member: StaffRow): string {
  if (!member.active) return "nonaktif";
  if (!member.hasPin) return "belum punya PIN";
  return member.mustChangePin ? "belum ganti PIN sementara" : "aktif";
}

export function StaffList({ staff }: { staff: Array<StaffRow> }) {
  return (
    <Panel>
      <ul className="divide-y divide-line">
        {staff.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="flex-1">
              {member.name}
              <span className="block text-muted text-sm">
                {ROLE_LABEL[member.role]}, username <b>{member.username}</b>, {status(member)}
              </span>
            </span>
            {member.role !== "OWNER" && (
              <Form method="post" className="flex gap-2">
                <input type="hidden" name="id" value={member.id} />
                {member.active && (
                  <Button kind="quiet" name="intent" value="reset" aria-label={`Reset PIN ${member.name}`}>
                    Reset PIN
                  </Button>
                )}
                <Button
                  kind={member.active ? "danger" : "quiet"}
                  name="intent"
                  value={member.active ? "deactivate" : "activate"}
                  aria-label={`${member.active ? "Nonaktifkan" : "Aktifkan"} ${member.name}`}
                >
                  {member.active ? "Nonaktifkan" : "Aktifkan"}
                </Button>
              </Form>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
